import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import { expect, it } from 'vitest';
import { acknowledgeEvent, enqueuePending, redisConnection } from '../apps/api/src/outbox-worker.js';

it('recovers a stalled job and acknowledges an outbox event only once',async()=>{
  const database=process.env.DATABASE_URL;
  if(!database||new URL(database).pathname!=='/routesphere')throw new Error('Use the isolated RouteSphere database.');
  const db=new PrismaClient();
  const event=await db.outbox.create({data:{
    tenantId:'integration-'+randomUUID(),resourceId:'restart-check',type:'verification.restart',payload:{},
  }});
  const connection=redisConnection(process.env.ROUTESPHERE_REDIS_URL??'redis://127.0.0.1:6390');
  const name='routesphere-test-'+randomUUID();
  const queue=new Queue(name,{connection});
  let first:Worker|undefined;
  let second:Worker|undefined;
  try{
    // Restrict the test relay to its synthetic row, even if the live database has a backlog.
    const feed={outbox:{findMany:async()=>[{id:event.id}]}} as unknown as PrismaClient;
    await enqueuePending(feed,queue);
    await enqueuePending(feed,queue);
    expect(await queue.count()).toBe(1);
    first=new Worker(name,async()=>new Promise(()=>{}),{connection,lockDuration:600,stalledInterval:250});
    await expect.poll(async()=>await (await queue.getJob(event.id))?.getState(),{timeout:4500}).toBe('active');
    await first.close(true);
    expect((await db.outbox.findUniqueOrThrow({where:{id:event.id}})).dispatchedAt).toBeNull();
    second=new Worker(name,job=>acknowledgeEvent(db,job.data.id),{connection,lockDuration:600,stalledInterval:250});
    await expect.poll(async()=>(await db.outbox.findUniqueOrThrow({where:{id:event.id}})).dispatchedAt,{timeout:6500}).toBeInstanceOf(Date);
    expect(await acknowledgeEvent(db,event.id)).toEqual({count:0});
  }finally{
    await first?.close(true);
    await second?.close(true);
    await queue.obliterate({force:true});
    await queue.close();
    await db.outbox.delete({where:{id:event.id}});
    await db.$disconnect();
  }
},15000);
