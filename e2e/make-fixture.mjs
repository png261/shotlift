// Builds the stand-in "screenshot" used by the browser tests and the store screenshots.
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
export const FIXTURE = join(here, 'fixtures', 'app.png');
export const FIXTURE_SMALL = join(here, 'fixtures', 'small.png');

const bars = [120, 180, 150, 230, 200, 280, 250, 320, 290, 360, 330, 400];
const nav = ['Overview', 'Reports', 'Customers', 'Invoices', 'Settings'];
const stats = [
  ['Revenue', '$48,290', '+12.4%'],
  ['Orders', '1,284', '+6.1%'],
  ['Visitors', '32,771', '+18.9%'],
];

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" viewBox="0 0 1440 900" font-family="Helvetica Neue, Helvetica, Arial, sans-serif">
  <rect width="1440" height="900" fill="#ffffff"/>
  <rect width="248" height="900" fill="#f6f7fb"/>
  <rect x="247" width="1" height="900" fill="#e4e6ef"/>
  <rect x="28" y="30" width="30" height="30" rx="8" fill="#171a2b"/>
  <text x="70" y="52" font-size="18" font-weight="700" fill="#171a2b">Acme Studio</text>
  ${nav
    .map(
      (label, i) => `
  ${i === 0 ? '<rect x="16" y="94" width="216" height="40" rx="10" fill="#ffffff" stroke="#e4e6ef"/>' : ''}
  <circle cx="40" cy="${114 + i * 48}" r="5" fill="${i === 0 ? '#171a2b' : '#c3c7d6'}"/>
  <text x="58" y="${119 + i * 48}" font-size="15" font-weight="${i === 0 ? 600 : 400}" fill="${i === 0 ? '#171a2b' : '#646b80'}">${label}</text>`,
    )
    .join('')}
  <text x="296" y="66" font-size="28" font-weight="700" fill="#171a2b">Overview</text>
  <text x="296" y="94" font-size="15" fill="#646b80">Last 12 weeks</text>
  <rect x="1260" y="38" width="132" height="40" rx="10" fill="#171a2b"/>
  <text x="1326" y="63" font-size="14" font-weight="600" fill="#ffffff" text-anchor="middle">New report</text>
  ${stats
    .map(
      ([label, value, delta], i) => `
  <rect x="${296 + i * 372}" y="128" width="352" height="132" rx="14" fill="#ffffff" stroke="#e4e6ef"/>
  <text x="${320 + i * 372}" y="166" font-size="14" fill="#646b80">${label}</text>
  <text x="${320 + i * 372}" y="212" font-size="34" font-weight="700" fill="#171a2b">${value}</text>
  <rect x="${536 + i * 372}" y="150" width="88" height="26" rx="13" fill="#e3f6ea"/>
  <text x="${580 + i * 372}" y="168" font-size="13" font-weight="600" fill="#0f7a3d" text-anchor="middle">${delta}</text>`,
    )
    .join('')}
  <rect x="296" y="284" width="1096" height="572" rx="14" fill="#ffffff" stroke="#e4e6ef"/>
  <text x="320" y="326" font-size="16" font-weight="600" fill="#171a2b">Weekly revenue</text>
  ${[0, 1, 2, 3].map((i) => `<rect x="320" y="${400 + i * 110}" width="1048" height="1" fill="#eef0f5"/>`).join('')}
  ${bars
    .map(
      (h, i) =>
        `<rect x="${344 + i * 86}" y="${820 - h}" width="50" height="${h}" rx="8" fill="${i === bars.length - 1 ? '#171a2b' : '#d5d9e6'}"/>`,
    )
    .join('')}
</svg>`;

export async function makeFixtures() {
  await mkdir(join(here, 'fixtures'), { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(FIXTURE);
  await sharp({ create: { width: 600, height: 400, channels: 3, background: '#3b82f6' } }).png().toFile(FIXTURE_SMALL);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await makeFixtures();
  console.log('fixtures written');
}
