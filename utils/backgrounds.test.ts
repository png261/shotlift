import { describe, expect, test } from 'bun:test';
import { BACKGROUNDS, fillCss, isBackgroundAllowed, isHexColor, resolveFill } from './backgrounds';

const custom = { customFrom: '#112233', customTo: '#445566' };

describe('backgrounds', () => {
  test('4 free presets and 12 Pro presets, all with unique ids and valid colours', () => {
    expect(BACKGROUNDS.filter((b) => !b.pro)).toHaveLength(4);
    expect(BACKGROUNDS.filter((b) => b.pro)).toHaveLength(12);
    expect(new Set(BACKGROUNDS.map((b) => b.id)).size).toBe(16);
    for (const bg of BACKGROUNDS) {
      expect(bg.colors.length).toBeGreaterThan(0);
      for (const color of bg.colors) expect(isHexColor(color)).toBe(true);
    }
  });
  test('Pro presets and the custom gradient need Pro', () => {
    expect(isBackgroundAllowed('sunrise', false)).toBe(true);
    expect(isBackgroundAllowed('aurora', false)).toBe(false);
    expect(isBackgroundAllowed('aurora', true)).toBe(true);
    expect(isBackgroundAllowed('custom', false)).toBe(false);
    expect(isBackgroundAllowed('custom', true)).toBe(true);
    expect(isBackgroundAllowed('nope', true)).toBe(false);
  });
  test('resolveFill falls back to the default when the choice is locked or unknown', () => {
    const fallback = { colors: ['#f43f5e', '#f97316'], angle: 135 };
    expect(resolveFill({ background: 'aurora', ...custom }, false)).toEqual(fallback);
    expect(resolveFill({ background: 'custom', ...custom }, false)).toEqual(fallback);
    expect(resolveFill({ background: 'nope', ...custom }, true)).toEqual(fallback);
    expect(resolveFill({ background: 'aurora', ...custom }, true).colors).toEqual(['#34d399', '#3b82f6']);
    expect(resolveFill({ background: 'custom', ...custom }, true)).toEqual({ colors: ['#112233', '#445566'], angle: 135 });
  });
  test('fillCss', () => {
    expect(fillCss({ colors: ['#0f172a'], angle: 0 })).toBe('#0f172a');
    expect(fillCss({ colors: ['#000000', '#ffffff'], angle: 90 })).toBe('linear-gradient(90deg, #000000, #ffffff)');
  });
  test('isHexColor', () => {
    expect(isHexColor('#A1b2C3')).toBe(true);
    expect(isHexColor('#fff')).toBe(false);
    expect(isHexColor('red')).toBe(false);
    expect(isHexColor(123)).toBe(false);
  });
});
