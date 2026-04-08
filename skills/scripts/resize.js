#!/usr/bin/env node

// 缩放/调整尺寸 — 按目标宽高或比例缩放图片
// 用法:
//   按尺寸: node resize.js --image <path> --width 800 --height 600
//   按比例: node resize.js --image <path> --scale 0.5
//   仅宽度: node resize.js --image <path> --width 800  (高度自动等比)
//   仅高度: node resize.js --image <path> --height 600 (宽度自动等比)
//
// 插值算法 (--kernel):
//   nearest  — 最近邻插值 (速度最快，质感锐利，适合像素艺术)
//   cubic    — 三次卷积插值 (默认，平衡质量与速度)
//   lanczos2 — Lanczos2 插值 (高质量缩小)
//   lanczos3 — Lanczos3 插值 (最高质量缩小)

const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { isLocalPath, outputError, output, parseArgs } = require('./utils');

const KERNEL_MAP = {
  nearest: sharp.kernel.nearest,
  cubic: sharp.kernel.cubic,
  lanczos2: sharp.kernel.lanczos2,
  lanczos3: sharp.kernel.lanczos3,
};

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

  const metadata = await sharp(buffer).metadata();

  let targetWidth = args.width ? parseInt(args.width, 10) : null;
  let targetHeight = args.height ? parseInt(args.height, 10) : null;

  if (args.scale) {
    const scale = parseFloat(args.scale);
    if (isNaN(scale) || scale <= 0) {
      outputError('--scale must be a positive number');
      process.exit(1);
    }
    targetWidth = Math.round(metadata.width * scale);
    targetHeight = Math.round(metadata.height * scale);
  }

  if (!targetWidth && !targetHeight) {
    outputError('Specify --width and/or --height, or --scale');
    process.exit(1);
  }

  const kernel = KERNEL_MAP[args.kernel] || sharp.kernel.cubic;

  // fit: 'fill' when both specified (may distort), 'inside' when one is null (keeps ratio)
  const fit = (targetWidth && targetHeight) ? 'fill' : 'inside';

  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'resize');
  await fs.mkdir(outputDir, { recursive: true });

  const format = args.format || 'png';
  const outFile = path.join(outputDir, `resize_${Date.now()}.${format}`);

  await sharp(buffer)
    .resize({
      width: targetWidth || undefined,
      height: targetHeight || undefined,
      fit,
      kernel,
      withoutEnlargement: false,
    })
    .toFormat(format)
    .toFile(outFile);

  // Output result info
  const resultMeta = await sharp(outFile).metadata();
  console.log(JSON.stringify({
    file: outFile,
    originalSize: `${metadata.width}x${metadata.height}`,
    newSize: `${resultMeta.width}x${resultMeta.height}`,
    kernel: args.kernel || 'cubic',
  }));
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
