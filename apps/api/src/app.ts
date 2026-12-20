import { randomUUID } from 'node:crypto';
import express, { Router, type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { PrismaClient, Prisma, type ShipmentStatus } from '@prisma/client';
import { z } from 'zod';
import { shipmentInput, statuses, transitions } from '@routesphere/shared';
import { authRoutes, authorize, HttpError, identity } from './auth.js';
import { ingestGps } from './gps.js';
import { workspaceRoutes } from './workspace.js';

export const db=new PrismaClient();
export const app=express();
export const port=Number(process.env.ROUTESPHERE_API_PORT ?? 4310);
const origin=process.env.ROUTESPHERE_WEB_ORIGIN ?? 'http://localhost:3310';
app.disable('x-powered-by');
app.use(helmet(),cors({origin,credentials:true}),express.json({limit:'640kb'}));
app.use((_req,res,next)=>{res.setHeader('X-Request-Id',randomUUID());next();});
app.use(rateLimit({windowMs:60_000,limit:160,standardHeaders:'draft-8',legacyHeaders:false}));
app.get('/healthz',(_req,res)=>res.json({status:'ok',service:'routesphere-api'}));
app.get('/readyz',async(_req,res)=>{await db.$queryRaw`SELECT 1`;res.json({status:'ready'});});
const router=Router();
app.use('/api/v1',router);
authRoutes(router,db,{secret:process.env.ROUTESPHERE_JWT_SECRET ?? '',origin,secure:process.env.ROUTESPHERE_SECURE_COOKIES==='1',
  demo:process.env.ROUTESPHERE_DEMO_ENABLED==='1'});

function shipmentScope(user:ReturnType<typeof identity>):Prisma.ShipmentWhereInput {
  const tenantId=user.tenantId;
  if(user.role==='DRIVER')return {tenantId,assignment:{driver:{userId:user.id}}};
  if(user.role==='CUSTOMER')return {tenantId,customer:{userId:user.id}};
  if(user.role==='WAREHOUSE_OPERATOR')return {tenantId,warehouseId:user.warehouseId ?? 'no-warehouse-access'};
  return {tenantId};
}
const shipmentRelations={customer:{select:{name:true}},warehouse:{select:{name:true}},assignment:{select:{
  driverId:true,vehicleId:true,driver:{select:{name:true}},vehicle:{select:{plate:true,type:true}},endedAt:true,
}}} as const;
const active=['ASSIGNED','PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY'] as const;
workspaceRoutes(router,db,shipmentScope);
const requireShipment=(found:unknown) => {if(!found)throw new HttpError(404,'SHIPMENT_NOT_FOUND','Shipment not found in this workspace.');};
const asId = (req:Request,key='id') => z.string().min(1).max(100).parse(req.params[key]);
async function record(tx:Prisma.TransactionClient, tenantId:string, shipmentId:string, actorId:string, state:ShipmentStatus, note?:string){
  await tx.statusEvent.create({data:{tenantId,shipmentId,actorId,state,note}});
  await tx.outbox.create({data:{tenantId,type:'shipment.status.changed',resourceId:shipmentId,payload:{state}}});
}

router.get('/dashboard',async(_req,res)=>{
  const user=identity(res),scope=shipmentScope(user),tenantId=user.tenantId;
  const [distribution,recent,late,delivered,availableVehicles,activeDrivers]=await Promise.all([
    db.shipment.groupBy({by:['status'],where:scope,_count:{_all:true}}),
    db.shipment.findMany({where:scope,orderBy:{updatedAt:'desc'},take:6,select:{id:true,title:true,trackingNo:true,status:true,updatedAt:true}}),
    db.shipment.count({where:{...scope,dueAt:{lt:new Date()},status:{notIn:['DELIVERED','CANCELLED']}}}),
    db.shipment.findMany({where:{...scope,status:'DELIVERED'},select:{dueAt:true,deliveredAt:true}}),
    ['DISPATCHER','FLEET_ADMIN'].includes(user.role)?db.vehicle.count({where:{tenantId,available:true,active:null,OR:[{serviceDueAt:null},{serviceDueAt:{gt:new Date()}}]}}):null,
    ['DISPATCHER','FLEET_ADMIN'].includes(user.role)?db.driver.count({where:{tenantId,available:true,active:null}}):null,
  ]);
  const byStatus=Object.fromEntries(distribution.map(row=>[row.status,row._count._all]));
  res.json({total:distribution.reduce((n,row)=>n+row._count._all,0),active:active.reduce((n,key)=>n+(byStatus[key]??0),0),
    delivered:delivered.length,late,availableVehicles,activeDrivers,byStatus,recent,
    onTime:delivered.length?Math.round(100*delivered.filter(item=>item.deliveredAt && item.deliveredAt<=item.dueAt).length/delivered.length):null});
});
router.get('/shipments',async(req,res)=>{
  const query=z.object({q:z.string().max(100).optional(),status:z.enum(statuses).optional(),page:z.coerce.number().int().min(1).max(100).default(1)}).parse(req.query);
  const where:Prisma.ShipmentWhereInput={...shipmentScope(identity(res)),...(query.status?{status:query.status}:{}),...(query.q?{OR:[
    {title:{contains:query.q,mode:'insensitive'}},{trackingNo:{contains:query.q,mode:'insensitive'}},
  ]}:{})};
  const [data,total]=await Promise.all([db.shipment.findMany({where,include:shipmentRelations,orderBy:{createdAt:'desc'},skip:(query.page-1)*20,take:20}),db.shipment.count({where})]);
  res.json({data,total,page:query.page,pageSize:20});
});
router.get('/shipments/:id',async(req,res)=>{
  const found=await db.shipment.findFirst({where:{...shipmentScope(identity(res)),id:asId(req)},
    include:{...shipmentRelations,history:{select:{id:true,state:true,createdAt:true},orderBy:{createdAt:'asc'}},proof:{select:{filename:true,createdAt:true}}}});
  requireShipment(found);res.json({data:found});
});
router.get('/directory',async(_req,res)=>{
  const user=identity(res);authorize(user,'DISPATCHER','FLEET_ADMIN');
  const [customers,warehouses]=await Promise.all([db.customer.findMany({where:{tenantId:user.tenantId},select:{id:true,name:true}}),db.warehouse.findMany({where:{tenantId:user.tenantId},select:{id:true,name:true}})]);
  res.json({customers,warehouses});
});
router.post('/shipments',async(req,res)=>{
  const user=identity(res);authorize(user,'DISPATCHER','FLEET_ADMIN');
  const input=shipmentInput.parse(req.body);
  const created=await db.$transaction(async tx=>{
    const item=await tx.shipment.create({data:{...input,tenantId:user.tenantId,trackingNo:'RS-'+randomUUID().slice(0,12).toUpperCase()}});
    await record(tx,user.tenantId,item.id,user.id,'CREATED');return item;
  });
  res.status(201).json({data:created});
});
router.patch('/shipments/:id',async(req,res)=>{
  const user=identity(res);authorize(user,'DISPATCHER','FLEET_ADMIN');
  const patch=shipmentInput.omit({customerId:true,warehouseId:true}).partial().parse(req.body);
  if(!Object.keys(patch).length)throw new HttpError(400,'EMPTY_UPDATE','Provide fields to change.');
  const changed=await db.shipment.updateMany({where:{tenantId:user.tenantId,id:asId(req),status:{in:['CREATED','READY_FOR_DISPATCH']}},data:patch});
  if(!changed.count)throw new HttpError(409,'SHIPMENT_NOT_EDITABLE','The shipment is unavailable or already dispatched.');
  res.json({updated:true});
});
router.post('/shipments/:id/assignment',async(req,res)=>{
  const user=identity(res);authorize(user,'DISPATCHER','FLEET_ADMIN');
  const {driverId,vehicleId}=z.object({driverId:z.string(),vehicleId:z.string()}).strict().parse(req.body);
  const id=asId(req),tenantId=user.tenantId;
  const result=await db.$transaction(async tx=>{
    const locked=await tx.$queryRaw<{id:string}[]>`SELECT id FROM "Shipment" WHERE id=${id} AND "tenantId"=${tenantId} FOR UPDATE`;
    requireShipment(locked[0]);
    const item=await tx.shipment.findUniqueOrThrow({where:{id},include:{assignment:true}});
    if(item.status==='ASSIGNED' && item.assignment?.driverId===driverId && item.assignment.vehicleId===vehicleId)return item.assignment;
    if(item.status!=='READY_FOR_DISPATCH')throw new HttpError(409,'DISPATCH_STATE','Move the shipment to Ready for dispatch before assigning it.');
    const [driver,vehicle]=await Promise.all([tx.driver.findFirst({where:{tenantId,id:driverId,available:true}}),
      tx.vehicle.findFirst({where:{tenantId,id:vehicleId,available:true}})]);
    if(!driver || !vehicle || (vehicle.serviceDueAt && vehicle.serviceDueAt<=new Date()))throw new HttpError(409,'RESOURCE_UNAVAILABLE','The driver or vehicle is unavailable.');
    if(item.weightKg.gt(vehicle.capacityKg)||item.volumeM3.gt(vehicle.capacityM3))throw new HttpError(409,'CAPACITY_EXCEEDED','The shipment exceeds vehicle capacity.');
    const assignment=await tx.assignment.upsert({where:{shipmentId:id},create:{tenantId,shipmentId:id,driverId,vehicleId,activeDriverId:driverId,activeVehicleId:vehicleId},
      update:{driverId,vehicleId,activeDriverId:driverId,activeVehicleId:vehicleId,endedAt:null,startedAt:new Date()}});
    await tx.shipment.update({where:{id},data:{status:'ASSIGNED'}});
    await record(tx,tenantId,id,user.id,'ASSIGNED');return assignment;
  });
  res.json({data:result});
});
router.post('/shipments/:id/status',async(req,res)=>{
  const user=identity(res);authorize(user,'DRIVER','WAREHOUSE_OPERATOR','DISPATCHER','FLEET_ADMIN');
  const {status,note}=z.object({status:z.enum(statuses),note:z.string().max(300).optional()}).parse(req.body);
  if(status==='ASSIGNED'||status==='DELIVERED')throw new HttpError(422,'USE_WORKFLOW_ACTION','Use assignment or proof of delivery for that transition.');
  if(user.role==='WAREHOUSE_OPERATOR')throw new HttpError(403,'USE_WAREHOUSE_QUEUE','Use the receiving and loading queues to prepare a shipment.');
  if(user.role==='DRIVER'&&!['PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','FAILED_DELIVERY'].includes(status))throw new HttpError(403,'ROLE_FORBIDDEN','Drivers can update assigned delivery progress only.');
  const id=asId(req),tenantId=user.tenantId;
  await db.$transaction(async tx=>{
    const item=await tx.shipment.findFirst({where:{...shipmentScope(user),id}});
    requireShipment(item);
    if(!item || !transitions[item.status].includes(status))throw new HttpError(409,'INVALID_TRANSITION','That shipment transition is not available.');
    const changed=await tx.shipment.updateMany({where:{id,tenantId,status:item.status},data:{status}});
    if(!changed.count)throw new HttpError(409,'SHIPMENT_CHANGED','Shipment was updated. Refresh and retry.');
    if(['CANCELLED','READY_FOR_DISPATCH','FAILED_DELIVERY'].includes(status))await tx.assignment.updateMany({where:{shipmentId:id,tenantId},data:{activeDriverId:null,activeVehicleId:null,endedAt:new Date()}});
    await record(tx,tenantId,id,user.id,status,note);
  });
  res.json({updated:true});
});
router.post('/shipments/:id/proof',async(req,res)=>{
  const user=identity(res);authorize(user,'DRIVER');
  const {recipient,filename,text}=z.object({recipient:z.string().trim().min(2).max(80),filename:z.string().regex(/^[A-Za-z0-9_-]{1,80}\.txt$/),text:z.string().min(1).max(20000)}).strict().parse(req.body);
  const id=asId(req),tenantId=user.tenantId;
  await db.$transaction(async tx=>{
    const item=await tx.shipment.findFirst({where:{...shipmentScope(user),id}});
    requireShipment(item);
    if(item?.status!=='OUT_FOR_DELIVERY')throw new HttpError(409,'PROOF_STATE','Shipment must be out for delivery.');
    const changed=await tx.shipment.updateMany({where:{id,tenantId,status:'OUT_FOR_DELIVERY'},data:{status:'DELIVERED',deliveredAt:new Date()}});
    if(!changed.count)throw new HttpError(409,'SHIPMENT_CHANGED','Shipment was already updated.');
    await tx.deliveryProof.create({data:{tenantId,shipmentId:id,recipient,filename,content:Buffer.from(text),mimeType:'text/plain'}});
    await tx.assignment.updateMany({where:{shipmentId:id,tenantId},data:{activeDriverId:null,activeVehicleId:null,endedAt:new Date()}});
    await record(tx,tenantId,id,user.id,'DELIVERED');
  });
  res.status(201).json({delivered:true});
});
router.get('/shipments/:id/proof',async(req,res)=>{
  const found=await db.shipment.findFirst({where:{...shipmentScope(identity(res)),id:asId(req)},include:{proof:true}});
  if(!found?.proof)throw new HttpError(404,'PROOF_NOT_FOUND','Delivery proof is unavailable.');
  res.attachment(found.proof.filename).type('text/plain').send(Buffer.from(found.proof.content));
});
function vehicleScope(user:ReturnType<typeof identity>):Prisma.VehicleWhereInput {
  authorize(user,'FLEET_ADMIN','DISPATCHER','DRIVER');
  return {tenantId:user.tenantId,...(user.role==='DRIVER'?{active:{driver:{userId:user.id}}}:{})};
}
router.get('/fleet',async(_req,res)=>{
  const data=await db.vehicle.findMany({where:vehicleScope(identity(res)),include:{position:true,active:{select:{shipmentId:true}},
    maintenance:{take:3,orderBy:{completedAt:'desc'}}},orderBy:{plate:'asc'},take:100});
  res.json({data});
});
router.get('/fleet/freshness',async(_req,res)=>{
  const user=identity(res);
  const rows=await db.vehicle.findMany({where:vehicleScope(user),take:100,orderBy:{plate:'asc'},select:{position:{select:{eventTime:true}}}});
  const observations=rows.map(row=>row.position?.eventTime.toISOString()??null);
  const endpoint=process.env.ROUTESPHERE_OPTIMIZER_URL??'http://127.0.0.1:8310';
  try{
    const result=await fetch(new URL('/tracking/freshness',endpoint),{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({observations}),signal:AbortSignal.timeout(2500),
    });
    if(!result.ok)throw new Error('Tracking processor unavailable');
    res.json(await result.json());
  }catch{throw new HttpError(503,'TRACKING_UNAVAILABLE','Position freshness is temporarily unavailable. Recorded positions are still available.');}
});
router.get('/drivers',async(_req,res)=>{
  const user=identity(res);authorize(user,'DISPATCHER','FLEET_ADMIN');
  res.json({data:await db.driver.findMany({where:{tenantId:user.tenantId},include:{active:{select:{id:true}}},orderBy:{name:'asc'},take:100})});
});
router.post('/fleet',async(req,res)=>{
  const user=identity(res);authorize(user,'FLEET_ADMIN');
  const input=z.object({plate:z.string().trim().min(3).max(20),type:z.string().trim().min(2).max(40),capacityKg:z.number().positive().max(50000),capacityM3:z.number().positive().max(200)}).parse(req.body);
  const data=await db.vehicle.create({data:{tenantId:user.tenantId,...input}});res.status(201).json({data});
});
router.post('/fleet/:id/maintenance',async(req,res)=>{
  const user=identity(res);authorize(user,'FLEET_ADMIN');
  const input=z.object({description:z.string().trim().min(3).max(250),nextDue:z.iso.datetime(),odometerKm:z.number().int().min(0).max(10_000_000)}).parse(req.body);
  const id=asId(req);
  const data=await db.$transaction(async tx=>{
    const changed=await tx.vehicle.updateMany({where:{id,tenantId:user.tenantId,odometerKm:{lte:input.odometerKm},active:null},data:{odometerKm:input.odometerKm,serviceDueAt:input.nextDue}});
    if(!changed.count)throw new HttpError(409,'SERVICE_CONFLICT','Vehicle is unavailable, assigned, or odometer is invalid.');
    return tx.maintenance.create({data:{tenantId:user.tenantId,vehicleId:id,description:input.description}});
  });
  res.status(201).json({data});
});
router.post('/fleet/:id/gps',async(req,res)=>{
  const user=identity(res),id=asId(req);
  const vehicle=await db.vehicle.findFirst({where:{...vehicleScope(user),id},select:{id:true}});
  if(!vehicle)throw new HttpError(404,'VEHICLE_NOT_FOUND','Vehicle not found in this workspace.');
  const tracking=process.env.ROUTESPHERE_TRACKING_VALIDATION_URL;
  if(tracking){
    let result:globalThis.Response;
    try{
      result=await fetch(new URL('/tracking/validate',tracking),{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req.body),signal:AbortSignal.timeout(2500),
      });
    }catch{throw new HttpError(503,'TRACKING_UNAVAILABLE','GPS validation is temporarily unavailable. Retry the event with its original ID.');}
    if(result.status===422)throw new HttpError(422,'GPS_VALIDATION_ERROR','The GPS event failed validation.');
    if(!result.ok)throw new HttpError(503,'TRACKING_UNAVAILABLE','GPS validation is temporarily unavailable.');
  }
  res.json(await ingestGps(db,user.tenantId,id,req.body));
});
router.post('/route-plans/optimize',async(req,res)=>{
  authorize(identity(res),'DISPATCHER','FLEET_ADMIN');
  const endpoint = new URL(process.env.ROUTESPHERE_OPTIMIZER_URL ?? 'http://127.0.0.1:8310');
  try {
    const response=await fetch(new URL('/optimize',endpoint),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req.body),signal:AbortSignal.timeout(5000)});
    if(!response.ok)throw new HttpError(422,'ROUTE_INPUT_INVALID','Check coordinates, windows and capacity.');
    res.json(await response.json());
  } catch(error) { if(error instanceof HttpError)throw error;throw new HttpError(503,'OPTIMIZER_UNAVAILABLE','Route calculator unavailable. Core dispatch is still accessible.'); }
});
router.post('/assistant',async(req,res)=>{
  const user=identity(res);
  const {trackingNo}=z.object({trackingNo:z.string().trim().max(35)}).parse(req.body);
  const match=await db.shipment.findFirst({where:{...shipmentScope(user),trackingNo:trackingNo.toUpperCase()},
    select:{id:true,title:true,trackingNo:true,status:true,dueAt:true}});
  res.json({provider:'deterministic-mock',answer:match?`${match.trackingNo} is ${match.status.replaceAll('_',' ').toLowerCase()}. The recorded delivery window ends ${match.dueAt.toISOString()}.`:'No authorized shipment matches that tracking number.',citations:match?[{label:match.trackingNo,shipmentId:match.id}]:[]});
});
app.use((_req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Route not found.'}}));
app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
  if(error instanceof HttpError)return res.status(error.status).json({error:{code:error.code,message:error.message}});
  if(error instanceof z.ZodError)return res.status(422).json({error:{code:'VALIDATION_ERROR',message:error.issues[0]?.message??'Invalid request.'}});
  if(error instanceof Prisma.PrismaClientKnownRequestError&&['P2002','P2003','P2034'].includes(error.code))return res.status(409).json({error:{code:'RESOURCE_CONFLICT',message:'The resource is unavailable or has changed.'}});
  res.status(500).json({error:{code:'INTERNAL_ERROR',message:'Unable to complete the request.'}});
});
