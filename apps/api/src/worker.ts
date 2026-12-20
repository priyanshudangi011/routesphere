import { PrismaClient } from '@prisma/client';
import { startOutbox } from './outbox-worker.js';

const url=process.env.ROUTESPHERE_REDIS_URL;
if(!url)throw new Error('Set ROUTESPHERE_REDIS_URL for the RouteSphere outbox worker.');
const db=new PrismaClient();
const stop=startOutbox(db,url);
let stopping=false;
async function shutdown(){
  if(stopping)return;
  stopping=true;
  try{await stop();}finally{await db.$disconnect();}
}
process.on('SIGINT',()=>void shutdown());
process.on('SIGTERM',()=>void shutdown());
