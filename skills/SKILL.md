---
name: E-commerce product scene generation
description: >-
  E-commerce product scene generation with Wan 2.7 and Alibaba Cloud image APIs.
  Normalize inputs (upload to OSS, convert formats, require transparent PNG for
  background replacement), then generate scenes, replace backgrounds, outpaint for
  platform sizes, and perform basic image processing.
  Triggers: product photo, scene generation, background replacement, outpainting,
  platform resize, 商品场景, 电商详情页, 背景生成, 场景编辑, 画面扩展, 透明底.
  Does NOT handle: video, 3D, text overlay, batch CSV, prompt advice.
---

# 商品场景大片 — 电商详情页生成

基于万相 Wan 2.7 API 与阿里云图像能力，将商品图转化为多平台电商场景图。

## 安装与环境检测

Agent 在首次执行任务前，**必须**按以下顺序检测环境，任一步骤失败则中止并提示用户：

### 1. 检测 Node.js 版本

```bash
node -v   # 要求 >= 18.0.0（脚本依赖内置 fetch）
```

若未安装或版本过低，提示用户安装 Node.js 18+。

### 2. 检测 API Key

```bash
echo $DASHSCOPE_API_KEY   # PowerShell: $env:DASHSCOPE_API_KEY
```

若为空，提示用户设置环境变量 `DASHSCOPE_API_KEY`（从 [DashScope 控制台](https://dashscope.console.aliyun.com/) 获取）。

### 3. 安装依赖

```bash
cd skills && npm install
```

依赖 `sharp` 用于本地图像处理；若安装失败，检查网络或 Node.js 版本。

### 4. 验证（可选）

```bash
node scripts/image_info.js --input <任意本地图片路径>
```

能正常输出图片元信息即说明环境就绪。

## 能力一览

| 脚本 | 用途 |
| ---- | ---- |
| `background_gen.js` | 为**透明底** PNG 生成场景背景 |
| `scene_gen.js` | 用 prompt 将商品图融入场景（整体编辑） |
| `outpainting.js` | 按比例 / 平台名扩展画布 |
| `image_info.js` | 读取图片格式、尺寸等元数据 |
| `enhance.js` | 超分辨率 / USM 锐化 |
| `crop.js` / `rotate.js` / `resize.js` / `convert.js` | 裁剪、旋转、缩放、格式转换 |
| `utils.js` | 本地文件上传 OSS、异步任务轮询、下载 |

## 决策规则

1. **输入归一化**：本地文件直接传给脚本（内部自动上传 OSS）；HTTP/HTTPS/`oss://` 直接复用。
2. **格式预处理**：HEIC/TIFF/GIF/BMP 等先用 `convert.js` 转为 JPG/PNG；需要透明通道时必须保留 PNG。
3. **链路选择**：
   - 商品图已是透明 PNG → `background_gen.js`
   - 非透明底但接受整体编辑 → `scene_gen.js`
   - 非透明底但要求精确换背景 → 先做背景擦除得到透明 PNG（当前仓库无擦除脚本，需引导用户提供透明底图，或退化为 `scene_gen.js`）
4. **平台适配**：生成完成后最后一步用 `outpainting.js` 适配尺寸，不要用扩图代替换背景。

## 典型工作流

```
输入(本地/URL) → 格式检查 → [透明底?]
                              ├─ 是 → background_gen.js
                              └─ 否 → scene_gen.js
                                       ↓
                              outpainting.js (平台适配)
```

## 信息不全时的问询项

1. 商品图来源（URL / `oss://` / 本地路径）
2. 是否已是透明底 PNG
3. "只换背景" 还是 "允许整体场景重绘"
4. 目标平台或宽高比
5. 候选图数量

## 输出格式

所有脚本以 JSON Lines 输出：成功 `{"file": "/path/to/image.png"}`，失败 `{"error": "描述"}`。

## 不支持

视频生成/编辑 · 3D 模型 · 文字水印叠加 · 批量 CSV 导入 · prompt 模板推荐

## 参考文档

- [输入预处理](reference/input_preprocessing.md) — OSS 上传、格式转换、背景擦除决策
- [背景生成](reference/background_generation.md) — 何时用、命令、参数
- [场景编辑](reference/wan27_image_gen_edit.md) — 何时用、命令、参数
- [画面扩展](reference/image_outpainting.md) — 何时用、命令、参数、平台映射表
- [基础图像处理](reference/image_processing.md) — 裁剪、旋转、缩放、格式转换、信息查看、清晰度增强
