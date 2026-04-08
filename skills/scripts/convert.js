#!/usr/bin/env node

// 图片格式转换 — 在 PNG/JPEG/WebP/TIFF/AVIF 等格式之间转换
// 用法: node convert.js --image <path> --format png [--quality 90]

const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { isLocalPath, outputError, output, parseArgs } = require('./utils');

const SUPPORTED_FORMATS = ['png', 'jpeg', 'jpg', 'webp', 'tiff', 'avif'];

async function main() {
  const args = parseArgs(process.argv);
  const input = args.image || args.image_url;

  if (!input) {
    outputError('--image is required (local path)');
    process.exit(1);
  }

  let targetFormat = (args.format || '').toLowerCase();
  if (targetFormat === 'jpg') targetFormat = 'jpeg';

  if (!targetFormat || !SUPPORTED_FORMATS.includes(targetFormat === 'jpeg' ? 'jpeg' : targetFormat)) {
    outputError(`--format is required. Supported: ${SUPPORTED_FORMATS.join(', ')}`);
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

  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'convert');
  await fs.mkdir(outputDir, { recursive: true });

  const ext = targetFormat === 'jpeg' ? 'jpg' : targetFormat;
  const outFile = path.join(outputDir, `convert_${Date.now()}.${ext}`);

  const quality = args.quality ? parseInt(args.quality, 10) : undefined;

  let pipeline = sharp(buffer);

  // Apply format-specific options
  switch (targetFormat) {
    case 'jpeg':
      pipeline = pipeline.jpeg({ quality: quality || 90 });
      break;
    case 'png':
      pipeline = pipeline.png({ compressionLevel: quality ? Math.round((100 - quality) / 11) : 6 });
      break;
    case 'webp':
      pipeline = pipeline.webp({ quality: quality || 80 });
      break;
    case 'tiff':
      pipeline = pipeline.tiff({ quality: quality || 80 });
      break;
    case 'avif':
      pipeline = pipeline.avif({ quality: quality || 50 });
      break;
  }

  await pipeline.toFile(outFile);

  const srcMeta = await sharp(buffer).metadata();
  const dstMeta = await sharp(outFile).metadata();
  const dstStat = await fs.stat(outFile);

  console.log(JSON.stringify({
    file: outFile,
    from: srcMeta.format,
    to: dstMeta.format,
    originalSize: buffer.length,
    newSize: dstStat.size,
  }));
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
