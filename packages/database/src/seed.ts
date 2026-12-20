import bcrypt from 'bcryptjs';
import { PrismaClient, type Role, type ShipmentStatus } from '@prisma/client';

const target = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid/');
if (target.pathname !== '/routesphere' || !['127.0.0.1','localhost','postgres'].includes(target.hostname)) {
  throw Error('Refusing to seed outside the dedicated RouteSphere database.');
}
const db = new PrismaClient();
const password = process.env.ROUTESPHERE_SEED_PASSWORD;
if (!password || password.length < 24) throw Error('Set the independent RouteSphere seed password.');
const passwordHash = await bcrypt.hash(password,10);
const roleNames: Record<Role,string> = { DISPATCHER:'Mira Rao',DRIVER:'Arun Joshi',WAREHOUSE_OPERATOR:'Sana Patel',CUSTOMER:'Riya Sharma',FLEET_ADMIN:'Dev Mehta' };
const catalog = ['Pharmacy supplies','North hub replenishment','Service parts','Retail restock','Printed packaging',
  'Warehouse transfers','Cold-chain sample','Spare assemblies','Packing materials','Store opening kit'];
const districts = ['Indiranagar','Koramangala','Jayanagar','Whitefield','Electronic City'];
const now = Date.now();
try {
  for (let org=0;org<2;org++) {
    const slug = org ? 'harbor-freight-synthetic' : 'routesphere-evaluator';
    const organization=await db.organization.upsert({where:{slug},update:{},
      create:{slug,name:org?'Harbor Freight Sandbox':'Meridian Logistics Sandbox',synthetic:true}});
    const tenantId=organization.id;
    const hubs=[];
    for(const name of ['Central distribution hub','East cross-dock']) {
      hubs.push(await db.warehouse.upsert({where:{tenantId_name:{tenantId,name}},update:{},create:{tenantId,name,location:'Bengaluru synthetic site'}}));
    }
    const accounts={} as Record<Role,string>;
    for(const role of Object.keys(roleNames) as Role[]) {
      const email=role.toLowerCase()+(org?'@second.routesphere.local':'@demo.routesphere.local');
      const actor=await db.user.upsert({where:{email},update:{},create:{tenantId,email,passwordHash,name:roleNames[role],role,
        ...(role==='WAREHOUSE_OPERATOR'?{warehouseId:hubs[0].id}:{})}});
      if(actor.tenantId!==tenantId)throw Error('Seed identity conflicts with the requested synthetic tenant.');
      accounts[role]=actor.id;
    }
    const shoppers=[];
    for(let i=0;i<5;i++) {
      const id=slug+'-customer-'+i;
      shoppers.push(await db.customer.upsert({where:{id},update:{},create:{id,tenantId,name:['Orion Retail','Cedar Pharmacy','Juniper Hardware','Pine Supply','Aspen Markets'][i],
        ...(i===0?{userId:accounts.CUSTOMER}:{})}}));
    }
    const drivers=[];
    for(let i=0;i<16;i++){
      const id=slug+'-driver-'+i;
      drivers.push(await db.driver.upsert({where:{id},update:{},create:{id,tenantId,
        name:i===0?roleNames.DRIVER:['Asha','Vikram','Isha','Kabir','Leena','Nikhil','Zoya','Rohan'][i%8]+' '+['Rao','Shah'][Math.floor(i/8)],
        ...(i===0?{userId:accounts.DRIVER}:{}),available:i!==15}}));
    }
    const vehicles=[];
    for(let i=0;i<13;i++){
      const plate='KA-'+(org?'52':'03')+'-RS-'+String(1000+i);
      const item=await db.vehicle.upsert({where:{tenantId_plate:{tenantId,plate}},update:{},
        create:{tenantId,plate,type:i%3===0?'Box truck':'Cargo van',capacityKg:i%3===0?4000:1450,capacityM3:i%3===0?28:10,
          odometerKm:1700+141*i,available:i!==12,serviceDueAt:new Date(now+(i===12?-2:18)*86400_000)}});
      vehicles.push(item);
      for(let point=0;point<5;point++){
        const eventId='synthetic-'+point;
        const gps={tenantId,vehicleId:item.id,eventId,latitude:12.912+i*0.0101+point*0.0006,longitude:77.542+i*0.008+point*0.0005,
          eventTime:new Date(now-(5-point)*60_000-(i===12?7200_000:0))};
        const history=await db.gpsEvent.upsert({where:{tenantId_vehicleId_eventId:{tenantId,vehicleId:item.id,eventId}},update:{},create:gps});
        if(point===4)await db.position.upsert({where:{vehicleId:item.id},update:{},create:{tenantId,vehicleId:item.id,eventId,latitude:history.latitude,longitude:history.longitude,eventTime:history.eventTime}});
      }
    }
    for(let i=0;i<50;i++){
      const trackingNo=`RS-${org?'H':'M'}${7000+i}`;
      const status:ShipmentStatus=i<6?'ASSIGNED':i<10?'IN_TRANSIT':i<22?'DELIVERED':i<41?'READY_FOR_DISPATCH':'CREATED';
      const dueAt=new Date(now+(i%4===0?-1:1)*3600_000*(1+i%8));
      const createdAt=new Date(now-(i%7)*86400_000-i*300_000);
      await db.$transaction(async tx=>{
        const existing=await tx.shipment.findUnique({where:{trackingNo}});
        if(existing)return;
        const item=await tx.shipment.create({data:{tenantId,trackingNo,title:catalog[i%catalog.length],pickup:hubs[i%2].name,
          destination:districts[i%5]+' delivery zone',weightKg:35+11*i,volumeM3:1+(i%6)*0.4,priority:i%7===0?'URGENT':i%4===0?'HIGH':'STANDARD',status,
          customerId:shoppers[i%5].id,warehouseId:hubs[i%2].id,dueAt,createdAt,deliveredAt:status==='DELIVERED'?new Date(dueAt.getTime()+(i%4===0?900_000:-900_000)):null}});
        await tx.statusEvent.create({data:{tenantId,shipmentId:item.id,actorId:accounts.DISPATCHER,state:'CREATED',createdAt}});
        if(status!=='CREATED')await tx.statusEvent.create({data:{tenantId,shipmentId:item.id,actorId:accounts.DISPATCHER,state:status,note:'Synthetic sample status',createdAt:new Date(createdAt.getTime()+60_000)}});
        if(i<10)await tx.assignment.create({data:{tenantId,shipmentId:item.id,activeDriverId:drivers[i].id,driverId:drivers[i].id,activeVehicleId:vehicles[i].id,vehicleId:vehicles[i].id}});
      });
    }
  }
  const [organizations,vehicles,drivers,shipments,gps]=await Promise.all([db.organization.count(),db.vehicle.count(),db.driver.count(),db.shipment.count(),db.gpsEvent.count()]);
  console.log(JSON.stringify({organizations,vehicles,drivers,shipments,gps}));
} finally { await db.$disconnect(); }
