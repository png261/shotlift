import { describe, expect, test } from 'bun:test';
import {
  MAX_CANVAS_AREA,
  MAX_CANVAS_SIDE,
  barHeight,
  computeLayout,
  cornerRadius,
  dataUrlToBytes,
  exportFilename,
  gradientLine,
  shadowParams,
  watermarkFontSize,
  watermarkLayout,
} from './layout';

const base = { imageWidth: 1280, imageHeight: 800, padding: 0, ratio: 'auto', frame: false } as const;

describe('computeLayout', () => {
  test('no padding, auto ratio: the canvas is exactly the screenshot', () => {
    const l = computeLayout(base);
    expect(l.canvas).toEqual({ width: 1280, height: 800 });
    expect(l.image).toEqual({ x: 0, y: 0, width: 1280, height: 800 });
    expect(l.content).toEqual(l.image);
    expect(l.bar).toBeNull();
    expect(l.scale).toBe(1);
    expect(l.unit).toBe(1.28);
  });

  test('padding is a percentage of the longer side, applied on every edge', () => {
    const l = computeLayout({ ...base, padding: 10 });
    expect(l.canvas).toEqual({ width: 1280 + 256, height: 800 + 256 });
    expect(l.image).toEqual({ x: 128, y: 128, width: 1280, height: 800 });
    const tall = computeLayout({ ...base, imageWidth: 400, imageHeight: 1000, padding: 10 });
    expect(tall.image.x).toBe(100);
    expect(tall.canvas).toEqual({ width: 600, height: 1200 });
  });

  test('padding is clamped to its range', () => {
    expect(computeLayout({ ...base, padding: -5 }).canvas).toEqual({ width: 1280, height: 800 });
    expect(computeLayout({ ...base, padding: 99 }).canvas).toEqual(computeLayout({ ...base, padding: 20 }).canvas);
  });

  test('the screenshot always keeps its native size', () => {
    for (const ratio of ['auto', '16:9', '4:3', '1:1'] as const) {
      for (const frame of [false, true]) {
        const l = computeLayout({ ...base, padding: 8, ratio, frame });
        expect(l.image.width).toBe(1280);
        expect(l.image.height).toBe(800);
        expect(l.scale).toBe(1);
      }
    }
  });

  test('fixed ratios grow the canvas and centre the card', () => {
    const square = computeLayout({ ...base, padding: 10, ratio: '1:1' });
    expect(square.canvas).toEqual({ width: 1536, height: 1536 });
    expect(square.image).toEqual({ x: 128, y: 368, width: 1280, height: 800 });

    const wide = computeLayout({ ...base, imageWidth: 800, imageHeight: 1000, ratio: '16:9' });
    expect(wide.canvas).toEqual({ width: 1778, height: 1000 });
    expect(wide.image.x).toBe(489);
    expect(wide.image.y).toBe(0);

    const fourThree = computeLayout({ ...base, ratio: '4:3' });
    expect(fourThree.canvas).toEqual({ width: 1280, height: 960 });
    expect(fourThree.image.y).toBe(80);
  });

  test('a fixed ratio never crops the padded card', () => {
    for (const ratio of ['16:9', '4:3', '1:1'] as const) {
      for (const [w, h] of [[1280, 800], [500, 1700], [3000, 300], [333, 333]] as const) {
        const l = computeLayout({ imageWidth: w, imageHeight: h, padding: 7, ratio, frame: true });
        const pad = Math.round(0.07 * Math.max(w, h));
        expect(l.content.x).toBeGreaterThanOrEqual(pad);
        expect(l.content.y).toBeGreaterThanOrEqual(pad);
        expect(l.content.x + l.content.width).toBeLessThanOrEqual(l.canvas.width - pad);
        expect(l.content.y + l.content.height).toBeLessThanOrEqual(l.canvas.height - pad);
      }
    }
  });

  test('the browser frame adds a bar above the screenshot', () => {
    const l = computeLayout({ ...base, padding: 10, frame: true });
    const bar = barHeight(1280);
    expect(bar).toBe(38);
    expect(l.canvas).toEqual({ width: 1536, height: 800 + bar + 256 });
    expect(l.bar).toEqual({ x: 128, y: 128, width: 1280, height: bar });
    expect(l.image).toEqual({ x: 128, y: 128 + bar, width: 1280, height: 800 });
    expect(l.content).toEqual({ x: 128, y: 128, width: 1280, height: 800 + bar });
  });

  test('bar height stays within sensible limits', () => {
    expect(barHeight(100)).toBe(24);
    expect(barHeight(2880)).toBe(72);
    expect(barHeight(10000)).toBe(72);
  });

  test('oversized results are scaled down to what a canvas can hold', () => {
    const l = computeLayout({ imageWidth: 20000, imageHeight: 12000, padding: 10, ratio: '1:1', frame: true });
    expect(l.scale).toBeLessThan(1);
    expect(l.canvas.width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(l.canvas.height).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(l.canvas.width * l.canvas.height).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    expect(l.image.width / l.image.height).toBeCloseTo(20000 / 12000, 2);
    expect(l.image.width).toBe(Math.round(20000 * l.scale));
  });

  test('degenerate sizes do not break', () => {
    const l = computeLayout({ ...base, imageWidth: 0, imageHeight: 0 });
    expect(l.canvas).toEqual({ width: 1, height: 1 });
  });
});

describe('cornerRadius and shadowParams', () => {
  test('radius scales with the screenshot and is capped at half the card', () => {
    const l = computeLayout(base);
    expect(cornerRadius(0, l)).toBe(0);
    expect(cornerRadius(10, l)).toBe(13);
    const tiny = computeLayout({ ...base, imageWidth: 2000, imageHeight: 20 });
    expect(cornerRadius(40, tiny)).toBe(10);
  });
  test('shadow is off at zero and grows with the slider', () => {
    expect(shadowParams(0, 1)).toBeNull();
    const half = shadowParams(50, 1)!;
    const full = shadowParams(100, 1)!;
    expect(half).toEqual({ blur: 45, offsetY: 16, alpha: 0.29 });
    expect(full.blur).toBeGreaterThan(half.blur);
    expect(full.alpha).toBe(0.45);
    expect(shadowParams(500, 1)).toEqual(full);
  });
});

describe('watermark', () => {
  test('font size follows the shorter side within limits', () => {
    expect(watermarkFontSize(1536, 1056)).toBe(15);
    expect(watermarkFontSize(200, 100)).toBe(10);
    expect(watermarkFontSize(9000, 9000)).toBe(36);
  });
  test('sits in the bottom-right corner with an even margin', () => {
    const m = watermarkLayout(1536, 1056, 150, 20);
    expect(m.box).toEqual({ x: 1536 - 18 - 178, y: 1056 - 18 - 36, width: 178, height: 36 });
    expect(m.radius).toBe(18);
    expect(m.textX).toBe(m.box.x + 14);
    expect(m.textY).toBe(m.box.y + 18);
    expect(1536 - (m.box.x + m.box.width)).toBe(1056 - (m.box.y + m.box.height));
  });
  test('stays inside a canvas that is smaller than the pill', () => {
    const m = watermarkLayout(60, 20, 150, 10);
    expect(m.box.x).toBe(0);
    expect(m.box.y).toBe(0);
  });
  test('uses the default font size when none is given', () => {
    expect(watermarkLayout(1536, 1056, 150).fontSize).toBe(15);
  });
});

describe('gradientLine', () => {
  const round = (l: ReturnType<typeof gradientLine>) =>
    Object.fromEntries(Object.entries(l).map(([k, v]) => [k, Math.round(v) + 0]));
  test('matches CSS angles', () => {
    expect(round(gradientLine(200, 100, 0))).toEqual({ x0: 100, y0: 100, x1: 100, y1: 0 });
    expect(round(gradientLine(200, 100, 90))).toEqual({ x0: 0, y0: 50, x1: 200, y1: 50 });
    expect(round(gradientLine(200, 100, 180))).toEqual({ x0: 100, y0: 0, x1: 100, y1: 100 });
  });
  test('a diagonal on a square runs corner to corner', () => {
    expect(round(gradientLine(100, 100, 135))).toEqual({ x0: 0, y0: 0, x1: 100, y1: 100 });
  });
});

describe('helpers', () => {
  test('exportFilename is zero padded', () => {
    expect(exportFilename(new Date(2026, 0, 2, 3, 4, 5))).toBe('shotlift-20260102-030405.png');
  });
  test('dataUrlToBytes decodes base64 data URLs', () => {
    const { mime, bytes } = dataUrlToBytes('data:image/png;base64,iVBORw==');
    expect(mime).toBe('image/png');
    expect([...bytes]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(() => dataUrlToBytes('https://example.com/a.png')).toThrow();
  });
});
