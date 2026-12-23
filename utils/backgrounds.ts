export interface Background {
  id: string;
  name: string;
  /** One colour is a solid fill, two or more a linear gradient. */
  colors: string[];
  angle: number;
  pro: boolean;
}

export const CUSTOM_BACKGROUND = 'custom';
export const DEFAULT_BACKGROUND = 'sunrise';

export const BACKGROUNDS: Background[] = [
  { id: 'sunrise', name: 'Sunrise', colors: ['#f43f5e', '#f97316'], angle: 135, pro: false },
  { id: 'ocean', name: 'Ocean', colors: ['#38bdf8', '#6366f1'], angle: 135, pro: false },
  { id: 'mist', name: 'Mist', colors: ['#e2e8f0', '#f8fafc'], angle: 160, pro: false },
  { id: 'ink', name: 'Ink', colors: ['#0f172a'], angle: 0, pro: false },
  { id: 'aurora', name: 'Aurora', colors: ['#34d399', '#3b82f6'], angle: 135, pro: true },
  { id: 'grape', name: 'Grape', colors: ['#a855f7', '#ec4899'], angle: 135, pro: true },
  { id: 'peach', name: 'Peach', colors: ['#fda4af', '#fde68a'], angle: 135, pro: true },
  { id: 'mint', name: 'Mint', colors: ['#a7f3d0', '#67e8f9'], angle: 135, pro: true },
  { id: 'lagoon', name: 'Lagoon', colors: ['#22d3ee', '#0f766e'], angle: 150, pro: true },
  { id: 'dusk', name: 'Dusk', colors: ['#1e1b4b', '#7c3aed'], angle: 150, pro: true },
  { id: 'ember', name: 'Ember', colors: ['#7f1d1d', '#f59e0b'], angle: 135, pro: true },
  { id: 'candy', name: 'Candy', colors: ['#f0abfc', '#818cf8'], angle: 135, pro: true },
  { id: 'forest', name: 'Forest', colors: ['#14532d', '#84cc16'], angle: 150, pro: true },
  { id: 'steel', name: 'Steel', colors: ['#334155', '#94a3b8'], angle: 160, pro: true },
  { id: 'midnight', name: 'Midnight', colors: ['#020617', '#1e293b'], angle: 160, pro: true },
  { id: 'paper', name: 'Paper', colors: ['#ffffff'], angle: 0, pro: true },
];

export const CUSTOM_ANGLE = 135;

const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (value: unknown): value is string => typeof value === 'string' && HEX.test(value);

export function findBackground(id: string): Background | undefined {
  return BACKGROUNDS.find((b) => b.id === id);
}

/** Whether the given background id may be used with or without Pro. */
export function isBackgroundAllowed(id: string, pro: boolean): boolean {
  if (id === CUSTOM_BACKGROUND) return pro;
  const bg = findBackground(id);
  return !!bg && (pro || !bg.pro);
}

export interface Fill {
  colors: string[];
  angle: number;
}

/** The fill to paint for the chosen background. Falls back to the default when the choice is not allowed. */
export function resolveFill(
  choice: { background: string; customFrom: string; customTo: string },
  pro: boolean,
): Fill {
  if (choice.background === CUSTOM_BACKGROUND && pro) {
    return { colors: [choice.customFrom, choice.customTo], angle: CUSTOM_ANGLE };
  }
  const bg =
    (isBackgroundAllowed(choice.background, pro) && findBackground(choice.background)) ||
    findBackground(DEFAULT_BACKGROUND)!;
  return { colors: bg.colors, angle: bg.angle };
}

/** CSS for a swatch showing the fill. */
export function fillCss(fill: Fill): string {
  if (fill.colors.length === 1) return fill.colors[0]!;
  return `linear-gradient(${fill.angle}deg, ${fill.colors.join(', ')})`;
}
