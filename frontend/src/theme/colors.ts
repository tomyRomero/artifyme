export type Scheme = 'light' | 'dark';

// Each part of the app has a wall of its own color
export type Wall = 'gallery' | 'draw' | 'painting' | 'artwork' | 'describe' | 'me';

// The same on every wall, in light and dark
export const paint = {
  paper: '#FFFFFF',
  onPaper: '#17171C',
  onPaperMuted: '#5B5B66',
  yellow: '#FFC21A',
  green: '#0B7A43',
  red: '#C92A17',
  crayon: '#33658A',
  crayonRed: '#E23A26',
  crayonRedLip: '#A3210F',
  highlighter: '#FFD84D',
  dim: 'rgba(10, 14, 20, 0.34)',
  guide: 'rgba(51, 101, 138, 0.3)',
  focus: '#2F7BFF',
} as const;

export interface Palette {
  wall: string;
  ink: string;
  inkMuted: string;
  line: string;
  button: string;
  onButton: string;
  buttonQuiet: string;
  // The tab bar and the search button
  glass: string;
  glassEdge: string;
  glassSelected: string;
  card: string;
  onCard: string;
  onCardMuted: string;
  cardLine: string;
  field: string;
  // Under sheets of paper, hard edged
  shadow: string;
  danger: string;
  note: string;
  onNote: string;
  onNoteMuted: string;
  menu: string;
  onMenu: string;
  crayonEdge: string;
  // The box of colors, and its shelves from the back to the front
  box: string;
  boxMiddle: string;
  boxFront: string;
  onBox: string;
}

export type ColorToken = keyof Palette;

const walls: Record<Scheme, Record<Wall, string>> = {
  light: {
    gallery: '#FFC21A',
    draw: '#33658A',
    painting: '#FFA3C4',
    artwork: '#0B7A43',
    describe: '#3CCFC0',
    me: '#B9A6FF',
  },
  dark: {
    gallery: '#35205E',
    draw: '#0F3A5C',
    painting: '#651B3C',
    artwork: '#0A4629',
    describe: '#0B5C66',
    me: '#3F3C9E',
  },
};

// Frosted glass over the bare wall, as solid colors. White paper passes under the tab bar,
// and see-through glass would vanish on it.
const glass: Record<Scheme, Record<Wall, string>> = {
  light: {
    gallery: '#FFEEB8',
    draw: '#BED5E7',
    painting: '#FFE1F1',
    artwork: '#B8DFC5',
    describe: '#B8F8F1',
    me: '#EDE4FF',
  },
  dark: {
    gallery: '#31274C',
    draw: '#1F3249',
    painting: '#49233A',
    artwork: '#1F372E',
    describe: '#1F3E49',
    me: '#312F67',
  },
};

type OnEveryWall = Omit<Palette, 'wall' | 'glass'>;

const light: OnEveryWall = {
  ink: '#17171C',
  inkMuted: 'rgba(23, 23, 28, 0.78)',
  line: 'rgba(23, 23, 28, 0.16)',
  button: '#17171C',
  onButton: '#FFFFFF',
  buttonQuiet: 'rgba(255, 255, 255, 0.5)',
  glassEdge: 'rgba(255, 255, 255, 0.75)',
  glassSelected: 'rgba(23, 23, 28, 0.12)',
  card: '#FFFFFF',
  onCard: '#17171C',
  onCardMuted: '#5B5B66',
  cardLine: 'rgba(23, 23, 28, 0.12)',
  field: '#FFFFFF',
  shadow: 'rgba(23, 23, 28, 0.24)',
  danger: '#C92A17',
  note: '#FFFFFF',
  onNote: '#17171C',
  onNoteMuted: '#5B5B66',
  menu: '#FFFFFF',
  onMenu: '#17171C',
  crayonEdge: 'rgba(23, 23, 28, 0.5)',
  box: '#FFC21A',
  boxMiddle: '#F2AE00',
  boxFront: '#E09C00',
  onBox: '#17171C',
};

// These carry white words in light mode too
export const deepWalls: ReadonlySet<Wall> = new Set(['draw', 'artwork']);

const deep: OnEveryWall = {
  ...light,
  ink: '#FFFFFF',
  inkMuted: 'rgba(255, 255, 255, 0.93)',
  line: 'rgba(255, 255, 255, 0.24)',
  button: '#FFFFFF',
  onButton: '#17171C',
  buttonQuiet: 'rgba(255, 255, 255, 0.08)',
};

const dark: OnEveryWall = {
  ink: '#F6F4EF',
  inkMuted: 'rgba(246, 244, 239, 0.82)',
  line: 'rgba(255, 255, 255, 0.24)',
  button: '#FFFFFF',
  onButton: '#17171C',
  buttonQuiet: 'rgba(255, 255, 255, 0.14)',
  glassEdge: 'rgba(255, 255, 255, 0.16)',
  glassSelected: 'rgba(255, 255, 255, 0.16)',
  card: 'rgba(0, 0, 0, 0.26)',
  onCard: '#F6F4EF',
  onCardMuted: 'rgba(246, 244, 239, 0.78)',
  cardLine: 'rgba(255, 255, 255, 0.14)',
  field: 'rgba(0, 0, 0, 0.3)',
  shadow: 'rgba(23, 23, 28, 0.24)',
  danger: '#FFB0A6',
  note: 'rgba(0, 0, 0, 0.24)',
  onNote: '#F6F4EF',
  onNoteMuted: 'rgba(246, 244, 239, 0.82)',
  menu: '#23262B',
  onMenu: '#F6F4EF',
  crayonEdge: 'rgba(255, 255, 255, 0.55)',
  box: '#35205E',
  boxMiddle: '#2A1850',
  boxFront: '#201140',
  onBox: '#F6F4EF',
};

function palettesFor(wall: Wall): Record<Scheme, Palette> {
  return {
    light: { ...(deepWalls.has(wall) ? deep : light), wall: walls.light[wall], glass: glass.light[wall] },
    dark: { ...dark, wall: walls.dark[wall], glass: glass.dark[wall] },
  };
}

export const palettes: Record<Wall, Record<Scheme, Palette>> = {
  gallery: palettesFor('gallery'),
  draw: palettesFor('draw'),
  painting: palettesFor('painting'),
  artwork: palettesFor('artwork'),
  describe: palettesFor('describe'),
  me: palettesFor('me'),
};
