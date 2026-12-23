import { Platform, type TextStyle } from 'react-native';

type Weight = 'medium' | 'semibold' | 'bold' | 'heavy';

// The iPhone has a rounded face of its own. Android can't pick a loaded font's weight, so each weight
// of Nunito is a family.
const faces: Record<Weight, Pick<TextStyle, 'fontFamily' | 'fontWeight'>> = Platform.select({
  ios: {
    medium: { fontFamily: 'ui-rounded', fontWeight: '500' },
    semibold: { fontFamily: 'ui-rounded', fontWeight: '600' },
    bold: { fontFamily: 'ui-rounded', fontWeight: '700' },
    heavy: { fontFamily: 'ui-rounded', fontWeight: '800' },
  },
  default: {
    medium: { fontFamily: 'Nunito-Medium' },
    semibold: { fontFamily: 'Nunito-SemiBold' },
    bold: { fontFamily: 'Nunito-Bold' },
    heavy: { fontFamily: 'Nunito-ExtraBold' },
  },
});

export const typography = {
  display: { ...faces.heavy, fontSize: 34, lineHeight: 40 },
  title1: { ...faces.heavy, fontSize: 28, lineHeight: 34 },
  title2: { ...faces.heavy, fontSize: 20, lineHeight: 25 },
  headline: { ...faces.bold, fontSize: 18, lineHeight: 22 },
  button: { ...faces.heavy, fontSize: 18, lineHeight: 22 },
  buttonSmall: { ...faces.heavy, fontSize: 17, lineHeight: 22 },
  body: { ...faces.medium, fontSize: 17, lineHeight: 22 },
  row: { ...faces.semibold, fontSize: 17, lineHeight: 22 },
  strong: { ...faces.bold, fontSize: 17, lineHeight: 22 },
  callout: { ...faces.medium, fontSize: 16, lineHeight: 22 },
  note: { ...faces.medium, fontSize: 16, lineHeight: 23 },
  chip: { ...faces.bold, fontSize: 16, lineHeight: 22 },
  subhead: { ...faces.medium, fontSize: 15, lineHeight: 20 },
  label: { ...faces.bold, fontSize: 15, lineHeight: 20 },
  detail: { ...faces.medium, fontSize: 14, lineHeight: 18 },
  detailStrong: { ...faces.bold, fontSize: 14, lineHeight: 18 },
  footnote: { ...faces.medium, fontSize: 13, lineHeight: 18 },
  tab: { ...faces.bold, fontSize: 11, lineHeight: 13 },
} as const satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof typography;

// Headings stop growing sooner than body text, as on iOS. Long words would split across lines.
export const maxTextScale: Partial<Record<TypeVariant, number>> = {
  display: 1.6,
  title1: 1.8,
  title2: 2,
  tab: 1.4,
};
