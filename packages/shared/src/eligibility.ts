export type Channel = 'whatsapp' | 'sms' | 'voice' | 'manual_link';

export interface ChannelConsent {
  channel: Channel;
  /** granted: guest opted in; attested: couple attested a personal relationship; revoked: opted out. */
  status: 'granted' | 'attested' | 'unknown' | 'revoked';
}

export interface ChannelPolicy {
  /** Minimum consent level required to send automatically on this channel. */
  minimum: 'granted' | 'attested';
  enabled: boolean;
}

/**
 * Conservative defaults — NOT legal advice. WhatsApp business-initiated
 * messages require opt-in under Meta policy; voice robocalls are treated
 * strictest. Counsel must confirm SMS/voice rules under Israeli law (see docs/LEGAL.md).
 */
export const DEFAULT_CHANNEL_POLICY: Record<Channel, ChannelPolicy> = {
  whatsapp: { minimum: 'granted', enabled: true },
  sms: { minimum: 'attested', enabled: true },
  voice: { minimum: 'attested', enabled: false },
  manual_link: { minimum: 'attested', enabled: true },
};

export type Eligibility = { eligible: true } | { eligible: false; reason: string };

export function checkEligibility(args: {
  channel: Channel;
  phoneValid: boolean;
  globalOptOut: boolean;
  consents: ChannelConsent[];
  policy?: Record<Channel, ChannelPolicy>;
}): Eligibility {
  const policy = (args.policy ?? DEFAULT_CHANNEL_POLICY)[args.channel];
  if (args.channel === 'manual_link') return { eligible: true }; // couple shares it themselves
  if (!policy.enabled) return { eligible: false, reason: 'channel_disabled' };
  if (!args.phoneValid) return { eligible: false, reason: 'invalid_phone' };
  if (args.globalOptOut) return { eligible: false, reason: 'opted_out' };
  const c = args.consents.find((x) => x.channel === args.channel)?.status ?? 'unknown';
  if (c === 'revoked') return { eligible: false, reason: 'opted_out' };
  if (c === 'granted') return { eligible: true };
  if (c === 'attested' && policy.minimum === 'attested') return { eligible: true };
  return { eligible: false, reason: 'no_consent' };
}

const OPT_OUT_WORDS = ['הסר', 'הסירו', 'הפסק', 'stop', 'unsubscribe', 'הסרה', 'די', 'לא להתקשר'];
export function isOptOutText(text: string): boolean {
  const t = text.trim().toLocaleLowerCase('he');
  return OPT_OUT_WORDS.some((w) => t === w || t.startsWith(w + ' ') || t.includes(`"${w}"`));
}
