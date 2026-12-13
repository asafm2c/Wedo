import type { GuestRow, RsvpStatusV } from '@wedo/shared';

export interface Category { id: string; name: string; color: string }

export class VersionConflictError extends Error { constructor() { super('version_conflict'); } }

/** Couple-side guest list contract. Supabase impl = guest_list_v + set_rsvp_manual / set_group_category / remove_guests (migrations/0005). */
export interface GuestApi {
  list(): Promise<{ guests: GuestRow[]; categories: Category[] }>;
  setRsvp(id: string, status: RsvpStatusV, adults: number, children: number, expectedVersion: number): Promise<number>;
  setCategory(ids: string[], categoryId: string, add: boolean): Promise<void>;
  remove(ids: string[]): Promise<number>;
  /** Realtime: called whenever data changes (other partner, guest RSVP). Returns unsubscribe. */
  subscribe(cb: () => void): () => void;
}
