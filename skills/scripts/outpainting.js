#!/usr/bin/env node

// 画面扩展 — 按比例 / 平台名 / 倍数扩展图像画布
// 用法:
//   node outpainting.js --image_url <URL> --ratio 3:4
//   node outpainting.js --image_url <URL> --x_scale 1.5 --y_scale 1.5
//   node outpainting.js --image_url <URL> --platforms xiaohongshu,taobao,douyin

const path = require('path');
const {
  resolveImageUrl,
  getHeaders,
  getImageDimensions,
  pollTask,
  downloadImage,
  output,
  outputError,
  parseArgs,
} = require('./utils');
const { ENDPOINTS, MODEL_OUTPAINTING, PLATFORM_RATIOS } = require('./config');

// ---------------------------------------------------------------------------
// Ratio → scale conversion
// ---------------------------------------------------------------------------

function ratioToScales(srcWidth, srcHeight, tw, th) {
  const srcAspect = srcWidth / srcHeight;
  const tgtAspect = tw / th;

  if (Math.abs(srcAspect - tgtAspect) < 0.01) {
    return { x_scale: 1.0, y_scale: 1.0 };
  }
  if (srcAspect > tgtAspect) {
    // Source is wider → expand height
    return { x_scale: 1.0, y_scale: (srcWidth * th) / (srcHeight * tw) };
  }
  // Source is taller → expand width
  return { x_scale: (srcHeight * tw) / (srcWidth * th), y_scale: 1.0 };
}

function parseRatio(ratioStr) {
  const [w, h] = ratioStr.split(':').map(Number);
  if (!w || !h) throw new Error(`Invalid ratio format: ${ratioStr} (expected W:H)`);
  return [w, h];
}

// ---------------------------------------------------------------------------
// Single outpainting API call
// ---------------------------------------------------------------------------

async function callOutpainting(imageUrl, xScale, yScale) {
  const needOssResolve = imageUrl.startsWith('oss://');
  const payload = {
    model: MODEL_OUTPAINTING,
    input: { image_url: imageUrl },
    parameters: { x_scale: xScale, y_scale: yScale },
  };

  const resp = await fetch(ENDPOINTS.outpainting, {
    method: 'POST',
    headers: getHeaders(true, needOssResolve),
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    throw new Error(`API request failed: ${resp.status} ${await resp.text()}`);
  }

  const data = await resp.json();
  const taskId = data.output?.task_id;
  if (!taskId) {
    throw new Error(`No task_id in response: ${JSON.stringify(data)}`);
  }

  return pollTask(taskId);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv);

  if (!args.image_url) {
    outputError('--image_url is required');
    process.exit(1);
  }

  const imageUrl = await resolveImageUrl(args.image_url, MODEL_OUTPAINTING);
  const outputDir =
    args.output_dir || path.resolve(__dirname, '..', 'output', 'outpaint');

  // Collect scale-factor jobs: [{ x_scale, y_scale, label }]
  const jobs = [];

  if (args.x_scale || args.y_scale) {
    // Direct scale mode
    jobs.push({
      x_scale: parseFloat(args.x_scale) || 1.0,
      y_scale: parseFloat(args.y_scale) || 1.0,
      label: 'outpaint',
    });
  } else if (args.ratio || args.platforms) {
    // Need source dimensions to compute scales
    const { width, height } = await getImageDimensions(args.image_url);

    if (args.ratio) {
      const [tw, th] = parseRatio(args.ratio);
      const scales = ratioToScales(width, height, tw, th);
      jobs.push({ ...scales, label: `ratio_${tw}x${th}` });
    }

    if (args.platforms) {
      const platforms = args.platforms.split(',').map((s) => s.trim());
      for (const key of platforms) {
        const r = PLATFORM_RATIOS[key];
        if (!r) {
          outputError(`Unknown platform: ${key}`);
          continue;
        }
        const scales = ratioToScales(width, height, r[0], r[1]);
        jobs.push({ ...scales, label: key });
      }
    }
  } else {
    outputError('Provide --ratio, --platforms, or --x_scale/--y_scale');
    process.exit(1);
  }

  // Execute each job
  for (const job of jobs) {
    try {
      const result = await callOutpainting(imageUrl, job.x_scale, job.y_scale);
      // outpainting returns output_image_url directly (not results array)
      const imageUrl2 = result.output?.output_image_url;
      if (imageUrl2) {
        const filePath = await downloadImage(imageUrl2, outputDir, job.label);
        output(filePath);
      } else {
        // Fallback: check results array
        const results = result.output?.results || [];
        for (const item of results) {
          if (item.url) {
            const filePath = await downloadImage(item.url, outputDir, job.label);
            output(filePath);
          }
        }
      }
    } catch (err) {
      outputError(`[${job.label}] ${err.message}`);
    }
  }
}

main().catch((err) => {
  outputError(err.message);
  process.exit(1);
});
