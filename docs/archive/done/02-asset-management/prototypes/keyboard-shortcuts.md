# Prototype: KeyboardShortcuts — 键盘快捷键全集（v4 重构）

> **覆盖范围**: 资产管理模块所有键盘交互（Gallery / Lightbox / 选择模式 / Sidebar / 全局）
> **对应标准**: [standards/module-integration.md §5 可访问性](../../../standards/module-integration.md)
> **日期**: 2026-07-10 | **版本**: v4（DELTA ONLY + 路径修正）
> **前置阅读**: [UI-INTERACTION-TREE.md §A8](./UI-INTERACTION-TREE.md)

---

## 1. 全局快捷键（任意位置可用）

| 按键 | 行为 | 关联 | 实现 |
|------|------|------|------|
| `Cmd/Ctrl + F` | 聚焦 ModuleToolbar 搜索框 | C8 S1 | 阻止浏览器默认，focus `#search-input` |
| `Cmd/Ctrl + R` | 刷新当前模块（重新拉取数据） | — | 调用 `assetStore.refresh()` |
| `Cmd/Ctrl + ,` | 打开应用设置 | — | 跳转到设置模块 |
| `?` (Shift+/) | 显示快捷键帮助弹窗 | §7 | 打开 `KeyboardHelpDialog` |
| `Cmd/Ctrl + 1` | 切换到资产管理模块 | A1 | ActivityBar 切换 |
| `Cmd/Ctrl + 2` | 切换到 AI 服务模块 | — | ActivityBar 切换 |
| `Cmd/Ctrl + 3` | 切换到任务队列模块 | — | ActivityBar 切换 |

**修饰键处理**：
- macOS：`Cmd` (Meta) 为主，`Ctrl` 为辅
- Windows/Linux：`Ctrl` 为主
- 通过 `e.metaKey || e.ctrlKey` 统一判断

---

## 2. Gallery 快捷键（焦点在 Gallery 区域时）

| 按键 | 行为 | 关联 | 备注 |
|------|------|------|------|
| `↑ / ↓ / ← / →` | 上下左右移动 focus 卡片 | A8 | 网格视图跨行 |
| `Home` | 跳到第一张 | — | — |
| `End` | 跳到最后一张（当前页） | — | — |
| `Page Up` | 上一页 | — | 滚动加载分页 |
| `Page Down` | 下一页 | — | — |
| `Enter` | 打开 Lightbox（focus 在预览区） | C6 | — |
| `Space` | 进入批量选择模式 + 切换当前 focus 卡片选中 | A14 | — |
| `Cmd/Ctrl + A` | 全选当前可见 | A14 | 再按一次全选全部匹配 |
| `Cmd/Ctrl + D` | 取消全选 | A14 | — |
| `Shift + ← / →` | 范围选中（从上一个 focus 到当前） | A14 | — |
| `F` | 切换当前 focus 卡片收藏 | C9 | — |
| `Delete` | 删除当前 focus 卡片（带确认） | C10 | — |
| `Esc` | 退出批量选择模式 | A14 | selectedIds 清空 |
| `Tab` | focus 循环（按 DOM 顺序） | A8 | 工具栏 → 卡片 → BatchToolbar |
| `/` | 聚焦搜索框（同 Cmd/Ctrl+F） | C8 | 快捷替代 |

---

## 3. 列表视图快捷键（焦点在 AssetList 区域时）

| 按键 | 行为 | 备注 |
|------|------|------|
| `↑ / ↓` | 上下移动 focus 行 | 单列 |
| `← / →` | 折叠/展开行（Phase 2） | 占位 |
| `Home / End` | 跳到首/末行 | — |
| `Enter` | 打开 Lightbox | — |
| `Space` | 切换当前行选中 | — |
| `Cmd/Ctrl + Click` | 单行选中（不进入模式） | 高级 |
| `Shift + Click` | 范围选中 | 高级 |

---

## 4. Lightbox 快捷键（Lightbox 打开时）

| 按键 | 行为 | 关联 | 备注 |
|------|------|------|------|
| `Esc` | 关闭 Lightbox | A5.1 | — |
| `←` | 上一张 | A5.5 | 循环到末张 |
| `→` | 下一张 | A5.5 | 循环回首张 |
| `Home` | 跳到第 1 张 | A5.5 | — |
| `End` | 跳到最后 1 张 | A5.5 | — |
| `Space` | 播放/暂停（视频/音频） | A5.5 | — |
| `F` | 切换收藏 | C9 | — |
| `D` | 下载当前 | A5.5 | — |
| `Del` | 删除当前（带确认弹窗） | A5.5 + C10 | — |
| `Tab` | focus 循环：预览区 → MetadataSidebar Tab → 操作按钮 → 缩略图 | A5.5 | — |
| `Shift + Tab` | 反向 focus 循环 | — | — |
| `+ / =` | 放大（图片） | Phase 2 | 占位 |
| `- / _` | 缩小（图片） | Phase 2 | 占位 |
| `0` | 重置缩放 | Phase 2 | 占位 |
| `M` | 切换 MetadataSidebar 显示 | A5.2 | 隐藏/显示 |

---

## 5. Sidebar 资源 Tab 快捷键（焦点在资源 Tab 时）

| 按键 | 行为 | 备注 |
|------|------|------|
| `↑ / ↓` | 上下移动 focus 挂载点 | — |
| `Enter` | 打开挂载点编辑对话框 | — |
| `1 / 2 / 3` | 切换挂载点 1/2/3 选中状态 | A8 |
| `Delete` | 删除挂载点（默认挂载点禁用） | — |
| `R` | 重新扫描当前 focus 挂载点 | — |
| `E` | 启用/禁用当前 focus 挂载点 | — |
| `Esc` | 失焦回到 Gallery | — |

---

## 6. 选择模式快捷键（批量选择模式时）

| 按键 | 行为 | 备注 |
|------|------|------|
| `Space` | 切换当前 focus 卡片选中 | — |
| `Shift + Space` | 范围选中 | — |
| `Cmd/Ctrl + A` | 全选当前可见 | — |
| `Cmd/Ctrl + Shift + A` | 全选全部匹配 | — |
| `Cmd/Ctrl + D` | 取消全选 | — |
| `Delete` | 批量删除（带确认） | — |
| `F` | 批量收藏 | — |
| `Shift + F` | 批量取消收藏 | — |
| `Esc` | 退出选择模式 | — |
| `Enter` | 打开 Lightbox（保持选择） | — |

---

## 7. 对话框快捷键

| 按键 | 行为 | 适用范围 |
|------|------|---------|
| `Esc` | 关闭对话框（取消） | 所有 Dialog |
| `Enter` | 提交表单 | 表单 Dialog |
| `Tab` | focus 循环 | 所有 Dialog |
| `Shift + Tab` | 反向 focus | 所有 Dialog |

---

## 8. 快捷键冲突处理

| 冲突 | 处理 |
|------|------|
| 浏览器默认（Cmd+R / Cmd+F） | 阻止默认 + 重新绑定 |
| IME 输入 | 检测 `e.isComposing`，输入中不触发 |
| 表单输入框 | 仅在非输入元素时触发 |
| 模态打开时 | 仅模态内快捷键生效 |
| Lightbox 打开时 | 全局快捷键失效，仅 Lightbox 内生效 |

---

## 9. 焦点环规范

```css
*:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
  border-radius: 4px;
}
```

- 所有可交互元素必须有 `focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`
- 焦点环在 `bg-card` / `bg-background` 上必须可见
- 禁止 `outline: none`（除非有自定义焦点环）

---

## 10. 快捷键帮助弹窗

按 `?` 打开：

```
┌─────────────────────────────────────────────┐
│  键盘快捷键                          [✕]    │
├─────────────────────────────────────────────┤
│                                             │
│  全局                                        │
│  ─────────                                  │
│  ⌘+F          聚焦搜索框                     │
│  ⌘+R          刷新当前模块                   │
│  ⌘+,          打开设置                      │
│  ?            显示本帮助                     │
│                                             │
│  Gallery                                     │
│  ─────────                                  │
│  ↑ ↓ ← →     移动焦点                       │
│  Enter        打开 Lightbox                  │
│  Space        进入选择 + 选中当前             │
│  ⌘+A          全选当前可见                   │
│  F            收藏/取消收藏当前               │
│  Del          删除当前（带确认）              │
│  Esc          退出选择模式                   │
│                                             │
│  Lightbox                                    │
│  ─────────                                  │
│  ← →          上一张/下一张                  │
│  Home/End     跳到首/末                     │
│  Space        播放/暂停（视频）              │
│  F            切换收藏                      │
│  D            下载当前                      │
│  Del          删除当前                      │
│  M            显示/隐藏元数据                │
│  Esc          关闭                          │
│                                             │
│  批量选择                                    │
│  ─────────                                  │
│  ⌘+A          全选当前                      │
│  ⌘+Shift+A    全选全部匹配                  │
│  ⌘+D          取消全选                      │
│  F            批量收藏                      │
│  Del          批量删除                      │
│  Esc          退出选择                      │
│                                             │
│  提示: macOS 用 ⌘ 键，Windows/Linux 用 Ctrl   │
│                                             │
│                    [关闭]                    │
└─────────────────────────────────────────────┘
```

**macOS vs Windows 切换**：
- 自动检测 `navigator.platform`
- macOS 显示 `⌘`，Windows/Linux 显示 `Ctrl`
- 用户可在设置中强制覆盖

---

## 11. 快捷键发现性

| 位置 | 提示方式 |
|------|---------|
| 工具栏按钮 | hover tooltip 显示快捷键 |
| 工具栏 [☐] 按钮 | "进入批量选择 (Space)" |
| Lightbox 关闭按钮 | "关闭 (Esc)" |
| 卡片 hover | 不显示（避免干扰） |
| 首次启动 | 弹窗介绍 5 个核心快捷键 |

---

## 12. 快捷键禁用条件

| 条件 | 禁用范围 |
|------|---------|
| 表单输入框 focus | 所有非模态快捷键 |
| IME 组合输入 | 所有快捷键 |
| Lightbox 打开 | 全局快捷键（除 Esc） |
| 模态打开 | 仅模态内快捷键 |
| 视频播放中 | 视频 Space 优先于通用 Space |
| 拖拽进行中 | 拖拽相关快捷键 |

---

## 13. 实现约束

```typescript
// 1. 集中管理
const KEYBOARD_MAP: Record<string, KeyboardAction> = {
  'Mod+F': { id: 'focus-search', scope: 'global' },
  'ArrowUp': { id: 'focus-prev', scope: 'gallery' },
  // ...
};

// 2. 作用域过滤
function isInScope(action: KeyboardAction, context: AppContext): boolean {
  return action.scope === context.currentScope;
}

// 3. 防止重复触发
const debounceMap = new Map<string, number>();
// 至少 100ms 间隔

// 4. IME 兼容
if (e.isComposing || e.keyCode === 229) return;
```

---

## 14. 状态变化 / 移交清单 / 关联 Spec
→ 通用 11 状态表见 [_shared/state-table-template.md §2](./_shared/state-table-template.md)
→ 通用 8 项待定见 [_shared/handoff-checklist.md §1-2](./_shared/handoff-checklist.md)
→ z-index 层级见 [_shared/z-index-layers.md §1](./_shared/z-index-layers.md)
→ 通用 Spec 链接（C5/C6/C9/C10）见 [_shared/related-specs.md §2](./_shared/related-specs.md)
→ Workbench 完整框图见 [_shared/workbench-frame.md §2](./_shared/workbench-frame.md)
→ 本文件特有待定：macOS vs Windows 显示 / 快捷键分组 / 首次启动介绍 / 自定义快捷键（Phase 2）

## 15. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-10 | **v4 新增**：7 大类快捷键（全局/Gallery/列表/Lightbox/Sidebar/选择/对话框）+ 冲突处理 + 焦点环规范 + 帮助弹窗 + 发现性 + 禁用条件 + 实现约束 |
| 2026-07-10 | v4 重构（DELTA ONLY + 路径修正到 `standards/module-integration.md`）— 引用 5 个 `_shared/` 公共文件，原 §14 关联 Spec + §15 移交清单合并为 1 行引用 |
