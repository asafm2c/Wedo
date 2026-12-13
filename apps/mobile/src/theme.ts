export const colors = {
  ivory: '#FBF8F2', warmWhite: '#FFFDF9', champagne: '#EADBC4', gold: '#B8975A', goldDeep: '#8C6F3E',
  sage: '#8A9A7B', sageSoft: '#E6EBDF', charcoal: '#2B2A28', muted: '#6E6A63', line: '#E8E1D5', danger: '#A2463B', dangerSoft: '#F3E3E0',
};
export const radius = { card: 28, button: 18, pill: 999 };
import { Platform } from 'react-native';
export const serif = Platform.OS === 'web' ? "'Frank Ruhl Libre', Georgia, serif" : 'serif';
