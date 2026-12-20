import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';

// Fixed targets keep the tunnel separate from apps on any other local port.
const upstream='http://localhost:3311';
const proxy='http://127.0.0.1:3312';
const code=randomBytes(24).toString('base64url');
const session=randomBytes(32).toString('base64url');
const lifetime=8*60*60;
const maxFailures=25;
let publicOrigin='';
let failures=0;
const reset=setInterval(()=>{failures=0;},60_000);
const roles=new Set(['DISPATCHER','DRIVER','WAREHOUSE_OPERATOR','CUSTOMER','FLEET_ADMIN']);
function equal(input, expected){
  if(typeof input!=='string'||input.length!==expected.length)return false;
  const bytes=Buffer.from(input);
  return bytes.length===expected.length&&timingSafeEqual(bytes,Buffer.from(expected));
}
function status(res, code, message){
  res.writeHead(code,{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}).end(message);
}
const server=createServer(async(req,res)=>{
  if(!publicOrigin)return status(res,503,'Tunnel is initializing.');
  if(req.headers.host!==new URL(publicOrigin).host)return status(res,421,'Wrong evaluator host.');
  if(!req.url?.startsWith('/')||req.url.startsWith('//'))return status(res,400,'Invalid request.');
  const path=req.url.split('?')[0];
  if(!/^\/[\w./-]*$/.test(path)||path.includes('//')||path.split('/').some(part=>part==='.'||part==='..')){
    return status(res,400,'Invalid request path.');
  }
  const method=req.method??'GET';
  const write=!['GET','HEAD'].includes(method);
  if(write&&req.headers.origin!==publicOrigin)return status(res,403,'Origin not allowed.');
  if(path==='/evaluator-unlock'&&method==='POST'){
    const parts=[];
    let length=0;
    for await(const part of req){
      length+=part.length;
      if(length>512)return status(res,413,'Request too large.');
      parts.push(part);
    }
    const values=new URLSearchParams(Buffer.concat(parts).toString());
    const selected=values.get('role');
    const query=new URLSearchParams({role:roles.has(selected)?selected:'DISPATCHER'});
    if(failures>=maxFailures||!equal(values.get('code'),code)){
      query.set('access',failures>=maxFailures?'retry':'invalid');
      failures++;
      res.writeHead(303,{Location:'/sign-in?'+query+'#demo','Cache-Control':'no-store'}).end();
      return;
    }
    res.writeHead(303,{Location:'/sign-in?'+query+'#demo','Cache-Control':'no-store',
      'Set-Cookie':'route_evaluator='+session+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+lifetime}).end();
    return;
  }
  const cookies=(req.headers.cookie??'').split(';').map(value=>value.trim());
  const gate=cookies.find(value=>value.startsWith('route_evaluator='))?.slice('route_evaluator='.length);
  const unlocked=equal(gate,session);
  const publicPage=path==='/'||path==='/sign-in'||path==='/favicon.ico'||path.startsWith('/_next/static/');
  if(!unlocked&&(write||!publicPage)){
    if(write||!path.startsWith('/workspace'))return status(res,401,'Evaluator access required.');
    res.writeHead(303,{Location:'/sign-in#demo','Cache-Control':'no-store'}).end();
    return;
  }
  const headers={...req.headers,host:new URL(upstream).host,cookie:cookies.filter(value=>!value.startsWith('route_evaluator=')).join('; ')};
  // Set gate state at this boundary and ignore caller-supplied Next.js routing overrides.
  for(const name of Object.keys(headers)){
    if(name.startsWith('x-middleware-')||['x-matched-path','x-invoke-path','x-invoke-query','x-nextjs-rewritten-path','x-nextjs-rewritten-query','x-now-route-matches','x-route-evaluator'].includes(name)){
      delete headers[name];
    }
  }
  headers['x-route-evaluator']=unlocked?'unlocked':'locked';
  delete headers.connection;
  delete headers['transfer-encoding'];
  if(write)headers.origin=upstream;
  const target=request(upstream+req.url,{method,headers,timeout:30_000},response=>{
    const output={...response.headers,'x-robots-tag':'noindex, nofollow'};
    if(!path.startsWith('/_next/static/'))output['cache-control']='no-store';
    if(output['set-cookie'])output['set-cookie']=output['set-cookie'].map(value=>/;\s*secure\b/i.test(value)?value:value+'; Secure');
    res.writeHead(response.statusCode??502,output);
    response.pipe(res);
  });
  target.on('timeout',()=>target.destroy());
  target.on('error',()=>res.headersSent?res.destroy():status(res,502,'The local RouteSphere stack is unavailable.'));
  req.pipe(target);
});
server.requestTimeout=30_000;
server.listen(3312,'127.0.0.1');
const tunnel=spawn('cloudflared',['tunnel','--no-autoupdate','--url',proxy],{windowsHide:true});
let log='';
tunnel.stderr.on('data',async chunk=>{
  log=(log+String(chunk)).slice(-5000);
  const match=log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
  if(!match||publicOrigin)return;
  publicOrigin=match[0];
  await writeFile('.routesphere-demo-access',JSON.stringify({url:publicOrigin,password:code},null,2),{flag:'w'});
  console.log('Temporary evaluator URL: '+publicOrigin);
});
function close(){
  tunnel.kill();
  server.closeAllConnections();
  server.close();
  clearInterval(reset);
}
process.on('SIGINT',close);
process.on('SIGTERM',close);
tunnel.on('error',error=>{console.error(error.message);close();});
tunnel.on('exit',exitCode=>{if(!publicOrigin)console.error(log);process.exitCode=exitCode??1;close();});
setTimeout(close,lifetime*1000).unref();
