import { chromium } from '@playwright/test';

const browser=await chromium.launch();
const website=process.env.ROUTESPHERE_SCREENSHOT_ORIGIN??'http://localhost:3310';
const folder='docs/screenshots/';
async function shot(page,name){
  await page.screenshot({path:folder+name+'.png',animations:'disabled',fullPage:true});
}
try{
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  await page.goto(website);
  await page.getByRole('heading',{name:/keep deliveries/i}).waitFor();
  await shot(page,'landing');
  await page.goto(website+'/sign-in');
  await page.getByRole('heading',{name:'Choose a role'}).waitFor();
  await shot(page,'role-selection');
  for(const [role,heading,name] of [
    ['Dispatcher','Dispatch overview','dispatcher'],
    ['Driver','My delivery route','driver-mobile'],
    ['Warehouse operator','Warehouse handoffs','warehouse'],
    ['Customer','My shipments','customer'],
    ['Fleet administrator','Fleet command center','fleet-administration'],
  ]){
    const view=await browser.newPage({viewport:name==='driver-mobile'?{width:390,height:844}:{width:1366,height:900}});
    await view.goto(website+'/sign-in');
    await view.getByRole('radio',{name:new RegExp(role)}).check();
    await view.getByRole('button',{name:'Enter demo workspace'}).click();
    await view.getByRole('heading',{name:heading}).waitFor();
    await view.getByRole('heading',{name:'Shipment status'}).waitFor();
    await shot(view,name);
    if(role==='Dispatcher'){
      await view.getByRole('link',{name:'Shipments',exact:true}).click();
      await view.getByRole('row').nth(1).waitFor();
      const tracking=await view.getByRole('row').nth(1).locator('small').innerText();
      await shot(view,'shipments');
      await view.getByRole('link',{name:'Tracking',exact:true}).click();
      await view.getByLabel('Map of authorized vehicle GPS positions').waitFor();
      await shot(view,'tracking');
      await view.getByRole('link',{name:'Route planner'}).click();
      await view.getByRole('button',{name:'Calculate route'}).click();
      await view.getByText('Stop B → Stop A').waitFor();
      await shot(view,'route-optimization');
      await view.getByRole('link',{name:'Assistant',exact:true}).click();
      await view.getByLabel('Tracking number').fill(tracking);
      await view.getByRole('button',{name:'Look up shipment'}).click();
      await view.getByText('deterministic-mock',{exact:true}).waitFor();
      await shot(view,'assistant');
    }
    await view.close();
  }
} finally {
  await browser.close();
}
