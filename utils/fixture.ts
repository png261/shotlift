/** Development builds only: draws a stand-in "screenshot" so the editor can be tested without a real capture. */
export function drawFixture(width = 1280, height = 800): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#f4f5f9';
  ctx.fillRect(0, 0, 220, height);
  ctx.fillStyle = '#171a2b';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('Fixture', 28, 48);
  ctx.fillStyle = '#d9dce8';
  for (let i = 0; i < 6; i++) ctx.fillRect(28, 84 + i * 36, 120 + ((i * 37) % 50), 12);
  ctx.fillStyle = '#171a2b';
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillText('Weekly overview', 260, 64);
  const colors = ['#f43f5e', '#f97316', '#38bdf8', '#6366f1'];
  colors.forEach((color, i) => {
    ctx.fillStyle = '#f4f5f9';
    ctx.fillRect(260 + i * 250, 100, 226, 120);
    ctx.fillStyle = color;
    ctx.fillRect(280 + i * 250, 180, 90 + i * 24, 14);
  });
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = colors[i % colors.length]!;
    const h = 80 + ((i * 97) % 300);
    ctx.fillRect(270 + i * 70, height - 60 - h, 44, h);
  }
  return canvas;
}
