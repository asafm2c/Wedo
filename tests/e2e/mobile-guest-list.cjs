// E2E on the Expo web build (in-memory backend): guest list search/filter, manual RSVP, bulk category, remove,
// then "+ הוספה" → swipe → review → back to the list with the new guests.
// Usage: serve `expo export --platform web` output, then: node tests/e2e/mobile-guest-list.cjs [url] [shotsDir]
const { execSync } = require('child_process');
const { chromium, devices } = require(execSync('npm root -g').toString().trim() + '/playwright');
const [url = 'http://localhost:3200/', shots = __dirname + '/../../docs/screenshots/'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'], locale: 'he-IL' })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const assert = (c, m) => { if (!c) throw new Error(m); };
  const results = async () => Number((await p.getByText(/^\d+ תוצאות$/).innerText()).split(' ')[0]);
  const chip = (re) => p.getByRole('button', { name: re }).first();
  const search = p.getByLabel('חיפוש מוזמנים');
  const row = (name) => p.locator(`[aria-label^="${name},"]`).first();

  await p.goto(url); await p.waitForSelector('text=מוזמנים');
  const total = await results();
  assert(total === 350, 'seeded total ' + total);
  await p.screenshot({ path: shots + 'guests-list.png' });

  // Status chip count must equal the filtered result count.
  const attendingChip = chip(/^מאשרים · \d+$/);
  const chipN = Number((await attendingChip.innerText()).split('·')[1]);
  await attendingChip.click(); await p.waitForTimeout(200);
  assert(await results() === chipN, 'attending chip vs results');
  await chip(/^הכל · \d+$/).click();

  // Search (Hebrew, partial).
  await search.fill('אבא'); await p.waitForTimeout(250);
  assert(await results() >= 1, 'search אבא');
  await row('אבא').click();
  await p.waitForSelector('text=אישור הגעה');
  await p.getByRole('radio', { name: 'מגיעים', exact: true }).click();
  await p.getByLabel('הוספת מבוגרים').click();
  await p.screenshot({ path: shots + 'guests-sheet.png' });
  await p.getByText('שמירת שינוי ידני').click();
  await p.waitForSelector('text=נשמר ✓');
  await p.getByRole('button', { name: 'סגירה' }).last().click(); await p.waitForTimeout(300);
  assert((await row('אבא').getAttribute('aria-label')).includes('מאשרים') || (await row('אבא').innerText()).includes('מגיעים'), 'row shows attending');

  // Bulk: long-press two rows → category.
  await search.fill('אביב'); await p.waitForTimeout(250);
  const nAviv = await results(); assert(nAviv >= 2, 'need ≥2 אביב');
  const rows = p.locator('[aria-label^="אביב"]');
  const n1 = (await rows.nth(0).getAttribute('aria-label')).split(',')[0];
  const n2 = (await rows.nth(1).getAttribute('aria-label')).split(',')[0];
  await rows.nth(0).click({ delay: 700 }); await p.waitForSelector('text=1 נבחרו');
  await rows.nth(1).click(); await p.waitForSelector('text=2 נבחרו');
  await p.screenshot({ path: shots + 'guests-bulk.png' });
  await p.getByText('קטגוריה', { exact: true }).click();
  await p.waitForSelector('text=הוספת קטגוריה ל-2 מוזמנים');
  await p.getByRole('dialog').getByRole('button', { name: 'חברים מהצבא' }).or(p.getByRole('button', { name: 'חברים מהצבא' }).last()).first().click();
  await p.waitForTimeout(300);
  await search.fill('');
  await chip(/^חברים מהצבא/).click(); await p.waitForTimeout(250);
  for (const n of [n1, n2]) assert(await p.locator(`[aria-label^="${n},"]`).count() >= 1, n + ' not in category filter');
  await chip(/^חברים מהצבא/).click();

  // Remove one guest from its sheet.
  await search.fill(n1); await p.waitForTimeout(250);
  await row(n1).click(); await p.waitForSelector('text=הסרה מהאירוע');
  await p.getByText('הסרה מהאירוע').click();
  await p.getByText('הסרה', { exact: true }).last().click(); await p.waitForTimeout(400);
  await search.fill(''); await p.waitForTimeout(250);
  assert(await results() === total - 1, 'after remove ' + await results());

  // Import from the list: swipe → review → back to list.
  await p.getByLabel('הוספה מאנשי קשר').click();
  await p.waitForSelector('text=מי מוזמן?');
  const press = async (label) => { await p.getByLabel(label, { exact: true }).click(); await p.waitForTimeout(350); };
  await press('הזמנה'); await press('דילוג'); await press('הזמנה'); await press('הזמנה');
  await p.getByText('המשך (3)').click();
  await p.waitForSelector('text=סקירה לפני שמירה');
  await p.getByRole('radio', { name: 'אדם נפרד' }).click();
  await p.getByRole('button', { name: 'הוספה לרשימה (3)' }).click();
  await p.waitForSelector('text=נוספו לרשימה המשותפת');
  await p.getByRole('button', { name: /חזרה לרשימה|סיום|לרשימת המוזמנים/ }).first().click();
  await search.waitFor();
  await p.waitForTimeout(400);
  const after = await results();
  assert(after === total - 1 + 2, 'after import ' + after);
  await search.fill('מיכל אברהם'); await p.waitForTimeout(250);
  assert(await results() === 1, 'imported guest visible');
  await b.close();
  if (errs.length) throw new Error('page errors: ' + errs.join('; '));
  console.log(JSON.stringify({ ok: true, total, afterRemove: total - 1, afterImport: after }));
})().catch((e) => { console.error(e.message); process.exit(1); });
