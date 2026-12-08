# PDF 脱敏

MaskRail PDF 脱敏工具用于在对外分享合同片段、故障报告或账单 PDF 前，于浏览器本地逐页手动遮挡敏感区域，并重新生成不包含原始文本层与元数据的安全 PDF 文件。

所有 PDF 解析、页面渲染、像素覆写与重建导出都在当前浏览器标签页内存中完成，不上传任何文档字节。

## 支持的能力

- **本地导入**：支持选择文件、拖拽本地 `.pdf`，以及一键载入在内存中生成的 2 页排障报告示例 PDF。
- **格式与内存上限**：支持未加密 `.pdf`（校验 `%PDF-` 文件头）；单文件上限 `30 MiB` 且最多 `40 页`，单页栅格渲染自动限制在 `1600 万像素` 以内，防止超大工程图纸导致浏览器标签页内存溢出。
- **按页隔离的手动黑框打码**：支持翻页浏览并在每页敏感内容上拖拽画纯黑实心框；区域采用页级归一化坐标存储，第 1 页的打码框不会污染其他页面，且在预览缩放与导出高清倍率间保持一致。
- **撤销与重做**：支持工具栏按钮与 `Ctrl/Cmd+Z`、`Ctrl/Cmd+Shift+Z` 快捷键，也支持在右侧移除当前页中的单条打码区域。
- **空白 PDF 逐页栅格重建**：导出时**不会**在原 PDF 对象树上叠加黑色矩形，而是将每一页重新渲染为高清图像、在像素层不可逆覆写黑框后，写入全新的空白 PDF 文档。

## 为什么采用「逐页栅格重建」

仅在原 PDF 页面上画黑色矩形存在严重泄露风险：黑框下方的原始文本流仍然可被复制或搜索，且 PDF 的增量历史、隐藏图层、注释、表单字段、脚本、内嵌附件以及 `Author` / `Title` / XMP 元数据均会残留。

MaskRail 的导出流程严格执行：

1. 使用本地打包的 `pdfjs-dist` 与本地静态 Worker（零 CDN 外联）逐页将文档渲染到 `<canvas>`；
2. 将当前页的所有打码区域按保守向外取整（`floor` / `ceil`）覆写到像素缓冲；
3. 通过 `pdf-lib` 调用 `PDFDocument.create()` 新建空白文档，按原页物理尺寸逐页嵌入已打码的栅格页图，并显式清空 `Title`、`Author`、`Subject`、`Keywords`、`Creator`、`Producer` 等文档元数据。

导出后的 PDF 满足：

- **无原始文本层**：不包含字体字典与文本流，文字无法选中或复制；
- **无隐藏对象残留**：不包含原注释、表单、隐藏图层、书签、JavaScript 或附件；
- **无源文档元数据**：不继承原文件标题、作者、创建工具或系统时间。

## 安全边界与人工复查要求

- **仅提供手动视觉脱敏**：开源 PDF 脱敏**不执行**自动 OCR、正则文本搜索或语义脱敏，不会自动帮你发现未遮挡的敏感文字。对外分享前，**必须逐页人工复查整份文档**。
- **导出结果不可检索**：由于原文本层已被彻底移除，导出的安全 PDF 为纯图像页，体积可能大于原纯文本 PDF，且无法用 `Ctrl+F` 搜索文字。
- **开源 MVP 范围限制**：以下能力**不包含**在当前开源 MVP 中：
  - 密码加密 PDF 的在线解锁与处理（请先在本地解除密码后再导入）
  - 超过 30 MiB 或超过 40 页的超大型文档
  - 自动 OCR 识别、多文件批量队列与审计链路

## 公共 npm 核心包

归一化页坐标、文件/页数安全校验、页级区域隔离与空白 PDF 逐页栅格重建逻辑封装在 `@maskrail/pdf-redactor-core`（`AGPL-3.0-only`）中：

```bash
pnpm add @maskrail/pdf-redactor-core
```

基础用法示例：

```ts
import {
  exportRedactedPdfDocument,
  type PdfDocumentLike,
  type PdfRedactionArea,
} from '@maskrail/pdf-redactor-core'

const areas: PdfRedactionArea[] = [
  { id: 'p1-secret', pageIndex: 0, x: 0.28, y: 0.34, width: 0.48, height: 0.04, mode: 'black' },
]

const cleanPdfBytes = await exportRedactedPdfDocument(pdfDoc as PdfDocumentLike, areas, {
  exportScale: 2.0,
  pageFormat: 'image/png',
})
```

核心包本身不捆绑 `pdfjs-dist`，应用层可通过本地静态 Worker 懒加载 `pdfjs-dist` 并传入 `PdfDocumentLike` 适配器。

## 相关文档

- [功能能力](../product/capabilities.md)
- [图片打码](./image-redactor.md)
- [隐私模型](../product/privacy-model.md)
- [本地处理机制](../product/how-local-processing-works.md)
- [项目结构](../development/project-structure.md)
