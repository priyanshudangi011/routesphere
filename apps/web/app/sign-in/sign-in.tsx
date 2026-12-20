'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ArrowRight, LockKeyhole, Route } from 'lucide-react';
import { roleLabels, write } from '../lib/api';

const roleDescriptions:Record<string,string>={DISPATCHER:'Assign loads and monitor dispatch',DRIVER:'Update assigned deliveries and submit proof',WAREHOUSE_OPERATOR:'Prepare and release warehouse shipments',CUSTOMER:'Track shipments you are authorized to see',FLEET_ADMIN:'Manage vehicles, servicing, and dispatch'};
export function SignIn({locked,initialRole,accessError}:{locked:boolean;initialRole?:string;accessError?:string}){
  const router=useRouter();
  const [role,setRole]=useState(initialRole&&Object.hasOwn(roleLabels,initialRole)?initialRole:'DISPATCHER');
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
    <div className="login-grid"><section className="login-intro"><LockKeyhole size={24}/><h1>{locked?'Explore RouteSphere':'Sign in'}</h1><p>Follow a shipment from warehouse handoff through dispatch and delivery. Choose a role to see the records and actions available to that team.</p>
      {locked?<p className="login-note">Use the evaluator access code provided with your submission materials.</p>:
      <form className="form" onSubmit={form.handleSubmit(values=>signIn('/auth/login',values))}>
        <label>Email<input type="email" autoComplete="username" required {...form.register('email')}/></label>
        <label>Password<input type="password" autoComplete="current-password" required {...form.register('password')}/></label>
        <button className="primary" disabled={busy}>Sign in <ArrowRight size={16}/></button>
      </form>}</section>
    <section className="panel login-demo" id="demo"><h2>{locked?'Evaluator sign-in':'Choose a role'}</h2><p className="muted">The shared demo uses synthetic shipments, vehicles and locations.</p>
      <form className="evaluator-form" method={locked?'post':undefined} action={locked?'/evaluator-unlock':undefined}
        onSubmit={locked?undefined:event=>{event.preventDefault();void signIn('/auth/demo',{role});}}>
      <fieldset className="roles"><legend>Workspace role</legend>{Object.entries(roleLabels).map(([value,label])=><label className="role-option" key={value}><input type="radio" name="role" value={value} checked={role===value} onChange={()=>setRole(value)}/><span><strong>{label}</strong><small>{roleDescriptions[value]}</small></span></label>)}</fieldset>
      {locked&&<label>Access code<input type="password" name="code" required maxLength={64} autoComplete="current-password" /></label>}
      {locked&&accessError==='invalid'&&<p role="alert" className="error">That access code did not match. Check the code and try again.</p>}
      {locked&&accessError==='retry'&&<p role="alert" className="error">Too many attempts. Try again in one minute.</p>}
      <button className="primary" disabled={busy}>{locked?'Unlock demo':busy?'Opening…':'Enter demo workspace'} <ArrowRight size={16}/></button></form>
    </section></div>
  </main>;
}
