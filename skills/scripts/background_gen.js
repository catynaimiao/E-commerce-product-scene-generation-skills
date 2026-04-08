#!/usr/bin/env node

// 背景生成 — 为透明底 RGBA PNG 商品图生成场景化背景
// 用法: node background_gen.js --image_url <URL> --prompt "场景描述" [--n 2] [--model_version v3]

const path = require('path');
const {
  resolveImageUrl,
  getHeaders,
  pollTask,
  downloadImage,
  output,
  outputError,
  parseArgs,
} = require('./utils');
const {
  ENDPOINTS,
  MODEL_BACKGROUND_GEN,
} = require('./config');

async function main() {
  const args = parseArgs(process.argv);

  if (!args.image_url) {
    outputError('--image_url is required (transparent RGBA PNG)');
    process.exit(1);
  }

  const imageUrl = await resolveImageUrl(args.image_url, MODEL_BACKGROUND_GEN);
  const prompt = args.prompt || '';
  const refImageUrl = args.ref_image_url
    ? await resolveImageUrl(args.ref_image_url, MODEL_BACKGROUND_GEN)
    : undefined;
  const n = parseInt(args.n, 10) || 1;
  const modelVersion = args.model_version || 'v3';
  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'background');

  const needOssResolve = imageUrl.startsWith('oss://') || (refImageUrl && refImageUrl.startsWith('oss://'));

  const payload = {
    model: MODEL_BACKGROUND_GEN,
    input: { base_image_url: imageUrl },
    parameters: { n, model_version: modelVersion },
  };
  if (prompt) payload.input.ref_prompt = prompt;
  if (refImageUrl) payload.input.ref_image_url = refImageUrl;

  // Submit async task
  const resp = await fetch(ENDPOINTS.backgroundGeneration, {
    method: 'POST',
    headers: getHeaders(true, needOssResolve),
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    outputError(`API request failed: ${resp.status} ${await resp.text()}`);
    process.exit(1);
  }

  const data = await resp.json();
  const taskId = data.output?.task_id;
  if (!taskId) {
    outputError(`No task_id in response: ${JSON.stringify(data)}`);
    process.exit(1);
  }

  // Poll until done
  const result = await pollTask(taskId);
  const results = result.output?.results || [];

  for (const item of results) {
    if (item.url) {
      const filePath = await downloadImage(item.url, outputDir, 'bg');
      output(filePath);
    }
  }
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
