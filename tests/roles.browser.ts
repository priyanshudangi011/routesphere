import { expect, test } from '@playwright/test';

const roles=[
  {name:'Dispatcher',heading:'Dispatch overview',fleet:true},
  {name:'Driver',heading:'My delivery route',fleet:false},
  {name:'Warehouse operator',heading:'Warehouse handoffs',fleet:false},
  {name:'Customer',heading:'My shipments',fleet:false},
  {name:'Fleet administrator',heading:'Fleet command center',fleet:true},
];

for(const role of roles){
  test(role.name+' sees authorized records and can sign out',async({page})=>{
    await page.goto('/sign-in');
    await page.getByRole('radio',{name:new RegExp(role.name)}).check();
    await page.getByRole('button',{name:'Enter demo workspace'}).click();
    await expect(page.getByRole('heading',{name:role.heading})).toBeVisible();
    if(role.fleet)await expect(page.getByRole('link',{name:'Fleet',exact:true})).toBeVisible();
    else await expect(page.getByRole('link',{name:'Fleet',exact:true})).toHaveCount(0);
    await page.getByRole('link',{name:'Shipments',exact:true}).click();
    const first=page.getByRole('row').nth(1).getByRole('link');
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.getByRole('heading',{name:'Shipment timeline'})).toBeVisible();
    if(role.name==='Customer'){
      await page.goto('/workspace/fleet');
      await expect(page.getByRole('heading',{name:'Access denied'})).toBeVisible();
    }
    await page.getByRole('button',{name:'Sign out'}).click();
    await expect(page.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();
  });
}

test('dispatcher plans a route and views fleet positions',async({page})=>{
  await page.goto('/sign-in');
  await page.getByRole('button',{name:'Enter demo workspace'}).click();
  await page.getByRole('link',{name:'Route planner'}).click();
  await page.getByRole('button',{name:'Calculate route'}).click();
  await expect(page.getByText('Stop B → Stop A')).toBeVisible();
  await page.getByRole('link',{name:'Tracking',exact:true}).click();
  await expect(page.getByLabel('Map of authorized vehicle GPS positions')).toBeVisible();
});
