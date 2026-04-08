const API_BASE = 'https://dashscope.aliyuncs.com/api/v1';

module.exports = {
  API_BASE,

  MODEL_BACKGROUND_GEN: 'wanx-background-generation-v2',
  MODEL_SCENE_EDIT: 'wan2.7-image-pro',
  MODEL_OUTPAINTING: 'image-out-painting',
  MODEL_IMAGE_EDIT: 'wanx2.1-imageedit',

  ENDPOINTS: {
    backgroundGeneration: `${API_BASE}/services/aigc/background-generation/generation`,
    sceneEditSync: `${API_BASE}/services/aigc/multimodal-generation/generation`,
    sceneEditAsync: `${API_BASE}/services/aigc/image-generation/generation`,
    outpainting: `${API_BASE}/services/aigc/image2image/out-painting`,
    imageEdit: `${API_BASE}/services/aigc/image2image/image-synthesis`,
    tasks: `${API_BASE}/tasks`,
    uploads: `${API_BASE}/uploads`,
  },

  PLATFORM_RATIOS: {
    xiaohongshu: [3, 4],
    taobao: [1, 1],
    douyin: [9, 16],
    banner: [16, 9],
  },

  SIZE_MAP: {
    '2K': '2048*2048',
    '1K': '1024*1024',
  },

  POLL_INTERVAL_MS: 3000,
  MAX_POLL_ATTEMPTS: 200,
};
