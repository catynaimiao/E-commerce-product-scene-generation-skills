#!/usr/bin/env node

// 裁剪图片 — 按坐标和尺寸裁剪图片区域
// 用法: node crop.js --image <path> --x 10 --y 10 --width 200 --height 200

const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { isLocalPath, outputError, output, parseArgs } = require('./utils');

async function main() {
  const args = parseArgs(process.argv);
  const input = args.image || args.image_url;

  if (!input) {
    outputError('--image is required (local path)');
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

  const left = parseInt(args.x, 10);
  const top = parseInt(args.y, 10);
  const width = parseInt(args.width, 10);
  const height = parseInt(args.height, 10);

  if (isNaN(left) || isNaN(top) || isNaN(width) || isNaN(height)) {
    outputError('--x, --y, --width, --height are all required (integers)');
    process.exit(1);
  }

  if (width <= 0 || height <= 0) {
    outputError('--width and --height must be positive');
    process.exit(1);
  }

  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'crop');
  await fs.mkdir(outputDir, { recursive: true });

  const format = args.format || 'png';
  const outFile = path.join(outputDir, `crop_${Date.now()}.${format}`);

  await sharp(buffer)
    .extract({ left, top, width, height })
    .toFormat(format)
    .toFile(outFile);

  output(outFile);
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
