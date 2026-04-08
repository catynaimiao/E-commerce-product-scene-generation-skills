const fs = require('fs/promises');
const path = require('path');
const { ENDPOINTS, POLL_INTERVAL_MS, MAX_POLL_ATTEMPTS } = require('./config');

// ---------------------------------------------------------------------------
// API Key
// ---------------------------------------------------------------------------

function getApiKey() {
  const key = process.env.DASHSCOPE_API_KEY;
  if (!key) throw new Error('DASHSCOPE_API_KEY environment variable is not set');
  return key;
}

// ---------------------------------------------------------------------------
// HTTP Headers
// ---------------------------------------------------------------------------

function getHeaders(asyncMode = false, ossResolve = false) {
  const headers = {
    Authorization: `Bearer ${getApiKey()}`,
    'Content-Type': 'application/json',
  };
  if (asyncMode) {
    headers['X-DashScope-Async'] = 'enable';
  }
  if (ossResolve) {
    headers['X-DashScope-OssResourceResolve'] = 'enable';
  }
  return headers;
}

// ---------------------------------------------------------------------------
// Input helpers
// ---------------------------------------------------------------------------

function isLocalPath(input) {
  if (!input) return false;
  if (/^https?:\/\//i.test(input) || input.startsWith('oss://')) return false;
  return true;
}

// ---------------------------------------------------------------------------
// OSS Upload
// ---------------------------------------------------------------------------

async function uploadLocalFile(localPath, model) {
  const fileName = path.basename(localPath);

  // Step 1 — get upload policy from DashScope (GET with query params)
  const params = new URLSearchParams({ action: 'getPolicy', model: model || 'wanx-background-generation-v2' });
  const policyResp = await fetch(`${ENDPOINTS.uploads}?${params}`, {
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
    },
  });

  if (!policyResp.ok) {
    throw new Error(`Failed to get upload policy: ${policyResp.status} ${await policyResp.text()}`);
  }

  const policyData = await policyResp.json();
  const d = policyData.data;

  // Step 2 — upload to Alibaba Cloud OSS
  const fileBuffer = await fs.readFile(localPath);
  const key = `${d.upload_dir}/${fileName}`;

  const formData = new FormData();
  formData.append('OSSAccessKeyId', d.oss_access_key_id);
  formData.append('policy', d.policy);
  formData.append('Signature', d.signature);
  formData.append('key', key);
  formData.append('x-oss-object-acl', d.x_oss_object_acl);
  formData.append('x-oss-forbid-overwrite', d.x_oss_forbid_overwrite);
  formData.append('success_action_status', '200');
  formData.append('file', new Blob([fileBuffer]), fileName);

  const uploadResp = await fetch(d.upload_host, { method: 'POST', body: formData });
  if (!uploadResp.ok) {
    throw new Error(`Failed to upload to OSS: ${uploadResp.status} ${await uploadResp.text()}`);
  }

  // Step 3 — build oss:// reference (no bucket prefix, per DashScope convention)
  return `oss://${key}`;
}

// ---------------------------------------------------------------------------
// Resolve image URL — upload local files, pass URLs through
// ---------------------------------------------------------------------------

async function resolveImageUrl(input, model) {
  if (!input) throw new Error('Image URL is required');
  if (!isLocalPath(input)) return input;
  return uploadLocalFile(input, model);
}

// ---------------------------------------------------------------------------
// Async task polling
// ---------------------------------------------------------------------------

async function pollTask(taskId) {
  const url = `${ENDPOINTS.tasks}/${taskId}`;
  for (let i = 0; i < MAX_POLL_ATTEMPTS; i++) {
    await sleep(POLL_INTERVAL_MS);
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${getApiKey()}` },
    });
    if (!resp.ok) {
      throw new Error(`Task poll failed: ${resp.status} ${await resp.text()}`);
    }
    const data = await resp.json();
    const status = data.output?.task_status;
    if (status === 'SUCCEEDED') return data;
    if (status === 'FAILED') {
      throw new Error(`Task failed: ${JSON.stringify(data.output)}`);
    }
    // PENDING / RUNNING — keep polling
  }
  throw new Error(`Task ${taskId} timed out after ${MAX_POLL_ATTEMPTS} attempts`);
}

// ---------------------------------------------------------------------------
// Download result images
// ---------------------------------------------------------------------------

async function downloadImage(url, outputDir, prefix = 'result') {
  await fs.mkdir(outputDir, { recursive: true });
  const ext = path.extname(new URL(url).pathname) || '.png';
  const filename = `${prefix}_${Date.now()}${ext}`;
  const outputPath = path.join(outputDir, filename);

  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to download image: ${resp.status}`);
  const buffer = Buffer.from(await resp.arrayBuffer());
  await fs.writeFile(outputPath, buffer);
  return outputPath;
}

// ---------------------------------------------------------------------------
// Image dimensions (minimal reader for PNG / JPEG / WebP)
// ---------------------------------------------------------------------------

async function getImageDimensions(input) {
  let buffer;
  if (isLocalPath(input)) {
    buffer = await fs.readFile(input);
  } else {
    const resp = await fetch(input);
    if (!resp.ok) throw new Error(`Failed to fetch image for dimensions: ${resp.status}`);
    buffer = Buffer.from(await resp.arrayBuffer());
  }
  return parseDimensions(buffer);
}

function parseDimensions(buf) {
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let offset = 2;
    while (offset < buf.length - 1) {
      if (buf[offset] !== 0xFF) break;
      const marker = buf[offset + 1];
      offset += 2;
      if (marker >= 0xC0 && marker <= 0xC3) {
        return { height: buf.readUInt16BE(offset + 1), width: buf.readUInt16BE(offset + 3) };
      }
      if (offset + 2 > buf.length) break;
      offset += buf.readUInt16BE(offset);
    }
  }
  // WebP (RIFF...WEBP)
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') {
      return { width: buf.readUInt16LE(26) & 0x3FFF, height: buf.readUInt16LE(28) & 0x3FFF };
    }
    if (chunk === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      return { width: (bits & 0x3FFF) + 1, height: ((bits >> 14) & 0x3FFF) + 1 };
    }
  }
  throw new Error('Unable to determine image dimensions — unsupported format');
}

// ---------------------------------------------------------------------------
// JSON Lines output
// ---------------------------------------------------------------------------

function output(filePath) {
  console.log(JSON.stringify({ file: filePath }));
}

function outputError(msg) {
  console.log(JSON.stringify({ error: msg }));
}

// ---------------------------------------------------------------------------
// CLI argument parser (zero-dependency)
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  getApiKey,
  getHeaders,
  isLocalPath,
  uploadLocalFile,
  resolveImageUrl,
  pollTask,
  downloadImage,
  getImageDimensions,
  output,
  outputError,
  parseArgs,
  sleep,
};
