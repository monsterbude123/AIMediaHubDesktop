---
layer: fact
---

# Trae Designer 交付清单 — 原型 ↔ HTML Design 联动

> **生成日期**: 2026-07-24
> **维护方**: 主上下文（机械对比 `aigc-desktop-ui.design/pages/*.html` 与 `docs/specs/changes/*/prototypes/*.md` 命名/title）
> **本目录性质**: 横切索引，所有原型由 `change/{id}/prototypes/` 归属，本文件**只做 HTML ↔ change 双向映射 + 缺失标记**，不复制原型内容
> **消费者**: Trae Designer（设计师）按本文档补齐缺失原型 / 调整已有 HTML 页面归属

---

## 1. 总览

| 指标 | 数量 |
|------|------|
| Trae Designer 已交付的 HTML Design 页面 | **26** |
| 已建立 change 原型（含 design-prompt.md + ui-ux-logic.md 双文件） | **7 个 change**（00-01 / 00-02 / 00-03 / 01-03 / 03-02 / 03-05 / 03-06） |
| 原型总数（design-prompt + ui-ux-logic） | **14 份** |
| 已添加「引用的 HTML 文件」章节的原型文件 | **14 份**（7 change × 2 文件，按 §5.3 契约） |
| HTML 中作为**主页面**被原型引用的 | **7**（见 §2） |
| HTML 中作为**辅助组件页**被原型引用的 | **14**（见 §2.1，1 个跨 change `recommend-panel`） |
| **HTML 有但原型未引用的页面（Designer 缺失）** | **5**（= 26 主辅 - 7 主 - 14 辅；其中 5 P0 在 §3.1） |
| change Stub 阶段已声明 `visual_ref` 的 | **5**（00-04 settings / 00-05 tasks / 01-01 ai-services / 01-02 tags / 03-01 plugins，详见 §3.1 P0） |
| **change 阶段无 HTML 视觉源（反向缺失）** | **3**（01-04 / 02-01 / 03-04，详见 §3.3 P2，不计入 6 缺失） |

---

## 2. 已有完整联动的 HTML 页面（7 类，14 份原型）

> ✅ 主上下文已完成 `design-prompt.md` + `ui-ux-logic.md` 头部「视觉源」引用 + 「## 引用的 HTML 文件」章节（H1 之后第一个章节位置，按 §5.3 契约） + 清理旧路径

| HTML 页面 | `<title>` | change 目录 | design-prompt.md | ui-ux-logic.md |
|-----------|-----------|-------------|------------------|----------------|
| [welcome.html](../../aigc-desktop-ui.design/pages/welcome.html) | 欢迎 — AIGC Media Hub | [00-01-foundation](../../specs/changes/00-01-foundation/prototypes/) | ✅ | ✅ |
| [workbench.html](../../aigc-desktop-ui.design/pages/workbench.html) | 工作台 — AIGC Media Hub | [00-02-app-shell](../../specs/changes/00-02-app-shell/prototypes/) | ✅ | ✅ |
| [diagnostic.html](../../aigc-desktop-ui.design/pages/diagnostic.html) | 诊断 — AIGC Media Hub | [00-03-diagnostic](../../specs/changes/00-03-diagnostic/prototypes/) | ✅ | ✅ |
| [assets.html](../../aigc-desktop-ui.design/pages/assets.html) | 资产管理 — AIGC Media Hub | [01-03-asset-management](../../specs/changes/01-03-asset-management/prototypes/) | ✅ | ✅ |
| [models.html](../../aigc-desktop-ui.design/pages/models.html) | 模型管理 — AIGC Media Hub | [03-02-model-management](../../specs/changes/03-02-model-management/prototypes/) | ✅ | ✅ |
| [queue-platform.html](../../aigc-desktop-ui.design/pages/queue-platform.html) | 队列平台 — AIGC Media Hub | [03-05-queue-platform](../../specs/changes/03-05-queue-platform/prototypes/) | ✅ | ✅ |
| [bottom-panel.html](../../aigc-desktop-ui.design/pages/bottom-panel.html) | 底部面板 — AIGC Media Hub | [03-06-bottom-panel](../../specs/changes/03-06-bottom-panel/prototypes/) | ✅ | ✅ |

### 2.1 已有 change 内引用的辅助 HTML（无需新建 change，归属已明确）

> **联动约定**: 一个 change 可关联**多个 HTML 页面**——主页面 1 个 + 辅助组件页 N 个（如 lightbox、dialog、scan-progress）。辅助页通常代表独立绘制的子组件，由主原型头部 `+ {辅助页面1.html} / {辅助页面2.html}` 引用，**不单独建 change**。

| HTML 页面 | 被引用 change | 引用位置 |
|-----------|---------------|----------|
| [error-fallback.html](../../aigc-desktop-ui.design/pages/error-fallback.html) | 00-03-diagnostic | design-prompt.md / ui-ux-logic.md 头部 |
| [toast-feedback.html](../../aigc-desktop-ui.design/pages/toast-feedback.html) | 00-03-diagnostic | design-prompt.md / ui-ux-logic.md 头部 |
| [lightbox.html](../../aigc-desktop-ui.design/pages/lightbox.html) | 01-03-asset-management | design-prompt.md / ui-ux-logic.md 头部 |
| [mount-dialog.html](../../aigc-desktop-ui.design/pages/mount-dialog.html) | 01-03-asset-management | design-prompt.md / ui-ux-logic.md 头部 |
| [dedup-wizard.html](../../aigc-desktop-ui.design/pages/dedup-wizard.html) | 01-03-asset-management | design-prompt.md / ui-ux-logic.md 头部 |
| [scan-progress.html](../../aigc-desktop-ui.design/pages/scan-progress.html) | 01-03-asset-management | design-prompt.md / ui-ux-logic.md 头部 |
| [model-archive.html](../../aigc-desktop-ui.design/pages/model-archive.html) | 03-02-model-management | ui-ux-logic.md 头部 |
| [model-download.html](../../aigc-desktop-ui.design/pages/model-download.html) | 03-02-model-management | ui-ux-logic.md 头部 |
| [model-scanner.html](../../aigc-desktop-ui.design/pages/model-scanner.html) | 03-02-model-management | ui-ux-logic.md 头部 |
| [dependency-graph.html](../../aigc-desktop-ui.design/pages/dependency-graph.html) | 03-02-model-management（**模型家族功能**） | design-prompt.md + ui-ux-logic.md 头部 |
| [recommend-panel.html](../../aigc-desktop-ui.design/pages/recommend-panel.html) | 01-03-asset-management + 03-02-model-management | ui-ux-logic.md 头部 |
| [sidebar-states.html](../../aigc-desktop-ui.design/pages/sidebar-states.html) | 00-02-app-shell | ui-ux-logic.md 头部 |
| [split-screen.html](../../aigc-desktop-ui.design/pages/split-screen.html) | 00-02-app-shell | ui-ux-logic.md 头部 |
| [command-palette.html](../../aigc-desktop-ui.design/pages/command-palette.html) | 00-02-app-shell | ui-ux-logic.md 头部 |

---

## 3. ⚠️ Designer 缺失清单（按优先级）

> **缺失定义**: 既**不是 §2 的主页面**也**不是 §2.1 的辅助组件页**的 HTML 页面。
> **统计**: 26 - 7 主 - 14 辅 = **5 个缺失**（全为 P0 Stub change，详见 §3.1）

### 3.1 P0 — Stub change 已有 `visual_ref`，原型目录待建（5 个，阻塞 Spec 编写）

> define.md 头部已声明 `> **视觉源**: ...` 指向 HTML，但 change 当前是 Stub 阶段，**没有 prototypes/ 子目录**，需补 design-prompt.md + ui-ux-logic.md。

| HTML 页面 | `<title>` | 目标 change | 需补交付物 | 阻塞原因 |
|-----------|-----------|-------------|------------|----------|
| [settings.html](../../aigc-desktop-ui.design/pages/settings.html) | 系统设置 — AIGC Media Hub | **00-04-system-settings**（下一步启动） | `change/00-04-system-settings/prototypes/design-prompt.md` + `ui-ux-logic.md` | define.md 已声明视觉源，spec 编写/contract 编写需要原型支撑 |
| [tasks.html](../../aigc-desktop-ui.design/pages/tasks.html) | 任务队列 — AIGC Media Hub | **00-05-task-queue** | 同上 | 提级基座层，编排层强依赖，3-05 队列平台已部分覆盖 |
| [ai-services.html](../../aigc-desktop-ui.design/pages/ai-services.html) | AI 服务 — AIGC Media Hub | **01-01-ai-services** | 同上 | 编排层 LLM Key 池上游，DeepAgents 依赖 |
| [tags.html](../../aigc-desktop-ui.design/pages/tags.html) | 标签管理 — AIGC Media Hub | **01-02-tag-system** | 同上 | 资产/模型依赖标签维度 |
| [plugins.html](../../aigc-desktop-ui.design/pages/plugins.html) | 插件管理 — AIGC Media Hub | **03-01-plugin-system** | 同上 | 应用层入口，所有 agent/能力通过插件注册 |

### 3.2 ~~P1 — HTML 存在但**无对应 change**（1 个，需 Designer 评估归属）~~ → 已决策

> ✅ **2026-07-24 v4 决策**: `dependency-graph.html` 归属 **03-02-model-management**（模型家族功能 — Checkpoint/LoRA/VAE/ControlNet 节点依赖可视化），已作为辅助页面加入 §2.1 + 03-02 原型「引用的 HTML 文件」章节。

### 3.3 P2 — change 已有但**无 HTML 视觉源**（3 个，Designer 评估是否新建 HTML）

> 与 §3.1 相反方向：change 在但 HTML 不在。

| change | 原因 | 建议 |
|--------|------|------|
| **01-04-mcp-tools** | MCP 工具源，可选模块 | Designer 评估：① 新建 HTML 页面 ② 合并到 settings.html 子页 ③ 暂不实现（Phase 5+） |
| **02-01-deepagents-infra** | 编排层纯后端 + AGENTS.md 知识定义，无独立 UI 页面 | 不需要 HTML；可绑定到 [settings.html](../../aigc-desktop-ui.design/pages/settings.html) 子页（agent LLM 默认配置） |
| **03-04-aigc-capabilities** | AIGC 能力是组合应用（视频转码/AI 推理/...），不是单一页面 | Designer 评估：① 每个能力一个 HTML 页面（推荐）② 共享一个 gallery 页 ③ 暂不实现 |

---

## 5. 联动契约（已生效）

主上下文已在 `change/{id}/prototypes/*.md` 头部使用统一格式声明视觉源：

```markdown
# {模块} — 设计提示词 / UI/UX 交互逻辑

> **视觉源**: [`aigc-desktop-ui.design/pages/{name}.html`](../../../../../aigc-desktop-ui.design/pages/{name}.html)（标题: {HTML <title>}）
> 可选附加: `+ {辅助页面1.html} / {辅助页面2.html}`（同目录）
```

**要求**:
- 每份新原型必须 H1 之后**第一行**声明 `> **视觉源**: ...`
- 相对路径以 `change/{id}/prototypes/ui-ux-logic.md` 为起点计算（5 层级 `../../../../../aigc-desktop-ui.design/`）
- HTML 页面 `<title>` 用于人类交叉核对，无需编码进路径

### 5.1 辅助页面识别规则

| 判定 | 归属处理 |
|------|----------|
| HTML 在 `aigc-desktop-ui.design/pages/` 下，命名是 `xxx.html` 形式（非文件夹） | 视为单一 HTML 页面 |
| HTML 主题是**子组件**（lightbox / dialog / scan-progress / fallback / sidebar-states / split-screen） | 作为**辅助页面**绑到主 change，原型头部用 `+` 引用 |
| HTML 主题是**主业务页面**（assets / models / diagnostic / queue-platform / settings / tasks / ai-services / tags / plugins） | 作为**主页面**绑到独立 change，原型头部用主链接 |
| HTML 主题是**跨模块可视化**（dependency-graph） | **已决策** → 03-02-model-management 辅助页面（模型家族功能） |
| change 在但无 HTML（mcp-tools / deepagents-infra / aigc-capabilities） | 反向缺失，**§3.3 P2**待 Designer 决策 |

### 5.2 一个 change 多个 HTML 的常见模式

| change | 主页面 | 辅助页面 |
|--------|--------|----------|
| 00-02-app-shell | workbench | sidebar-states / split-screen / command-palette |
| 00-03-diagnostic | diagnostic | error-fallback / toast-feedback |
| 01-03-asset-management | assets | lightbox / mount-dialog / dedup-wizard / scan-progress / recommend-panel |
| 03-02-model-management | models | model-archive / model-download / model-scanner / recommend-panel / **dependency-graph** |
| 00-01 / 03-05 / 03-06 | welcome / queue-platform / bottom-panel | 无（单页面模块） |

### 5.3 原型文档「引用的 HTML 文件」章节契约（强制）

> **生效日期**: 2026-07-24
> **适用范围**: 所有 `change/{id}/prototypes/` 下的 `design-prompt.md` + `ui-ux-logic.md`
> **目的**: 让 Implementer / Reviewer / Designer 在任何原型文档头部一眼看清该 change 关联的 HTML 页面清单，不再需要回头翻 HANDOFF 索引

#### 5.3.1 章节位置与格式

每份原型文件必须在 **H1 标题之后第一个章节位置** 添加「引用的 HTML 文件」章节，固定使用 4 列表格：

```markdown
## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `xxx.html` | {title} — AIGC Media Hub | {一句话功能用途} |
| 辅助 | `yyy.html` | {title} — AIGC Media Hub | {一句话功能用途} |
```

#### 5.3.2 字段约束

| 字段 | 约束 | 示例 |
|------|------|------|
| **角色** | 仅 `主页面` / `辅助` 二选一 | 主页面 |
| **文件** | 仅写 HTML 文件名（不带路径、不带反引号包裹失败） | `assets.html` |
| **`<title>`** | 必须与 HTML `<title>` 标签内容**完全一致**，含 `— AIGC Media Hub` 后缀 | `资产管理 — AIGC Media Hub` |
| **用途** | 一句话（≤ 30 字）说明该 HTML 在本 change 中的功能定位 | 资产画廊 — 网格/列表/树形浏览 + 详情抽屉 |

#### 5.3.3 一致性校验规则（机械化）

主上下文在 Doc-Sync 阶段或状态卡更新时执行以下机械检查（不通过 = FAIL）：

```
1. 7 个 change 的 prototypes/*.md 必须都包含「## 引用的 HTML 文件」章节
2. 每个章节的「主页面」行数 = 1（一个 change 一个主页面）
3. 「辅助」行数 = N ≥ 0（一个 change 多个辅助页面，但 recommend-panel 跨 change 时需在两边都列）
4. 「`<title>`」列内容必须与对应 HTML 文件的 <title> 标签匹配
5. HANDOFF-DESIGNER.md §2 + §2.1 的 HTML 列表与所有 change 原型「引用的 HTML 文件」章节去重后必须一致
```

#### 5.3.4 与 §2.1 辅助页面的对齐

- 7 个 change 的 `design-prompt.md` + `ui-ux-logic.md` 都已统一添加「引用的 HTML 文件」章节
- `recommend-panel.html` 同时被 01-03-asset-management 与 03-02-model-management 引用 → 两边都需在「辅助」行列出
- `dependency-graph.html`（**模型家族功能**）归属 03-02-model-management → 仅在 03-02 单边列出
- 其他辅助页面（lightbox / dialog / scan-progress / sidebar-states / split-screen / command-palette / error-fallback / toast-feedback / model-archive / model-download / model-scanner）只属于单一 change，单边列出即可

---

## 6. 更新日志

| 日期 | 变更 |
|------|------|
| 2026-07-24 (v4) | **§3.2 dependency-graph.html 归属决策**：归属 **03-02-model-management**（模型家族功能 — Checkpoint/LoRA/VAE/ControlNet 节点依赖可视化），从 P1 待决策关闭为已决策。03-02 prototypes 两个文件「引用的 HTML 文件」章节新增辅助行；§2.1 添加 `dependency-graph.html` 行；§1 总览辅助 13→14、缺失 6→5；§3 统计口径同步；§5.1 跨模块可视化判定由「P1 待决策」改为「已决策 → 03-02 辅助」；§5.2 模式表 03-02 辅助列加 `dependency-graph`；§5.3.4 对齐说明新增 dependency-graph 单边列出规则 |
| 2026-07-24 (v3) | **新增 §5.3 原型 HTML 列表章节契约**：所有 14 份原型（7 change × design-prompt + ui-ux-logic）统一添加「## 引用的 HTML 文件」4 列表格章节（主页面 1 + 辅助 N），格式/字段/校验规则全部纳入契约；§1 总览新增「已添加章节数」指标 |
| 2026-07-24 (v2) | 修正：§2.1 补充"联动约定"说明（一 change 多 HTML 主辅关系）；§1 总览口径修正为 6 缺失 = 5 P0 + 1 P1（不算 §3.3 反向 3）；§3 重写为 P0/P1/P2 三档；§5 增 §5.1 辅助页面识别规则 + §5.2 一对多模式 |
| 2026-07-24 (v1) | 初版生成。7 个 change 头部加视觉源引用，00-03 旧路径 `docs/prototypes/07-*` 清理，6 个 Stub change define.md 加 `visual_ref` 字段 |
