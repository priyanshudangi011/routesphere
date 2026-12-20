import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const {url,password}=JSON.parse(await readFile('.routesphere-demo-access','utf8'));
if(!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url))throw new Error('Expected the dedicated HTTPS evaluator tunnel.');
const unauth=await fetch(url+'/api/v1/dashboard');
if(unauth.status!==401)throw new Error('The public API did not enforce the evaluator gate.');
const spoof=await fetch(url+'/api/v1/dashboard',{headers:{'x-route-evaluator':'unlocked','x-matched-path':'/'}});
if(spoof.status!==401)throw new Error('Caller-supplied routing headers changed evaluator authorization.');
const roles=[
  ['Dispatcher','Dispatch overview',['Dispatch','Tracking','Fleet','Drivers','Route planner','Analytics']],
  ['Driver','My delivery route',['Tracking']],
  ['Warehouse operator','Warehouse handoffs',[]],
  ['Customer','My shipments',[]],
  ['Fleet administrator','Fleet command center',['Dispatch','Tracking','Fleet','Drivers','Route planner','Analytics']],
];
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(path.startsWith('/api/')&&!response.ok())console.error(path+' returned HTTP '+response.status());
  });
  await page.goto(url);
  await page.getByRole('heading',{name:/Keep deliveries in motion/i}).waitFor();
  await page.waitForLoadState('networkidle');
  if(await page.locator('.hero').evaluate(element=>getComputedStyle(element).display)!=='grid'){
    throw new Error('Production landing stylesheet did not load.');
  }
  if(process.env.ROUTESPHERE_CAPTURE_PUBLIC==='1')await page.screenshot({path:'docs/screenshots/public-landing.png',fullPage:true});
  await page.getByRole('link',{name:'Live demo'}).first().click();
  await page.getByRole('heading',{name:'Evaluator sign-in'}).waitFor();
  if(await page.getByRole('radio').count()!==5)throw new Error('Expected all five evaluator roles.');
  if(process.env.ROUTESPHERE_CAPTURE_PUBLIC==='1')await page.screenshot({path:'docs/screenshots/public-evaluator.png',fullPage:true});
  await page.getByRole('radio',{name:/Customer/}).check();
  await page.getByLabel('Access code').fill('incorrect-test-code');
  await page.getByRole('button',{name:'Unlock demo'}).click();
  await page.getByRole('alert').getByText(/did not match/).waitFor();
  if(!await page.getByRole('radio',{name:/Customer/}).isChecked())throw new Error('The selected role was lost after a rejected code.');
  await page.getByLabel('Access code').fill(password);
  await page.getByRole('button',{name:'Unlock demo'}).click();
  await page.getByRole('heading',{name:'Choose a role'}).waitFor();
  for(const [name,heading,allowed] of roles){
    await page.setViewportSize(name==='Driver'?{width:390,height:840}:{width:1280,height:900});
    await page.waitForLoadState('networkidle');
    await page.getByRole('radio',{name:new RegExp(name)}).check();
    await page.getByRole('button',{name:'Enter demo workspace'}).click();
    await page.getByRole('heading',{name:heading}).waitFor();
    await page.getByRole('heading',{name:'Recent shipments'}).waitFor();
    if(process.env.ROUTESPHERE_CAPTURE_PUBLIC==='1'&&name==='Dispatcher'){
      await page.screenshot({path:'docs/screenshots/public-dispatcher.png',animations:'disabled',fullPage:true});
    }
    const navigation=page.getByRole('navigation',{name:'Workspace'});
    for(const label of ['Dispatch','Tracking','Fleet','Drivers','Route planner','Analytics']){
      if(await navigation.getByRole('link',{name:label,exact:true}).count()!==Number(allowed.includes(label))){
        throw new Error(name+' has incorrect navigation for '+label);
      }
    }
    await page.getByRole('link',{name:'Shipments',exact:true}).click();
    await page.locator('.shipment-table tbody a').first().click();
    await page.getByRole('heading',{name:'Shipment timeline'}).waitFor();
    if(name==='Dispatcher'){
      await navigation.getByRole('link',{name:'Tracking',exact:true}).click();
      await page.getByLabel('Map of authorized vehicle GPS positions').waitFor();
      await page.getByRole('button',{name:'Refresh positions'}).click();
      await navigation.getByRole('link',{name:'Route planner'}).click();
      await page.getByRole('button',{name:'Calculate route'}).click();
      await page.getByText('Stop B → Stop A').waitFor();
    }
    await page.getByRole('button',{name:'Sign out'}).click();
    await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
  }
  console.log('HTTPS landing CSS, access-code gate, five roles, mobile driver, shipment timelines, map refresh, route planning and logout verified.');
}finally{
  await browser.close();
}
