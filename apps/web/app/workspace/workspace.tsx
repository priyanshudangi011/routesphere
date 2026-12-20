'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, ArrowRight, Box, ChartNoAxesCombined, LayoutDashboard, LogOut, MapPin, Route, Settings, Sparkles, Truck, Users } from 'lucide-react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, roleLabels, write, type User } from '../lib/api';
import { statuses, transitions, type ShipmentStatus } from '@routesphere/shared';
const TrackingMap=dynamic(()=>import('./tracking-map'),{ssr:false,loading:()=> <p role="status" className="muted">Loading map…</p>});

type Item={id:string;name:string};
type Shipment={id:string;trackingNo:string;title:string;status:ShipmentStatus;pickup:string;destination:string;dueAt:string;updatedAt:string;weightKg:string;volumeM3:string;customer:{name:string};warehouse:{name:string};assignment?:{driver:{name:string};vehicle:{plate:string}};history?:{id:string;state:ShipmentStatus;createdAt:string}[];proof?:{filename:string}};
type Fleet={id:string;plate:string;type:string;capacityKg:string;capacityM3:string;odometerKm:number;available:boolean;active:unknown;serviceDueAt?:string;position?:{latitude:number;longitude:number;eventTime:string};maintenance:{id:string;description:string}[]};
type Driver=Item&{available:boolean;active:unknown};
type Metrics={total:number;active:number;delivered:number;late:number;availableVehicles:number|null;activeDrivers:number|null;onTime:number|null;byStatus:Record<string,number>;recent:Shipment[]};
const operators=['DISPATCHER','FLEET_ADMIN'];
const vehicleRoles=[...operators,'DRIVER'];
const nav=[
  {id:'overview',label:'Overview',icon:LayoutDashboard},{id:'shipments',label:'Shipments',icon:Box},
  {id:'dispatch',label:'Dispatch',icon:Activity,roles:operators},{id:'tracking',label:'Tracking',icon:MapPin,roles:vehicleRoles},
  {id:'fleet',label:'Fleet',icon:Truck,roles:operators},{id:'drivers',label:'Drivers',icon:Users,roles:operators},
  {id:'routes',label:'Route planner',icon:Route,roles:operators},{id:'assistant',label:'Assistant',icon:Sparkles},
  {id:'usage',label:'Analytics',icon:ChartNoAxesCombined,roles:operators},{id:'settings',label:'Settings',icon:Settings},
];
const overviewTitles:Record<string,string>={DISPATCHER:'Dispatch overview',DRIVER:'My delivery route',WAREHOUSE_OPERATOR:'Warehouse handoffs',CUSTOMER:'My shipments',FLEET_ADMIN:'Fleet command center'};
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
    if(role==='WAREHOUSE_OPERATOR')return state==='READY_FOR_DISPATCH';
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
function Shipments({user,dispatch=false}:{user:User;dispatch?:boolean}){
  const selected=useSearchParams().get('shipment');
  const [query,setQuery]=useState(''),[status,setStatus]=useState(dispatch?'READY_FOR_DISPATCH':''),[page,setPage]=useState(1);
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
function FleetView({admin,tracking}:{admin:boolean;tracking:boolean}){
  const fleet=useData<{data:Fleet[]}>('/fleet',tracking?15_000:false);
  const [id,setId]=useState('');
  const item=fleet.data?.data.find(x=>x.id===id)??fleet.data?.data[0];
  return <Load pending={fleet.isPending} error={fleet.data?null:fleet.error}>
    {tracking&&fleet.data&&<div className="toolbar tracking-toolbar"><p className="muted">{fleet.isError?'Refresh failed. Showing the last available vehicle positions.':'Vehicle positions refresh every 15 seconds while this page is open.'}</p><button className="secondary small" disabled={fleet.isFetching} onClick={()=>void fleet.refetch()}>{fleet.isFetching?'Refreshing…':'Refresh positions'}</button></div>}
    {admin&&!tracking&&<details className="panel"><summary>Register vehicle</summary><ActionForm label="Register vehicle" onSubmit={form=>write('/fleet',{plate:field(form,'plate'),type:field(form,'type'),capacityKg:Number(form.get('weight')),capacityM3:Number(form.get('volume'))})}><div className="field-grid"><label>Plate<input name="plate" minLength={3} required/></label><label>Type<input name="type" minLength={2} required/></label><label>Capacity (kg)<input type="number" name="weight" min="1" required/></label><label>Capacity (m³)<input type="number" name="volume" min="0.01" step="0.01" required/></label></div></ActionForm></details>}
    {!item?<p className="panel muted">No vehicles are assigned to this workspace view.</p>:<section className="panel">
      <label>Vehicle<select value={item.id} onChange={event=>setId(event.target.value)}>{fleet.data?.data.map(row=><option key={row.id} value={row.id}>{row.plate} · {row.type}</option>)}</select></label>
      <dl className="field-grid"><div><dt>Vehicle status</dt><dd>{item.active?'Assigned':item.available?'Available':'Unavailable'}</dd></div><div><dt>Capacity</dt><dd>{item.capacityKg} kg · {item.capacityM3} m³</dd></div>
      <div><dt>Odometer</dt><dd>{item.odometerKm.toLocaleString()} km</dd></div>{item.serviceDueAt&&<div><dt>Next service</dt><dd>{date(item.serviceDueAt)}</dd></div>}</dl>
      {tracking&&<div className="tracking-card"><MapPin size={26}/><div><h3>Last recorded GPS position</h3>{item.position?<p>{item.position.latitude}, {item.position.longitude}<br/><small>{date(item.position.eventTime)}</small></p>:<p className="muted">No GPS event recorded for this vehicle.</p>}</div></div>}
      {tracking&&<TrackingMap vehicles={fleet.data?.data??[]} selected={item.id} onSelect={setId}/>}
      {!tracking&&item.maintenance.length>0&&<><h3>Maintenance history</h3><ul>{item.maintenance.map(row=><li key={row.id}>{row.description}</li>)}</ul></>}
      {admin&&!tracking&&<details><summary>Record maintenance</summary><ActionForm key={item.id} label="Save maintenance" onSubmit={form=>write('/fleet/'+item.id+'/maintenance',{description:field(form,'description'),odometerKm:Number(form.get('odometer')),nextDue:new Date(field(form,'due')).toISOString()})}><label>Maintenance performed<input name="description" required minLength={3}/></label><label>Odometer (km)<input type="number" name="odometer" min={item.odometerKm} defaultValue={item.odometerKm} required/></label><label>Next service due<input type="datetime-local" name="due" required/></label></ActionForm></details>}
    </section>}
  </Load>;
}
function Drivers(){
  const drivers=useData<{data:Driver[]}>('/drivers');
  return <Load pending={drivers.isPending} error={drivers.error}><section className="panel"><h2>Driver directory</h2><ul className="rows">{drivers.data?.data.map(item=><li key={item.id}><strong>{item.name}</strong><span>{item.active?'Assigned':item.available?'Available':'Unavailable'}</span></li>)}</ul>{!drivers.data?.data.length&&<p className="muted">No drivers are registered.</p>}</section></Load>;
}
function Assistant(){
  const [result,setResult]=useState<{provider:string;answer:string;citations:{label:string;shipmentId:string}[]}>();
  return <section className="panel"><h2>Shipment lookup</h2><p className="muted">This deterministic mock answers from shipment records available to your role.</p>
    <ActionForm label="Look up shipment" onSubmit={async form=>setResult(await write('/assistant',{trackingNo:field(form,'tracking')}))}><label>Tracking number<input name="tracking" required maxLength={35}/></label></ActionForm>
    {result&&<div className="tracking-card"><Sparkles size={20}/><div><Badge state={result.provider}/><p>{result.answer}</p>{result.citations.map(item=><Link key={item.shipmentId} href={shipmentHref(item.shipmentId)}>{item.label}</Link>)}</div></div>}
  </section>;
}
function Routes(){
  const [result,setResult]=useState<{baselineKm:number;optimizedKm:number;order:string[];unserved:string[]}>();
  return <section className="panel"><h2>Compare a route</h2><p className="muted">Use a start point and two stops to compare estimated straight-line distance.</p>
    <ActionForm label="Calculate route" onSubmit={async form=>{
      const point=(key:string)=>{const [latitude,longitude]=field(form,key).split(',').map(Number);return {latitude,longitude};};
      setResult(await write('/route-plans/optimize',{start:point('start'),stops:[{id:'Stop A',...point('a')},{id:'Stop B',...point('b')}]}));
    }}><div className="field-grid"><label>Start latitude, longitude<input name="start" required defaultValue="22.72,75.86"/></label><label>Stop A latitude, longitude<input name="a" required defaultValue="22.91,75.79"/></label><label>Stop B latitude, longitude<input name="b" required defaultValue="22.75,75.90"/></label></div></ActionForm>
    {result&&<div className="tracking-card"><Route size={23}/><div><strong>{result.optimizedKm} km optimized · {result.baselineKm} km in input order</strong><p>{result.order.join(' → ')||'No feasible stops'}</p>{result.unserved.length>0&&<p>Unserved: {result.unserved.join(', ')}</p>}</div></div>}
  </section>;
}
function WorkspaceBody({section}:{section:string}){
  const identity=useData<{user:User}>('/auth/me');
  const [logoutError,setLogoutError]=useState('');
  const user=identity.data?.user;
  if(identity.isPending)return <main className="login-shell"><p role="status">Loading workspace…</p></main>;
  if(!user)return <main className="login-shell"><h1>Workspace access</h1><p className="error" role="alert">{errorText(identity.error)}</p><Link className="primary" href="/sign-in">Sign in</Link></main>;
  const active=nav.find(item=>item.id===section);
  const permitted=!active?.roles||active.roles.includes(user.role);
  async function signOut(){
    try{await write('/auth/logout',{});sessionStorage.removeItem('route-access');window.location.assign('/sign-in');}
    catch(error){setLogoutError(errorText(error));}
  }
  return <div className="workspace"><aside className="sidebar"><Link href="/workspace" className="brand"><span><Route size={20}/></span>RouteSphere</Link>
    <nav aria-label="Workspace">{nav.filter(item=>!item.roles||item.roles.includes(user.role)).map(({id,label,icon:Icon})=><Link key={id} className={section===id?'active':''} aria-current={section===id?'page':undefined} href={id==='overview'?'/workspace':'/workspace/'+id}><Icon size={18}/>{label}</Link>)}</nav>
  </aside><main className="workspace-main"><header className="workspace-header"><span>{roleLabels[user.role]}</span><button className="secondary small" onClick={signOut}><LogOut size={16}/> Sign out</button></header>
    <div className="workspace-content">{logoutError&&<p role="alert" className="error">{logoutError}</p>}
      <div className="page-heading"><p className="eyebrow">{roleLabels[user.role]} workspace</p><h1>{section==='overview'?overviewTitles[user.role]:active?.label}</h1></div>
      {!permitted?<section className="panel"><h2>Access denied</h2><p className="muted">Your workspace role doesn’t have access to this page.</p><Link className="secondary" href="/workspace">Go to overview</Link></section>:<>
        {(section==='overview'||section==='usage')&&<Overview user={user} analytics={section==='usage'}/>}
        {(section==='shipments'||section==='dispatch')&&<Shipments user={user} dispatch={section==='dispatch'}/>}
        {(section==='fleet'||section==='tracking')&&<FleetView admin={user.role==='FLEET_ADMIN'} tracking={section==='tracking'}/>}
        {section==='drivers'&&<Drivers/>}{section==='routes'&&<Routes/>}{section==='assistant'&&<Assistant/>}
        {section==='settings'&&<section className="panel"><h2>Account profile</h2><dl className="field-grid"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Workspace role</dt><dd>{roleLabels[user.role]}</dd></div></dl></section>}
      </>}
    </div></main></div>;
}
export function Workspace({section}:{section:string}){
  const [client]=useState(()=>new QueryClient());
  return <QueryClientProvider client={client}><Suspense fallback={<main className="login-shell">Loading workspace…</main>}><WorkspaceBody section={section}/></Suspense></QueryClientProvider>;
}
