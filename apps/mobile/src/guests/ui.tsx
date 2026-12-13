import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RsvpStatusV, DeliveryStatusV } from '@wedo/shared';
import { colors } from '../theme';

export const RSVP_META: Record<RsvpStatusV, { label: string; fg: string; bg: string }> = {
  attending: { label: 'מגיעים', fg: '#5F6F52', bg: colors.sageSoft },
  declined: { label: 'לא מגיעים', fg: colors.danger, bg: colors.dangerSoft },
  maybe: { label: 'מתלבטים', fg: colors.goldDeep, bg: '#F4ECDD' },
  pending: { label: 'טרם ענו', fg: colors.muted, bg: '#F1EDE6' },
};
export const DELIVERY_LABEL: Record<DeliveryStatusV, string> = {
  not_sent: 'טרם נשלחה הזמנה', queued: 'בתור לשליחה', sent: 'ההזמנה נשלחה', delivered: 'ההודעה נמסרה', read: 'ההודעה נקראה', failed: 'ההודעה נכשלה',
};
export const SIDE_LABEL = { groom: 'צד החתן', bride: 'צד הכלה', shared: 'משותף' } as const;

export function Pill({ status }: { status: RsvpStatusV }) {
  const m = RSVP_META[status];
  return <View style={[s.pill, { backgroundColor: m.bg }]}><Text style={[s.pillText, { color: m.fg }]}>{m.label}</Text></View>;
}

export function Chip({ label, count, on, onPress, color }: { label: string; count?: number; on: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
      {color && <View style={[s.dot, { backgroundColor: color }]} />}
      <Text style={[s.chipText, on && { color: colors.warmWhite }]}>{label}{count !== undefined ? ` · ${count}` : ''}</Text>
    </Pressable>
  );
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <View style={s.stepper}>
      <Text style={s.stepLabel}>{label}</Text>
      <View style={s.stepCtl}>
        <Pressable accessibilityLabel={`הפחתת ${label}`} disabled={value <= min} onPress={() => onChange(value - 1)} style={[s.stepBtn, value <= min && { opacity: 0.35 }]}><Text style={s.stepGlyph}>−</Text></Pressable>
        <Text style={s.stepVal}>{value}</Text>
        <Pressable accessibilityLabel={`הוספת ${label}`} disabled={value >= max} onPress={() => onChange(value + 1)} style={[s.stepBtn, value >= max && { opacity: 0.35 }]}><Text style={s.stepGlyph}>+</Text></Pressable>
      </View>
    </View>
  );
}

export const initials = (name: string) => name.replace(/^משפחת\s+/, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('');

const s = StyleSheet.create({
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 12, fontWeight: '500' },
  chip: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.warmWhite },
  chipOn: { backgroundColor: colors.charcoal, borderColor: colors.charcoal },
  chipText: { fontSize: 13, color: colors.charcoal },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stepper: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.warmWhite },
  stepLabel: { fontSize: 15, color: colors.charcoal },
  stepCtl: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ivory },
  stepGlyph: { fontSize: 20, color: colors.charcoal },
  stepVal: { minWidth: 22, textAlign: 'center', fontSize: 20, color: colors.charcoal },
});
