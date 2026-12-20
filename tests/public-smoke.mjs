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
  ['Warehouse operator','Warehouse operations',[]],
  ['Customer','My shipments',[]],
  ['Fleet administrator','Fleet command center',['Dispatch','Tracking','Fleet','Drivers','Route planner','Analytics']],
];
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(60_000);
  const sampleTitle='Evaluator dock verification '+Date.now();
  let sampleTracking=process.env.ROUTESPHERE_EXISTING_SAMPLE??'';
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(path.startsWith('/api/')&&!response.ok())console.error(path+' returned HTTP '+response.status());
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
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
    await page.goto(url+'/sign-in',{waitUntil:'domcontentloaded'});
    await page.waitForLoadState('networkidle');
    await page.getByRole('radio',{name:new RegExp(name)}).check();
    const authResponse=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/auth/demo');
    await page.getByRole('button',{name:'Enter demo workspace'}).click();
    const signedIn=await authResponse;
    if(!signedIn.ok())throw new Error(name+' demo sign-in returned HTTP '+signedIn.status());
    await page.getByRole('heading',{name:heading}).waitFor();
    console.log('Public '+name+' dashboard verified');
    await page.getByRole('heading',{name:'Recent shipments'}).waitFor();
    if(name==='Driver')await page.getByRole('button',{name:'Toggle navigation'}).click();
    if(process.env.ROUTESPHERE_CAPTURE_PUBLIC==='1'&&name==='Dispatcher'){
      await page.screenshot({path:'docs/screenshots/public-dispatcher.png',animations:'disabled',fullPage:true});
    }
    const navigation=page.getByRole('navigation',{name:'Workspace'});
    for(const label of ['Dispatch','Tracking','Fleet','Drivers','Route planner','Analytics']){
      if(await navigation.getByRole('link',{name:label,exact:true}).count()!==Number(allowed.includes(label))){
        throw new Error(name+' has incorrect navigation for '+label);
      }
    }
    await navigation.getByRole('link',{name:'Shipments',exact:true}).click();
    if(name==='Dispatcher'&&!sampleTracking&&process.env.ROUTESPHERE_VERIFY_WRITES==='1'){
      await page.getByText('New shipment',{exact:true}).click();
      await page.getByLabel('Shipment name').fill(sampleTitle);
      await page.getByLabel('Pickup address').fill('Synthetic receiving dock');
      await page.getByLabel('Destination',{exact:true}).fill('Synthetic delivery destination');
      await page.locator('select[name="warehouse"]').selectOption({label:'Central distribution hub'});
      await page.getByLabel('Weight (kg)').fill('20');
      await page.getByLabel('Volume (m³)').fill('1');
      const now=new Date();
      const cutoff=new Date(now.getTime()+(60-now.getTimezoneOffset())*60_000).toISOString().slice(0,16);
      await page.getByLabel('Delivery window ends',{exact:true}).fill(cutoff);
      await page.getByRole('button',{name:'Create shipment'}).click();
      sampleTracking=await page.getByRole('row').filter({hasText:sampleTitle}).locator('small').innerText();
    }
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
    if(name==='Warehouse operator'){
      let mustApprove=false;
      async function openWarehouseLink(label){
        const href=await navigation.getByRole('link',{name:label,exact:true}).getAttribute('href');
        if(!href)throw new Error('Missing warehouse navigation for '+label);
        await page.goto(url+href,{waitUntil:'domcontentloaded'});
      }
      for(const label of ['Receiving','Loading','Outgoing shipments','Exceptions']){
        await openWarehouseLink(label);
        await page.getByRole('heading',{name:label+' queue'}).waitFor();
      }
      if(sampleTracking){
        await openWarehouseLink('Receiving');
        await page.locator('.queue-tally').waitFor();
        const incoming=page.locator('.queue-list article').filter({hasText:sampleTracking});
        if(await incoming.count()){
          await incoming.getByRole('button',{name:'Confirm receipt'}).click();
          await incoming.waitFor({state:'hidden'});
        }
        await openWarehouseLink('Loading');
        await page.locator('.queue-tally').waitFor();
        mustApprove=await page.locator('.queue-list article').filter({hasText:sampleTracking}).count()>0;
      }
      await openWarehouseLink('Assistant');
      const question=sampleTracking?'Load '+sampleTracking:'Show verification example with no matching tracking number';
      const history=page.locator('.chat-history');
      await history.waitFor();
      if(!sampleTracking||mustApprove){
        await page.getByLabel('Your question').fill(question);
        await page.getByRole('button',{name:'Send message'}).click();
        await history.getByText(question,{exact:true}).first().waitFor();
      }
      if(sampleTracking){
        const turns=history.getByRole('article').filter({hasText:question});
        if(mustApprove)await turns.getByRole('button',{name:'Approve loading'}).last().click();
        await turns.getByText('Action approved.',{exact:true}).first().waitFor();
        await openWarehouseLink('Outgoing shipments');
        await page.locator('.queue-list article').filter({hasText:sampleTracking}).getByText('ready for dispatch',{exact:true}).waitFor();
      }
    }
    await page.getByRole('button',{name:'Sign out'}).click();
    await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
  }
  console.log('HTTPS landing CSS, access-code gate, five roles, mobile driver, shipment timelines, map refresh, route planning and logout verified.');
  if(sampleTracking)console.log('Synthetic shipment '+sampleTracking+' was verified in the outgoing queue with a saved approval.');
}finally{
  await browser.close();
}
