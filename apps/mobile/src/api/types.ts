import type { CommitRow } from '@wedo/shared';

export interface PhoneMatch { e164: string; groupId: string; displayName: string | null; addedByMe: boolean }
export interface CommitResult { created: number; linked: number; already_linked: number; replayed?: boolean }
export type Side = 'groom' | 'bride' | 'shared';
export type ImportSource = 'ios_contacts' | 'android_contacts' | 'csv' | 'paste' | 'vcf' | 'manual';

/** Backend contract for import. Implementations: Supabase RPC (prod) and in-memory (web preview / tests). */
export interface ImportApi {
  matchPhones(e164s: string[]): Promise<PhoneMatch[]>;
  /** sessionId is the idempotency key: retrying with the same id never duplicates guests. */
  commit(sessionId: string, source: ImportSource, side: Side, rows: CommitRow[]): Promise<CommitResult>;
}
