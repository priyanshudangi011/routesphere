import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import type { PrismaClient } from '@prisma/client';

export function redisConnection(url:string):ConnectionOptions{
  const value=new URL(url);
  if(!['redis:','rediss:'].includes(value.protocol))throw new Error('Expected a Redis connection URL.');
  return {
    host:value.hostname,port:Number(value.port||6379),db:Number(value.pathname.slice(1)||0),
    username:value.username?decodeURIComponent(value.username):undefined,
    password:value.password?decodeURIComponent(value.password):undefined,
    tls:value.protocol==='rediss:'?{}:undefined,
  };
}

export async function enqueuePending(db:PrismaClient,queue:Queue,after=''){
  // Pending rows remain the authoritative recovery cursor. Job IDs make repeating this
  // scan safe after a crash between the database read and Redis enqueue.
  const batch=await db.outbox.findMany({
    where:{dispatchedAt:null,id:{gt:after}},select:{id:true},orderBy:{id:'asc'},take:100,
  });
  if(batch.length)await queue.addBulk(batch.map(({id})=>({
    name:'record-event',data:{id},opts:{jobId:id,attempts:5,backoff:{type:'exponential',delay:1000},
      removeOnComplete:true,removeOnFail:false},
  })));
  return batch.length===100?batch[batch.length-1].id:'';
}

export async function acknowledgeEvent(db:PrismaClient,id:string){
  return db.outbox.updateMany({where:{id,dispatchedAt:null},data:{dispatchedAt:new Date()}});
}

export function startOutbox(db:PrismaClient,url:string){
  const options=redisConnection(url);
  const name='routesphere-outbox';
  const queue=new Queue(name,{connection:{...options,maxRetriesPerRequest:1}});
  const worker=new Worker<{id:string}>(name,job=>acknowledgeEvent(db,job.data.id),{
    connection:{...options,maxRetriesPerRequest:null},concurrency:4,maxStalledCount:2,
  });
  worker.on('error',error=>console.error('Outbox worker error:',error.message));
  worker.on('failed',(job,error)=>console.error('Outbox job failed:',job?.id,error.message));
  let running:Promise<void>|undefined;
  let cursor='';
  function relay(){
    running??=enqueuePending(db,queue,cursor).then(next=>{cursor=next;})
      .catch(error=>console.error('Outbox relay error:',error.message)).finally(()=>{running=undefined;});
  }
  const timer=setInterval(relay,3000);
  relay();
  return async()=>{
    clearInterval(timer);
    await running;
    await worker.close();
    await queue.close();
  };
}
