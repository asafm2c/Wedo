import 'server-only';
import { asAnon } from './db';
import { isWellFormedToken } from '@wedo/shared/server';

export interface RsvpView {
  guest: { display_name: string; max_attendees: number; rsvp_status: 'pending' | 'attending' | 'declined' | 'maybe'; adults: number; children: number; dietary: string | null; note: string | null };
  event: { bride_name: string; groom_name: string; starts_at: string; reception_at: string | null; chuppah_at: string | null; timezone: string; venue_name: string | null; venue_address: string | null; venue_lat: number | null; venue_lng: number | null; allow_children: boolean; status: string; closes_at: string; design: any };
}

export async function getRsvp(token: string): Promise<RsvpView | { error: string }> {
  if (!isWellFormedToken(token)) return { error: 'not_found' };
  return asAnon(async (c) => (await c.query('select rsvp_get($1) r', [token])).rows[0].r);
}
