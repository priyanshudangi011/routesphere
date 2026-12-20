import { expect, test } from '@playwright/test';

const roles=[
  {name:'Dispatcher',heading:'Dispatch overview',fleet:true},
  {name:'Driver',heading:'My delivery route',fleet:false},
  {name:'Warehouse operator',heading:'Warehouse operations',fleet:false},
  {name:'Customer',heading:'My shipments',fleet:false},
  {name:'Fleet administrator',heading:'Fleet command center',fleet:true},
];

test('landing and gated evaluator form render with production assets',async({page})=>{
  await page.setExtraHTTPHeaders({'x-route-evaluator':'locked'});
  await page.goto('/');
  await expect(page.locator('.hero')).toHaveCSS('display','grid');
  await page.getByRole('link',{name:'Live demo'}).first().click();
  await expect(page.getByRole('heading',{name:'Evaluator sign-in'})).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(5);
  await expect(page.getByLabel('Access code')).toHaveAttribute('type','password');
  await expect(page.getByRole('button',{name:'Unlock demo'})).toBeVisible();
  await expect(page.getByLabel('Password',{exact:true})).toHaveCount(0);
});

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

test('warehouse can open all four queues, search and persist its theme',async({page})=>{
  await page.goto('/sign-in');
  await page.getByRole('radio',{name:/Warehouse operator/}).check();
  await page.getByRole('button',{name:'Enter demo workspace'}).click();
  await expect(page.getByRole('heading',{name:'Dock activity'})).toBeVisible();
  for(const label of ['Receiving','Loading','Outgoing shipments','Exceptions']){
    await page.getByRole('navigation',{name:'Workspace'}).getByRole('link',{name:label,exact:true}).click();
    await expect(page.getByRole('heading',{name:label+' queue'})).toBeVisible();
  }
  await page.getByRole('button',{name:'Use dark mode'}).click();
  await page.reload();
  await expect(page.locator('.workbench')).toHaveAttribute('data-theme','dark');
  const search=page.getByRole('searchbox',{name:'Search workspace'});
  await search.fill('RS-');
  await search.press('Enter');
  await expect(page.getByRole('searchbox',{name:'Search shipments'})).toHaveValue('RS-');
  await page.getByRole('button',{name:'Notifications'}).click();
  await expect(page.getByRole('heading',{name:'Shipment alerts'})).toBeVisible();
  await page.getByRole('button',{name:'Profile menu'}).click();
  await page.getByRole('button',{name:'Switch evaluator role'}).click();
  await expect(page.getByRole('heading',{name:'Choose a role'})).toBeVisible();
});
