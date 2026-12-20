'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ArrowRight, Route } from 'lucide-react';
import { roleLabels, write } from '../lib/api';

const roleDescriptions:Record<string,string>={DISPATCHER:'Assign loads and monitor dispatch',DRIVER:'Update assigned deliveries and submit proof',WAREHOUSE_OPERATOR:'Prepare and release warehouse shipments',CUSTOMER:'Track shipments you are authorized to see',FLEET_ADMIN:'Manage vehicles, servicing, and dispatch'};
export default function Login(){
  const router=useRouter();
  const [role,setRole]=useState('DISPATCHER');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const form=useForm<{email:string;password:string}>();
  async function signIn(path:string,body:unknown){
    setBusy(true);setError('');
    try{const result=await write<{token:string}>(path,body);sessionStorage.setItem('route-access',result.token);router.push('/workspace');}
    catch(failure){setError(failure instanceof Error?failure.message:'Sign-in failed.');}
    finally{setBusy(false);}
  }
  return <main className="login-shell"><Link href="/" className="brand"><span><Route size={20}/></span>RouteSphere</Link>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="login-grid"><section className="panel"><p className="eyebrow">WORKSPACE ACCESS</p><h1>Sign in</h1>
      <form className="form" onSubmit={form.handleSubmit(values=>signIn('/auth/login',values))}>
        <label>Email<input type="email" autoComplete="username" required {...form.register('email')}/></label>
        <label>Password<input type="password" autoComplete="current-password" required {...form.register('password')}/></label>
        <button className="primary" disabled={busy}>Sign in <ArrowRight size={16}/></button>
      </form></section>
    <section className="panel" id="demo"><p className="eyebrow">SYNTHETIC EVALUATOR TENANT</p><h2>Choose a role</h2><p className="muted">Explore the shared sandbox. Use synthetic records and locations only.</p>
      <fieldset className="roles"><legend>Workspace role</legend>{Object.entries(roleLabels).map(([value,label])=><label className="role-option" key={value}><input type="radio" name="role" value={value} checked={role===value} onChange={()=>setRole(value)}/><span><strong>{label}</strong><small>{roleDescriptions[value]}</small></span></label>)}</fieldset>
      <button className="primary" disabled={busy} onClick={()=>signIn('/auth/demo',{role})}>{busy?'Opening…':'Enter demo workspace'} <ArrowRight size={16}/></button>
    </section></div>
  </main>;
}
