const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto('http://localhost:1420', { waitUntil: 'networkidle2' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'screenshots/01-welcome.png' });

  // Click first activity button (assets)
  await page.click('aside[class*="activity"] button:first-child, nav[class*="activity"] button:first-child, div[class*="w-12"] button:first-child');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'screenshots/02-assets.png' });

  // Click second button (AI services)
  const buttons = await page.$$('button');
  if (buttons.length > 1) {
    await buttons[1].click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'screenshots/03-ai-services.png' });
  }

  if (buttons.length > 2) {
    await buttons[2].click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'screenshots/04-tasks.png' });
  }

  if (buttons.length > 3) {
    await buttons[3].click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'screenshots/05-tags.png' });
  }

  if (buttons.length > 4) {
    await buttons[4].click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'screenshots/06-plugins.png' });
  }

  await browser.close();
  console.log('Done');
})();
