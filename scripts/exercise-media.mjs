import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'shared', 'exercise-media.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const mediaDirectory = join(root, 'client', 'public', 'media', 'exercises');

function readSubBlocks(buffer, offset) {
  let cursor = offset;
  while (cursor < buffer.length) {
    const length = buffer[cursor++];
    if (length === 0) break;
    cursor += length;
  }
  return cursor;
}

function inspectGif(buffer) {
  const signature = buffer.subarray(0, 6).toString('ascii');
  if (signature !== 'GIF87a' && signature !== 'GIF89a') return null;

  const width = buffer.readUInt16LE(6);
  const height = buffer.readUInt16LE(8);
  const packed = buffer[10];
  let cursor = 13;
  if ((packed & 0x80) !== 0) cursor += 3 * 2 ** ((packed & 0x07) + 1);

  let frames = 0;
  let durationMs = 0;
  while (cursor < buffer.length) {
    const marker = buffer[cursor++];
    if (marker === 0x3b) break;
    if (marker === 0x2c) {
      if (cursor + 9 > buffer.length) break;
      const imagePacked = buffer[cursor + 8];
      cursor += 9;
      if ((imagePacked & 0x80) !== 0) cursor += 3 * 2 ** ((imagePacked & 0x07) + 1);
      cursor += 1;
      cursor = readSubBlocks(buffer, cursor);
      frames += 1;
      continue;
    }
    if (marker !== 0x21 || cursor >= buffer.length) break;

    const label = buffer[cursor++];
    if (label === 0xf9 && buffer[cursor] === 4 && cursor + 5 < buffer.length) {
      durationMs += buffer.readUInt16LE(cursor + 2) * 10;
    }
    cursor = readSubBlocks(buffer, cursor);
  }

  return { detectedFormat: 'gif', width, height, frames, durationMs };
}

function readUInt24LE(buffer, offset) {
  return buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
}

function inspectWebp(buffer) {
  if (buffer.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (buffer.subarray(8, 12).toString('ascii') !== 'WEBP') return null;

  let cursor = 12;
  let width = 0;
  let height = 0;
  let frames = 0;
  let durationMs = 0;
  while (cursor + 8 <= buffer.length) {
    const chunk = buffer.subarray(cursor, cursor + 4).toString('ascii');
    const size = buffer.readUInt32LE(cursor + 4);
    const payload = cursor + 8;
    if (chunk === 'VP8X' && size >= 10) {
      width = readUInt24LE(buffer, payload + 4) + 1;
      height = readUInt24LE(buffer, payload + 7) + 1;
    } else if (chunk === 'ANMF' && size >= 16) {
      frames += 1;
      durationMs += readUInt24LE(buffer, payload + 12);
    }
    cursor = payload + size + (size % 2);
  }
  return { detectedFormat: 'webp', width, height, frames, durationMs };
}

function inspectPng(buffer) {
  if (buffer.length < 24) return null;
  if (buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  if (buffer.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  return {
    detectedFormat: 'png',
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
    frames: 1,
    durationMs: 0,
  };
}

function inspectAsset(path) {
  const buffer = readFileSync(path);
  const visual = inspectGif(buffer) ?? inspectWebp(buffer) ?? inspectPng(buffer);
  return {
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    ...(visual ?? {
      detectedFormat: extname(path).slice(1).toLowerCase() || 'unknown',
      width: 0,
      height: 0,
      frames: 0,
      durationMs: 0,
    }),
  };
}

function buildInventory() {
  return manifest.items.map((item) => {
    const path = join(mediaDirectory, item.fileName);
    return {
      ...item,
      exists: existsSync(path),
      ...(existsSync(path) ? inspectAsset(path) : null),
    };
  });
}

function validate(inventory) {
  const errors = [];
  const warnings = [];
  const slugs = new Set();
  const files = new Set();

  for (const item of inventory) {
    const procedural = item.format === 'procedural';
    if (slugs.has(item.slug)) errors.push(`slug duplicado: ${item.slug}`);
    if (files.has(item.fileName)) errors.push(`arquivo duplicado: ${item.fileName}`);
    slugs.add(item.slug);
    files.add(item.fileName);

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.(gif|webp|mp4|webm|png|svg)$/.test(item.fileName)) {
      errors.push(`${item.slug}: filename instável (${item.fileName})`);
    }
    if (item.status === 'missing' && item.exists) {
      errors.push(`${item.slug}: arquivo existe, mas o manifest ainda diz missing`);
    }
    if (!procedural && item.status !== 'missing' && !item.exists) {
      errors.push(`${item.slug}: status ${item.status}, mas o arquivo não existe`);
    }
    const origin = item.origin ?? manifest.provenance?.origin;
    const license = item.license ?? manifest.provenance?.license;
    if (item.status === 'ready' && !procedural && (!origin || !license)) {
      errors.push(`${item.slug}: ready exige origem e licença registradas`);
    }
    if (procedural && item.status !== 'ready' && item.status !== 'missing') {
      errors.push(`${item.slug}: renderer procedural precisa estar pronto ou explicitamente ausente`);
    }
    if (!item.exists) continue;

    if (item.width < 320 || item.height < 180) {
      warnings.push(`${item.slug}: ${item.width}x${item.height} abaixo da resolução mínima`);
    }
    if (item.bytes > manifest.output.maxBytes) {
      warnings.push(`${item.slug}: ${(item.bytes / 1048576).toFixed(2)} MiB excede 2 MiB`);
    }
    if (item.detectedFormat !== item.format) {
      const message = `${item.slug}: conteúdo ${item.detectedFormat}, manifest ${item.format}`;
      (item.status === 'needs_review' ? warnings : errors).push(message);
    }
    const extension = extname(item.fileName).slice(1).toLowerCase();
    if (extension !== item.detectedFormat) {
      const message = `${item.slug}: extensão .${extension} contém ${item.detectedFormat}`;
      (item.status === 'needs_review' ? warnings : errors).push(message);
    }
    if (item.movementType === 'dynamic' && item.frames > 0 && item.frames < 5) {
      warnings.push(`${item.slug}: apenas ${item.frames} frames para movimento dinâmico`);
    }
  }

  const publicFiles = readdirSync(mediaDirectory).filter((file) => /\.(gif|webp|mp4|webm|png)$/i.test(file));
  for (const file of publicFiles) {
    if (!files.has(file)) errors.push(`asset órfão no runtime: ${file}`);
  }
  return { errors, warnings };
}

function summarize(inventory) {
  return inventory.map((item) => ({
    slug: item.slug,
    status: item.status,
    file: item.fileName,
    exists: item.exists,
    format: item.detectedFormat ?? item.format,
    dimensions: item.exists ? `${item.width}x${item.height}` : '—',
    frames: item.frames ?? '—',
    duration: item.durationMs ? `${(item.durationMs / 1000).toFixed(2)}s` : '—',
    size: item.bytes ? `${(item.bytes / 1048576).toFixed(2)} MiB` : '—',
    license: item.license ?? manifest.provenance?.license ?? 'não documentada',
  }));
}

const inventory = buildInventory();
const result = validate(inventory);
const jsonOutput = process.argv.includes('--json');
if (jsonOutput) {
  console.log(JSON.stringify({ inventory, ...result }, null, 2));
} else {
  console.table(summarize(inventory));
  for (const warning of result.warnings) console.warn(`WARN ${warning}`);
  for (const error of result.errors) console.error(`ERROR ${error}`);
  console.log(
    `${inventory.length} mapeados · ${inventory.filter((item) => item.exists).length} arquivos · ${result.warnings.length} avisos · ${result.errors.length} erros`,
  );
}

if (process.argv[2] !== 'audit' && result.errors.length > 0) process.exitCode = 1;
