// Builds the ShotLift promo with the explainer-video engine.
//   node video/build.mjs            voice + captions + readcheck + mix + render + copy into docs/assets
//   node video/build.mjs --tts      also re-records the voiceover lines first (edge-tts, needs network)
// Needs: ffmpeg, the engine in ~/.cache/doorlessai/explainer-video (or EXPLAINER_ROOT), and video/.venv with
//   python3 -m venv video/.venv && video/.venv/bin/pip install edge-tts numpy scipy pillow
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ENGINE = process.env.EXPLAINER_ROOT || join(os.homedir(), '.cache/doorlessai/explainer-video');
const PY = join(HERE, '.venv/bin/python');
const OUT = join(HERE, 'out');
const VO = join(OUT, 'vo');
const VOICE = 'en-US-AndrewNeural';
const OFFSETS = [0.3,5,11,17.1,21,24.2,33.2]; // where each narration line starts, in seconds
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });

mkdirSync(VO, { recursive: true });
const html = readFileSync(join(HERE, 'index.html'), 'utf8');
const lines = readFileSync(join(HERE, 'narration.txt'), 'utf8').split('\n').filter(Boolean);
const duration = Number(/const S = \[([^\]]+)\]/.exec(html)[1].split(',').pop());

if (process.argv.includes('--tts')) {
  lines.forEach((text, i) => run(PY, [join(ENGINE, 'core/audio/tts_align.py'), '--text', text, '--voice', VOICE,
    '--out-wav', join(VO, `line${i}.wav`), '--out-json', join(VO, `line${i}.json`)]));
}

// 1. voice track: every line placed at its offset
const inputs = lines.flatMap((_, i) => ['-i', join(VO, `line${i}.wav`)]);
const filter = lines.map((_, i) => `[${i}:a]adelay=${Math.round(OFFSETS[i] * 1000)}:all=1[a${i}]`).join(';') +
  ';' + lines.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${lines.length}:normalize=0,apad[v]`;
run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', filter, '-map', '[v]', '-t', String(duration), '-ar', '48000', '-ac', '2', join(OUT, 'voice.wav')]);

// 2. captions (.srt) from the same cue list the film burns in
const cues = JSON.parse(/const CUES = (\[.*?\]);/s.exec(html)[1]);
const stamp = (s) => { const ms = Math.round(s * 1000); const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
writeFileSync(join(OUT, 'shotlift-promo.srt'), cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n'));

// 3. sound effect events, read from the film source so there is one copy
const events = [...html.matchAll(/ev\(([\d.]+),"(\w+)"(?:,([\d.-]+))?(?:,([\d.-]+))?\)/g)]
  .map((m) => ({ t: Number(m[1]), sfx: m[2], gain: m[3] ? Number(m[3]) : 0.45, pan: m[4] ? Number(m[4]) : 0 }));
writeFileSync(join(OUT, 'events.json'), JSON.stringify(events));

// 4. readcheck, mix to -14 LUFS, render
run('node', [join(ENGINE, 'core/render/readcheck.mjs'), join(HERE, 'index.html'), '--aspect', '16:9']);
run(PY, [join(ENGINE, 'core/audio/mix_master.py'), '--duration', String(duration), '--bgm', 'bento_warm', '--bgm-gain', '0.16',
  '--events-json', join(OUT, 'events.json'), '--voice', join(OUT, 'voice.wav'), '--out', join(OUT, 'mix.wav')]);
run('node', [join(ENGINE, 'core/render/render-video.mjs'), join(HERE, 'index.html'), '--aspect', '16:9', '--fps', '30',
  '--out', join(OUT, 'shotlift-promo.mp4'), '--poster', join(OUT, 'poster.webp'), '--poster-time', '9.9', '--audio', join(OUT, 'mix.wav')]);

// 5. publish into the site
const ASSETS = join(ROOT, 'docs/assets');
mkdirSync(ASSETS, { recursive: true });
copyFileSync(join(OUT, 'shotlift-promo.mp4'), join(ASSETS, 'shotlift-promo.mp4'));
copyFileSync(join(OUT, 'shotlift-promo.srt'), join(ASSETS, 'shotlift-promo.srt'));
run('ffmpeg', ['-y', '-v', 'error', '-ss', '9.9', '-i', join(OUT, 'shotlift-promo.mp4'), '-frames:v', '1', '-q:v', '3', join(ASSETS, 'poster.jpg')]);
console.log('done:', join(ASSETS, 'shotlift-promo.mp4'));
