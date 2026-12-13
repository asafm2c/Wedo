import { DateTime } from 'luxon';

export interface ReminderSettings {
  enabled: boolean;
  intervalHours: number; // default 48
  maxReminders: number; // default 3
  windowStart: string; // "10:00" local event time
  windowEnd: string; // "20:00"
  /** Skip Friday from `fridayCutoff` until Saturday night (cultural default for Israel). */
  respectShabbat: boolean;
  fridayCutoff: string; // "14:00"
  saturdayResume: string; // "20:30"
  saturdayNightEnd: string; // "21:30" — window after Shabbat ends
  /** Stop reminders this many hours before the event. */
  stopHoursBeforeEvent: number;
  timezone: string; // IANA, default Asia/Jerusalem
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: true,
  intervalHours: 48,
  maxReminders: 3,
  windowStart: '10:00',
  windowEnd: '20:00',
  respectShabbat: true,
  fridayCutoff: '14:00',
  saturdayResume: '20:30',
  saturdayNightEnd: '21:30',
  stopHoursBeforeEvent: 24,
  timezone: 'Asia/Jerusalem',
};

export interface GuestReminderState {
  rsvpStatus: 'pending' | 'attending' | 'declined' | 'maybe';
  invitationSentAt: string | null;
  lastContactAt: string | null;
  remindersSent: number;
  optedOut: boolean;
  remindersPaused: boolean; // per-guest or per-category toggle
  maybeFollowUpAt?: string | null;
}

export interface EventState {
  startsAt: string; // ISO instant
  status: 'active' | 'cancelled' | 'completed';
  automationsStopped: boolean; // workspace or global kill switch
}

export type ReminderDecision = { send: false; reason: string } | { send: true; at: DateTime };

const hm = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return { hour: h ?? 0, minute: m ?? 0 };
};

/** Move `t` forward to the first instant inside the allowed sending window. DST-safe (wall-clock based). */
export function nextAllowedInstant(t: DateTime, s: ReminderSettings): DateTime {
  let cur = t.setZone(s.timezone);
  for (let i = 0; i < 14; i++) {
    const start = cur.set({ ...hm(s.windowStart), second: 0, millisecond: 0 });
    const end = cur.set({ ...hm(s.windowEnd), second: 0, millisecond: 0 });
    let dayEnd = end;
    let dayStart = start;
    if (s.respectShabbat) {
      if (cur.weekday === 5) dayEnd = DateTime.min(end, cur.set({ ...hm(s.fridayCutoff), second: 0, millisecond: 0 }));
      if (cur.weekday === 6) {
        dayStart = DateTime.max(start, cur.set({ ...hm(s.saturdayResume), second: 0, millisecond: 0 }));
        dayEnd = DateTime.max(end, cur.set({ ...hm(s.saturdayNightEnd), second: 0, millisecond: 0 }));
      }
    }
    if (dayStart < dayEnd) {
      if (cur < dayStart) return dayStart;
      if (cur < dayEnd) return cur;
    }
    cur = cur.plus({ days: 1 }).startOf('day');
  }
  throw new Error('No allowed sending window within 14 days — check settings');
}

/**
 * Pure decision: when (if ever) should the next RSVP reminder go out?
 * The worker re-evaluates this inside the send transaction (TOCTOU guard).
 */
export function decideNextReminder(g: GuestReminderState, ev: EventState, s: ReminderSettings, now: DateTime): ReminderDecision {
  if (!s.enabled) return { send: false, reason: 'disabled' };
  if (ev.automationsStopped) return { send: false, reason: 'automations_stopped' };
  if (ev.status !== 'active') return { send: false, reason: `event_${ev.status}` };
  if (g.optedOut) return { send: false, reason: 'opted_out' };
  if (g.remindersPaused) return { send: false, reason: 'paused' };
  if (g.rsvpStatus === 'attending' || g.rsvpStatus === 'declined') return { send: false, reason: 'answered' };
  if (!g.invitationSentAt) return { send: false, reason: 'not_invited' };
  if (g.remindersSent >= s.maxReminders) return { send: false, reason: 'max_reminders' };

  const cutoff = DateTime.fromISO(ev.startsAt).minus({ hours: s.stopHoursBeforeEvent });
  let base: DateTime;
  if (g.rsvpStatus === 'maybe' && g.maybeFollowUpAt) base = DateTime.fromISO(g.maybeFollowUpAt);
  else base = DateTime.fromISO(g.lastContactAt ?? g.invitationSentAt).plus({ hours: s.intervalHours });
  const candidate = nextAllowedInstant(DateTime.max(base, now), s);
  if (candidate >= cutoff) return { send: false, reason: 'too_close_to_event' };
  return { send: true, at: candidate };
}
