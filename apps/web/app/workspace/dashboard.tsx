'use client';

import Link from 'next/link';
import { Activity, ArrowDownToLine, ArrowRight, Box, CalendarClock, CircleAlert, ClipboardList, MapPin, PackageCheck, Route, Truck } from 'lucide-react';
import { roleLabels, type User } from '../lib/api';
import { overviewTitles, type Alert } from './shell';

type Queue='receiving'|'loading'|'outgoing'|'exceptions';
type Day={date:string;received:number;loaded:number;delivered:number;movements:number};
export type ActivityData={
  activity:Day[];attention:Alert[];warehouse:Record<Queue,number>|null;dispatchReady:number|null;
  hub:{name:string;location:string}|null;
};
export type MetricData={
  total:number;active:number;delivered:number;late:number;availableVehicles:number|null;activeDrivers:number|null;onTime:number|null;
  byStatus:Record<string,number>;recent:Alert[];
};
export const human=(value:string)=>value.toLowerCase().replaceAll('_',' ');
export function State({value}:{value:string}){return <span className={'badge '+value.toLowerCase()}>{human(value)}</span>;}
export const queues={
  receiving:{title:'Receiving',description:'Confirm freight has arrived before it can enter the loading queue.',icon:ArrowDownToLine},
  loading:{title:'Loading',description:'Confirm loading and release received shipments to dispatch.',icon:ClipboardList},
  outgoing:{title:'Outgoing shipments',description:'Monitor freight ready for dispatch or already assigned to a vehicle.',icon:Truck},
  exceptions:{title:'Exceptions',description:'Review overdue shipments and failed deliveries in your warehouse.',icon:CircleAlert},
};
type Stat={label:string;value:number|string;href:string;icon:typeof Box};
const number=(value:number|null)=>value??'—';
const contexts:Record<string,{summary:string;main:string;primary:string;secondary:string;next:string}> = {
  DISPATCHER:{summary:'Assign ready freight and keep the delivery network moving.',main:'Open dispatch board',primary:'dispatch',secondary:'Plan a route',next:'routes'},
  DRIVER:{summary:'Review your assigned stops and record delivery progress from the road.',main:'Open my shipments',primary:'shipments',secondary:'Find my vehicle',next:'tracking'},
  WAREHOUSE_OPERATOR:{summary:'Receive freight, coordinate loading and release prepared shipments to dispatch.',main:'Open receiving queue',primary:'receiving',secondary:'Open loading queue',next:'loading'},
  CUSTOMER:{summary:'Track your shipments, review delivery milestones and check arrival windows.',main:'Track my shipments',primary:'shipments',secondary:'Ask about a shipment',next:'assistant'},
  FLEET_ADMIN:{summary:'Monitor vehicle availability, mileage and service needs across the fleet.',main:'Manage fleet',primary:'fleet',secondary:'Open maintenance',next:'maintenance'},
};
function statistics(role:string,m:MetricData,a:ActivityData):Stat[]{
  if(role==='WAREHOUSE_OPERATOR')return [
    {label:'Inbound · awaiting receipt',value:a.warehouse?.receiving??0,href:'receiving',icon:ArrowDownToLine},
    {label:'Received · awaiting loading',value:a.warehouse?.loading??0,href:'loading',icon:ClipboardList},
    {label:'Outbound queue',value:a.warehouse?.outgoing??0,href:'outgoing',icon:Truck},
    {label:'Ready to dispatch',value:a.dispatchReady??0,href:'outgoing',icon:PackageCheck},
  ];
  if(role==='FLEET_ADMIN')return [
    {label:'Available vehicles',value:number(m.availableVehicles),href:'fleet',icon:Truck},
    {label:'Available drivers',value:number(m.activeDrivers),href:'drivers',icon:Route},
    {label:'Active shipments',value:m.active,href:'tracking',icon:Activity},
    {label:'On-time delivery',value:m.onTime===null?'—':m.onTime+'%',href:'usage',icon:CalendarClock},
  ];
  if(role==='DISPATCHER')return [
    {label:'Ready to dispatch',value:m.byStatus.READY_FOR_DISPATCH??0,href:'dispatch',icon:PackageCheck},
    {label:'Active shipments',value:m.active,href:'tracking',icon:Activity},
    {label:'Available vehicles',value:number(m.availableVehicles),href:'fleet',icon:Truck},
    {label:'Overdue',value:m.late,href:'#attention',icon:CircleAlert},
  ];
  return [
    {label:role==='DRIVER'?'Assigned shipments':'My shipments',value:m.total,href:'shipments',icon:Box},
    {label:role==='DRIVER'?'Stops in progress':'On the way',value:m.active,href:'shipments',icon:MapPin},
    {label:'Delivered',value:m.delivered,href:'shipments',icon:PackageCheck},
    {label:'Past due',value:m.late,href:'#attention',icon:CalendarClock},
  ];
}
function Chart({activity,warehouse}:{activity:Day[];warehouse:boolean}){
  const series=warehouse?['received','loaded'] as const:['movements','delivered'] as const;
  const maximum=Math.max(1,...activity.flatMap(item=>series.map(key=>item[key])));
  return <section className="panel ops-chart">
    <div className="ops-card-heading"><div><h2>{warehouse?'Dock activity':'Shipment activity'}</h2><p className="muted">Last 7 days · UTC</p></div><Activity size={20}/></div>
    <div className="chart-legend">{series.map((key,index)=><span key={key}><i className={index?'series-two':''}/>{human(key)}</span>)}</div>
    <div className="activity-chart" role="list" aria-label="Daily shipment activity">{activity.map(item=><div key={item.date} role="listitem" aria-label={item.date+', '+series.map(key=>item[key]+' '+key).join(', ')}>
      <div className="chart-day">{series.map((key,index)=><span key={key} className={index?'series-two':''} title={key+': '+item[key]} style={{height:item[key]===0?'0':Math.max(8,100*item[key]/maximum)+'%'}}/>)}</div>
      <small>{new Date(item.date+'T00:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'})}</small>
    </div>)}</div>
    {activity.every(item=>series.every(key=>item[key]===0))&&<p className="muted chart-empty">No recorded activity during this period.</p>}
  </section>;
}
export function Dashboard({user,metrics,activity}:{user:User;metrics:MetricData;activity:ActivityData}){
  const role=user.role,warehouse=role==='WAREHOUSE_OPERATOR',context=contexts[role];
  return <div className={'ops-dashboard ops-'+role.toLowerCase()}>
    <section className="ops-hero">
      <div><p className="eyebrow">{activity.hub?.name??roleLabels[role]+' workspace'}</p><h1>{overviewTitles[role]}</h1><p>{context.summary}</p><div className="ops-hero-actions"><Link className="primary" href={'/workspace/'+context.primary}>{context.main}<ArrowRight size={16}/></Link><Link className="secondary" href={'/workspace/'+context.next}>{context.secondary}</Link></div></div>
      <div className="hero-status"><Activity size={23}/><span>{warehouse?'Overdue or failed shipments':'Shipments needing attention'}</span><strong>{warehouse?activity.warehouse?.exceptions??0:metrics.late}</strong><Link href={warehouse?'/workspace/exceptions':'#attention'}>Review alerts <ArrowRight size={14}/></Link></div>
    </section>
    <div className="ops-kpis">{statistics(role,metrics,activity).map(({label,value,href,icon:Icon})=><Link key={label} className="panel ops-kpi" href={href.startsWith('#')?href:'/workspace/'+href}><span className="kpi-icon"><Icon size={18}/></span><span>{label}</span><strong>{value}</strong><ArrowRight className="kpi-arrow" size={15}/></Link>)}</div>
    <div className="ops-grid"><Chart activity={activity.activity} warehouse={warehouse}/>
      <section id="attention" className="panel ops-alerts"><div className="ops-card-heading"><div><h2>{warehouse?'Warehouse alerts':'Needs attention'}</h2><p className="muted">Overdue or failed deliveries</p></div><CircleAlert size={21}/></div>
        {activity.attention.length?<ul className="rows">{activity.attention.map(item=><li key={item.id}><Link href={'/workspace/shipments?shipment='+encodeURIComponent(item.id)}><strong>{item.title}</strong><small>{item.trackingNo}</small></Link><State value={item.status==='FAILED_DELIVERY'?item.status:'OVERDUE'}/></li>)}</ul>:<p className="ops-empty muted">No exceptions in your current scope.</p>}
        {warehouse&&<Link className="text-link" href="/workspace/exceptions">View exception queue <ArrowRight size={15}/></Link>}
      </section>
    </div>
    {warehouse&&<section className="panel"><div className="ops-card-heading"><div><h2>Warehouse queues</h2><p className="muted">{activity.hub?.location??'Assigned warehouse'}</p></div></div><div className="queue-link-grid">
      {Object.entries(queues).map(([key,{title,description,icon:Icon}])=><Link key={key} href={'/workspace/'+key}><Icon size={20}/><div><strong>{title}</strong><small>{description}</small></div><ArrowRight size={15}/></Link>)}
    </div></section>}
    <div className="ops-grid">
      <section className="panel"><div className="ops-card-heading"><h2>Recent shipments</h2><Link className="text-link" href="/workspace/shipments">View shipments <ArrowRight size={15}/></Link></div>
        {metrics.recent.length?<ul className="rows">{metrics.recent.map(item=><li key={item.id}><Link href={'/workspace/shipments?shipment='+encodeURIComponent(item.id)}><strong>{item.title}</strong><small>{item.trackingNo}</small></Link><State value={item.status}/></li>)}</ul>:<p className="ops-empty muted">No shipments are visible to this account.</p>}
      </section>
      <section className="panel"><div className="ops-card-heading"><h2>Shipment status</h2></div>
        {Object.entries(metrics.byStatus).map(([state,count])=><div className="bar-row" key={state}><span>{human(state)}</span><progress max={Math.max(metrics.total,1)} value={count} aria-label={human(state)}/><strong>{count}</strong></div>)}
        {!metrics.total&&<p className="ops-empty muted">No shipment activity yet.</p>}
      </section>
    </div>
  </div>;
}
