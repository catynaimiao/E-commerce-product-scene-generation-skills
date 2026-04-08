#!/usr/bin/env node

// 旋转图片 — 按指定角度旋转图片
// 用法: node rotate.js --image <path> --angle 90 [--background "#ffffff"]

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

  const angle = parseFloat(args.angle);
  if (isNaN(angle)) {
    outputError('--angle is required (e.g. 90, 180, 270, or any degree)');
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
    args.output_dir || path.resolve(__dirname, '..', 'output', 'rotate');
  await fs.mkdir(outputDir, { recursive: true });

  const format = args.format || 'png';
  const outFile = path.join(outputDir, `rotate_${Date.now()}.${format}`);

  // Parse background color for non-transparent rotations
  let background = { r: 0, g: 0, b: 0, alpha: 0 };
  if (args.background) {
    const hex = args.background.replace('#', '');
    background = {
      r: parseInt(hex.substring(0, 2), 16) || 0,
      g: parseInt(hex.substring(2, 4), 16) || 0,
      b: parseInt(hex.substring(4, 6), 16) || 0,
      alpha: 255,
    };
  }

  await sharp(buffer)
    .rotate(angle, { background })
    .toFormat(format)
    .toFile(outFile);

  output(outFile);
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
