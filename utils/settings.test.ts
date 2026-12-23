import { describe, expect, test } from 'bun:test';
import { DEFAULT_SETTINGS, PRESET_LIMIT, sanitizePresets, sanitizeSettings, upsertPreset } from './settings';

describe('sanitizeSettings', () => {
  test('returns the defaults for junk', () => {
    for (const junk of [undefined, null, 'x', 42, []]) expect(sanitizeSettings(junk, false)).toEqual(DEFAULT_SETTINGS);
  });
  test('clamps and rounds numbers, rejects wrong types', () => {
    const s = sanitizeSettings({ padding: 999, radius: -3, shadow: 33.6, frame: 'yes', ratio: '21:9', frameTheme: 'blue' }, false);
    expect(s.padding).toBe(20);
    expect(s.radius).toBe(0);
    expect(s.shadow).toBe(34);
    expect(s.frame).toBe(false);
    expect(s.ratio).toBe('auto');
    expect(s.frameTheme).toBe('light');
    expect(sanitizeSettings({ padding: Number.NaN }, false).padding).toBe(DEFAULT_SETTINGS.padding);
  });
  test('keeps valid values', () => {
    const valid = { ...DEFAULT_SETTINGS, background: 'ink', padding: 3, frame: true, frameTheme: 'dark', ratio: '4:3' };
    expect(sanitizeSettings(valid, false)).toEqual(valid as typeof DEFAULT_SETTINGS);
  });
  test('Pro backgrounds fall back to the default without Pro', () => {
    expect(sanitizeSettings({ background: 'aurora' }, false).background).toBe('sunrise');
    expect(sanitizeSettings({ background: 'custom' }, false).background).toBe('sunrise');
    expect(sanitizeSettings({ background: 'aurora' }, true).background).toBe('aurora');
    expect(sanitizeSettings({ background: 'custom' }, true).background).toBe('custom');
  });
  test('custom colours must be six-digit hex', () => {
    const s = sanitizeSettings({ customFrom: '#ABCDEF', customTo: 'javascript:alert(1)' }, true);
    expect(s.customFrom).toBe('#abcdef');
    expect(s.customTo).toBe(DEFAULT_SETTINGS.customTo);
  });
});

describe('presets', () => {
  test('sanitizePresets drops junk, duplicates and anything past the limit', () => {
    const raw = [
      null,
      { name: '  Blog   post ', settings: { background: 'aurora', padding: 5 } },
      { name: 'Blog post', settings: {} },
      { name: '', settings: {} },
      { settings: {} },
      ...Array.from({ length: 20 }, (_, i) => ({ name: `p${i}`, settings: {} })),
    ];
    const out = sanitizePresets(raw);
    expect(out).toHaveLength(PRESET_LIMIT);
    expect(out[0]!.name).toBe('Blog post');
    expect(out[0]!.settings.background).toBe('aurora');
    expect(out[0]!.settings.padding).toBe(5);
    expect(sanitizePresets('nope')).toEqual([]);
  });
  test('upsertPreset adds, replaces by name and respects the limit', () => {
    const a = upsertPreset([], ' Docs ', DEFAULT_SETTINGS)!;
    expect(a.map((p) => p.name)).toEqual(['Docs']);
    const b = upsertPreset(a, 'Docs', { ...DEFAULT_SETTINGS, padding: 1 })!;
    expect(b).toHaveLength(1);
    expect(b[0]!.settings.padding).toBe(1);
    expect(upsertPreset(a, '   ', DEFAULT_SETTINGS)).toBeNull();
    const full = Array.from({ length: PRESET_LIMIT }, (_, i) => ({ name: `p${i}`, settings: DEFAULT_SETTINGS }));
    expect(upsertPreset(full, 'one more', DEFAULT_SETTINGS)).toBeNull();
    expect(upsertPreset(full, 'p3', DEFAULT_SETTINGS)).toHaveLength(PRESET_LIMIT);
    expect(upsertPreset([], 'x'.repeat(60), DEFAULT_SETTINGS)![0]!.name).toHaveLength(24);
  });
});
