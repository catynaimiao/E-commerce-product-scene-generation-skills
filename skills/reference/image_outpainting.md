# 画面扩展

## 功能

扩展图像画面以适配不同平台尺寸。支持按宽高比、按倍数、按方向像素三种扩展方式。本地文件会先上传到阿里云 OSS，再把 `oss://` 图片引用提交给模型。

## 何时使用

- 已有一张场景图，需要适配到指定平台尺寸（小红书 3:4、淘宝 1:1、抖音 9:16、横版海报 16:9）
- 需要将图片等比例放大画面范围
- 需要在图片某个方向上扩展内容

## 何时不用

- 需要换背景或换场景 → 改用 [background_gen](background_generation.md) 或 [scene_gen](wan27_image_gen_edit.md)
- 源图分辨率低于 512×512 或高于 4096×4096 → 超出模型限制
- 源图是 HEIC、TIFF、GIF 等非常见输入 → 先转成静态 JPG 或 PNG

## 命令

```bash
node outpainting.js --image_url <图片URL> --ratio 3:4 [--output_dir ../output/outpaint]
node outpainting.js --image_url <图片URL> --x_scale 1.5 --y_scale 1.5
node outpainting.js --image_url <图片URL> --platforms xiaohongshu,taobao,douyin
```

### 参数

| 参数 | 必选 | 说明 |
| ---- | ---- | ---- |
| `--image_url` | 是 | 源图像 URL、`oss://` 引用或本地路径 |
| `--ratio` | 否 | 输出宽高比：`1:1`, `3:4`, `4:3`, `9:16`, `16:9` |
| `--x_scale` | 否 | 水平扩展倍数（>1.0） |
| `--y_scale` | 否 | 垂直扩展倍数（>1.0） |
| `--platforms` | 否 | 批量适配平台，逗号分隔：`xiaohongshu,taobao,douyin,banner` |
| `--output_dir` | 否 | 输出目录，默认 `../output/outpaint` |

### 输入建议

- 优先使用清晰的静态 JPG 或 PNG
- 如果输入来自本地路径，脚本会先上传到阿里云 OSS；如果已经有 `oss://` 引用，可直接传入
- 扩图适合在主体已稳定、构图基本确定后执行，不建议把它当成换背景或抠图工具

### 平台映射

| 平台 key | 名称 | 比例 |
| -------- | ---- | ---- |
| `xiaohongshu` | 小红书 | 3:4 |
| `taobao` | 淘宝主图 | 1:1 |
| `douyin` | 抖音/视频号 | 9:16 |
| `banner` | 横版海报 | 16:9 |

### 输出

JSON 行，每行一个生成结果的本地文件路径。使用 `--platforms` 时每个平台一行。
