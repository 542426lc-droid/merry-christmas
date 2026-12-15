#!/usr/bin/env node
// Build script: compiles src/ + assets/ into a single self-contained index.html.
// Zero dependencies — only needs Node.js 18+.
//
//   node scripts/build.mjs                 # build using assets/photos/manifest.json
//   node scripts/build.mjs --scan-photos   # ignore manifest, pack every image found in assets/photos/
//   node scripts/build.mjs --out=dist/card.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = name => args.includes(`--${name}`);
const option = (name, fallback) => {
  const hit = args.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const p = (...parts) => path.join(ROOT, ...parts);
const read = (...parts) => fs.readFileSync(p(...parts), 'utf8');
const b64 = buf => Buffer.from(buf).toString('base64');
// Keep embedded JSON safe inside <script> tags.
const safeJson = obj => JSON.stringify(obj).replace(/<\//g, '<\\/');

const AUDIO_MIME = {
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.aac': 'audio/aac',
};
const IMAGE_MIME = {
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
};

// ---------- image size detection (for --scan-photos) ----------
function imageSize(buf, ext) {
  try {
    if (ext === '.png') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (ext === '.webp') {
      const kind = buf.toString('ascii', 12, 16);
      if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (kind === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      if (kind === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
    }
    if (ext === '.jpg' || ext === '.jpeg') {
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + len;
      }
    }
  } catch { /* fall through */ }
  return { width: 320, height: 480 };
}

const naturalSort = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

// ---------- photos ----------
function loadPhotos() {
  const dir = p('assets', 'photos');
  const manifestPath = p('assets', 'photos', 'manifest.json');
  const useManifest = fs.existsSync(manifestPath) && !flag('scan-photos');
  let entries;
  if (useManifest) {
    entries = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } else {
    entries = fs.readdirSync(dir)
      .filter(f => IMAGE_MIME[path.extname(f).toLowerCase()])
      .sort(naturalSort)
      .map(file => ({ file }));
  }
  return entries.map(entry => {
    const ext = path.extname(entry.file).toLowerCase();
    const mime = IMAGE_MIME[ext];
    if (!mime) throw new Error(`Unsupported photo type: ${entry.file}`);
    const buf = fs.readFileSync(path.join(dir, entry.file));
    const size = entry.width && entry.height ? { width: entry.width, height: entry.height } : imageSize(buf, ext);
    return {
      width: size.width,
      height: size.height,
      alt: entry.alt ?? path.basename(entry.file, ext),
      src: `data:${mime};base64,${b64(buf)}`,
    };
  });
}

// ---------- audio ----------
function loadAudio() {
  const dir = p('assets', 'audio');
  const files = fs.readdirSync(dir).filter(f => AUDIO_MIME[path.extname(f).toLowerCase()]).sort(naturalSort);
  if (!files.length) throw new Error('No audio file found in assets/audio/ (mp3, m4a, wav, ogg, flac, aac)');
  const file = files.includes('christmas-list.mp3') ? 'christmas-list.mp3' : files[0];
  const buf = fs.readFileSync(path.join(dir, file));
  return { file, size: buf.length, mime: AUDIO_MIME[path.extname(file).toLowerCase()], base64: b64(buf) };
}

// ---------- assemble ----------
const config = JSON.parse(read('src', 'config.json'));
const photos = loadPhotos();
const audio = loadAudio();
const credits = fs.existsSync(p('assets', 'photos', 'credits.json'))
  ? JSON.parse(read('assets', 'photos', 'credits.json'))
  : [];
const fontBase64 = b64(fs.readFileSync(p('assets', 'fonts', 'great-vibes.woff2')));
const fontFace = read('src', 'styles', 'font-face.css').trim().replace('{{FONT_BASE64}}', () => fontBase64);

const parts = {
  FONT_FACE: fontFace,
  STYLES: read('src', 'styles', 'main.css'),
  ENGINE_SCRIPT: read('src', 'vendor', 'ice-tree-engine.js'),
  AUDIO_MIME_ATTR: audio.mime === 'audio/mpeg' ? '' : ` data-mime="${audio.mime}"`,
  AUDIO_BASE64: audio.base64,
  MUSIC_SCRIPT: read('src', 'js', 'music.js'),
  TYPEWRITER_SCRIPT: read('src', 'js', 'typewriter.js'),
  CARD_CONFIG: safeJson({
    title: config.title ?? 'Merry Christmas',
    to: config.to ?? '',
    msg: config.msg ?? '',
  }),
  ORNAMENT_PHOTOS: safeJson(photos),
  ORNAMENT_PHOTO_CREDITS: safeJson(credits),
  SCENE_SCRIPT: read('src', 'js', 'scene.js'),
};

// Single pass + function replacer: injected code is never re-scanned and `$&` etc. stay intact.
const html = read('src', 'template.html').replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) => {
  if (!(key in parts)) throw new Error(`Unknown placeholder ${match} in src/template.html`);
  return parts[key];
});

const outPath = path.resolve(ROOT, option('out', 'index.html'));
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html);

const mb = n => (n / 1024 / 1024).toFixed(2) + ' MB';
console.log(`Built ${path.relative(ROOT, outPath)}  (${mb(Buffer.byteLength(html))})`);
console.log(`  photos : ${photos.length}${flag('scan-photos') ? ' (scanned)' : ' (manifest)'}`);
console.log(`  audio  : ${audio.file} (${mb(audio.size)})`);
console.log(`  title  : ${config.title || 'Merry Christmas'}${config.to ? ' · To ' + config.to : ''}`);
