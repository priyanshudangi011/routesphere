'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, Bell, Box, ChartNoAxesCombined, ChevronDown, CircleAlert, ClipboardList, LayoutDashboard, LogOut, MapPin, Menu, Moon, PackageCheck, Route, Search, Settings, Sparkles, Sun, Truck, Users } from 'lucide-react';
import { roleLabels, write, type User } from '../lib/api';

const operators=['DISPATCHER','FLEET_ADMIN'];
const warehouse=['WAREHOUSE_OPERATOR'];
export const navigation=[
  {id:'overview',group:'Workspace',label:'Overview',icon:LayoutDashboard},
  {id:'shipments',group:'Operations',label:'Shipments',icon:Box},
  {id:'dispatch',group:'Operations',label:'Dispatch',icon:Activity,roles:operators},
  {id:'receiving',group:'Warehouse',label:'Receiving',icon:ClipboardList,roles:warehouse},
  {id:'loading',group:'Warehouse',label:'Loading',icon:PackageCheck,roles:warehouse},
  {id:'outgoing',group:'Warehouse',label:'Outgoing shipments',icon:Truck,roles:warehouse},
  {id:'exceptions',group:'Warehouse',label:'Exceptions',icon:CircleAlert,roles:warehouse},
  {id:'tracking',group:'Fleet',label:'Tracking',icon:MapPin,roles:[...operators,'DRIVER']},
  {id:'fleet',group:'Fleet',label:'Fleet',icon:Truck,roles:operators},
  {id:'maintenance',group:'Fleet',label:'Maintenance',icon:Settings,roles:['FLEET_ADMIN']},
  {id:'drivers',group:'Fleet',label:'Drivers',icon:Users,roles:operators},
  {id:'routes',group:'Fleet',label:'Route planner',icon:Route,roles:operators},
  {id:'usage',group:'Insights',label:'Analytics',icon:ChartNoAxesCombined,roles:operators},
  {id:'assistant',group:'Insights',label:'Assistant',icon:Sparkles},
  {id:'settings',group:'Account',label:'Settings',icon:Settings},
];
export const overviewTitles:Record<string,string>={
  DISPATCHER:'Dispatch overview', DRIVER:'My delivery route', WAREHOUSE_OPERATOR:'Warehouse operations',
  CUSTOMER:'My shipments', FLEET_ADMIN:'Fleet command center',
};
export type Alert={id:string;trackingNo:string;title:string;dueAt:string;status:string};
export function Shell({user,section,alerts,children}:{user:User;section:string;alerts:Alert[];children:ReactNode}){
  const router=useRouter();
  const [theme,setTheme]=useState('light');
  const [open,setOpen]=useState(false);
  const [popover,setPopover]=useState<'alerts'|'profile'|null>(null);
  const [logoutError,setLogoutError]=useState('');
  useEffect(()=>{setTheme(localStorage.getItem('routesphere-theme')==='dark'?'dark':'light');},[]);
  const available=navigation.filter(item=>!item.roles||item.roles.includes(user.role));
  const title=section==='overview'?overviewTitles[user.role]:navigation.find(item=>item.id===section)?.label;
  function toggleTheme(){
    const next=theme==='light'?'dark':'light';
    setTheme(next);localStorage.setItem('routesphere-theme',next);
  }
  function search(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const value=String(new FormData(event.currentTarget).get('q')??'').trim();
    if(value)router.push('/workspace/shipments?q='+encodeURIComponent(value));
  }
  async function signOut(switching=false){
    try{
      await write('/auth/logout',{});
      sessionStorage.removeItem('route-access');
      window.location.assign(switching?'/sign-in#demo':'/sign-in');
    }catch(error){setLogoutError(error instanceof Error?error.message:'Sign out failed.');}
  }
  return <div className="workbench" data-theme={theme}>
    <aside className={'workbench-sidebar'+(open?' is-open':'')} id="workspace-navigation">
      <Link href="/workspace" className="brand" onClick={()=>setOpen(false)}><span><Route size={20}/></span>RouteSphere</Link>
      <nav aria-label="Workspace">
        {[...new Set(available.map(item=>item.group))].map(group=><div className="nav-group" key={group}>
          <p>{group}</p>
          {available.filter(item=>item.group===group).map(({id,label,icon:Icon})=><Link key={id} aria-current={section===id?'page':undefined}
            href={id==='overview'?'/workspace':'/workspace/'+id} onClick={()=>{setOpen(false);setPopover(null);}}><Icon size={17}/><span>{label}</span></Link>)}
        </div>)}
      </nav>
      <div className="sidebar-account"><span className="avatar">{user.name.slice(0,2).toUpperCase()}</span><div><strong>{user.name}</strong><small>{roleLabels[user.role]}</small></div></div>
    </aside>
    <main className="workbench-main">
      <header className="workbench-toolbar" onKeyDown={event=>{if(event.key==='Escape')setPopover(null);}}>
        <button className="icon-button mobile-menu" type="button" onClick={()=>setOpen(!open)} aria-expanded={open} aria-controls="workspace-navigation" aria-label="Toggle navigation"><Menu size={18}/></button>
        <form role="search" className="workspace-search" onSubmit={search}><Search size={17}/><input name="q" type="search" placeholder="Search shipments or tracking numbers" aria-label="Search workspace" required maxLength={100}/></form>
        <div className="workbench-actions">
          <button className="icon-button" onClick={toggleTheme} aria-label={theme==='light'?'Use dark mode':'Use light mode'}>{theme==='light'?<Moon size={18}/>:<Sun size={18}/>}</button>
          <div className="toolbar-popover"><button className="icon-button notification-button" onClick={()=>setPopover(popover==='alerts'?null:'alerts')} aria-expanded={popover==='alerts'} aria-label="Notifications"><Bell size={18}/>{alerts.length>0&&<i/>}</button>
            {popover==='alerts'&&<div className="workspace-popover"><h2>Shipment alerts</h2>{alerts.length?alerts.map(alert=><Link key={alert.id} href={'/workspace/shipments?shipment='+encodeURIComponent(alert.id)} onClick={()=>setPopover(null)}><strong>{alert.title}</strong><small>{alert.trackingNo} · {alert.status==='FAILED_DELIVERY'?'Failed delivery':'Past due'}</small></Link>):<p className="muted">No shipment alerts.</p>}</div>}
          </div>
          <div className="toolbar-popover"><button className="profile-trigger" onClick={()=>setPopover(popover==='profile'?null:'profile')} aria-expanded={popover==='profile'} aria-label="Profile menu"><span className="avatar">{user.name.slice(0,2).toUpperCase()}</span><span className="profile-name">{user.name}</span><ChevronDown size={14}/></button>
            {popover==='profile'&&<div className="workspace-popover"><h2>{user.name}</h2><p className="muted">{roleLabels[user.role]}</p><Link href="/workspace/settings" onClick={()=>setPopover(null)}>Account settings</Link><button className="secondary small" onClick={()=>void signOut(true)}>Switch evaluator role</button></div>}
          </div>
          <button className="icon-button signout" onClick={()=>void signOut()} aria-label="Sign out"><LogOut size={18}/></button>
        </div>
      </header>
      <div className="workbench-content">
        {logoutError&&<p role="alert" className="error">{logoutError}</p>}
        {section!=='overview'&&<div className="workspace-page-heading"><Link href="/workspace">Workspace</Link><h1>{title}</h1></div>}
        {children}
      </div>
    </main>
  </div>;
}
