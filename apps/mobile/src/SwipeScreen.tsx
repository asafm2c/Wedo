import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, AccessibilityInfo } from 'react-native';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createDeck, decide, undo, progress, DIRECTION_TO_DECISION, type DeckState, type SwipeDecision } from '@wedo/shared';
import type { DeckContact } from './contacts';
import { colors, radius, serif } from './theme';

const STORE_KEY = 'wedo.swipe.v1';
const SWIPE_X = 110, SWIPE_UP = 120;

function haptic(kind: SwipeDecision) {
  if (Platform.OS === 'web') return;
  if (kind === 'invite') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

export function SwipeScreen({ contacts, onContinue, onClose }: { contacts: DeckContact[]; onContinue: (invited: DeckContact[]) => void; onClose?: () => void }) {
  const byKey = useMemo(() => new Map(contacts.map((c) => [c.key, c])), [contacts]);
  const [deck, setDeck] = useState<DeckState>(() => createDeck(contacts.map((c) => c.key)));
  const { width } = useWindowDimensions();
  const pos = useRef(new Animated.ValueXY()).current;

  // resume from where the user stopped
  useEffect(() => {
    AsyncStorage.getItem(STORE_KEY).then((raw) => { if (raw) setDeck(createDeck(contacts.map((c) => c.key), JSON.parse(raw))); }).catch(() => {}); // storage may be unavailable (sandboxed web)
  }, [contacts]);
  useEffect(() => { AsyncStorage.setItem(STORE_KEY, JSON.stringify({ decisions: deck.decisions, history: deck.history })).catch(() => {}); }, [deck]);

  const current = byKey.get(deck.order[deck.cursor] ?? '');
  const p = progress(deck);

  const commit = (d: SwipeDecision) => {
    haptic(d);
    AccessibilityInfo.announceForAccessibility?.(d === 'invite' ? 'הוזמן' : d === 'skip' ? 'דילוג' : 'נשמר להמשך');
    setDeck((s) => decide(s, d));
    pos.setValue({ x: 0, y: 0 });
  };
  const fly = (d: SwipeDecision) => {
    const to = d === 'invite' ? { x: width * 1.4, y: 0 } : d === 'skip' ? { x: -width * 1.4, y: 0 } : { x: 0, y: -900 };
    Animated.timing(pos, { toValue: to, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start(() => commit(d));
  };

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
    onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
    onPanResponderRelease: (_, g) => {
      // Physical direction only — never flipped for RTL (spec Phase 5).
      if (g.dx > SWIPE_X || g.vx > 0.8) return fly(DIRECTION_TO_DECISION.right);
      if (g.dx < -SWIPE_X || g.vx < -0.8) return fly(DIRECTION_TO_DECISION.left);
      if (g.dy < -SWIPE_UP) return fly(DIRECTION_TO_DECISION.up);
      Animated.spring(pos, { toValue: { x: 0, y: 0 }, friction: 6, useNativeDriver: Platform.OS !== 'web' }).start();
    },
  }), [width]);

  const rotate = pos.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-14deg', '0deg', '14deg'] });
  const inviteOpacity = pos.x.interpolate({ inputRange: [20, SWIPE_X], outputRange: [0, 1], extrapolate: 'clamp' });
  const skipOpacity = pos.x.interpolate({ inputRange: [-SWIPE_X, -20], outputRange: [1, 0], extrapolate: 'clamp' });
  const laterOpacity = pos.y.interpolate({ inputRange: [-SWIPE_UP, -20], outputRange: [1, 0], extrapolate: 'clamp' });
  const nextScale = pos.x.interpolate({ inputRange: [-width, 0, width], outputRange: [1, 0.95, 1], extrapolate: 'clamp' });

  const continueToReview = () => onContinue(deck.order.filter((k) => deck.decisions[k] === 'invite').map((k) => byKey.get(k)!));

  const upcoming = deck.order.slice(deck.cursor + 1).filter((k) => !deck.decisions[k]).slice(0, 2);

  return (
    <View style={st.root}>
      <View style={st.header}>
        {onClose && <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="סגירה" style={st.close}><Text style={st.closeText}>✕ סגירה</Text></Pressable>}
        <View style={st.titleRow}>
          <Text style={st.title}>מי מוזמן?</Text>
          {p.invited > 0 && (
            <Pressable onPress={continueToReview} accessibilityRole="button" style={st.next}><Text style={st.nextText}>המשך ({p.invited})</Text></Pressable>
          )}
        </View>
        <Text style={st.subtitle}>{p.remaining > 0 ? `נשארו ${p.remaining} אנשי קשר` : 'סיימתם לעבור על כולם'} · {p.invited} הוזמנו</Text>
        <View style={st.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: p.total, now: p.done }}>
          <View style={[st.fill, { width: `${p.total ? (p.done / p.total) * 100 : 0}%` }]} />
        </View>
      </View>

      <View style={st.stage}>
        {upcoming.slice().reverse().map((k, i) => (
          <Animated.View key={k} style={[st.card, st.back, { transform: [{ scale: i === upcoming.length - 1 ? nextScale : 0.9 }, { translateY: i === upcoming.length - 1 ? 14 : 26 }] }]}>
            <CardBody c={byKey.get(k)!} />
          </Animated.View>
        ))}
        {current ? (
          <Animated.View {...pan.panHandlers} style={[st.card, { transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] }]}
            accessible accessibilityLabel={`${current.name}. החליקו ימינה להזמנה, שמאלה לדילוג`}>
            <Animated.View style={[st.stamp, st.stampInvite, { opacity: inviteOpacity }]}><Text style={[st.stampText, { color: colors.sage }]}>מוזמן</Text></Animated.View>
            <Animated.View style={[st.stamp, st.stampSkip, { opacity: skipOpacity }]}><Text style={[st.stampText, { color: colors.danger }]}>דילוג</Text></Animated.View>
            <Animated.View style={[st.stamp, st.stampLater, { opacity: laterOpacity }]}><Text style={[st.stampText, { color: colors.goldDeep }]}>אחר כך</Text></Animated.View>
            <CardBody c={current} />
          </Animated.View>
        ) : (
          <View style={st.empty}><Text style={st.emptyTitle}>כל הכבוד ✨</Text><Text style={st.muted}>{p.invited} אנשי קשר נבחרו להזמנה. {p.later ? `${p.later} ממתינים להחלטה.` : ''}</Text>
            {p.invited > 0 && <Pressable onPress={continueToReview} style={[st.next, { marginTop: 10 }]}><Text style={st.nextText}>לסקירה ושמירה</Text></Pressable>}
            <Pressable onPress={() => setDeck(createDeck(contacts.map((c) => c.key)))} style={{ marginTop: 6, padding: 8 }}><Text style={{ color: colors.goldDeep }}>להתחיל מחדש</Text></Pressable></View>
        )}
      </View>

      {/* Buttons laid out LTR on purpose: left = skip, right = invite, matching the gesture. */}
      <View style={st.actions}>
        <RoundButton label="דילוג" glyph="✕" color={colors.danger} onPress={() => current && fly('skip')} />
        <RoundButton label="ביטול" glyph="↺" small color={colors.muted} onPress={() => { pos.setValue({ x: 0, y: 0 }); setDeck(undo); }} />
        <RoundButton label="אחר כך" glyph="★" small color={colors.gold} onPress={() => current && fly('later')} />
        <RoundButton label="הזמנה" glyph="♥" color={colors.sage} onPress={() => current && fly('invite')} />
      </View>
    </View>
  );
}

function initials(name: string) { return name.split(/\s+/).slice(0, 2).map((w) => w[0]).join(''); }

function CardBody({ c }: { c: DeckContact }) {
  return (
    <View style={st.body}>
      <View style={st.avatar}><Text style={st.avatarText}>{initials(c.name)}</Text></View>
      <Text style={st.name} numberOfLines={2}>{c.name}</Text>
      <Text style={st.phone}>{c.phone}</Text>
      {c.suggestedCategory && <View style={st.tag}><Text style={st.tagText}>הצעה: {c.suggestedCategory}</Text></View>}
      {c.alreadyInvitedBy && <View style={[st.tag, { backgroundColor: colors.sageSoft }]}><Text style={[st.tagText, { color: colors.sage }]}>כבר ברשימה · נוסף ע״י {c.alreadyInvitedBy}</Text></View>}
    </View>
  );
}

function RoundButton({ label, glyph, color, onPress, small }: { label: string; glyph: string; color: string; onPress: () => void; small?: boolean }) {
  const size = small ? 52 : 68;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [st.round, { width: size, height: size, transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <Text style={{ fontSize: small ? 20 : 26, color }}>{glyph}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory, paddingTop: 18 },
  header: { paddingHorizontal: 24, gap: 6 },
  close: { alignSelf: 'flex-end', paddingVertical: 4 },
  closeText: { color: colors.goldDeep, fontSize: 15 },
  titleRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  next: { backgroundColor: colors.charcoal, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  nextText: { color: colors.warmWhite, fontSize: 14 },
  title: { fontFamily: serif, fontSize: 34, color: colors.charcoal, textAlign: 'right', writingDirection: 'rtl' },
  subtitle: { fontSize: 14, color: colors.muted, textAlign: 'right', writingDirection: 'rtl' },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.line, overflow: 'hidden', marginTop: 6, flexDirection: 'row-reverse' },
  fill: { height: 4, backgroundColor: colors.gold, borderRadius: 2 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  card: { position: 'absolute', width: '88%', maxWidth: 380, height: '94%', maxHeight: 520, backgroundColor: colors.warmWhite, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line,
    shadowColor: '#2B2A28', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 6 },
  back: { opacity: 0.9 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  avatar: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.champagne, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  avatarText: { fontFamily: serif, fontSize: 40, color: colors.goldDeep },
  name: { fontFamily: serif, fontSize: 30, color: colors.charcoal, textAlign: 'center', writingDirection: 'rtl' },
  phone: { fontSize: 16, color: colors.muted, writingDirection: 'ltr' },
  tag: { marginTop: 6, paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.ivory, borderWidth: 1, borderColor: colors.line },
  tagText: { fontSize: 13, color: colors.muted, writingDirection: 'rtl' },
  stamp: { position: 'absolute', top: 28, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 2, borderRadius: 12, zIndex: 2 },
  stampInvite: { left: 24, borderColor: colors.sage, transform: [{ rotate: '-12deg' }] },
  stampSkip: { right: 24, borderColor: colors.danger, transform: [{ rotate: '12deg' }] },
  stampLater: { alignSelf: 'center', borderColor: colors.gold },
  stampText: { fontSize: 22, fontWeight: '700', letterSpacing: 1 },
  actions: { flexDirection: 'row', direction: 'ltr', justifyContent: 'center', alignItems: 'center', gap: 18, paddingBottom: 34, paddingTop: 10 },
  round: { borderRadius: 999, backgroundColor: colors.warmWhite, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line,
    shadowColor: '#2B2A28', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  empty: { alignItems: 'center', gap: 8 },
  emptyTitle: { fontFamily: serif, fontSize: 30, color: colors.charcoal },
  muted: { color: colors.muted, textAlign: 'center', writingDirection: 'rtl' },
});
