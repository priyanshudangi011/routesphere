import Link from 'next/link';
import { ArrowRight, Boxes, CircleDot, MapPin, PackageCheck, Route, ShieldCheck, Truck } from 'lucide-react';

const features=[
  {icon:Boxes,title:'Shipments',description:'Track order state, delivery windows, warehouse handoffs and proofs of delivery.'},
  {icon:Truck,title:'Fleet and dispatch',description:'Match vehicles and drivers to loads with capacity and availability checks.'},
  {icon:Route,title:'Route planning',description:'Compare stop sequences with estimated timing, capacity and delivery-window constraints.'},
  {icon:ShieldCheck,title:'Scoped tracking',description:'Give customers and drivers access to the shipments assigned to them.'},
];
export default function Home() {
  return <main className="landing">
    <header className="site-header"><Link href="/" className="brand"><span><Route size={22}/></span>RouteSphere</Link><nav aria-label="Main"><a href="#features">Platform</a><Link href="/sign-in">Sign in</Link><Link href="/sign-in#demo" className="primary small">Try the demo <ArrowRight size={15}/></Link></nav></header>
    <section className="hero">
      <div className="hero-copy"><p className="eyebrow"><CircleDot size={15}/> Fleet and shipment operations</p>
        <h1>Keep deliveries<br/>in <em>motion.</em></h1>
        <p>Connect shipment planning, warehouse handoffs, dispatch, and delivery tracking in one operational workspace.</p>
        <div className="actions"><Link href="/sign-in#demo" className="primary">Explore the workspace <ArrowRight size={17}/></Link><Link href="/sign-in" className="secondary">Sign in to track a shipment</Link></div>
      </div>
      <div className="preview" aria-label="Shipment workflow illustration">
        <div className="preview-head"><span><Route size={18}/> Operations workspace</span><small>WORKFLOW PREVIEW</small></div>
        <div className="preview-map"><span className="map-hub north"><MapPin size={20}/> Pickup hub</span><span className="map-hub south"><Truck size={20}/> Assigned vehicle</span><div className="preview-route"/></div>
        <div className="preview-footer"><div><Boxes size={17}/> Prepare</div><ArrowRight size={15}/><div><Truck size={17}/> Assign</div><ArrowRight size={15}/><div><PackageCheck size={17}/> Confirm delivery</div></div>
      </div>
    </section>
    <section id="features" className="features"><h2>One record from pickup to delivery</h2><div>{features.map(({icon:Icon,title,description})=><article key={title}><Icon size={23}/><h3>{title}</h3><p>{description}</p></article>)}</div></section>
    <footer className="site-footer"><Link href="/" className="brand"><span><Route size={19}/></span>RouteSphere</Link><Link href="/sign-in#demo">Evaluator workspace <ArrowRight size={15}/></Link></footer>
  </main>;
}
