import type { ImportApi, PhoneMatch, CommitResult } from './types';

/**
 * In-memory backend for the web preview. Simulates a partner who already invited some people:
 * one exact match (same name → auto-link) and one shared household number (different name → needs a decision).
 * Mirrors commit_import's idempotency so the UI's retry path is exercised.
 */
export function memoryImportApi(seed: { e164: string; name: string }[], latencyMs = 350): ImportApi & { sessions: Map<string, CommitResult> } {
  const groups = seed.map((s, i) => ({ id: `grp-${i}`, e164: s.e164, name: s.name }));
  const sessions = new Map<string, CommitResult>();
  const wait = () => new Promise((r) => setTimeout(r, latencyMs));
  return {
    sessions,
    async matchPhones(e164s) {
      await wait();
      const set = new Set(e164s);
      return groups.filter((g) => set.has(g.e164)).map<PhoneMatch>((g) => ({ e164: g.e164, groupId: g.id, displayName: g.name, addedByMe: false }));
    },
    async commit(sessionId, _source, _side, rows) {
      await wait();
      const prior = sessions.get(sessionId);
      if (prior) return { ...prior, replayed: true };
      let created = 0, linked = 0;
      for (const r of rows) {
        if (r.action === 'new') { groups.push({ id: `grp-${groups.length}`, e164: r.e164, name: r.name }); created++; }
        else linked++;
      }
      const res = { created, linked, already_linked: 0 };
      sessions.set(sessionId, res);
      return res;
    },
  };
}
