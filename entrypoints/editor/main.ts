import './style.css';
import { BACKGROUNDS, CUSTOM_BACKGROUND, fillCss, resolveFill } from '@/utils/backgrounds';
import { RATIOS, exportFilename, type Layout, type Ratio } from '@/utils/layout';
import { activateLicense, canActivate, deactivate, getProState, refreshLicense } from '@/utils/pro';
import { PRO_CONFIG, isProConfigured } from '@/utils/pro-config';
import { drawShot, type DrawSource } from '@/utils/render';
import {
  DEFAULT_SETTINGS,
  sanitizePresets,
  sanitizeSettings,
  upsertPreset,
  type Preset,
  type Settings,
} from '@/utils/settings';
import { clearShot, getShot, putShot } from '@/utils/store';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $('status');
const stageEl = $('stage');
const emptyEl = $('empty');
const emptyNoticeEl = $('empty-notice');
const previewEl = $('preview');
const canvas = $<HTMLCanvasElement>('canvas');
const metaEl = $('meta');
const removeBtn = $<HTMLButtonElement>('remove');
const swatchesEl = $('swatches');
const customFromEl = $<HTMLInputElement>('custom-from');
const customToEl = $<HTMLInputElement>('custom-to');
const customApplyEl = $<HTMLButtonElement>('custom-apply');
const frameEl = $<HTMLInputElement>('frame');
const frameThemeEl = $<HTMLFieldSetElement>('frame-theme');
const ratioEl = $<HTMLFieldSetElement>('ratio');
const presetForm = $<HTMLFormElement>('preset-form');
const presetNameEl = $<HTMLInputElement>('preset-name');
const presetsEl = $('presets');
const upgradeEl = $('upgrade');
const upgradeTextEl = $('upgrade-text');
const upgradeListEl = $('upgrade-list');
const checkoutEl = $<HTMLAnchorElement>('checkout');
const licenseForm = $<HTMLFormElement>('license-form');
const licenseKeyEl = $<HTMLInputElement>('license-key');
const licenseSubmitEl = $<HTMLButtonElement>('license-submit');
const licenseMessageEl = $('license-message');
const deactivateBtn = $<HTMLButtonElement>('deactivate');
const copyBtn = $<HTMLButtonElement>('copy');
const downloadBtn = $<HTMLButtonElement>('download');

const SLIDERS = [
  { key: 'padding', suffix: '%' },
  { key: 'radius', suffix: '' },
  { key: 'shadow', suffix: '' },
] as const;

let settings: Settings = { ...DEFAULT_SETTINGS };
let presets: Preset[] = [];
let pro = false;
let source: DrawSource | null = null;
let layout: Layout | null = null;

// ---------- Status ----------
let statusTimer = 0;
function setStatus(text: string, kind: 'ok' | 'idle' | 'error' = 'idle') {
  statusEl.textContent = text;
  statusEl.dataset.kind = kind;
  statusEl.classList.remove('flash');
  void statusEl.offsetWidth;
  statusEl.classList.add('flash');
  clearTimeout(statusTimer);
  if (text) statusTimer = window.setTimeout(() => (statusEl.textContent = ''), 3200);
}

const lockedMessage = () => (isProConfigured() ? 'This is a Pro feature' : 'Pro is coming soon');

function nudgeUpgrade() {
  setStatus(lockedMessage());
  upgradeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  upgradeEl.classList.remove('flash');
  void upgradeEl.offsetWidth;
  upgradeEl.classList.add('flash');
}

// ---------- Storage ----------
let saveTimer = 0;
function scheduleSave() {
  // Sliders fire many events; chrome.storage.sync limits how often it can be written.
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    browser.storage.sync.set({ settings }).catch(() => {});
  }, 400);
}

function savePresets() {
  browser.storage.sync.set({ presets }).catch(() => setStatus('Could not save the preset', 'error'));
}

// ---------- Rendering ----------
let frameRequested = false;
function scheduleRender() {
  if (frameRequested) return;
  frameRequested = true;
  requestAnimationFrame(() => {
    frameRequested = false;
    render();
  });
}

function render() {
  const has = !!source;
  emptyEl.hidden = has;
  previewEl.hidden = !has;
  removeBtn.hidden = !has;
  copyBtn.disabled = !has;
  downloadBtn.disabled = !has;
  if (!source) {
    layout = null;
    return;
  }
  layout = drawShot(canvas, source, settings, pro);
  const { width, height } = layout.canvas;
  canvas.dataset.rendered = String(Number(canvas.dataset.rendered ?? 0) + 1);
  const scaled = layout.scale < 1 ? ' (scaled down to fit)' : '';
  metaEl.textContent = `Screenshot ${source.width} × ${source.height} · exports at ${width} × ${height} px${scaled}`;
}

function update(patch: Partial<Settings>) {
  settings = sanitizeSettings({ ...settings, ...patch }, pro);
  syncControls();
  scheduleRender();
  scheduleSave();
}

// ---------- Controls ----------
function buildSwatches() {
  for (const bg of BACKGROUNDS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.dataset.bg = bg.id;
    button.style.background = fillCss(bg);
    button.title = bg.name;
    button.addEventListener('click', () => {
      if (bg.pro && !pro) nudgeUpgrade();
      else update({ background: bg.id });
    });
    swatchesEl.append(button);
  }
}

function buildRatios() {
  for (const ratio of RATIOS) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'ratio';
    input.value = ratio.id;
    const text = document.createElement('span');
    text.textContent = ratio.label;
    label.append(input, text);
    ratioEl.append(label);
  }
}

function syncControls() {
  for (const button of swatchesEl.querySelectorAll<HTMLButtonElement>('button')) {
    const bg = BACKGROUNDS.find((b) => b.id === button.dataset.bg)!;
    const locked = bg.pro && !pro;
    button.setAttribute('aria-pressed', String(settings.background === bg.id));
    button.classList.toggle('locked', locked);
    button.setAttribute('aria-label', locked ? `${bg.name} background (Pro)` : `${bg.name} background`);
  }
  customFromEl.value = settings.customFrom;
  customToEl.value = settings.customTo;
  customApplyEl.style.background = fillCss(resolveFill({ ...settings, background: CUSTOM_BACKGROUND }, true));
  customApplyEl.setAttribute('aria-pressed', String(settings.background === CUSTOM_BACKGROUND));
  customApplyEl.classList.toggle('locked', !pro);

  for (const { key, suffix } of SLIDERS) {
    $<HTMLInputElement>(key).value = String(settings[key]);
    $(`${key}-out`).textContent = `${settings[key]}${suffix}`;
  }
  frameEl.checked = settings.frame;
  frameThemeEl.disabled = !settings.frame;
  for (const input of frameThemeEl.querySelectorAll<HTMLInputElement>('input')) {
    input.checked = input.value === settings.frameTheme;
  }
  for (const input of ratioEl.querySelectorAll<HTMLInputElement>('input')) {
    input.checked = input.value === settings.ratio;
  }

  for (const el of document.querySelectorAll<HTMLInputElement | HTMLButtonElement>('[data-pro-control]')) {
    el.disabled = !pro;
  }
  for (const badge of document.querySelectorAll<HTMLElement>('[data-pro-badge]')) badge.hidden = pro;
}

function renderPresets() {
  presetsEl.replaceChildren();
  if (!pro) {
    const item = document.createElement('li');
    item.className = 'hint-text';
    item.textContent = 'Name a combination of settings and apply it again with one click.';
    presetsEl.append(item);
    return;
  }
  if (!presets.length) {
    const item = document.createElement('li');
    item.className = 'hint-text';
    item.textContent = 'No presets saved yet.';
    presetsEl.append(item);
    return;
  }
  for (const preset of presets) {
    const item = document.createElement('li');
    item.className = 'preset';
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.className = 'preset-apply';
    const dot = document.createElement('span');
    dot.className = 'preset-dot';
    dot.style.background = fillCss(resolveFill(preset.settings, true));
    const name = document.createElement('span');
    name.className = 'preset-name';
    name.textContent = preset.name;
    apply.append(dot, name);
    apply.addEventListener('click', () => {
      update(preset.settings);
      setStatus('Preset applied', 'ok');
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'preset-remove';
    remove.setAttribute('aria-label', `Delete preset ${preset.name}`);
    remove.addEventListener('click', () => {
      presets = presets.filter((p) => p.name !== preset.name);
      savePresets();
      renderPresets();
    });
    item.append(apply, remove);
    presetsEl.append(item);
  }
}

function renderUpgrade() {
  const configured = isProConfigured();
  upgradeEl.dataset.state = pro ? 'active' : 'locked';
  upgradeListEl.hidden = pro;
  deactivateBtn.hidden = !pro;
  licenseForm.hidden = pro || !canActivate();
  checkoutEl.hidden = pro || !configured;
  if (pro) {
    upgradeTextEl.textContent = 'Pro is active. Thank you for supporting ShotLift.';
  } else if (configured) {
    upgradeTextEl.textContent = 'One payment unlocks everything:';
    checkoutEl.href = PRO_CONFIG.checkoutUrl;
    checkoutEl.textContent = PRO_CONFIG.priceLabel ? `Get Pro · ${PRO_CONFIG.priceLabel}` : 'Get Pro';
  } else {
    upgradeTextEl.textContent = 'Pro is coming soon';
  }
}

function setLicenseMessage(text: string, kind: 'ok' | 'error' | 'idle' = 'idle') {
  licenseMessageEl.textContent = text;
  licenseMessageEl.dataset.kind = kind;
  if (text) licenseMessageEl.scrollIntoView({ block: 'nearest' });
}

const LICENSE_ERRORS: Record<string, string> = {
  empty: 'Enter your licence key.',
  network: 'Could not reach the licence server. Check your connection and try again.',
  invalid: 'That licence key is not valid. Check it and try again.',
};

async function refreshPro() {
  pro = (await getProState()).pro;
  settings = sanitizeSettings(settings, pro);
  syncControls();
  renderPresets();
  renderUpgrade();
  scheduleRender();
}

// ---------- Image input ----------
async function useBlob(blob: Blob, persist: boolean): Promise<boolean> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    setStatus('That file is not an image', 'error');
    return false;
  }
  source = { image: bitmap, width: bitmap.width, height: bitmap.height };
  render();
  if (persist) putShot(blob).catch(() => {});
  return true;
}

function firstImage(files: FileList | null | undefined): File | null {
  for (const file of files ?? []) if (file.type.startsWith('image/')) return file;
  return null;
}

async function useFiles(files: FileList | null | undefined, missing: string) {
  const file = firstImage(files);
  if (!file) {
    setStatus(missing, 'error');
    return;
  }
  if (await useBlob(file, true)) setStatus('Image loaded', 'ok');
}

function showCaptureFailed() {
  emptyNoticeEl.hidden = false;
  emptyNoticeEl.textContent =
    'This page cannot be captured. Chrome does not allow screenshots of its own pages or the Chrome Web Store. You can still drop or paste an image here.';
}

// ---------- Export ----------
function exportBlob(): Promise<Blob> {
  render();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('export failed'))), 'image/png');
  });
}

async function copyImage() {
  if (!source) return;
  try {
    // Passing the promise keeps the click's permission to write to the clipboard while the PNG is encoded.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': exportBlob() })]);
    setStatus('Copied', 'ok');
  } catch {
    setStatus('Copy failed. Try Download PNG', 'error');
  }
}

async function downloadImage() {
  if (!source) return;
  try {
    const url = URL.createObjectURL(await exportBlob());
    const link = document.createElement('a');
    link.href = url;
    link.download = exportFilename(new Date());
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setStatus('Downloaded', 'ok');
  } catch {
    setStatus('Download failed', 'error');
  }
}

// ---------- Events ----------
function bind() {
  for (const { key } of SLIDERS) {
    $<HTMLInputElement>(key).addEventListener('input', (e) => {
      update({ [key]: Number((e.target as HTMLInputElement).value) });
    });
  }
  frameEl.addEventListener('change', () => update({ frame: frameEl.checked }));
  frameThemeEl.addEventListener('change', (e) => {
    update({ frameTheme: (e.target as HTMLInputElement).value as Settings['frameTheme'] });
  });
  ratioEl.addEventListener('change', (e) => update({ ratio: (e.target as HTMLInputElement).value as Ratio }));

  customFromEl.addEventListener('input', () => update({ customFrom: customFromEl.value, background: CUSTOM_BACKGROUND }));
  customToEl.addEventListener('input', () => update({ customTo: customToEl.value, background: CUSTOM_BACKGROUND }));
  customApplyEl.addEventListener('click', () => {
    if (pro) update({ background: CUSTOM_BACKGROUND });
    else nudgeUpgrade();
  });

  presetForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!pro) return nudgeUpgrade();
    const next = upsertPreset(presets, presetNameEl.value, settings);
    if (!next) {
      setStatus(presetNameEl.value.trim() ? 'Preset list is full' : 'Give the preset a name', 'error');
      return;
    }
    presets = next;
    presetNameEl.value = '';
    savePresets();
    renderPresets();
    setStatus('Preset saved', 'ok');
  });

  licenseForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (licenseSubmitEl.disabled) return;
    setLicenseMessage('Checking the key...');
    licenseSubmitEl.disabled = true;
    const result = await activateLicense(licenseKeyEl.value).catch(() => ({ ok: false, error: 'network' }));
    licenseSubmitEl.disabled = false;
    if (!result.ok) {
      setLicenseMessage(LICENSE_ERRORS[result.error ?? 'invalid'] ?? LICENSE_ERRORS.invalid!, 'error');
      return;
    }
    licenseKeyEl.value = '';
    await refreshPro();
    setLicenseMessage('Licence activated.', 'ok');
    setStatus('Pro unlocked', 'ok');
  });
  deactivateBtn.addEventListener('click', async () => {
    await deactivate().catch(() => {});
    await refreshPro();
    scheduleSave();
    setLicenseMessage('Licence removed from this browser.');
    setStatus('Licence removed');
  });

  for (const id of ['file', 'file-empty']) {
    const input = $<HTMLInputElement>(id);
    input.addEventListener('change', async () => {
      await useFiles(input.files, 'That file is not an image');
      input.value = '';
    });
  }
  removeBtn.addEventListener('click', () => {
    source = null;
    clearShot().catch(() => {});
    render();
    setStatus('Image removed');
  });
  copyBtn.addEventListener('click', copyImage);
  downloadBtn.addEventListener('click', downloadImage);

  document.addEventListener('paste', (e) => {
    const target = e.target as HTMLElement | null;
    const files = e.clipboardData?.files;
    if (target?.closest('input[type="text"]') && !firstImage(files)) return;
    e.preventDefault();
    useFiles(files, 'No image on the clipboard');
  });

  let dragDepth = 0;
  const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  document.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    dragDepth++;
    stageEl.classList.add('dragging');
  });
  document.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) stageEl.classList.remove('dragging');
  });
  document.addEventListener('dragover', (e) => {
    if (hasFiles(e)) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    stageEl.classList.remove('dragging');
    useFiles(e.dataTransfer?.files, 'Drop an image file');
  });
}

async function init() {
  buildSwatches();
  buildRatios();
  bind();

  const stored = await browser.storage.sync.get(['settings', 'presets']).catch(() => ({}) as Record<string, unknown>);
  pro = (await getProState()).pro;
  settings = sanitizeSettings(stored.settings, pro);
  presets = sanitizePresets(stored.presets);
  syncControls();
  renderPresets();
  renderUpgrade();

  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV && params.has('fixture')) {
    // Development builds only: a generated stand-in image, because a real capture needs a toolbar click.
    const { drawFixture } = await import('@/utils/fixture');
    const blob = await new Promise<Blob | null>((resolve) => drawFixture().toBlob(resolve, 'image/png'));
    if (blob) await useBlob(blob, false);
  } else if (params.get('capture') === 'failed') {
    showCaptureFailed();
  } else {
    const shot = await getShot().catch(() => null);
    if (shot) await useBlob(shot.blob, false);
  }
  render();
  document.documentElement.dataset.ready = 'true';

  // Re-check a stored licence in the background (at most once a day); the first render does not wait for it.
  refreshLicense()
    .then(async ({ changed }) => {
      if (!changed) return;
      await refreshPro();
      scheduleSave();
      setLicenseMessage('Your licence key is no longer valid, so Pro was turned off.', 'error');
    })
    .catch(() => {})
    .finally(() => (document.documentElement.dataset.license = 'checked'));
}

init();
