import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const {url,password}=JSON.parse(await readFile('.routesphere-demo-access','utf8'));
if(!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url))throw new Error('Expected the dedicated HTTPS evaluator tunnel.');
const unauth=await fetch(url+'/api/v1/dashboard');
if(unauth.status!==401)throw new Error('The public API did not enforce the evaluator gate.');
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(path.startsWith('/api/')&&!response.ok())console.error(path+' returned HTTP '+response.status());
  });
  await page.goto(url);
  await page.getByLabel('Access code').fill(password);
  await page.getByRole('button',{name:'Open demo'}).click();
  await page.getByRole('heading',{name:'Choose a role'}).waitFor();
  await page.waitForLoadState('networkidle');
  const login=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/auth/demo');
  await page.getByRole('button',{name:'Enter demo workspace'}).click();
  const signedIn=await login;
  if(!signedIn.ok())throw new Error('Demo sign-in: HTTP '+signedIn.status()+' '+(await signedIn.text()).slice(0,150));
  await page.getByRole('heading',{name:'Dispatch overview'}).waitFor();
  await page.getByRole('heading',{name:'Recent shipments'}).waitFor();
  if(process.env.ROUTESPHERE_CAPTURE_PUBLIC==='1'){
    await page.screenshot({path:'docs/screenshots/public-dispatcher.png',animations:'disabled',fullPage:true});
  }
  await page.getByRole('link',{name:'Shipments',exact:true}).click();
  await page.getByRole('row').nth(1).getByRole('link').click();
  await page.getByRole('heading',{name:'Shipment timeline'}).waitFor();
  await page.getByRole('link',{name:'Route planner'}).click();
  await page.getByRole('button',{name:'Calculate route'}).click();
  await page.getByText('Stop B → Stop A').waitFor();
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
  console.log('HTTPS evaluator gate, login, real shipment timeline, optimizer and logout verified.');
}finally{
  await browser.close();
}
