import { describe, it, expect } from 'vitest';
import { createDeck, decide, undo, revisitLater, progress, DIRECTION_TO_DECISION } from '../src/swipe.js';

describe('swipe deck', () => {
  const keys = Array.from({ length: 1000 }, (_, i) => `c${i}`);
  it('right always invites, left always skips (no RTL flip)', () => {
    expect(DIRECTION_TO_DECISION.right).toBe('invite');
    expect(DIRECTION_TO_DECISION.left).toBe('skip');
  });
  it('1,000 contacts: decide all fast, undo, resume from persisted state', () => {
    let s = createDeck(keys);
    const t = performance.now();
    for (let i = 0; i < 1000; i++) s = decide(s, i % 3 === 0 ? 'invite' : i % 3 === 1 ? 'skip' : 'later');
    expect(performance.now() - t).toBeLessThan(2000);
    expect(progress(s)).toMatchObject({ done: 1000, remaining: 0, invited: 334 });
    s = undo(s);
    expect(s.cursor).toBe(999);
    const resumed = createDeck(keys, JSON.parse(JSON.stringify(s)));
    expect(resumed.cursor).toBe(999);
  });
  it('change decision retroactively and revisit "later"', () => {
    let s = createDeck(['a', 'b', 'c']);
    s = decide(s, 'later'); s = decide(s, 'skip'); s = decide(s, 'invite');
    s = decide(s, 'invite', 'b'); // retroactive change
    expect(s.decisions.b).toBe('invite');
    s = revisitLater(s);
    expect(s.order).toEqual(['b', 'c', 'a']);
    expect(s.order[s.cursor]).toBe('a');
  });
  it('dedupes keys', () => expect(createDeck(['a', 'a', 'b']).order).toEqual(['a', 'b']));
});
