import { isOptOutText } from '@wedo/shared';
import type { Db } from './db.js';
import type { MessagingProvider } from './providers/types.js';

export type ProviderEvent =
  | { id: string; type: 'status'; providerMessageId: string; status: 'delivered' | 'failed' | 'read' }
  | { id: string; type: 'inbound'; from: string; text: string };

/**
 * Handle a provider webhook. Order: verify signature → dedupe on (provider, event id) → apply.
 * Returns an HTTP-ish status code.
 */
export async function handleWebhook(db: Db, provider: MessagingProvider, rawBody: string, signature: string | undefined): Promise<{ status: number; result: string }> {
  if (!provider.verifyWebhook(rawBody, signature)) return { status: 401, result: 'bad_signature' };
  let ev: ProviderEvent;
  try { ev = JSON.parse(rawBody); } catch { return { status: 400, result: 'bad_json' }; }
  const fresh = await db.query(`insert into webhook_events(provider, external_id) values ($1,$2) on conflict do nothing`, [provider.name, ev.id]);
  if (!fresh.rowCount) return { status: 200, result: 'duplicate' };
  if (ev.type === 'status') {
    const r = await db.query(
      `update messages set status=$3::delivery_status, updated_at=now() where provider=$1 and provider_message_id=$2
         and not (status = 'read' or (status='delivered' and $3 = 'failed')) returning group_id, kind`,
      [provider.name, ev.providerMessageId, ev.status]);
    if (r.rows[0]?.kind === 'invite') await db.query(`update guest_groups set invitation_status = $2::delivery_status where id=$1`, [r.rows[0].group_id, ev.status]);
    return { status: 200, result: 'status_applied' };
  }
  if (ev.type === 'inbound' && isOptOutText(ev.text)) {
    // Opt-out applies in every workspace that messaged this number via this provider.
    const ws = await db.query(`select distinct workspace_id from messages where to_e164=$1 and provider=$2`, [ev.from, provider.name]);
    for (const w of ws.rows) {
      await db.query(`insert into opt_outs(workspace_id, e164, channel) values ($1,$2,null) on conflict do nothing`, [w.workspace_id, ev.from]);
      await db.query(`update jobs set status='cancelled' where workspace_id=$1 and status='queued' and kind in ('send_reminder','ai_call')
                        and (payload->>'group_id')::uuid in (select group_id from guest_phone_numbers where workspace_id=$1 and e164=$2)`, [w.workspace_id, ev.from]);
      await db.query(`insert into audit_logs(workspace_id, actor_kind, action, target_type) values ($1,'guest','optout.received','phone')`, [w.workspace_id]);
    }
    return { status: 200, result: 'opted_out' };
  }
  return { status: 200, result: 'ignored' };
}
