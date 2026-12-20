import { Prisma, type PrismaClient } from '@prisma/client';
import { gpsInput, isLaterPosition } from '@routesphere/shared';
import { HttpError } from './auth.js';

export async function ingestGps(db:PrismaClient, tenantId:string, vehicleId:string, raw:unknown) {
  const input=gpsInput.parse(raw);
  const eventTime=new Date(input.eventTime);
  if(eventTime.getTime()>Date.now()+120_000 || eventTime.getTime()<Date.now()-30*86400_000) {
    throw new HttpError(422,'GPS_TIME_OUT_OF_RANGE','GPS timestamps must be within the replay window.');
  }
  return db.$transaction(async tx=>{
    const locked=await tx.$queryRaw<{id:string}[]>`SELECT id FROM "Vehicle" WHERE id=${vehicleId} AND "tenantId"=${tenantId} FOR UPDATE`;
    if(!locked.length)throw new HttpError(404,'VEHICLE_NOT_FOUND','Vehicle not found.');
    const scope={tenantId,vehicleId};
    const duplicate=await tx.gpsEvent.findUnique({where:{tenantId_vehicleId_eventId:{...scope,eventId:input.eventId}}});
    if(duplicate){
      if(duplicate.latitude!==input.latitude || duplicate.longitude!==input.longitude || duplicate.eventTime.getTime()!==eventTime.getTime()) {
        throw new HttpError(409,'GPS_EVENT_CONFLICT','An event ID must retain the original coordinates and time.');
      }
      return {duplicate:true,projected:false};
    }
    await tx.gpsEvent.create({data:{...scope,...input,eventTime}});
    const candidate={...scope,eventId:input.eventId,latitude:input.latitude,longitude:input.longitude,eventTime};
    const previous=await tx.position.findUnique({where:{vehicleId}});
    if(previous && !isLaterPosition(candidate,previous))return {duplicate:false,projected:false};
    if(previous && eventTime.getTime() > previous.eventTime.getTime()) {
      const elapsedHours=(eventTime.getTime()-previous.eventTime.getTime())/3_600_000;
      const latDistance=111.2*(candidate.latitude-previous.latitude);
      const deltaLon=((candidate.longitude-previous.longitude+540)%360)-180;
      const lonDistance=111.2*Math.cos((candidate.latitude+previous.latitude)*Math.PI/360)*deltaLon;
      if(Math.hypot(latDistance,lonDistance) > 1 + elapsedHours*180){
        return {duplicate:false,projected:false,suspicious:true};
      }
    }
    await tx.position.upsert({where:{vehicleId},update:candidate,create:candidate});
    await tx.outbox.create({data:{tenantId,type:'gps.position.updated',resourceId:vehicleId,payload:candidate as unknown as Prisma.InputJsonValue}});
    return {duplicate:false,projected:true};
  });
}
