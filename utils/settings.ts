import { DEFAULT_BACKGROUND, isBackgroundAllowed, isHexColor } from './backgrounds';
import { PADDING_MAX, RADIUS_MAX, RATIOS, SHADOW_MAX, clamp, type Ratio } from './layout';

export interface Settings {
  /** A preset id from BACKGROUNDS, or 'custom'. */
  background: string;
  customFrom: string;
  customTo: string;
  padding: number;
  radius: number;
  shadow: number;
  frame: boolean;
  frameTheme: 'light' | 'dark';
  ratio: Ratio;
}

export const DEFAULT_SETTINGS: Settings = {
  background: DEFAULT_BACKGROUND,
  customFrom: '#f43f5e',
  customTo: '#f97316',
  padding: 8,
  radius: 12,
  shadow: 50,
  frame: false,
  frameTheme: 'light',
  ratio: 'auto',
};

const num = (value: unknown, fallback: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(clamp(value, 0, max)) : fallback;

/** Turns anything read from storage into valid settings. Pro-only choices fall back to free ones without Pro. */
export function sanitizeSettings(raw: unknown, pro: boolean): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const background =
    typeof r.background === 'string' && isBackgroundAllowed(r.background, pro) ? r.background : d.background;
  return {
    background,
    customFrom: isHexColor(r.customFrom) ? r.customFrom.toLowerCase() : d.customFrom,
    customTo: isHexColor(r.customTo) ? r.customTo.toLowerCase() : d.customTo,
    padding: num(r.padding, d.padding, PADDING_MAX),
    radius: num(r.radius, d.radius, RADIUS_MAX),
    shadow: num(r.shadow, d.shadow, SHADOW_MAX),
    frame: typeof r.frame === 'boolean' ? r.frame : d.frame,
    frameTheme: r.frameTheme === 'dark' || r.frameTheme === 'light' ? r.frameTheme : d.frameTheme,
    ratio: RATIOS.some((x) => x.id === r.ratio) ? (r.ratio as Ratio) : d.ratio,
  };
}

export interface Preset {
  name: string;
  settings: Settings;
}

export const PRESET_LIMIT = 12;
export const PRESET_NAME_MAX = 24;

export const cleanPresetName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, PRESET_NAME_MAX);

/** Validates presets read from storage. Presets are a Pro feature, so their settings are sanitised as Pro. */
export function sanitizePresets(raw: unknown): Preset[] {
  if (!Array.isArray(raw)) return [];
  const out: Preset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const name = typeof item.name === 'string' ? cleanPresetName(item.name) : '';
    if (!name || out.some((p) => p.name === name)) continue;
    out.push({ name, settings: sanitizeSettings(item.settings, true) });
    if (out.length === PRESET_LIMIT) break;
  }
  return out;
}

/** Adds a preset, replacing one with the same name. Returns null when the name is empty or the list is full. */
export function upsertPreset(presets: Preset[], name: string, settings: Settings): Preset[] | null {
  const clean = cleanPresetName(name);
  if (!clean) return null;
  const preset: Preset = { name: clean, settings: { ...settings } };
  const index = presets.findIndex((p) => p.name === clean);
  if (index >= 0) return presets.map((p, i) => (i === index ? preset : p));
  if (presets.length >= PRESET_LIMIT) return null;
  return [...presets, preset];
}
