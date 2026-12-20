import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const [phase,mode='local']=process.argv.slice(2);
if(!['before','after'].includes(phase))throw new Error('Choose before or after.');
const access=mode==='public'?JSON.parse(await readFile('.routesphere-demo-access','utf8')):null;
const base=access?.url??'http://localhost:3311';
const roles=[
  ['Dispatcher','dispatch','Dispatch overview','DISPATCHER'],
  ['Driver','driver','My delivery route','DRIVER'],
  ['Warehouse operator','warehouse','Warehouse handoffs','WAREHOUSE_OPERATOR'],
  ['Customer','customer','My shipments','CUSTOMER'],
  ['Fleet administrator','fleet','Fleet command center','FLEET_ADMIN'],
];
const destination='docs/screenshots/workspace-'+phase;
await mkdir(destination,{recursive:true});
const browser=await chromium.launch();
try{
  for(const [role,key,heading,roleId] of roles){
    if(process.env.ROUTESPHERE_CAPTURE_ROLE&&process.env.ROUTESPHERE_CAPTURE_ROLE!==key)continue;
    const page=await browser.newPage({viewport:{width:key==='driver'?430:1440,height:960}});
    if(access){
      const unlocked=await page.request.post(base+'/evaluator-unlock',{
        form:{code:access.password,role:roleId},headers:{Origin:base},maxRedirects:0,timeout:60_000,
      });
      if(unlocked.status()!==303)throw new Error('Public evaluator gate did not accept the access request.');
      const login=await page.request.post(base+'/api/v1/auth/demo',{data:{role:roleId},headers:{Origin:base},timeout:60_000});
      if(!login.ok())throw new Error(role+' demo sign-in failed with HTTP '+login.status());
      const {token}=await login.json();
      await page.addInitScript(accessToken=>sessionStorage.setItem('route-access',accessToken),token);
      await page.goto(base+'/workspace',{waitUntil:'domcontentloaded',timeout:60_000});
    }else{
      await page.goto(base+'/sign-in',{waitUntil:'domcontentloaded',timeout:60_000});
      await page.waitForLoadState('networkidle');
      await page.getByRole('radio',{name:new RegExp(role)}).check();
      await page.getByRole('button',{name:'Enter demo workspace'}).click();
    }
    await page.getByRole('heading',{name:phase==='after'&&key==='warehouse'?'Warehouse operations':heading,exact:true}).waitFor();
    await page.getByRole('heading',{name:phase==='before'?'Recent shipments':key==='warehouse'?'Dock activity':'Recent shipments'}).waitFor();
    await page.screenshot({path:destination+'/'+key+'.png',fullPage:true,animations:'disabled'});
    if(phase==='after'&&key==='warehouse'){
      await page.getByRole('navigation',{name:'Workspace'}).getByRole('link',{name:'Receiving',exact:true}).click();
      await page.getByRole('heading',{name:'Receiving queue'}).waitFor();
      await page.screenshot({path:destination+'/receiving.png',fullPage:true,animations:'disabled'});
      const reference=process.env.ROUTESPHERE_EXISTING_SAMPLE;
      if(reference){
        await page.goto(base+'/workspace/outgoing',{waitUntil:'domcontentloaded',timeout:60_000});
        await page.locator('.queue-list article').filter({hasText:reference}).getByText('ready for dispatch',{exact:true}).waitFor({timeout:60_000});
        await page.goto(base+'/workspace/assistant',{waitUntil:'domcontentloaded',timeout:60_000});
        const saved=page.locator('.chat-turn').filter({hasText:'Load '+reference}).filter({hasText:'Action approved.'});
        await saved.getByText('Action approved.',{exact:true}).waitFor({timeout:60_000});
        await saved.screenshot({path:destination+'/approved-loading.png',animations:'disabled'});
        console.log(reference+' was visible in outgoing shipments with its saved approved action.');
      }
    }
    if(phase==='after'&&key==='dispatch'){
      await page.getByRole('navigation',{name:'Workspace'}).getByRole('link',{name:'Tracking',exact:true}).click();
      await page.getByLabel('Map of authorized vehicle GPS positions').waitFor();
      await page.screenshot({path:destination+'/tracking.png',fullPage:true,animations:'disabled'});
    }
    await page.close();
    console.log(phase+' '+role+' dashboard captured');
  }
}finally{
  await browser.close();
}
