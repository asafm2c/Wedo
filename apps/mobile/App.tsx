import { useEffect, useState } from 'react';
import { I18nManager, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SwipeScreen } from './src/SwipeScreen';
import { loadDeviceContacts, type DeckContact } from './src/contacts';
import { colors, serif } from './src/theme';

I18nManager.allowRTL(true);

export default function App() {
  const [contacts, setContacts] = useState<DeckContact[] | 'denied' | null>(null);
  useEffect(() => { loadDeviceContacts().then(setContacts); }, []);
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
      {Array.isArray(contacts) && <SwipeScreen contacts={contacts} />}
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
