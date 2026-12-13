// E2E on the Expo web build: swipe/buttons → review (dedup + conflict decision) → commit.
// Usage: serve the `expo export --platform web` output, then: node tests/e2e/mobile-import-flow.cjs [url] [shotsDir]
const { execSync } = require('child_process');
const { chromium, devices } = require(execSync('npm root -g').toString().trim() + '/playwright');
const [url = 'http://localhost:3200/', shots = __dirname + '/../../docs/screenshots/'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'], locale: 'he-IL' })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const assert = (c, m) => { if (!c) throw new Error(m); };
  await p.goto(url); await p.getByLabel('הוספה מאנשי קשר').click(); await p.waitForSelector('text=מי מוזמן?');
  const press = async (label) => { await p.getByLabel(label, { exact: true }).click(); await p.waitForTimeout(350); };
  await press('הזמנה');   // דנה לוי  → partner has this number as "משפחת לוי" → conflict
  await press('דילוג');   // יוסי מזרחי
  await press('הזמנה');   // אבא → partner has same name → auto-link
  await press('הזמנה');   // מיכל אברהם → new
  await p.getByText('המשך (3)').click();
  await p.waitForSelector('text=סקירה לפני שמירה');
  const tile = async (label) => Number(await p.getByText(label, { exact: true }).locator('xpath=preceding-sibling::*[1]').innerText());
  assert(await tile('חדשים') === 1, 'new should be 1');
  assert(await tile('כבר ברשימה') === 1, 'existing should be 1');
  assert(await tile('צריך החלטה') === 1, 'unresolved should be 1');
  const btn = p.getByRole('button', { name: 'נותרה החלטה אחת' });
  assert(await btn.isDisabled(), 'commit must be blocked while a decision is pending');
  await p.screenshot({ path: shots + 'import-review.png' });
  await p.getByRole('radio', { name: 'אדם נפרד' }).click();
  await p.getByRole('button', { name: 'הוספה לרשימה (3)' }).click();
  await p.waitForSelector('text=נוספו לרשימה המשותפת');
  const summary = await p.getByText(/מוזמנים חדשים/).innerText();
  assert(summary.includes('2 מוזמנים חדשים') && summary.includes('1 אוחדו'), 'summary: ' + summary);
  await p.screenshot({ path: shots + 'import-done.png' });
  await b.close();
  if (errs.length) throw new Error('page errors: ' + errs.join('; '));
  console.log(JSON.stringify({ ok: true, summary }));
})().catch((e) => { console.error(e.message); process.exit(1); });
