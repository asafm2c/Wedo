export const ROLES = ['OWNER', 'CO_OWNER', 'EDITOR', 'CONTRIBUTOR', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

export const CAPABILITIES = [
  'guests.read_all', // see every guest in the workspace
  'guests.read_own', // see guests you added
  'guests.write_all',
  'guests.write_own',
  'guests.import',
  'guests.export',
  'messages.send', // approve campaigns
  'calls.manage', // AI calls on/off, budget
  'automations.stop', // emergency stop (deliberately broad: anyone trusted can hit the brakes)
  'members.manage',
  'settings.manage',
  'billing.manage',
  'budget.read',
  'seating.write',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

const ALL = new Set<Capability>(CAPABILITIES);
export const ROLE_DEFAULTS: Record<Role, ReadonlySet<Capability>> = {
  OWNER: ALL,
  CO_OWNER: new Set([...CAPABILITIES].filter((c) => c !== 'billing.manage')),
  EDITOR: new Set<Capability>(['guests.read_all', 'guests.read_own', 'guests.write_all', 'guests.write_own', 'guests.import', 'guests.export', 'seating.write', 'automations.stop', 'budget.read']),
  CONTRIBUTOR: new Set<Capability>(['guests.read_own', 'guests.write_own', 'guests.import']),
  VIEWER: new Set<Capability>(['guests.read_all']),
};

export interface Membership {
  role: Role;
  grants?: Capability[];
  revokes?: Capability[];
}

/** Effective capabilities = role defaults + grants - revokes. OWNER cannot be revoked members.manage/billing (lockout guard). */
export function effectiveCapabilities(m: Membership): Set<Capability> {
  const caps = new Set(ROLE_DEFAULTS[m.role]);
  for (const g of m.grants ?? []) caps.add(g);
  for (const r of m.revokes ?? []) if (!(m.role === 'OWNER' && (r === 'members.manage' || r === 'billing.manage'))) caps.delete(r);
  return caps;
}

export function can(m: Membership, cap: Capability): boolean {
  return effectiveCapabilities(m).has(cap);
}

/** Can this member read/write this specific guest? */
export function canAccessGuest(m: Membership, userId: string, guest: { addedBy: string[] }, mode: 'read' | 'write'): boolean {
  const caps = effectiveCapabilities(m);
  if (caps.has(`guests.${mode}_all`)) return true;
  return caps.has(`guests.${mode}_own`) && guest.addedBy.includes(userId);
}

/** Only roles strictly above can change a member's role; nobody can promote to OWNER except by ownership transfer. */
export function canChangeRole(actor: Role, targetCurrent: Role, targetNew: Role): boolean {
  const rank: Record<Role, number> = { OWNER: 4, CO_OWNER: 3, EDITOR: 2, CONTRIBUTOR: 1, VIEWER: 0 };
  if (targetNew === 'OWNER') return false;
  return rank[actor] > rank[targetCurrent] && rank[actor] > rank[targetNew];
}
