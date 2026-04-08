# E-commerce product scene generation skills

## 作品简介

基于**万相 Wan 2.7** 图像生成与编辑 API，将一张商品图自动转化为多平台电商场景图。通过 Copilot Agent Skill 封装输入预处理、背景生成、场景编辑、画面扩展四类决策，用户提供商品图、场景描述和目标平台后，Agent 会先判断是否需要上传 OSS、格式转换或背景擦除，再生成适配淘宝、小红书、抖音等平台的高质量场景大片。

**判断逻辑**：

1. 本地文件 → 先上传到阿里云 OSS 后再参与模型调用
2. 透明底 RGBA PNG → 调用 `background_gen.js`，效果最佳
3. 非透明底但允许整体编辑 → 调用 `scene_gen.js`，通过图像编辑融入新场景
4. 非透明底且要求精确换背景 → 先做背景擦除得到透明 PNG，再调用 `background_gen.js`
5. 最后统一调用 `outpainting.js` 扩展画布至目标平台比例

## 使用到的 Wan 能力

| Wan 能力 | 模型标识 | 对应脚本 | 用途 |
| --------- | --------- | --------- | ------ |
| 背景生成 | `wanx-background-generation-v2` | `background_gen.js` | 为透明底商品图生成场景化背景，支持 v2(快速)/v3(高质量) |
| 图像编辑 (万相 2.7) | `wan2.7-image-pro` | `scene_gen.js` | 通过自然语言将商品图融入任意场景，支持同步/异步模式 |
| 画面扩展 (Outpainting) | `image-out-painting` | `outpainting.js` | 智能扩展画布，填充与原图风格一致的内容 |

### 使用示例

#### 场景一：透明底商品图 → 生成背景 → 适配多平台

```bash
# 生成咖啡厅场景背景（2 张候选）
node skills/scripts/background_gen.js \
  --image_url "https://example.com/product_rgba.png" \
  --prompt "放在咖啡厅木质桌面上，温暖的午后阳光" \
  --n 2 --model_version v3

# 将结果适配到小红书 + 淘宝
node skills/scripts/outpainting.js \
  --image_url "https://result-image-url.png" \
  --platforms xiaohongshu,taobao
```

#### 场景二：普通商品图 → 场景编辑 → 适配抖音

```bash
# 将商品融入户外场景
node skills/scripts/scene_gen.js \
  --image_url "https://example.com/product.jpg" \
  --prompt "放在海边沙滩上，夕阳余晖，柔和的暖色调光线" \
  --size 2K

# 适配抖音竖版
node skills/scripts/outpainting.js \
  --image_url "https://result-image-url.png" \
  --ratio 9:16
```

#### 场景三：本地商品图 → 先走 OSS 上传 → 再生成

```bash
node skills/scripts/scene_gen.js \
  --image_url "./tests/cola.jpg" \
  --prompt "放在简洁电商白底棚拍场景中" \
  --size 2K
```
