import { Platform } from 'react-native';
import * as Contacts from 'expo-contacts';
import { normalizePhone } from '@wedo/shared';

export interface DeckContact { key: string; name: string; phone: string; e164: string; alreadyInvitedBy?: string; suggestedCategory?: string }

/**
 * Reads the address book ON DEVICE, requesting only name + phone fields (no addresses, birthdays, photos).
 * Nothing leaves the phone here: only contacts the user explicitly invites are uploaded later (Phase 4).
 */
export async function loadDeviceContacts(): Promise<DeckContact[] | 'denied'> {
  if (Platform.OS === 'web') return demoContacts();
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') return 'denied';
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers] });
  const out: DeckContact[] = [];
  const seen = new Set<string>();
  for (const c of data) {
    for (const p of c.phoneNumbers ?? []) {
      const n = normalizePhone(p.number ?? '');
      if (!n.valid || seen.has(n.e164)) continue;
      seen.add(n.e164);
      out.push({ key: n.e164, name: c.name ?? n.national, phone: n.national, e164: n.e164 });
      break; // one card per person; other numbers selectable in details
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

/** Synthetic contacts for web preview / simulator. Not real people. */
export function demoContacts(): DeckContact[] {
  const names = ['דנה לוי', 'יוסי מזרחי', 'אבא', 'מיכל אברהם', 'רון גולן', 'שקד ברק', 'סבתא רחל', 'עמית חדד', 'נוי שפירא', 'טל רוזן', 'אסף דהן', 'הדר כהן'];
  const cats = ['משפחה של הכלה', 'חברים מהעבודה', 'משפחה של החתן', 'חברות של הכלה', 'חברים מהצבא'];
  return names.map((name, i) => {
    const e164 = `+97255${String(5100000 + i).padStart(7, '0')}`;
    return { key: e164, name, phone: `055-${String(5100000 + i).slice(0, 3)}-${String(5100000 + i).slice(3)}`, e164, suggestedCategory: cats[i % cats.length], alreadyInvitedBy: i === 2 ? 'הכלה' : undefined };
  });
}
