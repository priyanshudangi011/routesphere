import { z } from 'zod';

export const roles = ['DISPATCHER','DRIVER','WAREHOUSE_OPERATOR','CUSTOMER','FLEET_ADMIN'] as const;
export const statuses = ['CREATED','READY_FOR_DISPATCH','ASSIGNED','PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','DELIVERED','FAILED_DELIVERY','CANCELLED'] as const;
export type ShipmentStatus = typeof statuses[number];
export const transitions: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  CREATED:['READY_FOR_DISPATCH','CANCELLED'], READY_FOR_DISPATCH:['ASSIGNED','CANCELLED'],
  ASSIGNED:['PICKED_UP','READY_FOR_DISPATCH','CANCELLED'], PICKED_UP:['IN_TRANSIT'],
  IN_TRANSIT:['OUT_FOR_DELIVERY','FAILED_DELIVERY'], OUT_FOR_DELIVERY:['DELIVERED','FAILED_DELIVERY'],
  DELIVERED:[], FAILED_DELIVERY:['READY_FOR_DISPATCH','CANCELLED'], CANCELLED:[],
};
export const shipmentInput = z.object({
  title:z.string().trim().min(2).max(120), pickup:z.string().trim().min(4).max(200),
  destination:z.string().trim().min(4).max(200), weightKg:z.number().positive().max(50000),
  volumeM3:z.number().positive().max(200), priority:z.enum(['STANDARD','HIGH','URGENT']),
  customerId:z.string().min(1), warehouseId:z.string().min(1), dueAt:z.iso.datetime(),
}).strict();
export const gpsInput = z.object({
  eventId:z.string().regex(/^[a-zA-Z0-9_-]{8,100}$/), latitude:z.number().min(-90).max(90),
  longitude:z.number().min(-180).max(180), eventTime:z.iso.datetime(),
}).strict();
export function isLaterPosition(a:{eventTime:Date; eventId:string}, b:{eventTime:Date; eventId:string}) {
  return a.eventTime > b.eventTime || (a.eventTime.getTime() === b.eventTime.getTime() && a.eventId > b.eventId);
}
