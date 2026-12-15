import { defineConfig as definirConfiguracion } from '@playwright/test';
export default definirConfiguracion({
  testDir:'./tests/browser', outputDir:'./var/pruebas/playwright', workers:1, use:{baseURL:'http://localhost:3100', headless:true},
  webServer:{command:`"${process.env.SGLC_PYTHON || 'python'}" -m scripts.servidor_pruebas`,url:'http://localhost:3100',reuseExistingServer:false},
  reporter:'list'
});
