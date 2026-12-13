import { useMemo, useState } from 'react';
import { I18nManager, Platform, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SwipeScreen } from './src/SwipeScreen';
import { ImportReviewScreen } from './src/import/ImportReviewScreen';
import { GuestListScreen } from './src/guests/GuestListScreen';
import { loadDeviceContacts, demoContacts, type DeckContact } from './src/contacts';
import { createMemoryBackend, ME } from './src/api/memoryStore';
import { colors, serif } from './src/theme';

I18nManager.allowRTL(true);

type Tab = 'home' | 'guests' | 'invites' | 'ai' | 'settings';
type Flow = null | { k: 'loading' } | { k: 'denied' } | { k: 'swipe'; contacts: DeckContact[] } | { k: 'review'; invited: DeckContact[]; contacts: DeckContact[] };
const TABS: { k: Tab; label: string; glyph: string }[] = [
  { k: 'home', label: 'בית', glyph: '⌂' }, { k: 'guests', label: 'מוזמנים', glyph: '☰' }, { k: 'invites', label: 'הזמנות', glyph: '✉' },
  { k: 'ai', label: 'עוזר AI', glyph: '✦' }, { k: 'settings', label: 'הגדרות', glyph: '⚙' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('guests');
  const [flow, setFlow] = useState<Flow>(null);
  // In-memory backend until Supabase is connected (TASKS F-04). The partner already invited two of the demo contacts.
  const backend = useMemo(() => {
    const d = demoContacts();
    return createMemoryBackend([{ e164: d[2]!.e164, name: d[2]!.name }, { e164: d[0]!.e164, name: 'משפחת לוי' }]);
  }, []);

  async function startImport() {
    setFlow({ k: 'loading' });
    const c = await loadDeviceContacts();
    setFlow(c === 'denied' ? { k: 'denied' } : { k: 'swipe', contacts: c });
  }

  if (flow) return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      {flow.k === 'loading' && <View style={s.center}><Text style={s.muted}>טוענים אנשי קשר…</Text></View>}
      {flow.k === 'denied' && (
        <View style={s.center}>
          <Text style={s.h}>צריך גישה לאנשי הקשר</Text>
          <Text style={s.muted}>אנשי הקשר נשארים בטלפון. רק מי שתבחרו להזמין יישמר ברשימה המשותפת.</Text>
          <Pressable style={s.btn} onPress={startImport}><Text style={s.btnText}>ניסיון נוסף</Text></Pressable>
          <Pressable onPress={() => setFlow(null)}><Text style={s.link}>חזרה</Text></Pressable>
        </View>
      )}
      {flow.k === 'swipe' && (
        <SwipeScreen contacts={flow.contacts} onClose={() => setFlow(null)} onContinue={(invited) => setFlow({ k: 'review', invited, contacts: flow.contacts })} />
      )}
      {flow.k === 'review' && (
        <ImportReviewScreen contacts={flow.invited.map((c) => ({ localId: c.key, displayName: c.name, phone: c.phone }))}
          api={backend.importApi} source={Platform.OS === 'android' ? 'android_contacts' : 'ios_contacts'} defaultSide="bride"
          onBack={() => setFlow({ k: 'swipe', contacts: flow.contacts })} onFinished={() => { setFlow(null); setTab('guests'); }} />
      )}
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>
        {tab === 'guests'
          ? <GuestListScreen api={backend.guestApi} userId={ME} membership={{ role: 'CO_OWNER' }} onAddFromContacts={startImport} />
          : <View style={s.center}><Text style={s.h}>{TABS.find((t) => t.k === tab)!.label}</Text><Text style={s.muted}>המסך הזה עוד לא נבנה.</Text></View>}
      </View>
      <View style={s.tabbar} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Pressable key={t.k} onPress={() => setTab(t.k)} accessibilityRole="tab" accessibilityState={{ selected: tab === t.k }} style={s.tab}>
            <Text style={[s.tabGlyph, tab === t.k && { color: colors.goldDeep }]}>{t.glyph}</Text>
            <Text style={[s.tabLabel, tab === t.k && { color: colors.charcoal, fontWeight: '600' }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  h: { fontFamily: serif, fontSize: 26, color: colors.charcoal },
  muted: { color: colors.muted, textAlign: 'center', fontSize: 15, lineHeight: 22 },
  btn: { backgroundColor: colors.charcoal, paddingHorizontal: 22, paddingVertical: 14, borderRadius: 16 },
  btnText: { color: colors.warmWhite, fontSize: 16 },
  link: { color: colors.goldDeep, fontSize: 15 },
  tabbar: { flexDirection: 'row-reverse', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.warmWhite, paddingBottom: 6 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, gap: 2 },
  tabGlyph: { fontSize: 18, color: colors.muted },
  tabLabel: { fontSize: 11, color: colors.muted },
});
