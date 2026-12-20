import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import bcrypt from 'bcryptjs';

if (!process.env.DATABASE_URL || !process.env.ROUTESPHERE_JWT_SECRET ||
    new URL(process.env.DATABASE_URL).pathname !== '/routesphere') {
  throw new Error('Load the dedicated RouteSphere test environment first.');
}
const {app,db}=await import('../apps/api/src/app.js');
const http=supertest(app);
const origin=process.env.ROUTESPHERE_WEB_ORIGIN??'http://localhost:3310';
const auth=async(role:string)=>{
  const result=await http.post('/api/v1/auth/demo').send({role}).expect(200);
  return {bearer:'Bearer '+result.body.token,cookie:String(result.headers['set-cookie'][0]).split(';')[0],tenantId:result.body.user.tenantId};
};
let dispatcher:Awaited<ReturnType<typeof auth>>;
let customer:Awaited<ReturnType<typeof auth>>;
beforeAll(async()=>{
  dispatcher=await auth('DISPATCHER');customer=await auth('CUSTOMER');
});
afterAll(async()=>{await db.$disconnect();});

describe('RouteSphere HTTP API with PostgreSQL',()=>{
  it('reports database readiness',async()=>{
    await http.get('/healthz').expect(200);
    await http.get('/readyz').expect(200,{status:'ready'});
  });
  it('applies five real role identities and scoped dashboard counts',async()=>{
    for(const role of ['DISPATCHER','DRIVER','WAREHOUSE_OPERATOR','CUSTOMER','FLEET_ADMIN']){
      const session=await auth(role);
      const me=await http.get('/api/v1/auth/me').set('Authorization',session.bearer).expect(200);
      const view=await http.get('/api/v1/dashboard').set('Authorization',session.bearer).expect(200);
      expect(me.body.user.role).toBe(role);
      expect(view.body.total).toBeGreaterThan(0);
      if(role==='DRIVER'||role==='CUSTOMER')expect(view.body.total).toBeLessThan(50);
    }
  });
  it('denies foreign shipments, unowned shipments and customer fleet access',async()=>{
    const foreign=await db.shipment.findFirstOrThrow({where:{tenantId:{not:dispatcher.tenantId}}});
    const unowned=await db.shipment.findFirstOrThrow({where:{tenantId:dispatcher.tenantId,customer:{userId:null}}});
    await http.get('/api/v1/shipments/'+foreign.id).set('Authorization',dispatcher.bearer).expect(404);
    await http.get('/api/v1/shipments/'+unowned.id).set('Authorization',customer.bearer).expect(404);
    await http.get('/api/v1/fleet').set('Authorization',customer.bearer).expect(403);
    const answer=await http.post('/api/v1/assistant').set('Authorization',customer.bearer).send({trackingNo:foreign.trackingNo}).expect(200);
    expect(answer.body.citations).toEqual([]);
    expect(answer.body.provider).toBe('deterministic-mock');
  });
  it('revokes access after a rotated refresh token is replayed',async()=>{
    const session=await auth('CUSTOMER');
    await http.post('/api/v1/auth/refresh').set('Cookie',session.cookie).set('Origin','https://example.invalid').expect(403);
    const rotated=await http.post('/api/v1/auth/refresh').set('Cookie',session.cookie).set('Origin',origin).expect(200);
    await http.post('/api/v1/auth/refresh').set('Cookie',session.cookie).set('Origin',origin).expect(401);
    await http.get('/api/v1/auth/me').set('Authorization','Bearer '+rotated.body.token).expect(401);
  });
  it('isolates warehouse queues and applies an approved loading action once',async()=>{
    const warehouse=await auth('WAREHOUSE_OPERATOR');
    const {body:{user}}=await http.get('/api/v1/auth/me').set('Authorization',warehouse.bearer).expect(200);
    const owned=await db.customer.findFirstOrThrow({where:{tenantId:user.tenantId}});
    const trackingNo='RS-'+randomUUID().slice(0,8).toUpperCase();
    const item=await db.shipment.create({data:{
      tenantId:user.tenantId,trackingNo,title:'Warehouse integration test',pickup:'Verification dock',destination:'Verification stop',
      weightKg:10,volumeM3:1,priority:'STANDARD',customerId:owned.id,warehouseId:user.warehouseId,dueAt:new Date(Date.now()+60_000),
    }});
    let turnId:string|undefined;
    try{
      const foreign=await db.shipment.findFirstOrThrow({where:{tenantId:{not:user.tenantId}}});
      await http.get('/api/v1/warehouse/queues/receiving').set('Authorization',customer.bearer).expect(403);
      await http.post('/api/v1/warehouse/shipments/'+foreign.id+'/receive').set('Authorization',warehouse.bearer).send({}).expect(404);
      await http.post('/api/v1/warehouse/shipments/'+item.id+'/load').set('Authorization',warehouse.bearer).send({}).expect(409);
      await http.post('/api/v1/shipments/'+item.id+'/status').set('Authorization',warehouse.bearer).send({status:'READY_FOR_DISPATCH'}).expect(403);
      await http.post('/api/v1/warehouse/shipments/'+item.id+'/receive').set('Authorization',warehouse.bearer).send({}).expect(204);
      await http.post('/api/v1/warehouse/shipments/'+item.id+'/receive').set('Authorization',warehouse.bearer).send({}).expect(204);
      const loading=await http.get('/api/v1/warehouse/queues/loading').set('Authorization',warehouse.bearer).expect(200);
      expect(loading.body.data.some((row:{id:string})=>row.id===item.id)).toBe(true);
      await http.post('/api/v1/assistant/messages').set('Authorization',warehouse.bearer).send({question:'Load '+trackingNo}).expect(201);
      const history=await http.get('/api/v1/assistant/history').set('Authorization',warehouse.bearer).expect(200);
      const turn=history.body.data.find((row:{question:string})=>row.question==='Load '+trackingNo);
      turnId=turn.id;
      expect(turn.action).toBe('PENDING');
      expect(turn.citations[0].id).toBe(item.id);
      expect((await db.shipment.findUniqueOrThrow({where:{id:item.id}})).status).toBe('CREATED');
      const decisions=await Promise.all([1,2].map(()=>http.post('/api/v1/assistant/actions/'+turn.id)
        .set('Authorization',warehouse.bearer).send({decision:'approve'})));
      expect(decisions.map(result=>result.status).sort()).toEqual([204,409]);
      expect((await db.shipment.findUniqueOrThrow({where:{id:item.id}})).status).toBe('READY_FOR_DISPATCH');
      expect(await db.outbox.count({where:{tenantId:user.tenantId,resourceId:item.id}})).toBe(2);
    } finally {
      if(turnId)await db.assistantTurn.deleteMany({where:{id:turnId,tenantId:user.tenantId,userId:user.id}});
      await db.outbox.deleteMany({where:{tenantId:user.tenantId,resourceId:item.id}});
      await db.statusEvent.deleteMany({where:{tenantId:user.tenantId,shipmentId:item.id}});
      await db.shipment.delete({where:{id:item.id}});
    }
  });
  it('prevents double assignment and records the delivery lifecycle and proof',async()=>{
    const tenantId=dispatcher.tenantId;
    const suffix=randomUUID();
    const password=randomUUID();
    const person=await db.user.create({data:{tenantId,role:'DRIVER',name:'Verification driver',email:suffix+'@tests.routesphere.local',passwordHash:await bcrypt.hash(password,10)}});
    const driver=await db.driver.create({data:{tenantId,userId:person.id,name:person.name}});
    const vehicle=await db.vehicle.create({data:{tenantId,plate:suffix.slice(-16),type:'Test van',capacityKg:500,capacityM3:8}});
    const ids:string[]=[];
    try{
      const {body:directory}=await http.get('/api/v1/directory').set('Authorization',dispatcher.bearer).expect(200);
      const owned=await db.customer.findFirstOrThrow({where:{tenantId,userId:{not:null}}});
      for(const title of ['Verification shipment A','Verification shipment B']){
        const created=await http.post('/api/v1/shipments').set('Authorization',dispatcher.bearer).send({
          title,pickup:'Test loading dock',destination:'Synthetic delivery stop',weightKg:100,volumeM3:1,priority:'STANDARD',
          customerId:owned.id,warehouseId:directory.warehouses[0].id,dueAt:new Date(Date.now()+3_600_000).toISOString(),
        }).expect(201);
        const id=created.body.data.id as string;
        ids.push(id);
        await http.post('/api/v1/shipments/'+id+'/status').set('Authorization',dispatcher.bearer).send({status:'READY_FOR_DISPATCH'}).expect(200);
      }
      const results=await Promise.all(ids.map(id=>http.post('/api/v1/shipments/'+id+'/assignment')
        .set('Authorization',dispatcher.bearer).send({driverId:driver.id,vehicleId:vehicle.id})));
      expect(results.map(result=>result.status).sort()).toEqual([200,409]);
      const item=results.find(result=>result.status===200)?.body.data.shipmentId as string;
      const login=await http.post('/api/v1/auth/login').send({email:person.email,password}).expect(200);
      const bearer='Bearer '+login.body.token;
      const proof={recipient:'Synthetic recipient',filename:'delivery-proof.txt',text:'Synthetic proof received.'};
      await http.post('/api/v1/shipments/'+item+'/proof').set('Authorization',bearer).send(proof).expect(409);
      for(const status of ['PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY']){
        await http.post('/api/v1/shipments/'+item+'/status').set('Authorization',bearer).send({status}).expect(200);
      }
      const proofs=await Promise.all([0,1].map(()=>http.post('/api/v1/shipments/'+item+'/proof').set('Authorization',bearer).send(proof)));
      expect(proofs.map(result=>result.status).sort()).toEqual([201,409]);
      await http.get('/api/v1/shipments/'+item+'/proof').set('Authorization',customer.bearer).expect(200,proof.text);
      const details=await http.get('/api/v1/shipments/'+item).set('Authorization',customer.bearer).expect(200);
      expect(details.body.data.history.map((entry:{state:string})=>entry.state)).toEqual([
        'CREATED','READY_FOR_DISPATCH','ASSIGNED','PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','DELIVERED',
      ]);
      expect(await db.assignment.count({where:{tenantId,activeDriverId:driver.id}})).toBe(0);
    }finally{
      const scope={tenantId,shipmentId:{in:ids}};
      await db.deliveryProof.deleteMany({where:scope});
      await db.statusEvent.deleteMany({where:scope});
      await db.assignment.deleteMany({where:scope});
      await db.outbox.deleteMany({where:{tenantId,resourceId:{in:ids}}});
      await db.shipment.deleteMany({where:{tenantId,id:{in:ids}}});
      await db.vehicle.delete({where:{id:vehicle.id}});
      await db.driver.delete({where:{id:driver.id}});
      await db.session.deleteMany({where:{userId:person.id}});
      await db.user.delete({where:{id:person.id}});
    }
  });
  it('serializes duplicate GPS events and keeps newer position after late input',async()=>{
    const id='test-gps-'+randomUUID();
    await db.vehicle.create({data:{id,tenantId:dispatcher.tenantId,plate:id.slice(-16),type:'Test van',capacityKg:500,capacityM3:4}});
    try{
      const route='/api/v1/fleet/'+id+'/gps';
      const time=Date.now()-60_000;
      const send=(eventId:string,ms:number,latitude=22.72)=>http.post(route).set('Authorization',dispatcher.bearer)
        .send({eventId,eventTime:new Date(ms).toISOString(),latitude,longitude:75.86});
      const batch=await Promise.all([send('repeat-event',time),send('repeat-event',time)]);
      expect(batch.map(x=>x.body.duplicate).sort()).toEqual([false,true]);
      await send('z-same-time',time).expect(200,{duplicate:false,projected:true});
      await send('a-same-time',time).expect(200,{duplicate:false,projected:false});
      await send('late-event',time-60_000).expect(200,{duplicate:false,projected:false});
      await send('repeat-event',time+1).expect(409);
      await send('impossible',time+1000,10).expect(200,{duplicate:false,projected:false,suspicious:true});
      await send('future-event',time+300_000).expect(422);
      expect((await db.position.findUniqueOrThrow({where:{vehicleId:id}})).eventId).toBe('z-same-time');
      expect(await db.gpsEvent.count({where:{vehicleId:id}})).toBe(5);
      expect(await db.outbox.count({where:{resourceId:id,type:'gps.position.updated'}})).toBe(2);
    }finally{
      await db.outbox.deleteMany({where:{resourceId:id,tenantId:dispatcher.tenantId}});
      await db.position.deleteMany({where:{vehicleId:id,tenantId:dispatcher.tenantId}});
      await db.gpsEvent.deleteMany({where:{vehicleId:id,tenantId:dispatcher.tenantId}});
      await db.vehicle.deleteMany({where:{id,tenantId:dispatcher.tenantId}});
    }
  });
});
