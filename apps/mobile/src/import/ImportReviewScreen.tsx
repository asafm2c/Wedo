import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { buildImportPreview, buildImportPlan, normalizePhone, type IncomingContact, type RowAction, type ImportPreview } from '@wedo/shared';
import type { ImportApi, ImportSource, Side, CommitResult } from '../api/types';
import { colors, serif } from '../theme';

type Phase = { k: 'matching' } | { k: 'review' } | { k: 'committing' } | { k: 'done'; result: CommitResult } | { k: 'error'; message: string; during: 'match' | 'commit' };

const SIDES: [Side, string][] = [['groom', 'צד החתן'], ['bride', 'צד הכלה'], ['shared', 'משותף']];

export function ImportReviewScreen({ contacts, api, source, defaultSide, onBack, onFinished }: {
  contacts: IncomingContact[]; api: ImportApi; source: ImportSource; defaultSide: Side; onBack: () => void; onFinished: () => void;
}) {
  const [phase, setPhase] = useState<Phase>({ k: 'matching' });
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [side, setSide] = useState<Side>(defaultSide);
  const [choices, setChoices] = useState<Record<string, { action: RowAction; targetGroupId?: string }>>({});
  // One idempotency key per review: a retry after a network error re-sends the SAME session.
  const sessionId = useRef(Crypto.randomUUID()).current;

  async function match() {
    setPhase({ k: 'matching' });
    try {
      const e164s = [...new Set(contacts.map((c) => normalizePhone(c.phone)).flatMap((p) => (p.valid ? [p.e164] : [])))];
      const m = await api.matchPhones(e164s);
      setPreview(buildImportPreview(contacts, m.map((x) => ({ guestId: x.groupId, displayName: x.displayName ?? '', nameHidden: x.displayName === null, e164: x.e164, addedBy: '' }))));
      setPhase({ k: 'review' });
    } catch (e: any) { setPhase({ k: 'error', message: e.message, during: 'match' }); }
  }
  useEffect(() => { match(); }, []);

  const plan = useMemo(() => (preview ? buildImportPlan(preview, choices) : null), [preview, choices]);
  const conflicts = useMemo(() => preview?.rows.filter((r) => r.kind === 'existing_match' && r.nameConflict) ?? [], [preview]);
  const problems = useMemo(() => preview?.rows.filter((r) => r.kind === 'invalid' || r.kind === 'duplicate_in_batch') ?? [], [preview]);

  async function commit() {
    if (!plan || plan.unresolved.length) return;
    setPhase({ k: 'committing' });
    try { setPhase({ k: 'done', result: await api.commit(sessionId, source, side, plan.rows) }); }
    catch (e: any) { setPhase({ k: 'error', message: e.message, during: 'commit' }); }
  }

  if (phase.k === 'matching') return <Center><ActivityIndicator color={colors.gold} /><Text style={st.muted}>בודקים מי כבר ברשימה…</Text></Center>;
  if (phase.k === 'error') return (
    <Center>
      <Text style={st.h2}>{phase.during === 'commit' ? 'השמירה לא הושלמה' : 'לא הצלחנו לבדוק את הרשימה'}</Text>
      <Text style={st.muted}>בדקו את החיבור ונסו שוב. ניסיון חוזר לא ייצור כפילויות.</Text>
      <Primary label="ניסיון נוסף" onPress={phase.during === 'commit' ? commit : match} />
    </Center>
  );
  if (phase.k === 'done') return (
    <Center>
      <View style={st.check}><Text style={{ fontSize: 28, color: colors.sage }}>✓</Text></View>
      <Text style={st.h2}>נוספו לרשימה המשותפת</Text>
      <Text style={st.muted}>{phase.result.created} מוזמנים חדשים · {phase.result.linked} אוחדו עם מוזמנים קיימים</Text>
      <Text style={st.note}>לא נשלחה אף הודעה. שליחת הזמנות תתבצע רק אחרי שתאשרו קמפיין.</Text>
      <Primary label="לרשימת המוזמנים" onPress={onFinished} />
    </Center>
  );

  const c = preview!.counts;
  const unresolved = plan?.unresolved.length ?? 0;
  return (
    <View style={st.root}>
      <ScrollView contentContainerStyle={st.scroll}>
        <Pressable onPress={onBack} accessibilityRole="button" style={st.back}><Text style={st.backText}>→ חזרה לבחירה</Text></Pressable>
        <Text style={st.h1}>סקירה לפני שמירה</Text>
        <Text style={st.muted}>{c.total} אנשי קשר נבחרו להזמנה</Text>

        <View style={st.tiles}>
          <Tile n={plan?.summary.create ?? 0} label="חדשים" color={colors.sage} />
          <Tile n={c.existingMatch - c.conflicts} label="כבר ברשימה" sub="יאוחדו" color={colors.gold} />
          <Tile n={unresolved} label="צריך החלטה" color={unresolved ? colors.danger : colors.muted} />
          <Tile n={c.invalid + c.duplicateInBatch} label="ידולגו" color={colors.muted} />
        </View>

        <Text style={st.section}>לאיזה צד לשייך את החדשים?</Text>
        <View style={st.segment} accessibilityRole="radiogroup">
          {SIDES.map(([v, l]) => (
            <Pressable key={v} onPress={() => setSide(v)} accessibilityRole="radio" accessibilityState={{ checked: side === v }} style={[st.segItem, side === v && st.segOn]}>
              <Text style={[st.segText, side === v && { color: colors.warmWhite }]}>{l}</Text>
            </Pressable>
          ))}
        </View>

        {conflicts.length > 0 && <Text style={st.section}>אותו מספר, שם אחר</Text>}
        {conflicts.map((r) => {
          if (r.kind !== 'existing_match') return null;
          const id = r.contact.localId, chosen = choices[id]?.action;
          const set = (action: RowAction) => setChoices((p) => ({ ...p, [id]: { action, targetGroupId: action === 'link' ? r.matches[0]!.guestId : undefined } }));
          return (
            <View key={id} style={st.conflict}>
              <Text style={st.cName}>{r.contact.displayName}</Text>
              <Text style={st.cSub}>המספר כבר שייך ל{r.matches.map((m) => `"${m.displayName}"`).join(', ')} — אולי בן משפחה שחולק מספר?</Text>
              <View style={st.cActions}>
                <Choice label="אותו אדם / משפחה — לאחד" on={chosen === 'link'} onPress={() => set('link')} />
                <Choice label="אדם נפרד" on={chosen === 'new'} onPress={() => set('new')} />
                <Choice label="לדלג" on={chosen === 'skip'} onPress={() => set('skip')} />
              </View>
            </View>
          );
        })}

        {problems.length > 0 && (
          <>
            <Text style={st.section}>ידולגו</Text>
            {problems.slice(0, 50).map((r) => (
              <Text key={r.contact.localId} style={st.problem}>{r.contact.displayName} · {r.kind === 'invalid' ? 'מספר לא תקין' : 'מופיע פעמיים בבחירה'}</Text>
            ))}
          </>
        )}
      </ScrollView>
      <View style={st.footer}>
        <Text style={st.note}>רק אנשי הקשר שבחרתם יישמרו. פנקס הכתובות לא עולה לשרת, ולא תישלח אף הודעה.</Text>
        <Primary label={unresolved ? (unresolved === 1 ? "נותרה החלטה אחת" : `נותרו ${unresolved} החלטות`) : `הוספה לרשימה (${plan?.rows.length ?? 0})`} disabled={!!unresolved || phase.k === 'committing'} busy={phase.k === 'committing'} onPress={commit} />
      </View>
    </View>
  );
}

const Center = ({ children }: { children: React.ReactNode }) => <View style={st.center}>{children}</View>;
const Tile = ({ n, label, sub, color }: { n: number; label: string; sub?: string; color: string }) => (
  <View style={st.tile}><View style={[st.dot, { backgroundColor: color }]} /><Text style={st.tileN}>{n}</Text><Text style={st.tileL}>{label}</Text>{sub && <Text style={st.tileS}>{sub}</Text>}</View>
);
const Choice = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[st.choice, on && st.choiceOn]}><Text style={[st.choiceText, on && { color: colors.warmWhite }]}>{label}</Text></Pressable>
);
const Primary = ({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) => (
  <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[st.primary, disabled && { opacity: 0.45 }]}>
    {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryText}>{label}</Text>}
  </Pressable>
);

const rtl = { textAlign: 'right' as const, writingDirection: 'rtl' as const };
const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  scroll: { padding: 22, paddingBottom: 40, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: colors.ivory },
  back: { alignSelf: 'flex-end', paddingVertical: 6 },
  backText: { color: colors.goldDeep, fontSize: 15, ...rtl },
  h1: { fontFamily: serif, fontSize: 32, color: colors.charcoal, ...rtl },
  h2: { fontFamily: serif, fontSize: 26, color: colors.charcoal, textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 15, lineHeight: 22, ...rtl },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', writingDirection: 'rtl' },
  tiles: { flexDirection: 'row-reverse', gap: 8, marginTop: 8 },
  tile: { flex: 1, backgroundColor: colors.warmWhite, borderWidth: 1, borderColor: colors.line, borderRadius: 18, paddingVertical: 12, alignItems: 'center', gap: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tileN: { fontFamily: serif, fontSize: 26, color: colors.charcoal },
  tileL: { fontSize: 12, color: colors.charcoal, textAlign: 'center' },
  tileS: { fontSize: 10, color: colors.muted },
  section: { marginTop: 14, fontSize: 14, color: colors.muted, fontWeight: '500', ...rtl },
  segment: { flexDirection: 'row-reverse', backgroundColor: colors.warmWhite, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 4, gap: 4 },
  segItem: { flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
  segOn: { backgroundColor: colors.charcoal },
  segText: { fontSize: 15, color: colors.charcoal },
  conflict: { backgroundColor: colors.warmWhite, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 6 },
  cName: { fontFamily: serif, fontSize: 21, color: colors.charcoal, ...rtl },
  cSub: { fontSize: 13, color: colors.muted, lineHeight: 19, ...rtl },
  cActions: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  choice: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.ivory },
  choiceOn: { backgroundColor: colors.charcoal, borderColor: colors.charcoal },
  choiceText: { fontSize: 13, color: colors.charcoal },
  problem: { fontSize: 14, color: colors.muted, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line, ...rtl },
  footer: { padding: 18, paddingBottom: 28, gap: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.warmWhite },
  primary: { minHeight: 54, borderRadius: 16, backgroundColor: colors.goldDeep, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '500' },
  check: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.sageSoft, alignItems: 'center', justifyContent: 'center' },
});
