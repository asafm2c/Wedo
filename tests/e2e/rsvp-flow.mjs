// E2E: dashboard (couple) + RSVP page (guest) in two browser contexts; asserts realtime update.
// Usage: node tests/e2e/rsvp-flow.mjs <token> [baseUrl]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium, devices } = require('playwright');
const [token, base = 'http://localhost:3100'] = process.argv.slice(2);
const shots = new URL('../../docs/screenshots/', import.meta.url).pathname;
const browser = await chromium.launch();
const phone = { ...devices['iPhone 13'] };
const couple = await (await browser.newContext({ ...phone, locale: 'he-IL' })).newPage();
const guest = await (await browser.newContext({ ...phone, locale: 'he-IL' })).newPage();
const errors = [];
for (const p of [couple, guest]) p.on('pageerror', (e) => errors.push(e.message));

await couple.goto(`${base}/demo`);
await couple.waitForSelector('text=אורחים מגיעים');
const before = Number(await couple.locator('[class*=bigNum]').innerText());
await couple.screenshot({ path: shots + 'dashboard.png', fullPage: true });

await guest.goto(`${base}/r/${token}`);
await guest.waitForSelector('text=האם תגיעו לחגוג איתנו?');
await guest.waitForTimeout(900);
await guest.screenshot({ path: shots + 'rsvp-invite.png', fullPage: true });
await guest.getByRole('radio', { name: 'כן, נגיע בשמחה' }).click();
// set to 2 adults + 1 child (quota 3)
const adults = Number(await guest.locator('output').first().innerText());
for (let i = adults; i < 2; i++) await guest.getByRole('button', { name: 'הוספת מבוגרים' }).click();
await guest.getByRole('button', { name: 'הוספת ילדים' }).click();
if (await guest.getByRole('button', { name: 'הוספת ילדים' }).isEnabled()) throw new Error('quota not enforced in UI');
await guest.screenshot({ path: shots + 'rsvp-form.png', fullPage: true });
await guest.getByRole('button', { name: 'אישור הגעה' }).click();
await guest.waitForSelector('text=אישרתם הגעה של 3 אנשים');
await guest.screenshot({ path: shots + 'rsvp-thanks.png', fullPage: true });

await couple.waitForFunction((b) => Number(document.querySelector('[class*=bigNum]')?.textContent) === b + 3, before, { timeout: 5000 });
const after = Number(await couple.locator('[class*=bigNum]').innerText());
await couple.screenshot({ path: shots + 'dashboard-after.png', fullPage: true });

// change answer → decline; dashboard drops by 3
await guest.getByRole('button', { name: 'שינוי תשובה' }).click();
await guest.getByRole('radio', { name: 'לצערנו לא נגיע' }).click();
await guest.waitForSelector('text=תודה שעדכנתם');
await couple.waitForFunction((b) => Number(document.querySelector('[class*=bigNum]')?.textContent) === b, before, { timeout: 5000 });

// reload keeps state (same link reopen)
await guest.reload();
await guest.waitForSelector('text=תודה שעדכנתם');
// dark mode render
const dark = await (await browser.newContext({ ...phone, locale: 'he-IL', colorScheme: 'dark' })).newPage();
await dark.goto(`${base}/r/${token}`); await dark.waitForTimeout(800);
await dark.screenshot({ path: shots + 'rsvp-dark.png', fullPage: true });
await browser.close();
if (errors.length) throw new Error('page errors: ' + errors.join('; '));
console.log(JSON.stringify({ before, after, delta: after - before, ok: true }));
