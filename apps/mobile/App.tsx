import { useEffect, useMemo, useState } from 'react';
import { I18nManager, Platform, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SwipeScreen } from './src/SwipeScreen';
import { ImportReviewScreen } from './src/import/ImportReviewScreen';
import { loadDeviceContacts, demoContacts, type DeckContact } from './src/contacts';
import { memoryImportApi } from './src/api/memory';
import { colors, serif } from './src/theme';

I18nManager.allowRTL(true);

type Screen = { k: 'swipe' } | { k: 'review'; invited: DeckContact[] } | { k: 'list' };

export default function App() {
  const [contacts, setContacts] = useState<DeckContact[] | 'denied' | null>(null);
  const [screen, setScreen] = useState<Screen>({ k: 'swipe' });
  useEffect(() => { loadDeviceContacts().then(setContacts); }, []);

  // Until Supabase is connected (TASKS F-04) the app talks to an in-memory backend that
  // pretends the partner already invited two of the demo contacts.
  const api = useMemo(() => {
    const d = demoContacts();
    return memoryImportApi([{ e164: d[2]!.e164, name: d[2]!.name }, { e164: d[0]!.e164, name: 'משפחת לוי' }]);
  }, []);

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      {contacts === null && <View style={s.center}><Text style={s.muted}>טוענים אנשי קשר…</Text></View>}
      {contacts === 'denied' && (
        <View style={s.center}>
          <Text style={s.h}>צריך גישה לאנשי הקשר</Text>
          <Text style={s.muted}>אנשי הקשר נשארים בטלפון. רק מי שתבחרו להזמין יישמר ברשימה המשותפת.</Text>
          <Pressable style={s.btn} onPress={() => loadDeviceContacts().then(setContacts)}><Text style={s.btnText}>ניסיון נוסף</Text></Pressable>
        </View>
      )}
      {Array.isArray(contacts) && screen.k === 'swipe' && <SwipeScreen contacts={contacts} onContinue={(invited) => setScreen({ k: 'review', invited })} />}
      {screen.k === 'review' && (
        <ImportReviewScreen
          contacts={screen.invited.map((c) => ({ localId: c.key, displayName: c.name, phone: c.phone }))}
          api={api} source={Platform.OS === 'android' ? 'android_contacts' : 'ios_contacts'} defaultSide="bride"
          onBack={() => setScreen({ k: 'swipe' })} onFinished={() => setScreen({ k: 'list' })} />
      )}
      {screen.k === 'list' && <View style={s.center}><Text style={s.h}>רשימת המוזמנים</Text><Text style={s.muted}>המסך הבא בתכנון (M-04).</Text></View>}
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
});
