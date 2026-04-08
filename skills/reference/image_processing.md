# 基础图像处理

本文档描述仓库中 6 个基础图像处理脚本的使用方法和参数说明。

所有脚本位于 `skills/scripts/` 目录下，使用 Node.js >= 18 运行，依赖 `sharp` 进行本地图像处理。

---

## 1. 图片信息 — `image_info.js`

读取图片的基本元数据，包括格式、尺寸、色彩空间、文件大小等。

### 用法

```bash
node scripts/image_info.js --image <本地路径或URL>
```

### 参数

| 参数 | 必选 | 说明 |
| ---- | ---- | ---- |
| `--image` | 是 | 图片路径（本地文件或 HTTP URL） |

### 输出示例

```json
{
  "format": "jpeg",
  "width": 1920,
  "height": 1080,
  "channels": 3,
  "bitDepth": null,
  "colorSpace": "srgb",
  "hasAlpha": false,
  "fileSize": 245760,
  "fileSizeReadable": "240.00 KB",
  "density": 72,
  "isProgressive": false,
  "hasExif": true
}
```

---

## 2. 提高清晰度 — `enhance.js`

支持两种模式：
- **API 模式**：调用阿里云 `wanx2.1-imageedit` 的 `super_resolution` 功能进行 AI 超分辨率放大
- **本地模式**：使用 Unsharp Mask (USM) 算法进行锐化增强

### 用法

```bash
# API 超分辨率（需要 DASHSCOPE_API_KEY）
node scripts/enhance.js --image_url <URL或本地路径> --mode api

# 本地锐化
node scripts/enhance.js --image <本地路径> --mode local [--sigma 1.5] [--strength 1.2]
```

### 参数

| 参数 | 必选 | 说明 |
| ---- | ---- | ---- |
| `--image_url` / `--image` | 是 | 图片路径（API 模式支持 URL/OSS/本地；本地模式仅本地路径） |
| `--mode` | 否 | 模式：`api`（默认）或 `local` |
| `--upscale_factor` | 否 | API 模式放大倍数（2 或 4） |
| `--sigma` | 否 | 本地模式高斯模糊核半径（默认 1.5） |
| `--strength` | 否 | 本地模式锐化强度（默认 1.2） |
| `--output_dir` | 否 | 输出目录（默认 `output/enhance`） |

### API 模式说明

使用 `wanx2.1-imageedit` 模型的 `super_resolution` 功能：
- 端点：`POST /api/v1/services/aigc/image2image/image-synthesis`
- 异步模式，需要 `X-DashScope-Async: enable`
- 费用：0.14 元/张
- 本地文件会自动上传 OSS

---

## 3. 裁剪图片 — `crop.js`

按坐标和尺寸裁剪图片的指定区域。

### 用法

```bash
node scripts/crop.js --image <路径> --x 10 --y 10 --width 200 --height 200
```

### 参数

| 参数 | 必选 | 说明 |
| ---- | ---- | ---- |
| `--image` | 是 | 图片路径（本地文件或 URL） |
| `--x` | 是 | 裁剪区域左上角 X 坐标 |
| `--y` | 是 | 裁剪区域左上角 Y 坐标 |
| `--width` | 是 | 裁剪区域宽度 |
| `--height` | 是 | 裁剪区域高度 |
| `--format` | 否 | 输出格式（默认 `png`） |
| `--output_dir` | 否 | 输出目录（默认 `output/crop`） |

---

## 4. 旋转图片 — `rotate.js`

按指定角度旋转图片。支持任意角度，非 90° 倍数会产生画布扩展。

### 用法

```bash
node scripts/rotate.js --image <路径> --angle 90
node scripts/rotate.js --image <路径> --angle 45 --background "#ffffff"
```

### 参数

| 参数 | 必选 | 说明 |
| ---- | ---- | ---- |
| `--image` | 是 | 图片路径（本地文件或 URL） |
| `--angle` | 是 | 旋转角度（正数逆时针，任意浮点数） |
| `--background` | 否 | 非 90° 倍数旋转时的填充色（十六进制，如 `#ffffff`，默认透明） |
| `--format` | 否 | 输出格式（默认 `png`） |
| `--output_dir` | 否 | 输出目录（默认 `output/rotate`） |

---

## 5. 缩放/调整尺寸 — `resize.js`

按目标宽高或比例缩放图片。使用数学插值算法实现高质量缩放。

### 用法

```bash
# 按比例缩放
node scripts/resize.js --image <路径> --scale 0.5

# 按目标尺寸（等比缩放取较小值）
node scripts/resize.js --image <路径> --width 800

# 指定宽高（可能变形）
node scripts/resize.js --image <路径> --width 800 --height 600

# 使用 Lanczos3 高质量算法
node scripts/resize.js --image <路径> --scale 2.0 --kernel lanczos3
```

### 参数

| 参数 | 必选 | 说明 |
| ---- | ---- | ---- |
| `--image` | 是 | 图片路径（本地文件或 URL） |
| `--width` | 否* | 目标宽度（像素） |
| `--height` | 否* | 目标高度（像素） |
| `--scale` | 否* | 缩放比例（如 0.5 为缩小一半，2.0 为放大一倍） |
| `--kernel` | 否 | 插值算法：`nearest`、`cubic`（默认）、`lanczos2`、`lanczos3` |
| `--format` | 否 | 输出格式（默认 `png`） |
| `--output_dir` | 否 | 输出目录（默认 `output/resize`） |

*至少需要 `--width`/`--height` 之一或 `--scale`。

### 插值算法说明

| 算法 | 说明 |
| ---- | ---- |
| `nearest` | 最近邻插值，速度最快，锐利但有锯齿，适合像素艺术 |
| `cubic` | 三次卷积插值（默认），平衡质量与速度 |
| `lanczos2` | Lanczos 窗口 2，高质量缩放 |
| `lanczos3` | Lanczos 窗口 3，最高质量，计算开销稍大 |

---

## 6. 格式转换 — `convert.js`

在不同图片格式之间转换。

### 用法

```bash
node scripts/convert.js --image <路径> --format webp --quality 80
```

### 参数

| 参数 | 必选 | 说明 |
| ---- | ---- | ---- |
| `--image` | 是 | 图片路径（本地文件或 URL） |
| `--format` | 是 | 目标格式：`png`、`jpeg`/`jpg`、`webp`、`tiff`、`avif` |
| `--quality` | 否 | 质量 1-100（JPEG 默认 90，WebP 默认 80，AVIF 默认 50） |
| `--output_dir` | 否 | 输出目录（默认 `output/convert`） |

### 输出示例

```json
{
  "file": "/path/to/convert_1234567890.webp",
  "from": "jpeg",
  "to": "webp",
  "originalSize": 245760,
  "newSize": 102400
}
```
