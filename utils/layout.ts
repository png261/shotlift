/** Pure layout maths for the framed screenshot. Nothing here touches the DOM. */

export type Ratio = 'auto' | '16:9' | '4:3' | '1:1';

export const RATIOS: { id: Ratio; label: string; value: number | null }[] = [
  { id: 'auto', label: 'Auto', value: null },
  { id: '16:9', label: '16:9', value: 16 / 9 },
  { id: '4:3', label: '4:3', value: 4 / 3 },
  { id: '1:1', label: '1:1', value: 1 },
];

export const PADDING_MAX = 20;
export const RADIUS_MAX = 40;
export const SHADOW_MAX = 100;

/** Chrome refuses canvases larger than this; bigger results are scaled down to fit. */
export const MAX_CANVAS_SIDE = 16384;
export const MAX_CANVAS_AREA = 100_000_000;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutInput {
  imageWidth: number;
  imageHeight: number;
  /** Space around the screenshot, as a percentage (0 to PADDING_MAX) of its longer side. */
  padding: number;
  ratio: Ratio;
  /** Whether a window bar is drawn above the screenshot. */
  frame: boolean;
}

export interface Layout {
  canvas: { width: number; height: number };
  /** The rounded card: window bar (if any) plus the screenshot. */
  content: Rect;
  bar: Rect | null;
  image: Rect;
  /** 1 when the screenshot is drawn at its native resolution, lower when it had to be shrunk to fit a canvas. */
  scale: number;
  /** One "design pixel": radius and shadow sliders are multiplied by this so they look the same at any resolution. */
  unit: number;
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Height of the window bar for a screenshot of the given width. */
export function barHeight(imageWidth: number): number {
  return Math.round(clamp(imageWidth * 0.03, 24, 72));
}

function layoutAt(imageWidth: number, imageHeight: number, input: LayoutInput): Omit<Layout, 'scale'> {
  const iw = Math.max(1, Math.round(imageWidth));
  const ih = Math.max(1, Math.round(imageHeight));
  const pad = Math.round((clamp(input.padding, 0, PADDING_MAX) / 100) * Math.max(iw, ih));
  const bar = input.frame ? barHeight(iw) : 0;
  const cw = iw;
  const ch = ih + bar;
  const minW = cw + pad * 2;
  const minH = ch + pad * 2;

  let width = minW;
  let height = minH;
  const ratio = RATIOS.find((r) => r.id === input.ratio)?.value ?? null;
  if (ratio !== null) {
    if (minW / minH >= ratio) height = Math.ceil(minW / ratio);
    else width = Math.ceil(minH * ratio);
  }

  const x = Math.floor((width - cw) / 2);
  const y = Math.floor((height - ch) / 2);
  return {
    canvas: { width, height },
    content: { x, y, width: cw, height: ch },
    bar: bar ? { x, y, width: cw, height: bar } : null,
    image: { x, y: y + bar, width: iw, height: ih },
    unit: Math.max(iw, ih) / 1000,
  };
}

const fits = (c: { width: number; height: number }) =>
  c.width <= MAX_CANVAS_SIDE && c.height <= MAX_CANVAS_SIDE && c.width * c.height <= MAX_CANVAS_AREA;

/**
 * Works out the canvas size and where the screenshot sits on it.
 * The screenshot keeps its native resolution unless the canvas would be too large for the browser.
 */
export function computeLayout(input: LayoutInput): Layout {
  let scale = 1;
  let layout = layoutAt(input.imageWidth, input.imageHeight, input);
  if (!fits(layout.canvas)) {
    const { width, height } = layout.canvas;
    scale = Math.min(MAX_CANVAS_SIDE / Math.max(width, height), Math.sqrt(MAX_CANVAS_AREA / (width * height)));
    for (let i = 0; i < 50; i++) {
      layout = layoutAt(input.imageWidth * scale, input.imageHeight * scale, input);
      if (fits(layout.canvas)) break;
      scale *= 0.98;
    }
  }
  return { ...layout, scale };
}

/** Corner radius in canvas pixels for a slider value, never more than half the card. */
export function cornerRadius(radius: number, layout: Pick<Layout, 'content' | 'unit'>): number {
  const px = Math.round(clamp(radius, 0, RADIUS_MAX) * layout.unit);
  return Math.min(px, Math.floor(Math.min(layout.content.width, layout.content.height) / 2));
}

export interface Shadow {
  blur: number;
  offsetY: number;
  alpha: number;
}

/** Drop shadow for a slider value, or null when the slider is at zero. */
export function shadowParams(shadow: number, unit: number): Shadow | null {
  const s = clamp(shadow, 0, SHADOW_MAX);
  if (s <= 0) return null;
  const blur = Math.max(1, Math.round(s * unit * 0.9));
  return { blur, offsetY: Math.round(blur * 0.35), alpha: Math.round((0.12 + (0.33 * s) / SHADOW_MAX) * 100) / 100 };
}

export const WATERMARK_TEXT = 'Made with ShotLift';

/** Font size of the watermark: small relative to the canvas, but always legible. */
export function watermarkFontSize(canvasWidth: number, canvasHeight: number): number {
  return Math.round(clamp(Math.min(canvasWidth, canvasHeight) * 0.014, 10, 36));
}

export interface WatermarkLayout {
  /** The pill behind the text. */
  box: Rect;
  radius: number;
  /** Left edge and vertical middle of the text. */
  textX: number;
  textY: number;
  fontSize: number;
}

/** Places the watermark pill in the bottom-right corner, kept inside the canvas. */
export function watermarkLayout(
  canvasWidth: number,
  canvasHeight: number,
  textWidth: number,
  fontSize = watermarkFontSize(canvasWidth, canvasHeight),
): WatermarkLayout {
  const padX = Math.round(fontSize * 0.7);
  const padY = Math.round(fontSize * 0.4);
  const margin = Math.round(fontSize * 0.9);
  const width = Math.ceil(textWidth) + padX * 2;
  const height = fontSize + padY * 2;
  const x = Math.max(0, canvasWidth - margin - width);
  const y = Math.max(0, canvasHeight - margin - height);
  return {
    box: { x, y, width, height },
    radius: Math.round(height / 2),
    textX: x + padX,
    textY: y + height / 2,
    fontSize,
  };
}

/** Start and end points of a CSS-style linear gradient (0deg points up, 90deg points right). */
export function gradientLine(width: number, height: number, angleDeg: number) {
  const a = (angleDeg * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  const half = (Math.abs(width * sin) + Math.abs(height * cos)) / 2;
  const cx = width / 2;
  const cy = height / 2;
  return { x0: cx - sin * half, y0: cy + cos * half, x1: cx + sin * half, y1: cy - cos * half };
}

/** File name for a downloaded export, for example shotlift-20260102-030405.png. */
export function exportFilename(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}`;
  const time = `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
  return `shotlift-${day}-${time}.png`;
}

/** Decodes a base64 data URL (as returned by tabs.captureVisibleTab) without any network API. */
export function dataUrlToBytes(dataUrl: string): { mime: string; bytes: Uint8Array<ArrayBuffer> } {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error('Not a base64 data URL');
  const binary = atob(match[2]!);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { mime: match[1]!, bytes };
}
