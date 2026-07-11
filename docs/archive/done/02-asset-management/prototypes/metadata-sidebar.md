# Prototype: MetadataSidebar 元数据侧边栏（v4 重构）

> **对应 Spec**: C6-Lightbox | **嵌入位置**: Lightbox 内部（右侧 w-80）
> **技术栈**: React 19 + Tailwind 4 + shadcn/ui
> **日期**: 2026-07-10 | **版本**: v4（DELTA ONLY 重构 + 路径修正）
> **前置阅读**: [UI-INTERACTION-TREE.md §A6](./UI-INTERACTION-TREE.md)

---

## 1. 3 个 Tab（本文件独有）

| Tab | 内容 | Phase |
|-----|------|:-----:|
| **属性** | 技术元数据 + AIGC 元数据 + Prompt + Workflow | 1 |
| **标签** | chips + 添加入口 | 1 |
| **历史** | Phase 2 占位 | 2 |

```
┌─────────────────────────────────┐
│ [属性] [标签] [历史]              │  ← Tab Bar (h-9, sticky)
├─────────────────────────────────┤
│   Tab 内容                       │
│   ↓ 滚动 ↓                       │
└─────────────────────────────────┘
```

→ Lightbox 完整框图见 [lightbox.md §3](./lightbox.md)

## 2. 属性 Tab — AIGC 图片（本文件独有）

```
┌─────────────────────────────────┐
│ 技术元数据                       │
│ ─────────────────────────────   │
│ 文件名        gen_001.png  📋    │
│ 目录        /Wallpapers/        │
│ 尺寸        1024 × 1024         │
│ 大小        2.3 MB              │
│ 格式        PNG                 │
│ 修改日期    2026-07-05          │
│ SHA256      a1b2c3d4e5f6... 📋  │
│                                 │
│ ─────────────────────────────   │
│ AIGC 生成信息 ⭐                │
│ ─────────────────────────────   │
│ 来源工具    ComfyUI             │
│ 模型        sd_xl_base_1.0      │
│                                 │
│ Prompt  ┌─────────────────────┐ │
│         │ a beautiful sunset  │ │
│         │ over mountains...   │ │  ← max-h-24, overflow-y-auto
│         │            [📋 复制] │ │
│         └─────────────────────┘ │
│                                 │
│ Negative Prompt                  │
│ ┌─────────────────────────────┐ │
│ │ blurry, low quality...     │ │
│ └─────────────────────────────┘ │
│                                 │
│ ┌──────┬──────────────────┐    │
│ │Steps │ 20               │    │
│ │Sampler│ Euler           │    │
│ │CFG  │ 7.0              │    │
│ │Seed │ 1234567890       │    │
│ └──────┴──────────────────┘    │
│                                 │
│ ▸ Workflow JSON（折叠）         │
│                                 │
│ ─────────────────────────────   │
│ 标签                            │
│ 角色 · 写实 · 人物              │
│ [+ 添加标签]                    │
│                                 │
│        [复制 Prompt] [导出 PNG] │
└─────────────────────────────────┘
```

## 3. 4 种媒体类型差异（本文件独有）

### 3.1 视频字段（增量于图片）

| 字段 | 渲染 |
|------|------|
| 时长 | `MM:SS` 格式化 |
| 编码 | codec 名称（h264） |
| 分辨率 | `1920 × 1080` |
| FPS | 整数 |

### 3.2 音频字段

| 字段 | 渲染 |
|------|------|
| 时长 | `MM:SS` |
| 编码 | mp3 等 |
| 采样率 | `44100 Hz` |
| 比特率 | `320 kbps` |

### 3.3 3D 模型字段

| 字段 | 渲染 |
|------|------|
| 格式版本 | GLB 2.0 |
| 多边形 | 12,000（Phase 2） |

### 3.4 文本字段

| 字段 | 渲染 |
|------|------|
| 编码 | UTF-8 |
| 行数 | 42 |
| 文本预览 | 直接展示（4 行预览） |

## 4. 无 AIGC 资产（本文件独有）

```
│ AIGC 生成信息                   │
│ ─────────────────────────────   │
│                                 │
│ 📋 此文件不含 AIGC 元数据        │
│                                 │
│ 可能原因:                        │
│ · 非 AI 生成的普通媒体文件        │
│ · AIGC 元数据已被移除            │
│ · 文件格式不支持嵌入元数据        │
```

## 5. 标签 Tab（本文件独有）

```
│ 标签                            │
│ ─────────────────────────────   │
│ 已添加的标签 (3)                │
│ [角色 ×] [写实 ×] [人物 ×]       │
│ 添加新标签                      │
│ ┌─────────────────────────────┐ │
│ │ 输入标签名...                 │ │
│ └─────────────────────────────┘ │
│ [+ 添加]                        │
```

## 6. 历史 Tab（Phase 2 占位 — 本文件独有）

```
│ 📋 历史记录将在 Phase 2          │
│   接入版本管理后显示              │
│   计划展示:                      │
│   · 创建时间 / 修改记录 / 标签变更 / 任务关联
```

## 7. 加载骨架屏（本文件独有）

```
│ ░░░░░░░░░░                       │
│ ─────────────────────────────   │
│ ░░░░░░░░                         │
│ ░░░░░░░░░░░░░░░░░░░░             │
│ ░░░░░░░░    ░░░░░░░░░░░░         │
```

## 8. 字段渲染规则（本文件独有）

| 字段 | 类型 | 渲染规则 | 复制 |
|------|------|----------|------|
| 文件名 | 通用 | `truncate` 单行 | ✅ |
| 目录 | 通用 | `truncate` 单行 | ✅ |
| 尺寸 | image/video | `{width} × {height}` | — |
| 时长 | video/audio | `MM:SS` 格式化 | — |
| 编码 | video/audio | codec 名称 | — |
| 采样率 | audio | `{value} Hz` | — |
| 比特率 | audio | `{value} kbps` | — |
| 大小 | 通用 | 人性化（KB/MB/GB） | — |
| SHA256 | 通用 | 前 12 位截断 + 复制按钮 | ✅ |
| Prompt | AIGC | 多行框，max-h-24 滚动 | ✅ |
| Negative Prompt | AIGC | 多行框，max-h-24 滚动 | ✅ |
| Workflow JSON | AIGC | 折叠，monospace，max-h-48 滚动 | ✅ |
| 标签 | 通用 | chips | × 关闭 |

## 9. 交互说明（本文件独有）

| 元素 | 行为 | 触发 | 反馈 | 关联 Spec |
|------|------|------|------|----------|
| Tab 项 | 切换 | 点击 | 下划线高亮 + 内容切换 | — |
| 复制按钮 | 复制到剪贴板 | 点击 | Toast「已复制」+ 图标变 ✓ | — |
| 可折叠标题 | 展开/折叠 | 点击 | 旋转 ▸/▾ + 内容动画 | — |
| 标签 chip | 移除 | 点击 × | 标签消失 + Toast | 06-tag-system |
| [添加标签] | 显示输入框 | 点击 | 输入框出现 | 06-tag-system |
| [复制 Prompt] | 复制 Prompt+Negative | 点击 | Toast | — |
| [导出 PNG] | 触发下载 | 点击 | 浏览器下载 | — |

## 10. 样式说明（本文件独有）

```
MetadataSidebar (w-80, flex-col, h-full, bg-card)
├── TabBar (h-9, flex-shrink-0, border-b, flex, sticky top-0)
│   └── Tab × 3
├── ScrollArea (flex-1, overflow-y-auto) → Tab 内容 (p-4)
└── FooterActionArea (h-12, border-t, flex, gap-2, p-2, flex-shrink-0)
    └── [复制 Prompt] [导出 PNG]
```

| 元素 | Tailwind |
|------|----------|
| 侧边栏容器 | `w-80 bg-card border-l border-border overflow-y-auto` |
| 分区标题 | `text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3` |
| 标签 | `text-xs text-muted-foreground` |
| 值 | `text-sm text-foreground` |
| Prompt 框 | `bg-muted rounded p-2 text-sm leading-relaxed max-h-24 overflow-y-auto` |
| 参数网格 | `grid grid-cols-2 gap-2 text-sm` |
| Workflow 区 | `bg-muted rounded p-2 text-xs font-mono max-h-48 overflow-y-auto` |
| 标签 chip | `inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-muted rounded-full` |

## 11. 状态变化
→ 通用 11 状态表见 [_shared/state-table-template.md](./_shared/state-table-template.md)
→ 本文件特有：属性（有 AIGC / 无 AIGC / 视频 / 音频 / 3D / 文本）/ 标签 / 历史（占位）/ 加载中 / 错误

## 12. 移交清单
→ 通用 8 项见 [_shared/handoff-checklist.md](./_shared/handoff-checklist.md)
→ 本文件特有：复制按钮 hover 反馈 / Prompt 框最大高度 / Workflow JSON 语法高亮 / 字段对齐方式

## 13. 关联 Spec
→ 通用链接见 [_shared/related-specs.md](./_shared/related-specs.md)
→ 本文件特定链接：
- C6 Lightbox + Detail
- 06-tag-system（标签数据源）

## 14. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-07 | 初始版本 v3 |
| 2026-07-10 | v4 修订：标签模块整合 / Prompt 框新增复制按钮 / Workflow JSON 默认折叠 / 字段渲染规则表完整化 |
| 2026-07-10 | v4 重构（DELTA ONLY + 路径修正到 `standards/module-integration.md`）— 引用 5 个 `_shared/` 公共文件 |
