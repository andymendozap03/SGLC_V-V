import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/browser', workers:1, use:{baseURL:'http://localhost:3100', headless:true},
  webServer:{command:'node --env-file=.env.test src/server.js',url:'http://localhost:3100',reuseExistingServer:false},
  reporter:'list'
});
