---
name: skills
description: >-
  Orchestrate e-commerce product scene generation with Wan 2.7 and related
  Alibaba Cloud image capabilities. The agent should normalize inputs first:
  upload local files to Alibaba Cloud OSS, convert unsupported formats to JPG/PNG,
  and require transparent PNG when background replacement must preserve clean
  edges. Triggers: product photo, scene generation, background replacement,
  e-commerce detail page, product image, outpainting, platform resize,
  background removal, transparent PNG, OSS upload, 商品场景, 电商详情页,
  背景生成, 场景编辑, 画面扩展, 背景擦除, 透明底, OSS 上传.
  Does NOT handle: video generation, 3D model creation, logo/text overlay,
  batch CSV import, or generic prompt-writing advice.
---

# 商品场景大片 — 电商详情页生成

基于万相 Wan 2.7 API 与相关阿里云图像能力，将一张商品图转化为多平台电商场景图。

这个 Skill 面向 AI Agent，不只是“调用某个脚本”，而是要先判断输入状态，再决定是否做预处理、调用哪条生成链路，以及是否补做平台适配。

## Agent 目标

当用户给出商品图、场景需求或平台尺寸时，Agent 应按以下优先级完成任务：

1. 先把输入处理正确，再调用模型
2. 优先保留商品主体与边缘质量
3. 在生成完成后再做平台尺寸适配
4. 输出本地结果路径，保持 JSON Lines 兼容

## 能力编排

| 能力 | 方式 | 说明 |
| ---- | ---- | ---- |
| 本地图片上传 | `scripts/utils.js` | 本地文件先上传到阿里云 OSS，统一为 `oss://` 引用 |
| 输入预处理 | 参考流程 | 做格式转换、透明 PNG 判断、背景擦除决策 |
| 背景生成 | `scripts/background_gen.js` | 为透明底商品图生成场景背景 |
| 场景编辑 | `scripts/scene_gen.js` | 用 prompt 将商品图融入任意场景 |
| 画面扩展 | `scripts/outpainting.js` | 按比例或平台名扩展画布 |
| 图片信息 | `scripts/image_info.js` | 读取图片格式、尺寸、色彩空间等元数据 |
| 提高清晰度 | `scripts/enhance.js` | API 超分辨率 + 本地 USM 锐化两种模式 |
| 裁剪图片 | `scripts/crop.js` | 按坐标和尺寸裁剪图片区域 |
| 旋转图片 | `scripts/rotate.js` | 按任意角度旋转图片 |
| 缩放图片 | `scripts/resize.js` | 按目标尺寸或比例缩放，支持多种插值算法 |
| 格式转换 | `scripts/convert.js` | 在 PNG/JPEG/WebP/TIFF/AVIF 之间转换 |

## Agent 决策规则

1. 如果输入是本地文件，直接把路径交给仓库脚本即可；脚本内部会先上传到阿里云 OSS。
2. 如果输入已经是 HTTP/HTTPS 或 `oss://`，直接复用，不要重复上传。
3. 如果用户要求“只换背景”“保留商品边缘干净”“做透明底商品图”，先判断是否已有透明 PNG。
4. 只有在商品图已经是透明 PNG 时，才优先使用 `background_gen.js`。
5. 如果商品图不是透明底，但用户接受整体编辑，可使用 `scene_gen.js`。
6. 如果商品图不是透明底，但用户要求精确换背景，应先做背景擦除得到透明 PNG，再使用 `background_gen.js`。
7. 图片格式不合适时，先转成 JPG 或 PNG；涉及透明通道时必须保留 PNG。
8. 平台适配放在最后一步，用 `outpainting.js` 做扩图，不把扩图当成换背景工具。

## 典型工作流

1. 用户提供商品图（URL、`oss://` 或本地路径）+ 场景描述 + 目标平台
2. 如果是本地文件，先交由脚本上传到阿里云 OSS
3. 检查输入格式：不合适时先转 JPG/PNG；需要透明边缘时保留 PNG
4. 如果用户要求只换背景，且商品图不是透明 PNG，先做背景擦除
5. 透明底商品图 → 调用 `background_gen.js` 生成背景
6. 非透明商品图或接受整体编辑 → 调用 `scene_gen.js` 编辑场景
7. 对生成结果调用 `outpainting.js` 适配目标平台尺寸

## 输入预处理要求

### 本地文件

- 本地图片统一先上传到阿里云 OSS，再作为远端图片引用参与生成
- Agent 不需要手工拼接 OSS 地址，直接调用仓库脚本即可
- 如果需要单独说明流程，参考 [输入预处理](reference/input_preprocessing.md)

### 格式转换

- 优先使用静态 JPG 或 PNG
- 当用户提供 HEIC、TIFF、GIF、BMP 或其他非常见格式时，先转为 JPG 或 PNG
- 当任务需要透明边缘、抠图后换背景时，必须使用透明 PNG

### 背景擦除

- 这个仓库当前没有独立的“背景擦除”脚本
- 但 Agent 应把背景擦除视为背景生成前的标准预处理步骤之一
- 如果用户提供的不是透明 PNG，且要求精确换背景，应先调用官方相关能力生成透明 PNG，或者要求用户提供透明底图
- 若无法完成背景擦除，再明确告知会退化为 `scene_gen.js` 的整体场景编辑方案

## 建议问询项

当用户信息不全时，Agent 优先补齐以下字段：

1. 商品图来源：URL、`oss://`，还是本地路径
2. 商品图是否已经是透明底 PNG
3. 目标是“只换背景”还是“允许整体场景重绘”
4. 目标平台或宽高比
5. 需要几张候选图

## 前置条件

- 环境变量 `DASHSCOPE_API_KEY` 已设置
- Node.js >= 18（使用内置 fetch）；在 `skills/` 目录下运行 `npm install`
- 图片输入支持 HTTP/HTTPS URL、`oss://` 引用或本地文件路径
- 本地文件会自动上传到阿里云 OSS 后再参与模型调用

## 脚本输出格式

所有脚本以 JSON Lines 输出结果，每行一个文件:

`{"file": "/absolute/path/to/image.png"}`

错误时输出:

`{"error": "错误描述"}`

## 不做的事情

- **不做** 视频生成或视频编辑
- **不做** 3D 模型渲染
- **不做** 文字/水印叠加
- **不做** 批量 CSV 导入
- **不做** prompt 模板推荐

说明：背景擦除、格式转换属于进入本 Skill 主流程之前的预处理决策。Agent 应识别并引导，但当前仓库只直接提供场景生成、背景生成和画面扩展脚本。

## 参考文档

详细 API 参数和使用时机见 `reference/` 目录:

- [输入预处理](reference/input_preprocessing.md) — OSS 上传、格式转换、背景擦除决策
- [背景生成](reference/background_generation.md) — 何时用、命令、参数
- [场景编辑](reference/wan27_image_gen_edit.md) — 何时用、命令、参数
- [画面扩展](reference/image_outpainting.md) — 何时用、命令、参数、平台映射表
- [基础图像处理](reference/image_processing.md) — 裁剪、旋转、缩放、格式转换、信息查看、清晰度增强
