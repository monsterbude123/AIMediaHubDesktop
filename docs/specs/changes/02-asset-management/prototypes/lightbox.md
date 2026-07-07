# Prototype: Lightbox + MetadataSidebar

> **渲染位置**: AssetsModuleView 内部（全屏遮罩，z-100）
> **触发方式**: 双击 / 点击资产卡片
> **功能**: 全屏预览 + 元数据查看 + 导航切换
> **日期**: 2026-07-07 | **版本**: v3

---

## 1. 在 Workbench 内的层级

```
┌──────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                              │
├────────┬─────────────────────────────────────────────────────────────┤
│Activity│ (TabBar 保持，但被遮罩覆盖不可交互)                            │
│ Bar    ├───────────────────────────────────┬─────────────────────────┤
│        │ Sidebar (被遮罩覆盖)              │ ┌─────────────────────┐ │
│        │                                   │ │                     │ │
│        │                                   │ │   Lightbox 全屏遮罩  │ │
│        │                                   │ │   z-100             │ │
│        │                                   │ │                     │ │
│        │                                   │ │ ┌───────┐ ┌───────┐│ │
│        │                                   │ │ │       │ │元数据  ││ │
│        │                                   │ │ │ 预览  │ │侧边栏  ││ │
│        │                                   │ │ │       │ │       ││ │
│        │                                   │ │ └───────┘ └───────┘│ │
│        │                                   │ └─────────────────────┘ │
├────────┴───────────────────────────────────┴─────────────────────────┤
│ (StatusBar 被遮罩覆盖)                                                │
└──────────────────────────────────────────────────────────────────────┘
```

- Lightbox 在 AssetsModuleView 内部以 `fixed inset-0 z-[100]` 渲染
- 遮罩覆盖 ActivityBar、Sidebar、StatusBar
- 只影响当前模块的 WorkbenchArea，不阻塞其他模块 Tab 切换（关闭后回到 Gallery）

---

## 2. 默认状态（图片 + MetadataSidebar）

```
┌──────────────────────────────────────────────────────────────────────────┐
│                                                        [−] [□] [×]       │
│ ┌──────────────────────────────┐ ┌─────────────────────────────────────┐ │
│ │ ← 上一张      gen_04.png         下一张 → │ │ [属性]  [标签]  [历史]                   │ │
│ │               1024×1024 · 2.3MB       │ ├─────────────────────────────────────┤ │
│ │                              │ │                                     │ │
│ │                              │ │ 文件信息                             │ │
│ │        ┌──────────────┐      │ │ 名称: gen_04.png                    │ │
│ │        │              │      │ │ 目录: /Wallpapers/                  │ │
│ │        │              │      │ │ 尺寸: 1024 × 1024                   │ │
│ │        │   [大图预览]   │      │ │ 大小: 2.3 MB                       │ │
│ │        │              │      │ │ 格式: PNG                           │ │
│ │        │              │      │ │ 创建: 2026-07-06 18:32:45           │ │
│ │        │              │      │ │                                     │ │
│ │        └──────────────┘      │ │ AIGC 生成信息                       │ │
│ │                              │ │ 模型: SD XL                         │ │
│ │   [⬇ 下载] [📋 复制Prompt]   │ │ Sampler: DPM++ 2M                  │ │
│ │                              │ │ Seed: 384729104                     │ │
│ │  ── 缩略图导航 ──            │ │ Steps: 30                           │ │
│ │  [□][□][■][□][□][□][□]     │ │ CFG Scale: 7.0                      │ │
│ │  ← 滚轮翻页 →                │ │                                     │ │
│ │                              │ │ Prompt                              │ │
│ │                              │ │ ┌─────────────────────────────────┐ │ │
│ │                              │ │ │ a girl with flowers in her      │ │ │
│ │                              │ │ │ hair, highly detailed, 8k...    │ │ │
│ │                              │ │ │                        [展开 ▸] │ │ │
│ │                              │ │ └─────────────────────────────────┘ │ │
│ │                              │ │                                     │ │
│ │                              │ │ 标签                                │ │
│ │                              │ │ 角色 · 写实 · 人物                  │ │
│ │                              │ │ [+ 添加标签]                        │ │
│ │                              │ │                                     │ │
│ │                              │ │        [复制 Prompt] [导出 PNG]     │ │
│ └──────────────────────────────┘ └─────────────────────────────────────┘ │
│                                                              [✕ 关闭]   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2.1 预览区 (左侧, flex-1)

| 元素 | 说明 |
|------|------|
| 顶部工具栏 | 文件名 + 尺寸 + 文件大小 + 最小化/最大化/关闭按钮 |
| 左右箭头 | 切换上一张/下一张 |
| 媒体渲染区 | 图片: object-contain, 视频: HTML5 video controls |
| 底部操作栏 | 下载 + 复制 Prompt 按钮 |
| 缩略图条 | 底部水平缩略图导航，当前高亮 `ring-2 ring-primary` |
| 计数器 | "3 / 856" — 当前位置 / 总数 |

### 2.2 MetadataSidebar (右侧, 320px)

| Tab | 内容 |
|-----|------|
| **属性** | 文件信息 + AIGC 生成信息 + Prompt |
| **标签** | 已关联标签 chips + 添加标签入口 |
| **历史** | 版本历史/操作记录（Phase 2） |

---

## 3. 视频类型

```
┌──────────────────────────────────────────┐
│ ← 上一张     scene_01.mp4      下一张 →  │
│              1920×1080 · 45MB            │
│                                          │
│           ┌──────────────┐               │
│           │              │               │
│           │  [视频播放器]  │               │
│           │  ▶ ─────○─── │               │
│           │  00:12/02:34 │               │
│           │              │               │
│           └──────────────┘               │
│                                          │
│   [⬇ 下载]                              │
└──────────────────────────────────────────┘
```

- 视频: `<video>` 原生播放器，controls 开启
- MetadataSidebar 同步显示视频元数据（编码、帧率、时长）

---

## 4. 无 AIGC 元数据的资产

MetadataSidebar 的 "AIGC 生成信息" 区域显示：

```
AIGC 生成信息
─────────────────
📋 此文件不含 AIGC 元数据

可能原因:
· 非 AI 生成的普通媒体文件
· AIGC 元数据已被移除
· 文件格式不支持嵌入元数据
```

---

## 5. 键盘快捷键

| 按键 | 行为 |
|------|------|
| `←` | 上一张 |
| `→` | 下一张 |
| `Esc` | 关闭 Lightbox |
| `Space` | 视频: 播放/暂停 |
| `F` | 切换收藏 |

---

## 6. 样式规范（主题令牌）

| 元素 | 令牌 |
|------|------|
| 全屏遮罩 | `fixed inset-0 z-[100] bg-background/95 backdrop-blur-sm` |
| 预览区 | `flex-1 flex items-center justify-center` |
| 预览区图片 | `max-w-full max-h-full object-contain` |
| 箭头按钮 | `absolute top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-card/80 hover:bg-card text-foreground` |
| 关闭按钮 | `absolute top-4 right-4 w-8 h-8 rounded-full bg-card/80 hover:bg-card` |
| 顶部工具栏 | `absolute top-0 left-0 right-0 h-12 px-4 flex items-center gap-4 bg-gradient-to-b from-background/60 to-transparent` |
| 底部操作栏 | `absolute bottom-16 left-0 right-0 flex justify-center gap-4` |
| 缩略图条 | `absolute bottom-0 left-0 right-0 h-16 flex items-center justify-center gap-2 bg-background/60` |
| 缩略图项 | `w-10 h-10 rounded border-2 border-border hover:border-primary cursor-pointer` |
| 缩略图当前 | `border-primary ring-2 ring-primary/30` |
| MetadataSidebar | `w-80 bg-card border-l border-border overflow-y-auto` |
| Metadata 标题 | `text-sm font-medium text-foreground mb-1` |
| Metadata 值 | `text-sm text-muted-foreground` |
| Metadata 分组 | `p-4 border-b border-border` |
| Metadata Tab | `flex border-b border-border` (同 SidebarTabBar 风格) |
| Metadata Tab 项 | `px-3 py-2 text-sm border-b-2 border-transparent data-[active]:border-primary` |

---

## 7. 动画

| 动画 | 描述 |
|------|------|
| 打开 | `animate-in fade-in zoom-in-95 duration-200` |
| 关闭 | `animate-out fade-out zoom-out-95 duration-150` |
| 切换图片 | `slide-x 250ms ease-out`（当前图滑出，新图滑入） |
| MetadataSidebar 滑入 | `slide-in-from-right duration-200` |

---

## 8. z-index 层级（模块内）

| 层级 | 元素 |
|------|------|
| 0 | Gallery 卡片 |
| 10 | 卡片 hover overlay |
| 40 | BatchToolbar |
| 100 | Lightbox 遮罩 |
| 110 | Lightbox 内 MetadataSidebar |

---

## 9. Out of Scope

- 图片编辑（裁剪/旋转/滤镜）→ Phase 3
- 版本历史 → Phase 2
- 图片对比模式 → Phase 3
- Lightbox 内 MetadataSidebar 移至 RightPanel → Phase 2（需评估交互是否合理）
