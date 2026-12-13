import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { GuestRow, RsvpStatusV } from '@wedo/shared';
import { VersionConflictError, type Category, type GuestApi } from '../api/guests';
import { Chip, DELIVERY_LABEL, RSVP_META, SIDE_LABEL, Stepper } from './ui';
import { colors, serif } from '../theme';

const ORDER: RsvpStatusV[] = ['attending', 'maybe', 'declined', 'pending'];
const fmtPhone = (e: string) => (e.startsWith('+972') ? '0' + e.slice(4, 6) + '-' + e.slice(6) : e);

export function GuestDetailsSheet({ guest, categories, api, canWrite, onClose, onRemoved }: {
  guest: GuestRow | null; categories: Category[]; api: GuestApi; canWrite: boolean; onClose: () => void; onRemoved: () => void;
}) {
  const [status, setStatus] = useState<RsvpStatusV>('pending');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (!guest) return;
    setStatus(guest.rsvpStatus); setAdults(Math.max(1, guest.adults)); setChildren(guest.children); setMsg(null); setConfirmRemove(false);
  }, [guest?.id, guest?.version]);
  if (!guest) return null;

  const dirty = status !== guest.rsvpStatus || (status === 'attending' && (adults !== guest.adults || children !== guest.children));
  async function save() {
    setBusy(true); setMsg(null);
    try { await api.setRsvp(guest!.id, status, adults, children, guest!.version); setMsg('נשמר ✓'); }
    catch (e) { setMsg(e instanceof VersionConflictError ? 'בן/בת הזוג עדכנו את המוזמן הזה בדיוק עכשיו. הנתונים נטענו מחדש — בדקו ושמרו שוב.' : 'השמירה נכשלה, נסו שוב.'); }
    finally { setBusy(false); }
  }
  async function toggleCat(c: Category) {
    try { await api.setCategory([guest!.id], c.id, !guest!.categoryIds.includes(c.id)); } catch { setMsg('העדכון נכשל'); }
  }
  async function remove() {
    setBusy(true);
    try { await api.remove([guest!.id]); onRemoved(); } catch { setMsg('ההסרה נכשלה'); } finally { setBusy(false); }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose} accessibilityLabel="סגירה" />
      <View style={st.sheet}>
        <View style={st.grabber} />
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 30 }}>
          <View style={st.head}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="סגירה"><Text style={st.close}>✕</Text></Pressable>
            <View style={{ flex: 1 }}>
              <Text style={st.name}>{guest.displayName}</Text>
              <Text style={st.sub}>{SIDE_LABEL[guest.side]} · עד {guest.maxAttendees} משתתפים</Text>
            </View>
          </View>

          <View style={st.card}>
            {guest.phones.map((p) => <Row key={p} k="טלפון" v={fmtPhone(p)} ltr />)}
            <Row k="הזמנה" v={DELIVERY_LABEL[guest.invitationStatus]} warn={guest.invitationStatus === 'failed'} />
            <Row k="ניסיונות קשר" v={String(guest.contactAttempts)} />
            {guest.needsManual && <Text style={st.warn}>נדרש טיפול ידני — כדאי ליצור קשר בעצמכם</Text>}
          </View>

          <Text style={st.section}>אישור הגעה</Text>
          <View style={st.segment}>
            {ORDER.map((k) => (
              <Pressable key={k} disabled={!canWrite} onPress={() => setStatus(k)} accessibilityRole="radio" accessibilityState={{ checked: status === k }}
                style={[st.seg, status === k && { backgroundColor: RSVP_META[k].bg, borderColor: RSVP_META[k].fg }]}>
                <Text style={[st.segText, status === k && { color: RSVP_META[k].fg, fontWeight: '600' }]}>{RSVP_META[k].label}</Text>
              </Pressable>
            ))}
          </View>
          {status === 'attending' && (
            <View style={{ gap: 8 }}>
              <Stepper label="מבוגרים" value={adults} min={1} max={guest.maxAttendees - children} onChange={setAdults} />
              <Stepper label="ילדים" value={children} min={0} max={guest.maxAttendees - adults} onChange={setChildren} />
            </View>
          )}
          {canWrite && dirty && (
            <Pressable onPress={save} disabled={busy} style={st.primary} accessibilityRole="button">
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryText}>שמירת שינוי ידני</Text>}
            </Pressable>
          )}
          {msg && <Text style={st.msg}>{msg}</Text>}

          <Text style={st.section}>קטגוריות</Text>
          <View style={st.wrap}>
            {categories.map((c) => <Chip key={c.id} label={c.name} color={c.color} on={guest.categoryIds.includes(c.id)} onPress={() => canWrite && toggleCat(c)} />)}
          </View>

          {canWrite && (confirmRemove ? (
            <View style={st.confirm}>
              <Text style={st.confirmText}>להסיר את {guest.displayName} מהאירוע? הקישור האישי יבוטל והתזכורות ייעצרו.</Text>
              <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                <Pressable onPress={remove} style={[st.btn, { backgroundColor: colors.danger }]}><Text style={st.btnText}>הסרה</Text></Pressable>
                <Pressable onPress={() => setConfirmRemove(false)} style={[st.btn, { backgroundColor: colors.line }]}><Text style={[st.btnText, { color: colors.charcoal }]}>ביטול</Text></Pressable>
              </View>
            </View>
          ) : (
            <Pressable onPress={() => setConfirmRemove(true)} accessibilityRole="button"><Text style={st.remove}>הסרה מהאירוע</Text></Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Row({ k, v, ltr, warn }: { k: string; v: string; ltr?: boolean; warn?: boolean }) {
  return (
    <View style={st.row}>
      <Text style={st.rowK}>{k}</Text>
      <Text style={[st.rowV, ltr && { writingDirection: 'ltr' }, warn && { color: colors.danger }]}>{v}</Text>
    </View>
  );
}

const rtl = { textAlign: 'right' as const, writingDirection: 'rtl' as const };
const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(43,42,40,0.35)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', backgroundColor: colors.ivory, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 8 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 10 },
  head: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 12 },
  close: { fontSize: 18, color: colors.muted, padding: 6 },
  name: { fontFamily: serif, fontSize: 28, color: colors.charcoal, ...rtl },
  sub: { fontSize: 14, color: colors.muted, ...rtl },
  card: { backgroundColor: colors.warmWhite, borderWidth: 1, borderColor: colors.line, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowK: { fontSize: 14, color: colors.muted },
  rowV: { fontSize: 15, color: colors.charcoal },
  warn: { color: colors.danger, fontSize: 13, paddingVertical: 10, ...rtl },
  section: { fontSize: 14, color: colors.muted, fontWeight: '500', marginTop: 4, ...rtl },
  segment: { flexDirection: 'row-reverse', gap: 6 },
  seg: { flex: 1, paddingVertical: 11, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.warmWhite, alignItems: 'center' },
  segText: { fontSize: 13, color: colors.charcoal },
  primary: { minHeight: 50, borderRadius: 16, backgroundColor: colors.goldDeep, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '500' },
  msg: { fontSize: 13, color: colors.muted, textAlign: 'center', writingDirection: 'rtl' },
  wrap: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  remove: { color: colors.danger, fontSize: 15, textAlign: 'center', paddingVertical: 12 },
  confirm: { backgroundColor: colors.dangerSoft, borderRadius: 18, padding: 14, gap: 10 },
  confirmText: { fontSize: 14, color: colors.charcoal, lineHeight: 20, ...rtl },
  btn: { flex: 1, paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '500' },
});
