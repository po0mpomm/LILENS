import { chromium } from 'playwright';

const URL = process.env.E2E_URL || 'http://127.0.0.1:4173';

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];

  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.getByText('AMBROSEVALLEY').first().waitFor({ timeout: 10000 });

  await page.getByRole('button', { name: 'SIGHTLINE' }).click();
  await page.getByText('360° TERRAIN SIGHTLINE').waitFor({ timeout: 5000 });

  await page.getByRole('button', { name: 'STORM SIM' }).click();
  await page.getByText('STORM SANDBOX').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'STORM SIM' }).click();

  await page.getByRole('button', { name: 'REPLAY' }).click();
  await page.getByText('NO MATCH SELECTED FOR REPLAY').waitFor({ timeout: 5000 });

  await page.getByRole('button', { name: '2D', exact: true }).click();
  await page.getByText('LILA BLACK // 2D').waitFor({ timeout: 5000 });

  await browser.close();

  if (errors.length > 0) {
    console.error('E2E failed with errors:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log('E2E SMOKE PASSED (0 page/console errors)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
