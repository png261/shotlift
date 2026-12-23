import { resolveFill } from './backgrounds';
import {
  WATERMARK_TEXT,
  computeLayout,
  cornerRadius,
  gradientLine,
  shadowParams,
  watermarkFontSize,
  watermarkLayout,
  type Layout,
} from './layout';
import type { Settings } from './settings';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';

const BAR = {
  light: { fill: '#eef0f4', line: 'rgba(15, 23, 42, 0.08)', dots: ['#ff5f57', '#febc2e', '#28c840'] },
  dark: { fill: '#262830', line: 'rgba(255, 255, 255, 0.08)', dots: ['#ff5f57', '#febc2e', '#28c840'] },
};

export interface DrawSource {
  image: CanvasImageSource;
  width: number;
  height: number;
}

/** Paints the framed screenshot onto the canvas at export resolution and returns the layout used. */
export function drawShot(canvas: HTMLCanvasElement, source: DrawSource, settings: Settings, pro: boolean): Layout {
  const layout = computeLayout({
    imageWidth: source.width,
    imageHeight: source.height,
    padding: settings.padding,
    ratio: settings.ratio,
    frame: settings.frame,
  });
  const { width, height } = layout.canvas;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // Background
  const fill = resolveFill(settings, pro);
  if (fill.colors.length === 1) {
    ctx.fillStyle = fill.colors[0]!;
  } else {
    const line = gradientLine(width, height, fill.angle);
    const gradient = ctx.createLinearGradient(line.x0, line.y0, line.x1, line.y1);
    fill.colors.forEach((color, i) => gradient.addColorStop(i / (fill.colors.length - 1), color));
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, width, height);

  const { content, bar, image } = layout;
  const radius = cornerRadius(settings.radius, layout);
  const theme = BAR[settings.frameTheme];
  const card = () => {
    ctx.beginPath();
    ctx.roundRect(content.x, content.y, content.width, content.height, radius);
  };

  // Shadow, cast by an opaque card under the screenshot
  const shadow = shadowParams(settings.shadow, layout.unit);
  ctx.save();
  if (shadow) {
    ctx.shadowColor = `rgba(15, 23, 42, ${shadow.alpha})`;
    ctx.shadowBlur = shadow.blur;
    ctx.shadowOffsetY = shadow.offsetY;
  }
  ctx.fillStyle = bar ? theme.fill : '#ffffff';
  card();
  ctx.fill();
  ctx.restore();

  // Window bar and screenshot, clipped to the rounded card
  ctx.save();
  card();
  ctx.clip();
  if (bar) {
    ctx.fillStyle = theme.fill;
    ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
    const r = bar.height * 0.16;
    const gap = r * 3.4;
    const cx = bar.x + bar.height * 0.62;
    const cy = bar.y + bar.height / 2;
    theme.dots.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx + gap * i, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = theme.line;
    ctx.fillRect(bar.x, bar.y + bar.height - 1, bar.width, 1);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source.image, image.x, image.y, image.width, image.height);
  ctx.restore();

  if (!pro) drawWatermark(ctx, width, height);
  return layout;
}

function drawWatermark(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const fontSize = watermarkFontSize(width, height);
  ctx.save();
  ctx.font = `600 ${fontSize}px ${FONT}`;
  const mark = watermarkLayout(width, height, ctx.measureText(WATERMARK_TEXT).width, fontSize);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.beginPath();
  ctx.roundRect(mark.box.x, mark.box.y, mark.box.width, mark.box.height, mark.radius);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(WATERMARK_TEXT, mark.textX, mark.textY + fontSize * 0.04);
  ctx.restore();
}
