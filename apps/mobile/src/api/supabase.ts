import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ImportApi } from './types';

/** NOT YET CONNECTED: needs a Supabase project (TASKS F-04). Maps 1:1 to migrations/0004_import.sql. */
export function supabaseImportApi(client: SupabaseClient, workspaceId: string, eventId: string): ImportApi {
  return {
    async matchPhones(e164s) {
      const { data, error } = await client.rpc('import_match', { p_ws: workspaceId, p_event: eventId, p_e164s: e164s });
      if (error) throw new Error(error.message);
      return (data ?? []).map((m: any) => ({ e164: m.e164, groupId: m.group_id, displayName: m.display_name, addedByMe: m.added_by_me }));
    },
    async commit(sessionId, source, side, rows) {
      const { data, error } = await client.rpc('commit_import', { p_ws: workspaceId, p_event: eventId, p_session: sessionId, p_source: source, p_side: side, p_rows: rows });
      if (error) throw new Error(error.message);
      return data;
    },
  };
}

export function makeSupabase() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}
