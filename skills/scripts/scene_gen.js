#!/usr/bin/env node

// 场景编辑 — 用万相 2.7 将商品图融入指定场景（不要求透明底）
// 用法: node scene_gen.js --image_url <URL> --prompt "场景描述" [--n 1] [--size 2K] [--async]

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
const { ENDPOINTS, MODEL_SCENE_EDIT, SIZE_MAP } = require('./config');

async function main() {
  const args = parseArgs(process.argv);

  if (!args.image_url) {
    outputError('--image_url is required');
    process.exit(1);
  }
  if (!args.prompt) {
    outputError('--prompt is required');
    process.exit(1);
  }

  const imageUrl = await resolveImageUrl(args.image_url, MODEL_SCENE_EDIT);
  const prompt = args.prompt;
  const n = parseInt(args.n, 10) || 1;
  const size = SIZE_MAP[args.size] || args.size || SIZE_MAP['2K'];
  const asyncMode = args.async === true;
  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'scene');

  const needOssResolve = imageUrl.startsWith('oss://');

  // wan2.7-image-pro uses multimodal messages format
  const payload = {
    model: MODEL_SCENE_EDIT,
    input: {
      messages: [
        {
          role: 'user',
          content: [
            { text: prompt },
            { image: imageUrl },
          ],
        },
      ],
    },
    parameters: { n, size, watermark: false },
  };

  // Sync and async use different endpoints
  const endpoint = asyncMode ? ENDPOINTS.sceneEditAsync : ENDPOINTS.sceneEditSync;

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: getHeaders(asyncMode, needOssResolve),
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

  if (asyncMode) {
    // Async — poll task
    const taskId = data.output?.task_id;
    if (!taskId) {
      outputError(`No task_id in response: ${JSON.stringify(data)}`);
      process.exit(1);
    }
    const result = await pollTask(taskId);
    await saveResults(result.output?.choices || [], outputDir);
  } else {
    // Sync — results are in the response directly
    await saveResults(data.output?.choices || [], outputDir);
  }
}

async function saveResults(choices, outputDir) {
  for (const choice of choices) {
    const contentList = choice.message?.content || [];
    for (const item of contentList) {
      if (item.image) {
        const filePath = await downloadImage(item.image, outputDir, 'scene');
        output(filePath);
      }
    }
  }
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
