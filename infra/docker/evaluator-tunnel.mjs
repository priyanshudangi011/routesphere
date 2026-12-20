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
const welcome='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>RouteSphere evaluator access</title><body><main><h1>RouteSphere evaluator access</h1><form method="post" action="/evaluator-unlock"><label>Access code <input type="password" name="code" required maxlength="64" autocomplete="current-password"></label> <button>Open demo</button></form></main></body></html>';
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
  const method=req.method??'GET';
  const write=!['GET','HEAD'].includes(method);
  if(write&&req.headers.origin!==publicOrigin)return status(res,403,'Origin not allowed.');
  if(req.url==='/evaluator-unlock'&&method==='POST'){
    if(failures>=maxFailures)return status(res,429,'Try again in one minute.');
    const parts=[];
    let length=0;
    for await(const part of req){
      length+=part.length;
      if(length>512)return status(res,413,'Request too large.');
      parts.push(part);
    }
    if(!equal(new URLSearchParams(Buffer.concat(parts).toString()).get('code'),code)){
      failures++;
      return status(res,401,'Incorrect evaluator access code.');
    }
    res.writeHead(303,{Location:'/sign-in#demo','Cache-Control':'no-store',
      'Set-Cookie':'route_evaluator='+session+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+lifetime}).end();
    return;
  }
  const cookies=(req.headers.cookie??'').split(';').map(value=>value.trim());
  const gate=cookies.find(value=>value.startsWith('route_evaluator='))?.slice('route_evaluator='.length);
  if(!equal(gate,session)){
    if(req.url.startsWith('/api/')||write)return status(res,401,'Evaluator access required.');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"}).end(welcome);
    return;
  }
  const headers={...req.headers,host:new URL(upstream).host,cookie:cookies.filter(value=>!value.startsWith('route_evaluator=')).join('; ')};
  delete headers.connection;
  delete headers['transfer-encoding'];
  if(write)headers.origin=upstream;
  const target=request(upstream+req.url,{method,headers,timeout:30_000},response=>{
    const output={...response.headers,'cache-control':'no-store','x-robots-tag':'noindex, nofollow'};
    if(output['set-cookie'])output['set-cookie']=output['set-cookie'].map(value=>/;\s*secure\b/i.test(value)?value:value+'; Secure');
    res.writeHead(response.statusCode??502,output);
    response.pipe(res);
  });
  target.on('timeout',()=>target.destroy());
  target.on('error',()=>status(res,502,'The local RouteSphere stack is unavailable.'));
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
