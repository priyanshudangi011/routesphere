import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'./tests',
  testMatch:'*.browser.ts',
  workers:1,
  use:{baseURL:process.env.ROUTESPHERE_BROWSER_ORIGIN??'http://localhost:3310',channel:process.env.ROUTESPHERE_BROWSER_CHANNEL,trace:'retain-on-failure'},
});
