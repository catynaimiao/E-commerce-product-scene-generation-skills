#!/usr/bin/env node

// 提高清晰度 — 支持本地锐化和 DashScope API 超分辨率两种模式
// 用法:
//   API模式:  node enhance.js --image_url <URL> [--mode api]
//   本地模式: node enhance.js --image <path> --mode local [--sigma 1.5] [--strength 1.2]

const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const {
  isLocalPath,
  resolveImageUrl,
  getHeaders,
  pollTask,
  downloadImage,
  output,
  outputError,
  parseArgs,
} = require('./utils');
const { ENDPOINTS, API_BASE } = require('./config');

const MODEL_IMAGE_EDIT = 'wanx2.1-imageedit';
const ENDPOINT_IMAGE_EDIT = `${API_BASE}/services/aigc/image2image/image-synthesis`;

// ---------------------------------------------------------------------------
// API 模式 — 使用 wanx2.1-imageedit 的 super_resolution 功能
// ---------------------------------------------------------------------------

async function enhanceApi(args) {
  const input = args.image_url || args.image;
  if (!input) {
    outputError('--image_url (or --image) is required');
    process.exit(1);
  }

  const imageUrl = await resolveImageUrl(input, MODEL_IMAGE_EDIT);
  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'enhance');

  const needOssResolve = imageUrl.startsWith('oss://');

  const payload = {
    model: MODEL_IMAGE_EDIT,
    input: {
      function: 'super_resolution',
      prompt: '图像超分',
      base_image_url: imageUrl,
    },
    parameters: {
      n: 1,
      watermark: false,
    },
  };

  // Add upscale_factor if specified (2 or 4)
  if (args.upscale_factor) {
    payload.parameters.upscale_factor = parseInt(args.upscale_factor, 10);
  }

  const resp = await fetch(ENDPOINT_IMAGE_EDIT, {
    method: 'POST',
    headers: getHeaders(true, needOssResolve),
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    outputError(`API request failed: ${resp.status} ${await resp.text()}`);
    process.exit(1);
  }

  const data = await resp.json();

  if (data.code) {
    outputError(`API error: ${data.code} — ${data.message}`);
    process.exit(1);
  }

  const taskId = data.output?.task_id;
  if (!taskId) {
    outputError(`No task_id in response: ${JSON.stringify(data)}`);
    process.exit(1);
  }

  const result = await pollTask(taskId);
  const results = result.output?.results || [];

  for (const item of results) {
    if (item.url) {
      const filePath = await downloadImage(item.url, outputDir, 'enhance');
      output(filePath);
    }
  }
}

// ---------------------------------------------------------------------------
// 本地模式 — 使用 sharp 的 Unsharp Mask (USM) 锐化
// ---------------------------------------------------------------------------

async function enhanceLocal(args) {
  const input = args.image || args.image_url;
  if (!input) {
    outputError('--image is required');
    process.exit(1);
  }

  if (!isLocalPath(input)) {
    outputError('Local mode requires a local file path (use --mode api for URLs)');
    process.exit(1);
  }

  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'enhance');
  await fs.mkdir(outputDir, { recursive: true });

  // Unsharp Mask 参数
  const sigma = parseFloat(args.sigma) || 1.5;   // 高斯模糊核半径
  const strength = parseFloat(args.strength) || 1.2; // 锐化强度 (flat + jagged)

  const ext = path.extname(input) || '.png';
  const outFile = path.join(outputDir, `enhance_local_${Date.now()}${ext}`);

  await sharp(input)
    .sharpen({ sigma, m1: strength, m2: strength })
    .toFile(outFile);

  output(outFile);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv);
  const mode = (args.mode || 'api').toLowerCase();

  if (mode === 'api') {
    await enhanceApi(args);
  } else if (mode === 'local') {
    await enhanceLocal(args);
  } else {
    outputError(`Unknown mode: ${mode}. Use --mode api or --mode local`);
    process.exit(1);
  }
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
