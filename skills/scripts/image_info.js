#!/usr/bin/env node

// 图片信息 — 读取图片的基本元数据
// 用法: node image_info.js --image <path_or_url>

const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { isLocalPath, outputError, parseArgs } = require('./utils');

async function main() {
  const args = parseArgs(process.argv);
  const input = args.image || args.image_url;

  if (!input) {
    outputError('--image is required (local path or URL)');
    process.exit(1);
  }

  let buffer;
  if (isLocalPath(input)) {
    buffer = await fs.readFile(input);
  } else {
    const resp = await fetch(input);
    if (!resp.ok) throw new Error(`Failed to fetch image: ${resp.status}`);
    buffer = Buffer.from(await resp.arrayBuffer());
  }

  const metadata = await sharp(buffer).metadata();

  const info = {
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    channels: metadata.channels,
    bitDepth: metadata.depth || null,
    colorSpace: metadata.space || null,
    hasAlpha: metadata.hasAlpha || false,
    fileSize: buffer.length,
    fileSizeReadable: formatBytes(buffer.length),
    density: metadata.density || null,
    isProgressive: metadata.isProgressive || false,
  };

  // Add EXIF if available
  if (metadata.exif) {
    try {
      info.hasExif = true;
    } catch (_) {
      info.hasExif = false;
    }
  } else {
    info.hasExif = false;
  }

  console.log(JSON.stringify(info, null, 2));
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return (bytes / Math.pow(k, i)).toFixed(2) + ' ' + sizes[i];
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
