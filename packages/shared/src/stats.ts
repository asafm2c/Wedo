export interface GuestForStats {
  rsvpStatus: 'pending' | 'attending' | 'declined' | 'maybe';
  invitationSentAt: string | null;
  maxAttendees: number;
  adults: number;
  children: number;
  side: 'groom' | 'bride' | 'shared';
}

/**
 * Households ("רשומות") vs. people ("אורחים") are kept strictly separate.
 * E.g. 200 households invited, 150 confirmed, 320 people coming.
 */
export function computeStats(guests: GuestForStats[]) {
  const s = {
    households: guests.length,
    householdsInvited: 0,
    peopleInvitedMax: 0,
    householdsAttending: 0,
    peopleAttending: 0,
    adultsAttending: 0,
    childrenAttending: 0,
    householdsDeclined: 0,
    householdsMaybe: 0,
    householdsPending: 0,
    responseRate: 0,
    bySide: { groom: 0, bride: 0, shared: 0 } as Record<'groom' | 'bride' | 'shared', number>,
  };
  for (const g of guests) {
    if (g.invitationSentAt) s.householdsInvited++;
    s.peopleInvitedMax += g.maxAttendees;
    if (g.rsvpStatus === 'attending') {
      s.householdsAttending++;
      s.adultsAttending += g.adults;
      s.childrenAttending += g.children;
      s.peopleAttending += g.adults + g.children;
      s.bySide[g.side] += g.adults + g.children;
    } else if (g.rsvpStatus === 'declined') s.householdsDeclined++;
    else if (g.rsvpStatus === 'maybe') s.householdsMaybe++;
    else s.householdsPending++;
  }
  const answered = s.householdsAttending + s.householdsDeclined;
  s.responseRate = s.householdsInvited ? Math.round((answered / s.householdsInvited) * 1000) / 10 : 0;
  return s;
}
