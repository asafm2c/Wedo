import { toCsv } from '@wedo/shared';
import type pg from 'pg';

export type ReportKind = 'all' | 'attending' | 'declined' | 'pending' | 'venue';

/**
 * Export runs on a connection already scoped to the requesting user (RLS role + JWT sub),
 * so a CONTRIBUTOR only ever exports rows they can read. The 'guests.export' capability is checked first (TEST 22).
 * The venue report omits phones and private notes (data minimization).
 */
export async function exportGuests(c: pg.PoolClient, workspaceId: string, eventId: string, kind: ReportKind): Promise<string> {
  const ok = (await c.query(`select has_cap($1,'guests.export') ok`, [workspaceId])).rows[0].ok;
  if (!ok) throw new Error('forbidden');
  const where = kind === 'all' || kind === 'venue' ? '' : `and g.rsvp_status = '${kind === 'attending' ? 'attending' : kind === 'declined' ? 'declined' : 'pending'}'`;
  const rows = (await c.query(
    `select g.display_name, g.side, g.rsvp_status, g.adults, g.children, g.max_attendees, g.dietary, g.notes,
            (select e164 from guest_phone_numbers p where p.group_id = g.id order by is_primary desc limit 1) phone,
            (select string_agg(gc.name, ', ') from guest_category_links l join guest_categories gc on gc.id = l.category_id where l.group_id = g.id) categories
       from guest_groups g where g.event_id = $1 and g.deleted_at is null ${kind === 'venue' ? "and g.rsvp_status = 'attending'" : where}
      order by g.side, g.display_name`, [eventId])).rows;
  const he: Record<string, string> = { attending: 'מגיע', declined: 'לא מגיע', maybe: 'מתלבט', pending: 'טרם ענה', groom: 'חתן', bride: 'כלה', shared: 'משותף' };
  const data = rows.map((r) => ({ ...r, side: he[r.side], rsvp_status: he[r.rsvp_status], total: r.adults + r.children }));
  if (kind === 'venue')
    return toCsv(data, [{ key: 'display_name', header: 'שם' }, { key: 'adults', header: 'מבוגרים' }, { key: 'children', header: 'ילדים' }, { key: 'total', header: 'סה"כ' }, { key: 'dietary', header: 'הערות תזונה' }]);
  return toCsv(data, [
    { key: 'display_name', header: 'שם' }, { key: 'phone', header: 'טלפון', phone: true }, { key: 'side', header: 'צד' }, { key: 'categories', header: 'קטגוריות' },
    { key: 'rsvp_status', header: 'סטטוס' }, { key: 'adults', header: 'מבוגרים' }, { key: 'children', header: 'ילדים' }, { key: 'max_attendees', header: 'מכסה' },
    { key: 'dietary', header: 'תזונה' }, { key: 'notes', header: 'הערות' },
  ]);
}
