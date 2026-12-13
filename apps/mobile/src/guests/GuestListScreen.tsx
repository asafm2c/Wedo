import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { canAccessGuest, matchesStatus, indexGuests, queryGuests, statusCounts, computeStats, STATUS_LABELS, type GuestRow, type GuestQuery, type Membership, type StatusFilter } from '@wedo/shared';
import type { Category, GuestApi } from '../api/guests';
import { GuestDetailsSheet } from './GuestDetailsSheet';
import { Chip, Pill, DELIVERY_LABEL, initials } from './ui';
import { colors, serif } from '../theme';

const STATUS_ORDER: StatusFilter[] = ['all', 'no_answer', 'attending', 'maybe', 'declined', 'not_invited', 'failed', 'needs_manual'];
const SORTS: { k: NonNullable<GuestQuery['sort']>; label: string }[] = [
  { k: 'name', label: 'א-ב' }, { k: 'recent_answer', label: 'ענו לאחרונה' }, { k: 'attendees', label: 'הכי הרבה מגיעים' }, { k: 'attempts', label: 'הכי הרבה ניסיונות' },
];
const SIDE_COLOR = { groom: '#E3E9EE', bride: '#F3E3EA', shared: '#E6EBDF' } as const;

export function GuestListScreen({ api, userId, membership, onAddFromContacts }: { api: GuestApi; userId: string; membership: Membership; onAddFromContacts: () => void }) {
  const [data, setData] = useState<{ guests: GuestRow[]; categories: Category[] } | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState<GuestQuery>({ status: 'all', side: 'all', categoryId: 'all', sort: 'name' });
  const [text, setText] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<null | 'category' | 'remove'>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.list().then((d) => { setData(d); setError(false); }).catch(() => setError(true)), [api]);
  useEffect(() => { load(); return api.subscribe(load); }, [load]);

  const idx = useMemo(() => indexGuests(data?.guests ?? []), [data]);
  const fullQuery = { ...q, text };
  const rows = useMemo(() => queryGuests(idx, fullQuery), [idx, q, text]);
  const counts = useMemo(() => statusCounts(idx, { ...fullQuery }), [idx, q.side, q.categoryId, text]);
  // Same definition as the 'טרם ענו' chip: invited and still pending (not-yet-invited is a separate chip).
  const noAnswer = useMemo(() => (data?.guests ?? []).filter((g) => matchesStatus(g, 'no_answer')).length, [data]);
  const stats = useMemo(() => computeStats((data?.guests ?? []).map((g) => ({ rsvpStatus: g.rsvpStatus, invitationSentAt: g.invitationStatus === 'not_sent' ? null : 'x', maxAttendees: g.maxAttendees, adults: g.adults, children: g.children, side: g.side }))), [data]);
  const catById = useMemo(() => new Map((data?.categories ?? []).map((c) => [c.id, c])), [data]);
  const open = data?.guests.find((g) => g.id === openId) ?? null;
  const canWrite = (g: GuestRow) => canAccessGuest(membership, userId, { addedBy: g.addedBy }, 'write');
  const selecting = selected.size > 0;

  const toggleSel = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  async function bulkCategory(c: Category) {
    setBusy(true);
    try { await api.setCategory([...selected], c.id, true); setSelected(new Set()); setBulk(null); } finally { setBusy(false); }
  }
  async function bulkRemove() {
    setBusy(true);
    try { await api.remove([...selected]); setSelected(new Set()); setBulk(null); } finally { setBusy(false); }
  }

  if (error) return <View style={st.center}><Text style={st.muted}>לא הצלחנו לטעון את הרשימה</Text><Pressable onPress={load} style={st.retry}><Text style={st.retryText}>ניסיון נוסף</Text></Pressable></View>;
  if (!data) return <View style={st.center}><ActivityIndicator color={colors.gold} /></View>;

  return (
    <View style={st.root}>
      <View style={st.header}>
        <View style={st.titleRow}>
          <Text style={st.title}>מוזמנים</Text>
          <Pressable onPress={onAddFromContacts} accessibilityRole="button" accessibilityLabel="הוספה מאנשי קשר" style={st.add}><Text style={st.addText}>＋ הוספה</Text></Pressable>
        </View>
        <Text style={st.summary}>
          <Text style={st.b}>{stats.households}</Text> הזמנות · <Text style={st.b}>{stats.peopleAttending}</Text> אורחים מאשרים · <Text style={st.b}>{noAnswer}</Text> טרם ענו
        </Text>
        <TextInput value={text} onChangeText={setText} placeholder="חיפוש לפי שם או טלפון" placeholderTextColor={colors.muted} style={st.search}
          accessibilityLabel="חיפוש מוזמנים" autoCorrect={false} clearButtonMode="while-editing" />
        <HScroll>
          {STATUS_ORDER.map((k) => <Chip key={k} label={STATUS_LABELS[k]} count={counts[k]} on={q.status === k} onPress={() => setQ((p) => ({ ...p, status: k }))} />)}
        </HScroll>
        <HScroll>
          {(['all', 'groom', 'bride', 'shared'] as const).map((k) => (
            <Chip key={k} label={{ all: 'כל הצדדים', groom: 'צד החתן', bride: 'צד הכלה', shared: 'משותף' }[k]} on={q.side === k} onPress={() => setQ((p) => ({ ...p, side: k }))} />
          ))}
          <View style={st.sep} />
          {data.categories.map((c) => <Chip key={c.id} label={c.name} color={c.color} on={q.categoryId === c.id} onPress={() => setQ((p) => ({ ...p, categoryId: p.categoryId === c.id ? 'all' : c.id }))} />)}
        </HScroll>
        <View style={st.sortRow}>
          <Text style={st.count}>{rows.length} תוצאות</Text>
          <Pressable onPress={() => setQ((p) => ({ ...p, sort: SORTS[(SORTS.findIndex((s) => s.k === p.sort) + 1) % SORTS.length]!.k }))} accessibilityRole="button" accessibilityLabel="שינוי מיון">
            <Text style={st.sortText}>מיון: {SORTS.find((s) => s.k === q.sort)!.label} ⇅</Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(g) => g.id}
        renderItem={({ item }) => (
          <GuestItem g={item} cats={item.categoryIds.map((id) => catById.get(id)).filter(Boolean) as Category[]} selected={selected.has(item.id)}
            onPress={() => (selecting ? toggleSel(item.id) : setOpenId(item.id))} onLongPress={() => toggleSel(item.id)} />
        )}
        initialNumToRender={14} windowSize={9} maxToRenderPerBatch={20} removeClippedSubviews
        getItemLayout={(_, i) => ({ length: ROW_H, offset: ROW_H * i, index: i })}
        ListEmptyComponent={<View style={st.empty}><Text style={st.emptyTitle}>אין תוצאות</Text><Text style={st.muted}>נסו לשנות את החיפוש או המסננים</Text></View>}
        contentContainerStyle={{ paddingBottom: selecting ? 110 : 24 }}
      />

      {selecting && (
        <View style={st.bulkBar}>
          <Text style={st.bulkCount}>{selected.size} נבחרו</Text>
          <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
            <Pressable onPress={() => setBulk('category')} style={st.bulkBtn}><Text style={st.bulkBtnText}>קטגוריה</Text></Pressable>
            {[...selected].every((id) => { const g = data.guests.find((x) => x.id === id); return g && canWrite(g); }) &&
              <Pressable onPress={() => setBulk('remove')} style={st.bulkBtn}><Text style={[st.bulkBtnText, { color: '#F3C9C2' }]}>הסרה</Text></Pressable>}
            <Pressable onPress={() => setSelected(new Set())} style={st.bulkBtn}><Text style={st.bulkBtnText}>ביטול</Text></Pressable>
          </View>
        </View>
      )}

      <Modal visible={bulk !== null} transparent animationType="fade" onRequestClose={() => setBulk(null)}>
        <Pressable style={st.backdrop} onPress={() => setBulk(null)} />
        <View style={st.dialog}>
          {bulk === 'category' ? (
            <>
              <Text style={st.dialogTitle}>הוספת קטגוריה ל-{selected.size} מוזמנים</Text>
              <View style={st.wrap}>{data.categories.map((c) => <Chip key={c.id} label={c.name} color={c.color} on={false} onPress={() => bulkCategory(c)} />)}</View>
            </>
          ) : (
            <>
              <Text style={st.dialogTitle}>להסיר {selected.size} מוזמנים מהאירוע?</Text>
              <Text style={st.muted}>הקישורים האישיים שלהם יבוטלו והתזכורות ייעצרו.</Text>
              <Pressable onPress={bulkRemove} style={[st.retry, { backgroundColor: colors.danger }]}><Text style={st.retryText}>הסרה</Text></Pressable>
            </>
          )}
          {busy && <ActivityIndicator color={colors.gold} />}
        </View>
      </Modal>

      <GuestDetailsSheet guest={open} categories={data.categories} api={api} canWrite={open ? canWrite(open) : false}
        onClose={() => setOpenId(null)} onRemoved={() => setOpenId(null)} />
    </View>
  );
}

const ROW_H = 76;
const GuestItem = memo(function GuestItem({ g, cats, selected, onPress, onLongPress }: { g: GuestRow; cats: Category[]; selected: boolean; onPress: () => void; onLongPress: () => void }) {
  const total = g.adults + g.children;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={350} accessibilityRole="button"
      accessibilityLabel={`${g.displayName}, ${STATUS_LABELS[g.rsvpStatus === 'pending' ? 'no_answer' : g.rsvpStatus]}`}
      style={({ pressed }) => [st.item, selected && st.itemSel, pressed && { backgroundColor: '#F6F1E8' }]}>
      <View style={[st.avatar, { backgroundColor: selected ? colors.charcoal : SIDE_COLOR[g.side] }]}>
        <Text style={[st.avatarText, selected && { color: colors.warmWhite }]}>{selected ? '✓' : initials(g.displayName)}</Text>
      </View>
      <View style={st.itemMain}>
        <Text style={st.itemName} numberOfLines={1}>{g.displayName}</Text>
        <View style={st.itemMeta}>
          {g.invitationStatus === 'failed' || g.needsManual ? <Text style={[st.metaText, { color: colors.danger }]}>{g.needsManual ? 'נדרש טיפול' : DELIVERY_LABEL.failed}</Text>
            : g.invitationStatus === 'not_sent' ? <Text style={st.metaText}>{DELIVERY_LABEL.not_sent}</Text>
            : cats[0] ? <><View style={[st.catDot, { backgroundColor: cats[0].color }]} /><Text style={st.metaText} numberOfLines={1}>{cats.map((c) => c.name).join(' · ')}</Text></> : null}
        </View>
      </View>
      <View style={st.itemEnd}>
        <Pill status={g.rsvpStatus} />
        <Text style={st.att}>{g.rsvpStatus === 'attending' ? `${total}/${g.maxAttendees}` : `עד ${g.maxAttendees}`}</Text>
      </View>
    </Pressable>
  );
});

function HScroll({ children }: { children: React.ReactNode }) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // Chips flow right-to-left; start scrolled to the right edge so the first chip is visible.
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}
      contentContainerStyle={st.hscroll}>{children}</ScrollView>
  );
}

const rtl = { textAlign: 'right' as const, writingDirection: 'rtl' as const };
const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.ivory },
  header: { paddingHorizontal: 18, paddingTop: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 8 },
  titleRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: serif, fontSize: 34, color: colors.charcoal, ...rtl },
  add: { backgroundColor: colors.charcoal, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  addText: { color: colors.warmWhite, fontSize: 14 },
  summary: { fontSize: 13, color: colors.muted, ...rtl },
  b: { color: colors.charcoal, fontWeight: '600' },
  search: { height: 44, borderRadius: 14, backgroundColor: colors.warmWhite, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, fontSize: 16, color: colors.charcoal, ...rtl },
  hscroll: { flexDirection: 'row-reverse', gap: 8, paddingVertical: 2 },
  sep: { width: 1, backgroundColor: colors.line, marginHorizontal: 4 },
  sortRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  count: { fontSize: 12, color: colors.muted },
  sortText: { fontSize: 13, color: colors.goldDeep },
  item: { height: ROW_H, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.ivory },
  itemSel: { backgroundColor: '#F4ECDD' },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: serif, fontSize: 17, color: colors.charcoal },
  itemMain: { flex: 1, gap: 3 },
  itemName: { fontSize: 16, color: colors.charcoal, fontWeight: '500', ...rtl },
  itemMeta: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  catDot: { width: 7, height: 7, borderRadius: 4 },
  metaText: { fontSize: 12, color: colors.muted, ...rtl, flexShrink: 1 },
  itemEnd: { alignItems: 'flex-start', gap: 4 },
  att: { fontSize: 12, color: colors.muted, alignSelf: 'center', fontVariant: ['tabular-nums'] },
  empty: { alignItems: 'center', paddingTop: 60, gap: 6 },
  emptyTitle: { fontFamily: serif, fontSize: 22, color: colors.charcoal },
  muted: { fontSize: 14, color: colors.muted, textAlign: 'center', writingDirection: 'rtl' },
  retry: { backgroundColor: colors.charcoal, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  retryText: { color: colors.warmWhite, fontSize: 15 },
  bulkBar: { position: 'absolute', left: 14, right: 14, bottom: 18, backgroundColor: colors.charcoal, borderRadius: 22, padding: 12, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between',
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  bulkCount: { color: colors.warmWhite, fontSize: 15, paddingHorizontal: 6 },
  bulkBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' },
  bulkBtnText: { color: colors.warmWhite, fontSize: 14 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(43,42,40,0.35)' },
  dialog: { position: 'absolute', left: 20, right: 20, top: '30%', backgroundColor: colors.ivory, borderRadius: 24, padding: 20, gap: 14 },
  dialogTitle: { fontFamily: serif, fontSize: 22, color: colors.charcoal, ...rtl },
  wrap: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
});
