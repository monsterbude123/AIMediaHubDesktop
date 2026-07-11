# C6: Lightbox + Detail

> **Capability**: 全屏资产预览 + MetadataSidebar（技术元数据 + AIGC 参数）
> **依赖**: C5 (Gallery 入口) + 后端资产详情 API
> **产出**: `src/components/assets/AssetLightbox.tsx` + `MetadataSidebar.tsx`
> **原型**: `prototypes/lightbox.md` + `prototypes/metadata-sidebar.md`

---

## BDD Scenarios

### Scenario 1: 图片全屏预览

```
Given 用户在 Gallery 点击一张图片
When  Lightbox 打开
Then  全屏遮罩覆盖（深色背景 oklch(0.10 0.01 260)）
And   图片居中显示，最大适应视口（max-w-[90vw] max-h-[85vh]）
And   显示以下控件：
     - 顶部工具栏：文件名 + 关闭按钮（X）+ 收藏星标
     - 左侧导航箭头（← 上一张）
     - 右侧导航箭头（→ 下一张）
     - 底部：缩略图胶片条（可选，Phase 1 可省略）
And   右侧 MetadataSidebar 显示技术元数据 + AIGC 参数
```

### Scenario 2: 视频预览

```
Given 用户在 Gallery 点击一个视频
When  Lightbox 打开
Then  视频播放器居中显示（HTML5 <video>）
And   播放控件：播放/暂停、进度条、音量、全屏
And   MetadataSidebar 显示：时长、编码、分辨率、fps
And   键盘 Space 键 → 播放/暂停
```

### Scenario 3: 音频预览

```
Given 用户在 Gallery 点击一个音频文件
When  Lightbox 打开
Then  显示音频图标 + 音频播放条（HTML5 <audio>）
And   MetadataSidebar 显示：时长、编码、采样率、比特率
```

### Scenario 4: 文本预览

```
Given 用户在 Gallery 点击一个文本文件
When  Lightbox 打开
Then  显示只读文本内容（monospace 字体，深色代码区）
And   内容超过视口时滚动
And   MetadataSidebar 显示：编码、行数
```

### Scenario 5: 键盘导航

```
Given Lightbox 打开，当前是第 3/10 个资产
When  用户按下 → 键
Then  切换到第 4 个资产
When  用户按下 ← 键
Then  切换回第 3 个资产
When  用户按下 Esc 键
Then  关闭 Lightbox，回到 Gallery
When  用户按下 F 键
Then  切换收藏状态
```

### Scenario 6: MetadataSidebar 展示 AIGC 参数

```
Given 当前查看的是 ComfyUI 生成的图片
When  MetadataSidebar 渲染
Then  显示两个分区：
     技术元数据：
     - 文件名: gen_001.png
     - 尺寸: 1024 × 1024
     - 大小: 2.3 MB
     - 格式: PNG
     - SHA256: a1b2c3...（截断，可复制）
     
     AIGC 参数：
     - 来源工具: ComfyUI
     - 模型: sd_xl_base_1.0
     - Prompt: "a beautiful sunset over mountains..."
     - Negative Prompt: "blurry, low quality..."
     - Steps: 20 | Sampler: euler | CFG: 7.0
     - Seed: 1234567890
     - Workflow JSON: [可展开/折叠查看]
```

### Scenario 7: 非 AIGC 资产的 MetadataSidebar

```
Given 当前查看的是普通截图（无 AIGC 元数据）
When  MetadataSidebar 渲染
Then  仅显示「技术元数据」分区
And  不显示「AIGC 参数」分区
```

---

## Invariants

### I1: 四状态全覆盖

每个渲染路径必须覆盖：

| 状态 | 触发 | UI |
|------|------|-----|
| 默认 | 数据加载成功 | 正常渲染 |
| 加载中 | API 请求中 | 骨架屏/Spinner |
| 空内容 | 无数据（如无 AIGC meta） | "暂无 AIGC 参数"提示 |
| 错误 | API 失败 | 错误信息 + 重试按钮 |

### I2: 键盘快捷键映射

| 键 | 操作 |
|----|------|
| `←` | 上一个资产 |
| `→` | 下一个资产 |
| `Esc` | 关闭 Lightbox |
| `Space` | 播放/暂停（视频/音频） |
| `F` | 切换收藏 |

### I3: 内容渲染策略

| 类型 | 渲染方式 | 备选 |
|------|---------|------|
| image | `<img>` + CSS object-fit contain | 加载失败 → 错误占位 |
| video | `<video>` controls | 不支持格式 → "不支持的视频格式" |
| audio | `<audio>` controls | 同视频 |
| text | `<pre>` 只读 + monospace | 过大文件(>1MB) → "文件过大，无法预览" |
| 3d_model | 文件格式图标 + "3D 预览将在后续版本支持" | — |

---

## E2E Scenarios

### E2E-1: 完整 Lightbox 操作流程

```
1. Gallery → 点击图片 → Lightbox 打开（含 MetadataSidebar）
2. 按 → 3 次 → 第 4 张图片
3. 按 ← 1 次 → 第 3 张图片
4. 按 F → 收藏切换
5. 按 Esc → 关闭
6. Gallery 显示，第 3 张有星标
```

### E2E-2: 边界情况

```
1. 只有 1 个资产时打开 Lightbox → 左右箭头 disabled
2. 第一个资产按 ← → 无变化（循环或边界停止，Phase 1 边界停止）
3. 最后一个资产按 → → 无变化
4. 切换资产时 MetadataSidebar 内容同步更新
```

### E2E-3: AIGC 元数据展示

```
1. 点击 ComfyUI 生成的图片 → MetadataSidebar 显示完整 AIGC 参数
2. 切换到普通图片 → MetadataSidebar 仅显示技术元数据
3. 切换到视频 → MetadataSidebar 显示视频技术元数据
```

---

## Component Tree

```
AssetLightbox
├── LightboxOverlay（全屏遮罩）
├── LightboxToolbar
│   ├── FileName
│   ├── FavoriteButton
│   └── CloseButton
├── LightboxContent
│   ├── NavArrow（←）
│   ├── MediaRenderer（图片/视频/音频/文本）
│   └── NavArrow（→）
└── MetadataSidebar
    ├── TechnicalMetaSection
    │   ├── FileName, Size, Dimensions, Format
    │   ├── Duration/Codec/FPS（视频/音频）
    │   └── SHA256（可复制）
    └── AigcMetaSection（条件渲染）
        ├── SourceTool + Model
        ├── Prompt / NegativePrompt
        ├── Steps / Sampler / CFG / Seed
        └── WorkflowJSON（可展开）
```

---

## Out of Scope

- 图片缩放/拖拽（Phase 2）
- 全屏模式切换（浏览器全屏 API）
- 缩略图胶片条导航
- 3D 模型交互式预览（Phase 3）
- 音频波形图（Phase 3）
- 文本编辑
- 复制 prompt/seed 到剪贴板（Phase 2）
- 幻灯片自动播放

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| 全屏遮罩 | `bg-oklch(0.10 0.01 260)`，紧凑模式保留 |
| MetadataSidebar 宽度 | w-80 (320px)，紧凑模式（<md）自动折叠为底部抽屉 |
| 顶部工具栏行高 | ≤ 40px，紧凑模式字号 12-14px |
| 导航箭头按钮 | 紧凑尺寸 `size="icon"`，左右贴边定位 |
| 视频/音频控件 | HTML5 native，紧凑模式隐藏部分次要按钮 |
| 快捷键提示 | 紧凑模式下隐藏键位提示浮层 |

**关联 UI 规范文档**:
- Lightbox 详细规范 → [prototypes/lightbox.md](../../../prototypes/lightbox.md)
- MetadataSidebar 详细规范 → [prototypes/metadata-sidebar.md](../../../prototypes/metadata-sidebar.md)

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 7 个 BDD 场景 + 3 个 Invariants + 3 个 E2E 场景 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节 |
