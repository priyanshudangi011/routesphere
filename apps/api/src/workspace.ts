import type { Router } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authorize, HttpError, identity } from './auth.js';

type Account=ReturnType<typeof identity>;
type Scope=(user:Account)=>Prisma.ShipmentWhereInput;
const day=86_400_000;
const queueTypes=['receiving','loading','outgoing','exceptions'] as const;
type Queue=typeof queueTypes[number];
const openStatuses=['CREATED','READY_FOR_DISPATCH','ASSIGNED','PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','FAILED_DELIVERY'] as const;
const resultFields={id:true,title:true,trackingNo:true,status:true,priority:true,pickup:true,destination:true,dueAt:true,receivedAt:true,loadedAt:true,customer:{select:{name:true}}} as const;
const referenceFields={id:true,title:true,trackingNo:true,status:true,destination:true,dueAt:true} as const;
function queueFilter(queue:Queue,now:Date):Prisma.ShipmentWhereInput {
  if(queue==='receiving')return {status:'CREATED',receivedAt:null};
  if(queue==='loading')return {status:'CREATED',receivedAt:{not:null}};
  if(queue==='outgoing')return {status:{in:['READY_FOR_DISPATCH','ASSIGNED']}};
  return {OR:[{status:'FAILED_DELIVERY'},{status:{in:[...openStatuses]},dueAt:{lt:now}}]};
}

async function checkpoint(tx:Prisma.TransactionClient,user:Account,scope:Scope,id:string,action:'receive'|'load'){
  authorize(user,'WAREHOUSE_OPERATOR');
  const where={...scope(user),id};
  const before=await tx.shipment.findFirst({where,select:{receivedAt:true,loadedAt:true}});
  if(!before)throw new HttpError(404,'SHIPMENT_NOT_FOUND','Shipment not found in this warehouse.');
  if(action==='receive'?before.receivedAt:before.loadedAt)return;
  const now=new Date();
  const updated=await tx.shipment.updateMany({
    where:{...where,status:'CREATED',receivedAt:action==='receive'?null:{not:null},loadedAt:null},
    data:action==='receive'?{receivedAt:now}:{loadedAt:now,status:'READY_FOR_DISPATCH'},
  });
  if(!updated.count){
    const latest=await tx.shipment.findFirst({where,select:{receivedAt:true,loadedAt:true}});
    if(action==='receive'?latest?.receivedAt:latest?.loadedAt)return;
    throw new HttpError(409,'CHECKPOINT_CONFLICT','The shipment is no longer eligible for this warehouse action.');
  }
  if(action==='load')await tx.statusEvent.create({
    data:{tenantId:user.tenantId,shipmentId:id,actorId:user.id,state:'READY_FOR_DISPATCH',note:'Warehouse loading complete'},
  });
  await tx.outbox.create({data:{
    tenantId:user.tenantId,resourceId:id,type:action==='receive'?'warehouse.received':'shipment.status.changed',
    payload:action==='receive'?{actorId:user.id}:{state:'READY_FOR_DISPATCH',actorId:user.id},
  }});
}

export function workspaceRoutes(router:Router,db:PrismaClient,scope:Scope){
  router.get('/workspace/activity',async(_req,res)=>{
    const user=identity(res),where=scope(user),now=new Date();
    const first=new Date(now);
    first.setUTCHours(0,0,0,0);
    first.setTime(first.getTime()-6*day);
    const [shipments,events,attention,hub]=await Promise.all([
      db.shipment.findMany({
        where:{...where,OR:[{receivedAt:{gte:first}},{loadedAt:{gte:first}}]},
        select:{receivedAt:true,loadedAt:true},
      }),
      db.statusEvent.findMany({where:{shipment:where,createdAt:{gte:first}},select:{createdAt:true,state:true}}),
      db.shipment.findMany({where:{AND:[where,queueFilter('exceptions',now)]},select:resultFields,orderBy:{dueAt:'asc'},take:5}),
      user.warehouseId?db.warehouse.findFirst({where:{id:user.warehouseId,tenantId:user.tenantId},select:{name:true,location:true}}):null,
    ]);
    const activity=Array.from({length:7},(_,index)=>({
      date:new Date(first.getTime()+index*day).toISOString().slice(0,10),received:0,loaded:0,delivered:0,movements:0,
    }));
    function increment(at:Date|null,key:'received'|'loaded'|'delivered'|'movements'){
      if(at&&activity[Math.floor((at.getTime()-first.getTime())/day)]){
        activity[Math.floor((at.getTime()-first.getTime())/day)][key]++;
      }
    }
    for(const shipment of shipments){
      increment(shipment.receivedAt,'received');increment(shipment.loadedAt,'loaded');
    }
    for(const event of events){
      increment(event.createdAt,'movements');
      if(event.state==='DELIVERED')increment(event.createdAt,'delivered');
    }
    const warehouse=user.role==='WAREHOUSE_OPERATOR'?Object.fromEntries(await Promise.all(queueTypes.map(async queue=>[
      queue,await db.shipment.count({where:{AND:[where,queueFilter(queue,now)]}}),
    ]))):null;
    const dispatchReady=warehouse?await db.shipment.count({where:{...where,status:'READY_FOR_DISPATCH'}}):null;
    res.json({activity,attention,warehouse,dispatchReady,hub});
  });

  router.get('/warehouse/queues/:queue',async(req,res)=>{
    const user=identity(res);authorize(user,'WAREHOUSE_OPERATOR');
    const queue=z.enum(queueTypes).parse(req.params.queue);
    const page=z.coerce.number().int().min(1).max(200).default(1).parse(req.query.page);
    const where={AND:[scope(user),queueFilter(queue,new Date())]};
    const [data,total]=await Promise.all([
      db.shipment.findMany({where,select:resultFields,orderBy:[{dueAt:'asc'},{id:'asc'}],skip:(page-1)*20,take:20}),
      db.shipment.count({where}),
    ]);
    res.json({data,total,page,pageSize:20});
  });

  router.post('/warehouse/shipments/:id/:action',async(req,res)=>{
    const user=identity(res),id=z.string().min(1).max(100).parse(req.params.id);
    const action=z.enum(['receive','load']).parse(req.params.action);
    await db.$transaction(tx=>checkpoint(tx,user,scope,id,action));
    res.status(204).end();
  });

  router.get('/assistant/history',async(_req,res)=>{
    const user=identity(res);
    const turns=await db.assistantTurn.findMany({
      where:{tenantId:user.tenantId,userId:user.id},orderBy:[{createdAt:'desc'},{id:'desc'}],take:40,
    });
    const visible=new Map((await db.shipment.findMany({
      where:{...scope(user),id:{in:[...new Set(turns.flatMap(turn=>turn.shipmentIds))]}},select:referenceFields,
    })).map(item=>[item.id,item]));
    res.json({data:turns.reverse().map(turn=>{
      const permitted=turn.shipmentIds.every(id=>visible.has(id));
      return {
        id:turn.id,createdAt:turn.createdAt,question:turn.question,
        answer:permitted?turn.answer:'Shipment access has changed. This answer is no longer available.',
        citations:permitted?turn.shipmentIds.map(id=>visible.get(id)):[],
        action:permitted&&turn.actionTarget?turn.actionState:null,
      };
    })});
  });

  router.post('/assistant/messages',async(req,res)=>{
    const user=identity(res);
    const {question}=z.object({question:z.string().trim().min(2).max(350)}).strict().parse(req.body);
    const tracking=question.match(/\bRS-[\w-]{3,30}\b/i)?.[0];
    const terms=question.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}-]{3,}/gu)
      ?.filter(word=>!['what','which','show','please','track','shipment','status','help','where','about','with','from','this','load','ready','prepare','dispatch'].includes(word)).slice(0,6)??[];
    const filters:Prisma.ShipmentWhereInput[]=tracking?[{trackingNo:{equals:tracking,mode:'insensitive'}}]:terms.flatMap(word=>[
      {title:{contains:word,mode:'insensitive'}},{destination:{contains:word,mode:'insensitive'}},
    ]);
    if(!filters.length&&/\b(it|that shipment|this shipment)\b/i.test(question)){
      const previous=await db.assistantTurn.findFirst({
        where:{tenantId:user.tenantId,userId:user.id},orderBy:[{createdAt:'desc'},{id:'desc'}],select:{shipmentIds:true},
      });
      if(previous?.shipmentIds.length===1)filters.push({id:previous.shipmentIds[0]});
    }
    const matches=filters.length?await db.shipment.findMany({
      where:{AND:[scope(user),{OR:filters}]},select:{...referenceFields,receivedAt:true},orderBy:{updatedAt:'desc'},take:3,
    }):[];
    const target=matches.length===1&&user.role==='WAREHOUSE_OPERATOR'&&/\b(load|ready|prepare)\b/i.test(question)
      &&matches[0].status==='CREATED'&&matches[0].receivedAt?matches[0].id:null;
    const answer=matches.length?matches.map(item=>item.trackingNo+' · '+item.title+' is '+item.status.toLowerCase().replaceAll('_',' ')+'. Delivery window ends '+item.dueAt.toISOString().slice(0,16).replace('T',' ')+' UTC.').join('\n')
      : 'I found no visible shipment matching the question. Try a full tracking number, shipment title, or destination.';
    await db.assistantTurn.create({data:{
      tenantId:user.tenantId,userId:user.id,question,answer,shipmentIds:matches.map(item=>item.id),
      actionTarget:target,actionState:target?'PENDING':null,
    }});
    res.status(201).json({saved:true});
  });

  router.post('/assistant/actions/:id',async(req,res)=>{
    const user=identity(res);authorize(user,'WAREHOUSE_OPERATOR');
    const id=z.string().min(1).max(100).parse(req.params.id);
    const {decision}=z.object({decision:z.enum(['approve','decline'])}).strict().parse(req.body);
    await db.$transaction(async tx=>{
      const where={id,tenantId:user.tenantId,userId:user.id};
      const turn=await tx.assistantTurn.findFirst({where});
      if(!turn?.actionTarget)throw new HttpError(404,'ACTION_NOT_FOUND','No action is available.');
      const result=await tx.assistantTurn.updateMany({
        where:{...where,actionState:'PENDING'},data:{actionState:decision==='approve'?'APPROVED':'DECLINED'},
      });
      if(!result.count)throw new HttpError(409,'ACTION_RESOLVED','This action was already resolved.');
      if(decision==='approve')await checkpoint(tx,user,scope,turn.actionTarget,'load');
    });
    res.status(204).end();
  });
}
