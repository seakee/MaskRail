# 图片打码

MaskRail 图片打码工具用于在分享截图、终端画面或排障照片前，于浏览器本地手动遮挡敏感区域。

全部解码、像素覆盖与重编码导出都在当前浏览器标签页内存中完成，不上传任何图片字节。

## 支持的能力

- **本地导入**：支持选择文件、拖拽图片、`Ctrl+V` / `Cmd+V` 粘贴剪贴板截图，以及一键载入本地 Canvas 合成的排障示例图。
- **支持格式与安全上限**：`PNG`、`JPEG`、`WebP`；单图上限 `25 MiB` 且总像素不超过 `4000 万像素`（防止超大图像导致标签页内存溢出）。
- **手动画框**：支持任意方向拖拽画框（鼠标、触控笔、触摸屏），自动适配页面缩放与高 DPI 屏幕。
- **三种不可逆像素打码模式**：
  - **黑框（默认推荐）**：使用不透明实心色块直接覆写目标区域像素，无法从导出像素还原原始文本。
  - **马赛克**：在选区内部按网格计算像素块均值并覆盖（包含边缘残块），不采样选区外像素。
  - **模糊**：使用严格钳制在选区内部的 3 轮盒式模糊算法，避免传统浏览器滤镜产生的边缘羽化或跨区混色。
- **撤销与重做**：支持工具栏按钮与 `Ctrl/Cmd+Z`、`Ctrl/Cmd+Shift+Z` 快捷键，也支持在右侧列表移除单条打码区域。
- **干净导出与元数据剥离**：支持导出 `PNG`、`WebP`、`JPEG` 或直接复制 PNG 到剪贴板。导出过程基于干净 `<canvas>` 重新编码像素流，自动剥离原始文件的 EXIF、GPS 定位、设备信息与可能未打码的内嵌 EXIF 缩略图。

## 安全模型与人工复查要求

- **无 OCR、无自动识别**：MaskRail 开源图片打码**不会**自动识别图中的文字、密钥、头像或账号，也不会调用任何远程模型。导出与分享前，必须由人工完整复查整张图像。
- **高风险敏感信息优先使用黑框**：对于 API 密钥、私钥、口令、Cookie、邮箱、证件号等高风险凭证，请始终优先选择**纯黑实心框（Black）**。低核半径的模糊或小块马赛克在特定字体与背景条件下存在被逆向推测的风险。
- **顺序叠加保证**：后添加的模糊或马赛克区域始终基于当前已打码画布的像素进行采样，不会回退读取原始图像覆盖先前已完成的黑框。

## 当前限制与边界

以下能力**不包含**在当前开源 MVP 中：

- OCR 文本识别与敏感区域自动框选
- 多图批量队列处理
- 云端上传、远程存储或团队审阅工作流

## 公共 npm 核心包

浏览器端图片打码的几何映射、像素脱敏、历史栈与导出逻辑独立封装在零依赖开源包 `@maskrail/image-redactor-core`（`AGPL-3.0-only`）中：

```bash
pnpm add @maskrail/image-redactor-core
```

基础用法示例：

```ts
import {
  exportCanvasToBlob,
  renderRedactedCanvas,
  type RedactionRegion,
} from '@maskrail/image-redactor-core'

const regions: RedactionRegion[] = [
  { id: 'r1', x: 24, y: 40, width: 220, height: 32, mode: 'black' },
  { id: 'r2', x: 24, y: 92, width: 180, height: 28, mode: 'mosaic', strength: 14 },
]

renderRedactedCanvas(canvas, loadedImage, regions)
const blob = await exportCanvasToBlob(canvas, { format: 'image/png' })
```

## 相关文档

- [功能能力](../product/capabilities.md)
- [隐私模型](../product/privacy-model.md)
- [本地处理机制](../product/how-local-processing-works.md)
- [项目结构](../development/project-structure.md)
