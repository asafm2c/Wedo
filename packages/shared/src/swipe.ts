/**
 * Swipe-deck state (pure, persisted on device so the user can stop and resume).
 * Direction semantics are FIXED regardless of RTL: right = invite, left = skip, up = later.
 */
export type SwipeDecision = 'invite' | 'skip' | 'later';
export const DIRECTION_TO_DECISION = { right: 'invite', left: 'skip', up: 'later' } as const satisfies Record<'right' | 'left' | 'up', SwipeDecision>;

export interface DeckState {
  order: string[]; // contact keys in display order
  decisions: Record<string, SwipeDecision>;
  history: string[]; // stack for undo
  cursor: number;
}

export function createDeck(keys: string[], prior?: Partial<DeckState>): DeckState {
  const decisions = { ...(prior?.decisions ?? {}) };
  const order = [...new Set(keys)];
  const cursor = order.findIndex((k) => !decisions[k]);
  return { order, decisions, history: prior?.history ?? [], cursor: cursor === -1 ? order.length : cursor };
}

const nextUndecided = (s: DeckState, from: number) => {
  for (let i = from; i < s.order.length; i++) if (!s.decisions[s.order[i]!]) return i;
  return s.order.length;
};

export function decide(s: DeckState, decision: SwipeDecision, key = s.order[s.cursor]): DeckState {
  if (!key) return s;
  const decisions = { ...s.decisions, [key]: decision };
  const next = { ...s, decisions, history: [...s.history, key].slice(-200) };
  return { ...next, cursor: nextUndecided(next, key === s.order[s.cursor] ? s.cursor + 1 : s.cursor) };
}

export function undo(s: DeckState): DeckState {
  const key = s.history[s.history.length - 1];
  if (!key) return s;
  const { [key]: _, ...decisions } = s.decisions;
  return { ...s, decisions, history: s.history.slice(0, -1), cursor: s.order.indexOf(key) };
}

/** Re-open "later" cards at the end of the pass. */
export function revisitLater(s: DeckState): DeckState {
  const later = s.order.filter((k) => s.decisions[k] === 'later');
  const decisions = { ...s.decisions };
  for (const k of later) delete decisions[k];
  const order = [...s.order.filter((k) => !later.includes(k)), ...later];
  return createDeck(order, { decisions, history: s.history });
}

export function progress(s: DeckState) {
  const vals = Object.values(s.decisions);
  return { total: s.order.length, done: vals.length, remaining: s.order.length - vals.length, invited: vals.filter((v) => v === 'invite').length, later: vals.filter((v) => v === 'later').length };
}
