/**
 * Synthetic demo wedding: 350 guest records, varied categories/statuses. NO real people or numbers:
 * phones use the 055-5xxxxxx range and names are generated. Prints sample RSVP links.
 * Usage: DATABASE_URL=... tsx src/seed.ts
 */
import { connect } from './db.js';
import { issueToken } from './messaging.js';

const FIRST = ['נועם', 'יעל', 'איתי', 'מאיה', 'עומר', 'שירה', 'דניאל', 'תמר', 'אורי', 'רוני', 'אלון', 'הילה', 'גיל', 'ליאור', 'עדי', 'יונתן', 'נטע', 'אביב', 'שני', 'רועי'];
const LAST = ['כהן', 'לוי', 'מזרחי', 'פרץ', 'ביטון', 'אברהם', 'פרידמן', 'דהן', 'אזולאי', 'שפירא', 'גולן', 'ברק', 'רוזן', 'חדד', 'סגל'];
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;

export async function seedDemo(db = connect()) {
  const groom = (await db.query(`insert into auth.users(phone) values ('+972555000001') on conflict (phone) do update set phone=excluded.phone returning id`)).rows[0].id;
  const bride = (await db.query(`insert into auth.users(phone) values ('+972555000002') on conflict (phone) do update set phone=excluded.phone returning id`)).rows[0].id;
  const ws = (await db.query(`insert into wedding_workspaces(name, created_by) values ('נועה ואור — דמו', $1) returning id`, [groom])).rows[0].id;
  await db.query(`insert into workspace_members(workspace_id,user_id,role,relation,side) values ($1,$2,'OWNER','groom','groom'), ($1,$3,'CO_OWNER','bride','bride')`, [ws, groom, bride]);
  const cats = ['משפחה של החתן', 'משפחה של הכלה', 'חברים של החתן', 'חברות של הכלה', 'חברים מהצבא', 'חברים מהעבודה', 'חברים משותפים'];
  const catIds: string[] = [];
  for (const [i, c] of cats.entries()) catIds.push((await db.query(`insert into guest_categories(workspace_id,name,sort) values ($1,$2,$3) returning id`, [ws, c, i])).rows[0].id);
  const starts = new Date(Date.now() + 38 * 86400_000); starts.setUTCHours(16, 30, 0, 0);
  const ev = (await db.query(
    `insert into events(workspace_id,title,bride_name,groom_name,starts_at,reception_at,chuppah_at,venue_name,venue_address,venue_lat,venue_lng)
     values ($1,'החתונה של נועה ואור','נועה','אור',$2,$2,$3,'גן הזית','מושב בן שמן',31.9536,34.9245) returning id`,
    [ws, starts, new Date(starts.getTime() + 75 * 60_000)])).rows[0].id;
  await db.query(`insert into call_campaigns(event_id, workspace_id, enabled, budget_agorot, approved_by) values ($1,$2,true,50000,$3)`, [ev, ws, groom]);
  const ids: string[] = [];
  for (let i = 0; i < 350; i++) {
    const side = i % 2 ? 'bride' : 'groom';
    const family = rnd() < 0.45;
    const name = family ? `משפחת ${pick(LAST)}` : `${pick(FIRST)} ${pick(LAST)}`;
    const max = family ? 2 + Math.floor(rnd() * 3) : rnd() < 0.6 ? 2 : 1;
    const r = rnd();
    const status = r < 0.48 ? 'attending' : r < 0.6 ? 'declined' : r < 0.68 ? 'maybe' : 'pending';
    const adults = status === 'attending' ? Math.max(1, Math.min(max, family ? 2 : max)) : 0;
    const children = status === 'attending' && family ? Math.min(max - adults, Math.floor(rnd() * 3)) : 0;
    const sent = rnd() < 0.93;
    const g = (await db.query(
      `insert into guest_groups(workspace_id,event_id,display_name,side,max_attendees,rsvp_status,adults,children,invitation_status,invitation_sent_at,responded_at,reminders_sent,last_contact_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$10) returning id`,
      [ws, ev, name, side, max, sent ? status : 'pending', sent ? adults : 0, sent ? children : 0, sent ? (rnd() < 0.95 ? 'delivered' : 'failed') : 'not_sent',
       sent ? new Date(Date.now() - (10 + rnd() * 8) * 86400_000) : null, sent && status !== 'pending' ? new Date(Date.now() - rnd() * 10 * 86400_000) : null, sent && status === 'pending' ? 1 + Math.floor(rnd() * 2) : 0])).rows[0].id;
    const e164 = `+97255${String(5000000 + i).padStart(7, '0')}`;
    await db.query(`insert into guest_phone_numbers(workspace_id,group_id,raw,e164) values ($1,$2,$3,$3)`, [ws, g, e164]);
    await db.query(`insert into guest_sources(workspace_id,group_id,added_by,source) values ($1,$2,$3,'demo')`, [ws, g, side === 'groom' ? groom : bride]);
    await db.query(`insert into guest_category_links(workspace_id,group_id,category_id) values ($1,$2,$3)`, [ws, g, catIds[(side === 'groom' ? [0, 2, 4, 5, 6] : [1, 3, 5, 6])[Math.floor(rnd() * (side === 'groom' ? 5 : 4))]!]]);
    await db.query(`insert into communication_consents(workspace_id,group_id,channel,status,basis) values ($1,$2,'sms','attested','couple_attestation')`, [ws, g]);
    if (status !== 'pending' && sent) await db.query(`insert into rsvp_history(workspace_id,group_id,status,adults,children,via,created_at) select $1,$2,$3,$4,$5,'web',responded_at from guest_groups where id=$2`, [ws, g, status, adults, children]);
    ids.push(g);
  }
  const pendingIds = (await db.query(`select id, display_name from guest_groups where event_id=$1 and rsvp_status='pending' limit 3`, [ev])).rows;
  const links: { name: string; token: string; groupId: string }[] = [];
  for (const p of pendingIds) links.push({ name: p.display_name, token: await issueToken(db, ws, p.id), groupId: p.id });
  return { workspaceId: ws as string, eventId: ev as string, links };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = connect();
  seedDemo(db).then((r) => { console.log(JSON.stringify(r, null, 2)); return db.end(); });
}
