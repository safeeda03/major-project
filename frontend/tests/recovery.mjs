import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  const requests = [];
  await page.route('**/api/auth/*', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { message: 'Test response' } });
  });
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/login');
  await page.getByText('Forgot password?', { exact: true }).click();
  const email = 'test@example.test';
  await page.locator('#resetEmail').fill(email);
  await page.getByText('Send verification code').click();
  await page.locator('#code').fill('123456');
  await page.locator('#password').fill('test-new-password');
  await page.locator('#confirmPassword').fill('test-new-password');
  await page.getByRole('button', { name: 'Reset password', exact: true }).click();
  await page.locator('input[name=identifier]').waitFor();
  assert.equal(await page.locator('input[name=identifier]').inputValue(), email);
  assert.equal(await page.locator('#password').inputValue(), '');
  assert.deepEqual(requests, [{ email }, { email, code: '123456', password: 'test-new-password', confirmPassword: 'test-new-password' }]);
  console.log('Web password recovery passed');
} finally {
  await browser?.close();
  server.httpServer.close();
}
