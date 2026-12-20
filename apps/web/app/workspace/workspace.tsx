'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, MapPin, Route, Sparkles } from 'lucide-react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, roleLabels, write, type User } from '../lib/api';
import { statuses, transitions, type ShipmentStatus } from '@routesphere/shared';
import { Dashboard, queues, type ActivityData } from './dashboard';
import { navigation, Shell } from './shell';
import './workspace.css';
const TrackingMap=dynamic(()=>import('./tracking-map'),{ssr:false,loading:()=> <p role="status" className="muted">Loading map…</p>});

type Item={id:string;name:string};
type Shipment={id:string;trackingNo:string;title:string;status:ShipmentStatus;pickup:string;destination:string;dueAt:string;updatedAt:string;weightKg:string;volumeM3:string;customer:{name:string};warehouse:{name:string};assignment?:{driver:{name:string};vehicle:{plate:string}};history?:{id:string;state:ShipmentStatus;createdAt:string}[];proof?:{filename:string}};
type Fleet={id:string;plate:string;type:string;capacityKg:string;capacityM3:string;odometerKm:number;available:boolean;active:unknown;serviceDueAt?:string;position?:{latitude:number;longitude:number;eventTime:string};maintenance:{id:string;description:string}[]};
type Driver=Item&{available:boolean;active:unknown};
type Metrics={total:number;active:number;delivered:number;late:number;availableVehicles:number|null;activeDrivers:number|null;onTime:number|null;byStatus:Record<string,number>;recent:Shipment[]};
const operators=['DISPATCHER','FLEET_ADMIN'];
const human=(value:string)=>value.toLowerCase().replaceAll('_',' ');
const date=(value:string)=>new Date(value).toLocaleString();
const shipmentHref=(id:string)=>'/workspace/shipments?shipment='+encodeURIComponent(id);
const field=(values:FormData,key:string)=>String(values.get(key)??'');
const errorText=(error:unknown)=>error instanceof Error?error.message:'The request failed.';
function useData<T>(path:string,refetchInterval:number|false=false){
  return useQuery({queryKey:[path],queryFn:()=>request<T>(path),retry:false,refetchInterval});
}
function Load({pending,error,children}:{pending:boolean;error:unknown;children:ReactNode}){
  if(pending)return <p role="status" className="panel muted">Loading workspace data…</p>;
  if(error)return <p className="error" role="alert">{errorText(error)}</p>;
  return children;
}
function Badge({state}:{state:string}){return <span className={'badge '+state.toLowerCase()}>{human(state)}</span>;}
function ActionForm({onSubmit,children,label}:{onSubmit:(data:FormData)=>Promise<unknown>;children?:ReactNode;label:string}){
  const cache=useQueryClient();
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');setSaved(false);
    try{await onSubmit(new FormData(event.currentTarget));await cache.invalidateQueries();setSaved(true);}
    catch(failure){setError(errorText(failure));}
    finally{setBusy(false);}
  }
  return <form className="form" onSubmit={submit}>{children}
    <button className="primary" disabled={busy}>{busy?'Working…':label}</button>
    {error&&<p role="alert" className="error">{error}</p>}{saved&&<p role="status" className="success">Action completed.</p>}
  </form>;
}
function Overview({user,analytics=false}:{user:User;analytics?:boolean}){
  const metrics=useData<Metrics>('/dashboard');
  const info=metrics.data;
  return <Load pending={metrics.isPending} error={metrics.error}>{info&&<>
    <div className="metric-grid">{[
      ['Shipments',info.total],['In progress',info.active],['Delivered',info.delivered],['Overdue',info.late],
      ...(analytics?[['On-time delivery',info.onTime===null?'—':info.onTime+'%'],['Available vehicles',info.availableVehicles??'—'],['Available drivers',info.activeDrivers??'—']]:[]),
    ].map(([label,value])=><article className="panel metric" key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
    <div className="content-grid"><section className="panel"><div className="section-head"><h2>Recent shipments</h2><Link href="/workspace/shipments">View all <ArrowRight size={14}/></Link></div>
      {info.recent.length===0?<p className="muted">No shipments are visible to this account.</p>:<ul className="rows">{info.recent.map(shipment=><li key={shipment.id}><Link href={shipmentHref(shipment.id)}><strong>{shipment.title}</strong><small>{shipment.trackingNo}</small></Link><Badge state={shipment.status}/></li>)}</ul>}</section>
      <section className="panel"><h2>Shipment status</h2>{Object.entries(info.byStatus).map(([state,count])=><div className="bar-row" key={state}><span>{human(state)}</span><progress max={Math.max(info.total,1)} value={count} aria-label={human(state)}/><strong>{count}</strong></div>)}{!info.total&&<p className="muted">No shipment activity yet.</p>}</section></div>
    <Link className="primary" href={operators.includes(user.role)?'/workspace/dispatch':'/workspace/shipments'}>{operators.includes(user.role)?'Open dispatch':'Open shipments'} <ArrowRight size={16}/></Link>
  </>}</Load>;
}
function CreateShipment(){
  const directory=useData<{customers:Item[];warehouses:Item[]}>('/directory');
  return <details className="panel"><summary>New shipment</summary><Load pending={directory.isPending} error={directory.error}>
    {directory.data&&<ActionForm label="Create shipment" onSubmit={form=>write('/shipments',{title:field(form,'title'),pickup:field(form,'pickup'),destination:field(form,'destination'),customerId:field(form,'customer'),warehouseId:field(form,'warehouse'),weightKg:Number(form.get('weight')),volumeM3:Number(form.get('volume')),priority:field(form,'priority'),dueAt:new Date(field(form,'due')).toISOString()})}>
      <div className="field-grid"><label>Shipment name<input name="title" required maxLength={120}/></label><label>Pickup address<input name="pickup" required minLength={4}/></label><label>Destination<input name="destination" required minLength={4}/></label>
      <label>Customer<select name="customer" required>{directory.data.customers.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label>Warehouse<select name="warehouse" required>{directory.data.warehouses.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label>Weight (kg)<input name="weight" type="number" min="0.01" step="0.01" required/></label><label>Volume (m³)<input name="volume" type="number" min="0.01" step="0.01" required/></label>
      <label>Priority<select name="priority"><option>STANDARD</option><option>HIGH</option><option>URGENT</option></select></label><label>Delivery window ends<input name="due" type="datetime-local" required/></label></div>
    </ActionForm>}
  </Load></details>;
}
function Assign({item}:{item:Shipment}){
  const drivers=useData<{data:Driver[]}>('/drivers'),fleet=useData<{data:Fleet[]}>('/fleet');
  const eligibleDrivers=drivers.data?.data.filter(x=>x.available&&!x.active)??[];
  const eligibleFleet=fleet.data?.data.filter(x=>x.available&&!x.active&&(!x.serviceDueAt||new Date(x.serviceDueAt)>new Date())&&Number(x.capacityKg)>=Number(item.weightKg)&&Number(x.capacityM3)>=Number(item.volumeM3))??[];
  return <Load pending={drivers.isPending||fleet.isPending} error={drivers.error??fleet.error}>
    {!eligibleDrivers.length||!eligibleFleet.length?<p className="muted">No available driver or vehicle with enough capacity.</p>:<ActionForm label="Assign shipment" onSubmit={form=>write('/shipments/'+item.id+'/assignment',{driverId:field(form,'driver'),vehicleId:field(form,'vehicle')})}>
      <label>Driver<select name="driver">{eligibleDrivers.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label>Vehicle<select name="vehicle">{eligibleFleet.map(row=><option key={row.id} value={row.id}>{row.plate} · {row.type}</option>)}</select></label>
    </ActionForm>}
  </Load>;
}
function ShipmentDetail({id,role}:{id:string;role:string}){
  const result=useData<{data:Shipment}>('/shipments/'+encodeURIComponent(id));
  const item=result.data?.data;
  const allowed=item?transitions[item.status].filter(state=>{
    if(state==='ASSIGNED'||state==='DELIVERED')return false;
    if(role==='DRIVER')return ['PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','FAILED_DELIVERY'].includes(state);
    if(role==='WAREHOUSE_OPERATOR')return false;
    return operators.includes(role);
  }):[];
  return <Load pending={result.isPending} error={result.error}>{item&&<section className="panel">
    <div className="section-head"><div><p className="eyebrow">{item.trackingNo}</p><h2>{item.title}</h2></div><Badge state={item.status}/></div>
    <dl className="field-grid"><div><dt>Pickup</dt><dd>{item.pickup}</dd></div><div><dt>Destination</dt><dd>{item.destination}</dd></div>
    <div><dt>Delivery window ends</dt><dd>{date(item.dueAt)}</dd></div><div><dt>Warehouse</dt><dd>{item.warehouse.name}</dd></div>
    {item.assignment&&<div><dt>Assignment</dt><dd>{item.assignment.driver.name} · {item.assignment.vehicle.plate}</dd></div>}</dl>
    <h3>Shipment timeline</h3>{item.history?.length?<ol className="rows">{item.history.map(row=><li key={row.id}><Badge state={row.state}/><small>{date(row.createdAt)}</small></li>)}</ol>:<p className="muted">No status events yet.</p>}
    {allowed.length>0&&<ActionForm key={item.status} label="Update status" onSubmit={form=>write('/shipments/'+item.id+'/status',{status:field(form,'status')})}><label>Next status<select name="status">{allowed.map(state=><option value={state} key={state}>{human(state)}</option>)}</select></label></ActionForm>}
    {item.status==='READY_FOR_DISPATCH'&&operators.includes(role)&&<Assign item={item}/>}
    {item.status==='OUT_FOR_DELIVERY'&&role==='DRIVER'&&<ActionForm label="Confirm delivery" onSubmit={form=>write('/shipments/'+item.id+'/proof',{recipient:field(form,'recipient'),filename:'delivery-proof.txt',text:field(form,'proof')})}><label>Recipient<input name="recipient" required minLength={2}/></label><label>Proof of delivery<textarea name="proof" required maxLength={20000}/></label></ActionForm>}
    {item.proof&&<p className="success">Proof of delivery recorded · {item.proof.filename}</p>}
  </section>}</Load>;
}
function Shipments({user,dispatch=false,initialQuery='',selected}:{user:User;dispatch?:boolean;initialQuery?:string;selected:string|null}){
  const [query,setQuery]=useState(initialQuery),[status,setStatus]=useState(dispatch?'READY_FOR_DISPATCH':''),[page,setPage]=useState(1);
  const params=new URLSearchParams({q:query,page:String(page)});
  if(status)params.set('status',status);
  const list=useData<{data:Shipment[];total:number;pageSize:number}>('/shipments?'+params);
  return <>
    {selected&&<ShipmentDetail id={selected} role={user.role}/>}
    {!dispatch&&operators.includes(user.role)&&<CreateShipment/>}
    <section className="panel"><div className="toolbar"><label>Search shipments<input type="search" value={query} onChange={event=>{setPage(1);setQuery(event.target.value);}} placeholder="Tracking number or name"/></label>
      <label>Shipment status<select value={status} onChange={event=>{setPage(1);setStatus(event.target.value);}}><option value="">All statuses</option>{statuses.map(state=><option key={state} value={state}>{human(state)}</option>)}</select></label></div>
      <Load pending={list.isPending} error={list.error}>{list.data&&(list.data.total===0?<p className="muted">No shipments match these filters.</p>:<>
        <div className="table-wrap"><table className="shipment-table"><thead><tr><th>Shipment</th><th>Destination</th><th>Status</th><th>Delivery window ends</th></tr></thead><tbody>{list.data.data.map(item=><tr key={item.id}><td><Link href={'/workspace/'+(dispatch?'dispatch':'shipments')+'?shipment='+item.id}><strong>{item.title}</strong><small>{item.trackingNo}</small></Link></td><td data-label="Destination">{item.destination}</td><td data-label="Status"><Badge state={item.status}/></td><td data-label="Delivery window">{date(item.dueAt)}</td></tr>)}</tbody></table></div>
        <div className="toolbar pagination"><button className="secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {Math.ceil(list.data.total/list.data.pageSize)}</span><button className="secondary" disabled={page*list.data.pageSize>=list.data.total} onClick={()=>setPage(page+1)}>Next</button></div>
      </>)}</Load>
    </section>
  </>;
}
function FleetView({admin,tracking,maintenance=false}:{admin:boolean;tracking:boolean;maintenance?:boolean}){
  const fleet=useData<{data:Fleet[]}>('/fleet',tracking?15_000:false);
  const freshness=useQuery({
    queryKey:['/fleet/freshness'],queryFn:()=>request<{current:number;stale:number;noPosition:number}>('/fleet/freshness'),
    enabled:tracking,retry:false,refetchInterval:15_000,
  });
  const [id,setId]=useState('');
  const [filter,setFilter]=useState('');
  const rows=(fleet.data?.data??[]).filter(row=>row.plate.toLowerCase().includes(filter.toLowerCase())||row.type.toLowerCase().includes(filter.toLowerCase()));
  const item=rows.find(x=>x.id===id)??rows[0];
  return <Load pending={fleet.isPending} error={fleet.data?null:fleet.error}>
    {tracking&&fleet.data&&<div className="toolbar tracking-toolbar"><p className="muted">{fleet.isError?'Refresh failed. Showing the last available vehicle positions.':'Vehicle positions refresh every 15 seconds while this page is open.'}</p><button className="secondary small" disabled={fleet.isFetching} onClick={()=>{void fleet.refetch();void freshness.refetch();}}>{fleet.isFetching?'Refreshing…':'Refresh positions'}</button></div>}
    {tracking&&freshness.data&&<div className="metric-grid">{[['Updated in 5 minutes',freshness.data.current],['Stale position',freshness.data.stale],['No position',freshness.data.noPosition]].map(([label,value])=><article className="panel metric" key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>}
    {tracking&&freshness.isError&&<p className="muted">Fleet freshness is temporarily unavailable.</p>}
    {admin&&!tracking&&!maintenance&&<details className="panel"><summary>Register vehicle</summary><ActionForm label="Register vehicle" onSubmit={form=>write('/fleet',{plate:field(form,'plate'),type:field(form,'type'),capacityKg:Number(form.get('weight')),capacityM3:Number(form.get('volume'))})}><div className="field-grid"><label>Plate<input name="plate" minLength={3} required/></label><label>Type<input name="type" minLength={2} required/></label><label>Capacity (kg)<input type="number" name="weight" min="1" required/></label><label>Capacity (m³)<input type="number" name="volume" min="0.01" step="0.01" required/></label></div></ActionForm></details>}
    <div className="fleet-workspace"><section className="panel fleet-directory"><div className="ops-card-heading"><h2>{maintenance?'Service directory':'Vehicle directory'}</h2><MapPin size={19}/></div>
      <label>Filter vehicles<input type="search" value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Plate or vehicle type"/></label>
      {rows.length?<ul className="fleet-vehicle-list">{rows.map(row=><li key={row.id}><button type="button" aria-pressed={item?.id===row.id} onClick={()=>setId(row.id)}>
        <strong>{row.plate}</strong><small>{row.type}</small>
        <span className="badge">{maintenance?row.serviceDueAt?(new Date(row.serviceDueAt)<new Date()?'Service overdue':'Service scheduled'):'No service date':row.active?'Assigned':row.available?'Available':'Unavailable'}</span>
      </button></li>)}</ul>:<p className="ops-empty muted">No vehicles match this view.</p>}
    </section>
    {!item?<p className="panel muted">Select an available vehicle record to see its details.</p>:<section className="panel">
      <div className="ops-card-heading"><div><h2>{item.plate}</h2><p className="muted">{item.type}</p></div><MapPin size={20}/></div>
      <dl className="field-grid"><div><dt>Vehicle status</dt><dd>{item.active?'Assigned':item.available?'Available':'Unavailable'}</dd></div><div><dt>Capacity</dt><dd>{item.capacityKg} kg · {item.capacityM3} m³</dd></div>
      <div><dt>Odometer</dt><dd>{item.odometerKm.toLocaleString()} km</dd></div>{item.serviceDueAt&&<div><dt>Next service</dt><dd>{date(item.serviceDueAt)}</dd></div>}</dl>
      {tracking&&<div className="tracking-card"><MapPin size={26}/><div><h3>Last recorded GPS position</h3>{item.position?<p>{item.position.latitude}, {item.position.longitude}<br/><small>{date(item.position.eventTime)}</small></p>:<p className="muted">No GPS event recorded for this vehicle.</p>}</div></div>}
      {tracking&&<TrackingMap vehicles={fleet.data?.data??[]} selected={item.id} onSelect={setId}/>}
      {!tracking&&item.maintenance.length>0&&<><h3>Maintenance history</h3><ul>{item.maintenance.map(row=><li key={row.id}>{row.description}</li>)}</ul></>}
      {admin&&!tracking&&<details><summary>Record maintenance</summary><ActionForm key={item.id} label="Save maintenance" onSubmit={form=>write('/fleet/'+item.id+'/maintenance',{description:field(form,'description'),odometerKm:Number(form.get('odometer')),nextDue:new Date(field(form,'due')).toISOString()})}><label>Maintenance performed<input name="description" required minLength={3}/></label><label>Odometer (km)<input type="number" name="odometer" min={item.odometerKm} defaultValue={item.odometerKm} required/></label><label>Next service due<input type="datetime-local" name="due" required/></label></ActionForm></details>}
    </section>}</div>
  </Load>;
}
function Drivers(){
  const drivers=useData<{data:Driver[]}>('/drivers');
  return <Load pending={drivers.isPending} error={drivers.error}><section className="panel"><h2>Driver directory</h2><ul className="rows">{drivers.data?.data.map(item=><li key={item.id}><strong>{item.name}</strong><span>{item.active?'Assigned':item.available?'Available':'Unavailable'}</span></li>)}</ul>{!drivers.data?.data.length&&<p className="muted">No drivers are registered.</p>}</section></Load>;
}
function Assistant(){
  const history=useData<{data:{id:string;question:string;answer:string;action:string|null;citations:{id:string;trackingNo:string;title:string}[]}[]}>('/assistant/history');
  const [question,setQuestion]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function send(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    try{await write('/assistant/messages',{question});setQuestion('');await history.refetch();}
    catch(failure){setError(errorText(failure));}
    finally{setBusy(false);}
  }
  return <section className="panel assistant-room">
    <div className="ops-card-heading"><div><h2>Operations assistant</h2><p className="muted">Saved conversations with citations from authorized shipment records.</p></div><Sparkles size={21}/></div>
    <span className="badge">Deterministic retrieval · no model inference</span>
    <Load pending={history.isPending} error={history.error}>
      <div className="chat-history" aria-label="Conversation history">{history.data?.data.length?history.data.data.map(turn=><article className="chat-turn" key={turn.id}>
        <p className="chat-question">{turn.question}</p><div className="chat-answer"><p>{turn.answer}</p>
        {turn.citations.length>0&&<ul>{turn.citations.map(citation=><li key={citation.id}><Link className="text-link" href={shipmentHref(citation.id)}>{citation.trackingNo} · {citation.title}</Link></li>)}</ul>}
        {turn.action==='PENDING'&&<div className="approval-box"><strong>Proposed action</strong><p>Confirm loading and release this shipment to dispatch.</p><div className="approval-buttons">
          <ActionForm label="Approve loading" onSubmit={()=>write('/assistant/actions/'+turn.id,{decision:'approve'})}/>
          <ActionForm label="Decline" onSubmit={()=>write('/assistant/actions/'+turn.id,{decision:'decline'})}/>
        </div></div>}
        {turn.action&&turn.action!=='PENDING'&&<StateLabel value={turn.action}/>}
        </div>
      </article>):<p className="ops-empty muted">Ask about a tracking number, title or destination to begin.</p>}</div>
    </Load>
    <form className="form chat-composer" onSubmit={send}><label>Your question<textarea required minLength={2} maxLength={350} value={question} onChange={event=>setQuestion(event.target.value)} placeholder="Where is my shipment? Include its tracking number."/></label><button className="primary" disabled={busy}>{busy?'Sending…':'Send message'} <ArrowRight size={16}/></button>{error&&<p role="alert" className="error">{error}</p>}</form>
  </section>;
}
function StateLabel({value}:{value:string}){return <p className={value==='APPROVED'?'success':'muted'}>Action {human(value)}.</p>;}
function WarehouseQueue({queue}:{queue:keyof typeof queues}){
  const [page,setPage]=useState(1);
  const list=useData<{data:Shipment[];total:number;pageSize:number}>('/warehouse/queues/'+queue+'?page='+page);
  const {title,description,icon:Icon}=queues[queue];
  return <section className="panel"><div className="ops-card-heading"><div><h2>{title} queue</h2><p className="muted">{description}</p></div><Icon size={22}/></div>
    <Load pending={list.isPending} error={list.error}>{list.data&&<>
      <p className="muted queue-tally">{list.data.total} shipments</p>
      {list.data.data.length?<div className="queue-list">{list.data.data.map(item=><article key={item.id}>
        <div><Link className="text-link" href={shipmentHref(item.id)}>{item.trackingNo}</Link><h3>{item.title}</h3><p className="muted">{item.customer.name} · {item.destination}</p></div>
        <div><Badge state={item.status}/><small>Due {date(item.dueAt)}</small></div>
        {(queue==='receiving'||queue==='loading')?<ActionForm label={queue==='receiving'?'Confirm receipt':'Confirm loading'}
          onSubmit={()=>write('/warehouse/shipments/'+item.id+'/'+(queue==='receiving'?'receive':'load'),{})}/>:<Link className="secondary small" href={shipmentHref(item.id)}>Shipment details</Link>}
      </article>)}</div>:<p className="ops-empty muted">No shipments in this queue.</p>}
      {list.data.total>list.data.pageSize&&<div className="toolbar pagination"><button className="secondary" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page}</span><button className="secondary" disabled={page*list.data.pageSize>=list.data.total} onClick={()=>setPage(page+1)}>Next</button></div>}
    </>}</Load>
  </section>;
}
function Routes(){
  const [result,setResult]=useState<{baselineKm:number;optimizedKm:number;order:string[];unserved:string[];durationMinutes:number}>();
  const [stops,setStops]=useState(2);
  return <div className="ops-grid route-workspace"><section className="panel"><h2>Plan a route</h2><p className="muted">Enter waypoint coordinates and compare estimated distance through your stops.</p>
    <ActionForm label="Calculate route" onSubmit={async form=>{
      function point(key:string){
        const values=field(form,key).split(',').map(value=>value.trim());
        if(values.length!==2||values.some(value=>!value)||values.some(value=>!Number.isFinite(Number(value)))){
          throw new Error('Enter two numeric coordinates separated by a comma at each waypoint.');
        }
        return {latitude:Number(values[0]),longitude:Number(values[1])};
      }
      setResult(await write('/route-plans/optimize',{start:point('start'),stops:Array.from({length:stops},(_,index)=>({
        id:'Stop '+String.fromCharCode(65+index),...point('stop-'+index),
      }))}));
    }}><label>Start latitude, longitude<input name="start" required defaultValue="22.72,75.86"/></label><div className="field-grid">
      {Array.from({length:stops},(_,index)=><label key={index}>Stop {String.fromCharCode(65+index)} latitude, longitude<input name={'stop-'+index} required defaultValue={['22.91,75.79','22.75,75.90'][index]}/></label>)}</div>
      <div className="approval-buttons"><button type="button" className="secondary small" disabled={stops>=12} onClick={()=>setStops(stops+1)}>Add stop</button><button type="button" className="secondary small" disabled={stops<=2} onClick={()=>setStops(stops-1)}>Remove last stop</button></div>
    </ActionForm></section>
    <section className="panel"><div className="ops-card-heading"><h2>Route comparison</h2><Route size={22}/></div>
      {result?<><div className="tracking-card"><div><strong>{result.optimizedKm} km optimized · {result.baselineKm} km in input order</strong><p>{result.order.join(' → ')||'No feasible stops'}</p>{result.unserved.length>0&&<p>Unserved: {result.unserved.join(', ')}</p>}</div></div>
      <ol className="rows">{result.order.map((stop,index)=><li key={stop}><strong>{index+1}. {stop}</strong></li>)}</ol></>:<p className="ops-empty muted">Calculate a route to see the recommended stop order.</p>}
      <p className="muted queue-tally">Straight-line distances are planning estimates.</p>
    </section></div>;
}
function HomeDashboard({user,activity}:{user:User;activity:ReturnType<typeof useData<ActivityData>>}){
  const metrics=useData<Metrics>('/dashboard');
  return <Load pending={metrics.isPending||activity.isPending} error={metrics.error??activity.error}>
    {metrics.data&&activity.data&&<Dashboard user={user} metrics={metrics.data} activity={activity.data}/>}
  </Load>;
}
function WorkspaceBody({section,user}:{section:string;user:User}){
  const params=useSearchParams();
  const activity=useData<ActivityData>('/workspace/activity',30_000);
  const active=navigation.find(item=>item.id===section);
  const permitted=!active?.roles||active.roles.includes(user.role);
  const query=params.get('q')??'';
  return <Shell user={user} section={section} alerts={activity.data?.attention??[]}>
    {!permitted?<section className="panel"><h2>Access denied</h2><p className="muted">Your workspace role doesn’t have access to this page.</p><Link className="secondary" href="/workspace">Go to overview</Link></section>:<>
        {section==='overview'&&<HomeDashboard user={user} activity={activity}/>}
        {section==='usage'&&<Overview user={user} analytics/>}
        {(section==='shipments'||section==='dispatch')&&<Shipments key={section+query} user={user} dispatch={section==='dispatch'} initialQuery={query} selected={params.get('shipment')}/>}
        {(section==='fleet'||section==='maintenance'||section==='tracking')&&<FleetView key={section} admin={user.role==='FLEET_ADMIN'} tracking={section==='tracking'} maintenance={section==='maintenance'}/>}
        {Object.hasOwn(queues,section)&&<WarehouseQueue key={section} queue={section as keyof typeof queues}/>}
        {section==='drivers'&&<Drivers/>}{section==='routes'&&<Routes/>}{section==='assistant'&&<Assistant/>}
        {section==='settings'&&<section className="panel"><h2>Account profile</h2><dl className="field-grid"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Workspace role</dt><dd>{roleLabels[user.role]}</dd></div></dl></section>}
      </>}
  </Shell>;
}
function SessionWorkspace({section}:{section:string}){
  const identity=useData<{user:User}>('/auth/me');
  const user=identity.data?.user;
  if(identity.isPending)return <main className="login-shell"><p role="status">Loading workspace…</p></main>;
  if(!user)return <main className="login-shell"><h1>Workspace access</h1><p className="error" role="alert">{errorText(identity.error)}</p><Link className="primary" href="/sign-in">Sign in</Link></main>;
  return <WorkspaceBody section={section} user={user}/>;
}
export function Workspace({section}:{section:string}){
  const [client]=useState(()=>new QueryClient());
  return <QueryClientProvider client={client}><Suspense fallback={<main className="login-shell">Loading workspace…</main>}><SessionWorkspace section={section}/></Suspense></QueryClientProvider>;
}
