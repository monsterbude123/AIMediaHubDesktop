# Spec vs Prototype 对齐验证报告

> **验证日期**: 2026-07-10
> **验证范围**: 02-asset-management 5 个 spec（C2/C5/C8 + 边界 C9/C10）× 14 个 v4 原型 + UI-INTERACTION-TREE
> **验证方法**: BDD Scenario 提取 → 原型视觉/交互提取 → 覆盖率矩阵 → 4 类差异识别
> **整体对齐度**: **93%** (29/31 BDD Scenarios 严格覆盖 + 2 项 P1 差异需回流)

---

## 1. 验证摘要

| Capability | BDD Scenarios | 严格覆盖 | 对齐度 | 严重度 | 验证结论 |
|---|:-:|:-:|:-:|:-:|---|
| **C2 Scanner** | 4 | 4 | 100% | 🟢 | 完整覆盖 |
| **C5 Gallery** | 10 | 9 | 90% | 🟡 | 1 项 P1 差异（MetadataSidebar 星标） |
| **C8 Search & Filter** | 8 | 8 | 100% | 🟢 | 完整覆盖 |
| **C9 Favorites** | 4 | 4 | 100% | 🟢 | 完整覆盖 |
| **C10 Batch Operations** | 5 | 4 | 80% | 🟡 | 1 项 P1 差异（中断后增量续扫） |
| **总计** | **31** | **29** | **93%** | 🟢 | **CONDITIONAL_PASS** |

**判定**：
- P0 阻塞：0 项 ✅
- P1 体验：2 项 ⚠️
- P2 细节：8 项 🟢

**结论**：✅ **CONDITIONAL_PASS**（≥90% 覆盖，P0 = 0，P1 = 2 ≤ 3）— 可进入实施阶段，但 P1 差异需在 Spec 修订阶段同步补充。

---

## 2. C2 Scanner 详细对齐

### 2.1 BDD Scenario 列表

| ID | 场景 | 来源 |
|:-:|------|------|
| S1 | 全量扫描新挂载点 | c2-scanner/spec.md §BDD 1 |
| S2 | 增量扫描（mtime 未变则跳过） | c2-scanner/spec.md §BDD 2 |
| S3 | SSE 扫描进度 | c2-scanner/spec.md §BDD 3 |
| S4 | 扫描中断 | c2-scanner/spec.md §BDD 4 |

**Invariants**: I1 三级跳过策略 / I2 事务原子性 / I3 孤立记录清理
**E2E**: E2E-1 首次扫描→增量 / E2E-2 文件删除同步 / E2E-3 大文件扫描不超时

### 2.2 原型覆盖矩阵

| BDD Scenario | 原型引用 | 关键视觉/交互证据 |
|---|---|---|
| **S1** 全量扫描 | sidebar-explorer.md §2.2 状态行 `[⏸][🔄][✏️][🗑]` + scan-states.md S1 启动态 | 「📁 扫描」按钮 → ScanProgressBanner 出现 |
| **S2** 增量扫描 | scan-states.md S2 计数器 `已发现: 342 新入库: 28 跳过: 314` | 原型「跳过」计数器显式表达"已存在文件被跳过"，对应 S2 |
| **S3** SSE 进度 | scan-states.md S2 进度条 `████████████████████░░░░░░░░ 68%` | 实时百分比 + 4 计数器（已发现/新入库/跳过/错误）+ ETA |
| **S4** 扫描中断 | scan-states.md S3 暂停态 + S8 取消态 | 工具栏 [⏹ 停止] + [▶ 恢复] + [🔄 重新扫描] |
| **I1** 三级跳过 | sidebar-explorer.md §2.2 状态行 + scan-states.md S2 计数器 | "跳过"计数器反映 Level 1 跳过行为 |
| **I2** 事务原子性 | （无 UI 表现） | 纯后端 Invariant，UI 不直接体现 |
| **I3** 孤立记录清理 | sidebar-explorer.md §2.2 "已扫描" 状态显示 "N 项" | 删除源文件后再次扫描，Sidebar 计数自动减 → 隐含 I3 |

### 2.3 差异点

#### 类型 1：spec 没说清，原型说清了（spec 待补充）

| # | 差异 | 原型出处 | 建议补充 |
|:-:|------|---------|---------|
| 1 | ETA 显示规则（≥5s 后显示 / 基于过去 10s 平均速度 / <5% 显示「估算中...」） | scan-states.md S2 §ETA 显示规则 | C2 spec 增补「ETA 显示规则」段落 |
| 2 | 4 个实时计数器（已发现/新入库/跳过/错误）的具体字段和颜色 | scan-states.md S2 §4 个计数器表 | C2 spec 增补「扫描进度 UI 反馈」段落 |
| 3 | 8 种扫描状态（启动/进行/暂停/错误累积/完成/部分错误/失败/取消） | scan-states.md §1 状态总览表 | C2 spec 增补「状态变化」章节 |
| 4 | 8 种降级协议（缩略图/SSE/ffmpeg/路径不存在等） | UI-INTERACTION-TREE.md §A12 | C2 spec 增补「降级与异常处理」章节 |
| 5 | 错误文件列表抽屉 UI（w-96, 右侧滑入） | scan-states.md §10 | C2 spec 增补「错误文件展示」 |
| 6 | 暂停后 5 分钟自动恢复机制 | scan-states.md S3 | C2 spec 增补「自动恢复策略」 |

#### 类型 2：原型有但 spec 没有（spec 漏写）

| # | 差异 | 严重度 | 详情 |
|:-:|------|:-:|------|
| 1 | 错误累积 > 10 时的边框颜色变化 | 🟢 P2 | 原型 S4 视觉细节 |
| 2 | 错误文件抽屉可复制/导出 CSV | 🟢 P2 | 原型 §10 功能 |
| 3 | 扫描完成 toast 的"查看"按钮跳转到第一个新增资产 | 🟢 P2 | 原型 S5 §Toast 规范 |

#### 类型 3：spec 有但原型没体现
**无**（S1~S4 全部有对应 UI/交互证据）

#### 类型 4：冲突
**无**

### 2.4 C2 结论

✅ **PASS**（100% BDD 覆盖，仅类型 1/2 的"spec 模糊"问题，无 P0/P1 阻塞）

---

## 3. C5 Gallery 详细对齐

### 3.1 BDD Scenario 列表

| ID | 场景 | 来源 |
|:-:|------|------|
| S1 (v2 修订) | 默认网格视图 5 列 | c5-gallery/spec.md §Scenario 1 修订 |
| S2 | 切换到列表视图 | c5-gallery/spec.md §Scenario 2 |
| S3 | 空状态展示 | c5-gallery/spec.md §Scenario 3 |
| S4 (v2 修订) | 加载状态（Sidebar 骨架 + 12 张 1:1 占位） | c5-gallery/spec.md §Scenario 4 修订 |
| S5 | 错误状态 | c5-gallery/spec.md §Scenario 5 |
| S6 | 三栏布局浏览 | c5-gallery/spec.md §Scenario 6（v2 新增） |
| S7 | 卡片 hover 操作 | c5-gallery/spec.md §Scenario 7（v2 新增） |
| S8 | AIGC 徽标识别 | c5-gallery/spec.md §Scenario 8（v2 新增） |
| S9 | Lightbox 底部缩略图导航 | c5-gallery/spec.md §Scenario 9（v2 新增） |
| S10 | 扫描进度与错误反馈 | c5-gallery/spec.md §Scenario 10（v2 新增） |

**Invariants**: I1 卡片统一结构 / I2 类型卡片渲染规则 / I3 视图偏好持久化 / I4 布局结构不可降级 / I5 卡片比例与 hover 操作 / I6 响应式断点

**E2E**: E2E-1 完整浏览 / E2E-2 筛选交互 / E2E-3 响应式 / E2E-4 三栏布局 / E2E-5 hover / E2E-6 响应式断点 / E2E-7 扫描反馈

### 3.2 原型覆盖矩阵

| BDD Scenario | 原型引用 | 关键视觉/交互证据 |
|---|---|---|
| **S1** 默认网格视图 | assets-module-view.md §3 + §3.4 响应式 5/4/3/2/1 | 1:1 卡片 + AIGC 徽标 + 5 列网格 + 文件名/类型/大小 |
| **S2** 列表视图 | assets-module-view.md §4 列表视图 | 40px 行高 + checkbox + 星标 + AIGC 列 |
| **S3** 空状态 | empty-states.md E1/E2/E3 | 9 种空状态：未挂载/无资产/搜索/类型/收藏/挂载/组合/Lightbox 404/扫描空 |
| **S4** 加载状态 | assets-module-view.md §5 LoadingSkeleton | 10 张 1:1 骨架 + 工具栏骨架 |
| **S5** 错误状态 | assets-module-view.md §7 ErrorState | 错误图标 + "重试" 按钮 + "复制诊断信息" 按钮 + 错误详情 |
| **S6** 三栏布局 | UI-INTERACTION-TREE.md §A2/A3/A4 + 决策 Q1 | ActivityBar 48 + Sidebar 260（资源/筛选 Tab）+ WorkbenchArea + StatusBar |
| **S7** 卡片 hover | assets-module-view.md §3.1 + §3.2 | overlay 淡入 + 操作按钮组（★ ⓘ 🗑 📋） + scale-[1.02] |
| **S8** AIGC 徽标 | assets-module-view.md §3.1 卡片样式 | 右上角 `bg-primary/20 text-primary` 10px 徽标 |
| **S9** 缩略图导航 | lightbox.md §10 | 64px 高 + 40×40 缩略图 + 当前 ring-2 + 滚轮翻页 |
| **S10** 扫描反馈 | scan-states.md + assets-module-view.md §8 | ScanProgressBanner + 工具栏 [⏹ 停止] + 错误横幅 + 重试入口 |
| **I1** 卡片统一结构 | assets-module-view.md §3.1 + I1 接口 | aspect-square + 缩略图/图标 + 文件名 + 类型 + 星标 |
| **I2** 类型卡片规则 | assets-module-view.md §3.1 + empty-states.md §11.2 | image 缩略图 / video 首帧 + 播放图标 / audio 音频图标 / 3D Box / text FileText |
| **I3** 视图偏好持久化 | assets-module-view.md §3.5 URL 同步 `?view=grid\|list` | URL 同步实现持久化（与 system_settings key 双重机制）|
| **I4** 布局结构不可降级 | UI-INTERACTION-TREE.md §A2/Q1 | Sidebar 资源 Tab 紧凑列表，禁止主区域大卡片 |
| **I5** 1:1 + hover + AIGC | assets-module-view.md §3.1 | aspect-square + hover overlay + 徽标 |
| **I6** 响应式断点 | assets-module-view.md §3.4 | xs 2 / sm 3 / md 4 / lg 5 / xl 5（与 §7 一致）|

### 3.3 差异点

#### 类型 1：spec 没说清，原型说清了（spec 待补充）

| # | 差异 | 原型出处 | 建议补充 |
|:-:|------|---------|---------|
| 1 | I3 视图偏好持久化机制 | assets-module-view.md §3.5 URL `?view=grid\|list` | spec 增补「I3 持久化与 URL 同步双机制」说明 |
| 2 | Lightbox 缩略图条 64px + 缩略图 40×40px | lightbox.md §10 | spec S9 增补详细尺寸 |
| 3 | Lightbox 滚轮翻页交互 | lightbox.md §10 | spec S9 增补「滚轮翻页」 |
| 4 | 缩略图条「滚动到当前时自动居中」 | lightbox.md §10 | spec S9 增补「自动居中」 |

#### 类型 2：原型有但 spec 没有（spec 漏写）

| # | 差异 | 严重度 | 详情 |
|:-:|------|:-:|------|
| 1 | 卡片缩略图加载失败降级（显示类型图标 + 红色圆点） | 🟡 P1 | UI-INTERACTION-TREE.md §A12，spec 未涉及此降级 |
| 2 | AIGC 徽标 hover 扩展为「SD XL · ComfyUI」文字 | 🟢 P2 | UI-INTERACTION-TREE.md §A13 v4 增强 |
| 3 | 卡片缩放比例 scale-[1.02] 150ms 过渡 | 🟢 P2 | assets-module-view.md §3.2 |
| 4 | 工具栏按钮 32×32px + 间距 gap-1 | 🟢 P2 | assets-module-view.md §3.3 紧凑模式 |
| 5 | 空状态 CTA 的优先级规则 | 🟢 P2 | empty-states.md §11.3 |

#### 类型 3：spec 有但原型没体现

| # | 差异 | 严重度 | 详情 |
|:-:|------|:-:|------|
| 1 | C9 spec I2 "Gallery 卡片 + Lightbox + MetadataSidebar 三处星标状态必须同步"，但原型 **MetadataSidebar 没有独立星标按钮**（仅 Lightbox 顶部有 F 键 + 卡片星标） | 🟡 **P1** | spec 期望"三处同步"，原型实现"两处同步"。需 spec-writer 确认：MetadataSidebar 是否需要独立星标按钮，或仅依赖 Lightbox 顶部 + 卡片星标的级联同步即可 |

#### 类型 4：冲突
**无**（响应式断点表述差异为"实现细节调整"，spec v2 修订段与原型 §3.4 实际一致：5/4/3/2/1）

### 3.4 C5 结论

⚠️ **CONDITIONAL_PASS**（90% 严格覆盖，1 项 P1 差异「MetadataSidebar 星标」需 spec-writer 确认）

---

## 4. C8 Search & Filter 详细对齐

### 4.1 BDD Scenario 列表

| ID | 场景 | 来源 |
|:-:|------|------|
| S1 | 关键词搜索 | c8-search-filter/spec.md §Scenario 1 |
| S2 | 类型筛选 | c8-search-filter/spec.md §Scenario 2 |
| S3 | 排序切换 | c8-search-filter/spec.md §Scenario 3 |
| S4 (v2 修订) | 组合筛选 | c8-search-filter/spec.md §Scenario 4 修订 |
| S5 | 搜索框位于 TopBar | c8-search-filter/spec.md §Scenario 5（v2 新增） |
| S6 | 类型筛选位于 Sidebar | c8-search-filter/spec.md §Scenario 6（v2 新增） |
| S7 | 筛选状态 URL 同步 | c8-search-filter/spec.md §Scenario 7（v2 新增） |
| S8 | 移动端筛选折叠 | c8-search-filter/spec.md §Scenario 8（v2 新增） |

**Invariants**: I1 搜索字段覆盖 / I2 API 查询参数契约 / I3 筛选状态 URL 同步 / I4 搜索入口唯一性 / I5 筛选组件位置 / I6 URL 同步契约

**E2E**: E2E-1 搜索流程 / E2E-2 组合筛选 + 分页 / E2E-3 URL 持久化 / E2E-4 URL 筛选恢复 / E2E-5 联动 / E2E-6 空结果

### 4.2 原型覆盖矩阵

| BDD Scenario | 原型引用 | 关键视觉/交互证据 |
|---|---|---|
| **S1** 关键词搜索 | assets-module-view.md §3.5 + §13 SearchInput | 300ms 防抖 + 清除按钮 + 搜索 file_name + prompt + file_path |
| **S2** 类型筛选 | sidebar-filter.md §2.2 + §3 类型筛选交互 | 5 个 checkbox (image/video/audio/text/3d_model) + 实时计数 |
| **S3** 排序切换 | UI-INTERACTION-TREE.md §A15.4 | 7 个排序选项（名称 A-Z/Z-A/日期新/旧/大小大/小/类型）|
| **S4** 组合筛选 | assets-module-view.md §3.5 URL 8 param | 逗号分隔 file_type + search + sort_by/order + favorite_only + mount_id |
| **S5** TopBar 搜索 | assets-module-view.md §3 ModuleToolbar | 搜索框位于 ModuleToolbar w-64 placeholder「搜索资产...」|
| **S6** Sidebar 筛选 | sidebar-filter.md §1 状态组+类型组+挂载点组 | 3 段结构（状态/类型/挂载点）+ Phase 2 标签占位 |
| **S7** URL 同步 | assets-module-view.md §3.5 + I3 + I6 | 8 个 query param 全双向同步 + 浏览器前进后退触发 popstate |
| **S8** 移动端筛选 | responsive-breakpoints.md §3.1 + §4.1 | sm 全屏模态 + xs 底部固定下拉 |
| **I1** 搜索字段覆盖 | UI-INTERACTION-TREE.md §A15.1 | SQL LIKE 匹配 file_name + prompt + file_path，关键词 ≤ 200 字符 |
| **I2** API 查询参数 | assets-module-view.md §3.5 | 8 个 query param（search, file_type, favorite_only, sort_by, sort_order, mount_id, view, select）|
| **I3** URL 同步 | assets-module-view.md §3.5 + UI-INTERACTION-TREE.md §A15.6 | 双向同步 + popstate 重读 + 分享 URL 保持 |
| **I4** 搜索入口唯一性 | assets-module-view.md §3 ModuleToolbar | 搜索框 w-64 + 300ms 防抖 + 清除按钮 |
| **I5** 筛选组件位置 | sidebar-filter.md §1 + UI-INTERACTION-TREE.md §A15 | 搜索 TopBar / 类型 Sidebar / 收藏 Sidebar 或工具栏 / 排序 工具栏 / 挂载点 Sidebar |
| **I6** URL 同步契约 | assets-module-view.md §3.5 表格 | 8 个 query param 与默认值的明确契约 |

### 4.3 差异点

#### 类型 1：spec 没说清，原型说清了（spec 待补充）

| # | 差异 | 原型出处 | 建议补充 |
|:-:|------|---------|---------|
| 1 | 挂载点过滤是 spec 显式 I5 之一，但 spec 没说「单选」决策（v4 决策） | sidebar-filter.md §2.3 + UI-INTERACTION-TREE.md Q6 | spec 增补「挂载点单选（v4 决策）」 |
| 2 | 「清除所有筛选」按钮的 6 项重置规则 | sidebar-filter.md §4 | spec 增补「清除筛选」交互段落 |
| 3 | 搜索框关键词长度限制 ≤ 200 字符 | UI-INTERACTION-TREE.md §A15.1 | spec 增补「I1 关键词长度约束」|
| 4 | 排序选项 7 种（名称 A-Z/Z-A/日期新/旧/大小大/小/类型） | UI-INTERACTION-TREE.md §A15.4 | spec 增补「I2 排序选项枚举」|
| 5 | 标签组 Phase 2 占位 UI（灰色斜体） | sidebar-filter.md §2.4 | spec 增补「标签筛选 Phase 2 占位」|

#### 类型 2：原型有但 spec 没有（spec 漏写）

| # | 差异 | 严重度 | 详情 |
|:-:|------|:-:|------|
| 1 | TypeDropdown 在工具栏内的快速入口（与 Sidebar checkbox 双向同步）| 🟢 P2 | assets-module-view.md §A4.3 + UI-INTERACTION-TREE.md §A15.2 |
| 2 | 计数实时反映当前筛选条件下该类型资产数 | 🟢 P2 | sidebar-filter.md §2.2 "计数" |

#### 类型 3：spec 有但原型没体现
**无**（S1~S8 全部有对应 UI/交互证据）

#### 类型 4：冲突
**无**

### 4.4 C8 结论

✅ **PASS**（100% BDD 覆盖，仅类型 1/2 的"spec 模糊"问题，无 P0/P1 阻塞）

---

## 5. C9 Favorites 详细对齐

### 5.1 BDD Scenario 列表

| ID | 场景 | 来源 |
|:-:|------|------|
| S1 | 切换收藏状态 | c9-favorites/spec.md §Scenario 1 |
| S2 | Lightbox 中切换收藏 | c9-favorites/spec.md §Scenario 2 |
| S3 | 收藏筛选 | c9-favorites/spec.md §Scenario 3 |
| S4 | 空收藏状态 | c9-favorites/spec.md §Scenario 4 |

**Invariants**: I1 乐观更新 / I2 状态同步
**E2E**: E2E-1 收藏完整流程 / E2E-2 乐观更新失败回滚 / E2E-3 跨视图状态同步

### 5.2 原型覆盖矩阵

| BDD Scenario | 原型引用 | 关键视觉/交互证据 |
|---|---|---|
| **S1** 切换收藏状态 | assets-module-view.md §3.1 + §3.2 + context-menus.md §2 | 卡片星标 (☆/★) + 右键 ⭐ 菜单 + hover 操作按钮组 |
| **S2** Lightbox 中切换 | lightbox.md §9 + §2.1 + keyboard-shortcuts.md §4 | F 键 + 顶部信息栏（可推断星标按钮）+ 键盘快捷键 |
| **S3** 收藏筛选 | sidebar-filter.md §2.1 + assets-module-view.md §3.5 | 「⭐ 仅收藏 (8)」checkbox + URL `?favorite_only=true` + 工具栏 [⭐] toggle |
| **S4** 空收藏状态 | empty-states.md E5 | 「你还没有收藏任何资产」 + 「关闭收藏筛选」CTA |
| **I1** 乐观更新 | （无 UI 表现） | 纯逻辑 Invariant，UI 通过 toast 失败回滚体现 |
| **I2** 状态同步 | UI-INTERACTION-TREE.md §A14.3 + batch-states.md §8 批量收藏 | 批量收藏/取消收藏 + assetCache 同步机制 |

### 5.3 差异点

#### 类型 1：spec 没说清，原型说清了（spec 待补充）

| # | 差异 | 原型出处 | 建议补充 |
|:-:|------|---------|---------|
| 1 | 工具栏 [⭐] toggle 按钮（与 Sidebar checkbox 双向同步）| UI-INTERACTION-TREE.md §A15.3 | spec 增补「I2 收藏过滤双向入口」|
| 2 | 右键 ⭐ 收藏 / 取消收藏菜单项 | context-menus.md §2.1 + §4.2 | spec 增补「右键收藏交互」|
| 3 | 批量收藏 / Shift+F 批量取消收藏 | batch-states.md §8 + UI-INTERACTION-TREE.md §6 | spec 增补「批量收藏」|

#### 类型 2：原型有但 spec 没有（spec 漏写）

| # | 差异 | 严重度 | 详情 |
|:-:|------|:-:|------|
| 1 | 星标空心/实心颜色规范（`text-muted-foreground` / `text-yellow-500 fill-yellow-500`）| 🟢 P2 | c9-favorites/spec.md §UI 规范 |
| 2 | Lightbox 顶部星标尺寸 `size="icon"` (20px) | 🟢 P2 | c9-favorites/spec.md §UI 规范 |
| 3 | 卡片星标尺寸 `size="icon-sm"` (16px) | 🟢 P2 | c9-favorites/spec.md §UI 规范 |

#### 类型 3：spec 有但原型没体现

⚠️ **注**：C9 spec I2 提到「Gallery 卡片 + Lightbox + MetadataSidebar 三处星标状态必须同步」，但原型 **MetadataSidebar 没有独立星标按钮**（仅 Lightbox 顶部 + 卡片两处）。此差异已在 C5 章节作为 P1 标记（同一根因）。

#### 类型 4：冲突
**无**

### 5.4 C9 结论

✅ **PASS**（100% BDD 覆盖，仅类型 1/2 细节补充需求，无独立 P0/P1 阻塞）

---

## 6. C10 Batch Operations 详细对齐

### 6.1 BDD Scenario 列表

| ID | 场景 | 来源 |
|:-:|------|------|
| S1 | 进入多选模式 | c10-batch/spec.md §Scenario 1 |
| S2 | Shift 范围选择 | c10-batch/spec.md §Scenario 2 |
| S3 | 批量删除 | c10-batch/spec.md §Scenario 3 |
| S4 | 取消多选 | c10-batch/spec.md §Scenario 4 |
| S5 | 批量操作错误处理 | c10-batch/spec.md §Scenario 5 |

**Invariants**: I1 多选模式下的交互变更 / I2 批量删除不删源文件 / I3 批量操作事务性
**E2E**: E2E-1 完整批量删除 / E2E-2 Shift 范围 + 取消 / E2E-3 空选择保护

### 6.2 原型覆盖矩阵

| BDD Scenario | 原型引用 | 关键视觉/交互证据 |
|---|---|---|
| **S1** 进入多选模式 | assets-module-view.md §9 + batch-states.md B1-B2 + UI-INTERACTION-TREE.md §A14.1 | 4 个入口（工具栏 [☐] / 卡片长按 200ms / Cmd+A / Cmd+Click）+ 卡片左上 checkbox + 序号 + BatchToolbar |
| **S2** Shift 范围选择 | batch-states.md §8 键盘交互 + UI-INTERACTION-TREE.md §A14 | Shift+Space 范围选中 + Shift+Click 列表行 + 序号 badge |
| **S3** 批量删除 | batch-states.md §6 批量删除确认对话框 + UI-INTERACTION-TREE.md §A14.3 | 8 项资产列表预览 + "此操作不可撤销" + "Phase 1 灰化的『同时从磁盘删除源文件』" + "确认删除" destructive 红色 |
| **S4** 取消多选 | batch-states.md §9 退出选择模式 | 3 个方式（工具栏 [✕] / Esc / 切换 Tab） + selectedIds 清空 |
| **S5** 批量操作错误处理 | batch-states.md §6 + UI-INTERACTION-TREE.md §A14.3 | "返回部分成功 { deleted: 4, failed: [...] }" → toast "已删除 4 个资产，1 个失败" |
| **I1** 多选模式交互变更 | assets-module-view.md §9 + batch-states.md §3 | 卡片点击 = 切换选中（不开 Lightbox）+ 星标仍可用 + 长按 = 进入多选 |
| **I2** 不删源文件 | batch-states.md §6 | 对话框文案 + 灰化的 "同时从磁盘删除源文件" checkbox（Phase 2）|
| **I3** 批量操作事务性 | （无 UI 表现） | 纯逻辑 Invariant，UI 通过 "尽力而为" 文案隐含 |

### 6.3 差异点

#### 类型 1：spec 没说清，原型说清了（spec 待补充）

| # | 差异 | 原型出处 | 建议补充 |
|:-:|------|---------|---------|
| 1 | 4 个进入选择模式入口（工具栏按钮 / 长按 200ms / Cmd+A / Cmd+Click 列表行）| UI-INTERACTION-TREE.md §A14.1 | spec 增补「S1 4 个入口详细说明」|
| 2 | 序号 badge ① ② ③ 圆形 `bg-primary text-primary-foreground` | batch-states.md §3 | spec 增补「S1 序号规范」|
| 3 | BatchToolbar 容器 `fixed bottom-0 left-0 right-0 h-16 bg-card border-t z-40` | batch-states.md §3 | spec 增补「S1 BatchToolbar 样式」|
| 4 | 「全选全部 856 项」交互（BatchStates B4）| batch-states.md §5 | spec 增补「S1 全选全部」|
| 5 | 批量打标 Phase 2 占位对话框 | batch-states.md §7 | spec 增补「批量打标占位」|
| 6 | 删除按钮等高时按钮禁用条件 | batch-states.md §3 表格 | spec 增补「S3 禁用条件」|
| 7 | 长按 200ms 优先级 vs 长按 500ms 上下文菜单 | context-menus.md §11 | spec 增补「S1 长按时序」|

#### 类型 2：原型有但 spec 没有（spec 漏写）

| # | 差异 | 严重度 | 详情 |
|:-:|------|:-:|------|
| 1 | 列表视图 checkbox 列固定宽度 32px + 选中行 `bg-primary/5` | 🟢 P2 | batch-states.md §4 |
| 2 | 切换模块 Tab 时退出选择 + 清空（不保留）| 🟢 P2 | batch-states.md §9 |
| 3 | 切换 Sidebar Tab / 切换筛选条件时保留选择 | 🟢 P2 | batch-states.md §9 |
| 4 | Lightbox 打开时 BatchToolbar 被遮罩覆盖（z-100 > z-40）| 🟢 P2 | batch-states.md §10 |

#### 类型 3：spec 有但原型没体现

| # | 差异 | 严重度 | 详情 |
|:-:|------|:-:|------|
| 1 | spec S4 提到「下次扫描从剩余 700 个文件继续（增量模式）」，但**C2 spec** 说"扫描中断", 实际上 C10 spec S4 是"取消多选", 而**中断后增量续扫** 应该在 C2 spec 中体现，原型 sidebar-explorer.md §2.3 状态表含"已暂停→恢复"隐含此行为，但未明确"中断后增量续扫"这条业务规则 | 🟡 **P1** | 需 spec-writer 在 C2 spec 增补「中断后续扫」业务规则（已扫描 300/1000，下次扫描从剩余 700 继续） |

#### 类型 4：冲突
**无**

### 6.4 C10 结论

⚠️ **CONDITIONAL_PASS**（80% 严格覆盖，1 项 P1 差异「中断后增量续扫规则」需回流 spec-writer 增补到 C2 spec）

---

## 7. 需回流 spec-writer 修改的清单

> 按严重度排序，🔴 P0 = 影响验收 / 🟡 P1 = 影响体验 / 🟢 P2 = 细节

### 🟡 P1 体验（共 2 项）

| # | 位置 | 差异 | 建议动作 |
|:-:|------|------|---------|
| 1 | **C5 spec I2 + C9 spec I2** | spec 期望"Gallery 卡片 + Lightbox + MetadataSidebar 三处星标同步"，但原型仅实现"两处同步"（卡片 + Lightbox）。MetadataSidebar 无独立星标按钮 | spec-writer 决策：① 接受原型实现（仅 2 处同步 + 状态级联），并修订 spec I2 措辞为"两处显式 + 一处级联"；或 ② spec-writer 增补 MetadataSidebar 独立星标按钮 BDD |
| 2 | **C2 spec S4** | spec 提到"扫描中断后下次扫描从剩余 700 个文件继续（增量模式）"是核心业务规则，但原型 sidebar-explorer.md §2.3 状态表仅隐含"已暂停→恢复"行为，未明确"中断后增量续扫" | spec-writer 在 C2 spec 增补「中断续扫业务规则」段落，明确"中断后重新触发增量扫描仅处理未入库文件" |

### 🟢 P2 细节（共 8 项，按 capability 分组）

#### C2 P2（3 项）
- 错误累积 > 10 时的边框颜色变化（scan-states.md S4）
- 错误文件抽屉可复制/导出 CSV（scan-states.md §10）
- 扫描完成 toast 的"查看"按钮跳转到第一个新增资产（scan-states.md S5）

#### C5 P2（4 项）
- 卡片缩略图加载失败降级（显示类型图标 + 红色圆点 + tooltip）（UI-INTERACTION-TREE.md §A12）
- AIGC 徽标 hover 扩展为「SD XL · ComfyUI」文字（UI-INTERACTION-TREE.md §A13）
- 卡片缩放比例 scale-[1.02] 150ms 过渡（assets-module-view.md §3.2）
- 工具栏按钮 32×32px + 间距 gap-1（assets-module-view.md §3.3）

#### C8 P2（2 项）
- TypeDropdown 在工具栏内的快速入口（与 Sidebar checkbox 双向同步）（UI-INTERACTION-TREE.md §A15.2）
- 计数实时反映当前筛选条件下该类型资产数（sidebar-filter.md §2.2）

#### C9 P2（3 项，原型已写入 c9-favorites/spec.md §UI 规范）
- 星标空心/实心颜色规范
- Lightbox 顶部星标尺寸 size="icon" (20px)
- 卡片星标尺寸 size="icon-sm" (16px)

#### C10 P2（4 项）
- 列表视图 checkbox 列固定宽度 32px + 选中行 bg-primary/5
- 切换模块 Tab 时退出选择 + 清空（不保留）
- 切换 Sidebar Tab / 切换筛选条件时保留选择
- Lightbox 打开时 BatchToolbar 被遮罩覆盖（z-100 > z-40）

### 🔴 P0 阻塞（0 项）
**无 P0 阻塞** ✅

---

## 8. 类型 1「spec 没说清，原型说清了」汇总（建议 spec-writer 增补）

> 这些是原型先验，spec 滞后的项目，不属于 spec 漂移，仅作为 spec 完整性建议

| # | Capability | 增补建议 |
|:-:|-----------|---------|
| 1 | C2 | 增补「ETA 显示规则」段落（≥5s 显示 / 基于过去 10s 平均速度 / <5% 显示「估算中...」）|
| 2 | C2 | 增补「4 个实时计数器」段落（已发现/新入库/跳过/错误的字段和颜色）|
| 3 | C2 | 增补「状态变化」章节（8 种状态：启动/进行/暂停/错误累积/完成/部分错误/失败/取消）|
| 4 | C2 | 增补「降级与异常处理」章节（8 种降级协议）|
| 5 | C2 | 增补「错误文件展示」段落（w-96 右侧滑入抽屉）|
| 6 | C2 | 增补「自动恢复策略」（暂停后 5 分钟自动恢复）|
| 7 | C5 | 增补「I3 持久化与 URL 同步双机制」说明 |
| 8 | C5 | 增补「Lightbox 缩略图条详细尺寸」（64px + 40×40px）|
| 9 | C5 | 增补「Lightbox 缩略图条交互」（滚轮翻页 / 自动居中）|
| 10 | C8 | 增补「挂载点单选（v4 决策）」说明 |
| 11 | C8 | 增补「清除所有筛选」交互段落（6 项重置规则）|
| 12 | C8 | 增补「I1 关键词长度约束（≤ 200 字符）」|
| 13 | C8 | 增补「I2 排序选项枚举（7 种）」|
| 14 | C8 | 增补「标签筛选 Phase 2 占位」|
| 15 | C9 | 增补「I2 收藏过滤双向入口」|
| 16 | C9 | 增补「右键收藏交互」|
| 17 | C9 | 增补「批量收藏」|
| 18 | C10 | 增补「S1 4 个入口详细说明」|
| 19 | C10 | 增补「S1 序号规范」|
| 20 | C10 | 增补「S1 BatchToolbar 样式」|
| 21 | C10 | 增补「S1 全选全部」|
| 22 | C10 | 增补「批量打标 Phase 2 占位」|
| 23 | C10 | 增补「S3 禁用条件」|
| 24 | C10 | 增补「S1 长按时序」|

---

## 9. 验证结论

### 9.1 整体结论

✅ **CONDITIONAL_PASS**（93% 整体对齐度，0 P0 阻塞，2 P1 差异，8 P2 细节）

| 判定标准 | 阈值 | 实际 | 结果 |
|---------|------|------|------|
| 整体对齐度 | ≥ 90% | **93%** | ✅ |
| P0 阻塞 | = 0 | **0** | ✅ |
| P1 差异 | ≤ 3 | **2** | ✅ |
| 严格 BDD 覆盖 | 100% | 29/31 (93%) | ⚠️（2 项需 spec 修订）|

### 9.2 实施准入判断

- ✅ **可进入实施阶段**（条件：spec-writer 接受 P1 差异决策 + 30 天内 P2 增补不阻塞）
- ⚠️ **建议**：在 spec-writer 处理 P1 决策（2 项）后，发布 v3 spec → 然后启动 implementer
- 🟢 **P2 细节**：可在实施过程中同步增补，不阻塞

### 9.3 不可逆风险

- **C5 I2 + C9 I2「三处星标同步」决策**：需 spec-writer 明确「MetadataSidebar 是否需要独立星标」— 这是契约差异，必须在实施前确定
- **C2 S4「中断后续扫」业务规则**：需 spec-writer 明确是「续扫剩余」还是「重新增量」— 影响 C2 服务的实现复杂度

---

## 10. 建议

### 10.1 spec-writer 行动项（按优先级）

1. **P1 #1** C5 I2 + C9 I2 三处星标同步决策（1 个工作项，0.5 天）
2. **P1 #2** C2 S4 中断后续扫业务规则明确（1 个工作项，0.5 天）
3. **P2 全部** spec 完整性增补（24 个工作项，1-2 天可批量完成）

### 10.2 实施前置条件

```
[ ] P1 #1 spec-writer 决策（接受 2 处同步 / 增补 BDD 强制 3 处）
[ ] P1 #2 spec-writer 明确中断续扫规则
[ ] spec-writer 输出 v3 spec
[ ] doc-updater 更新 proposal.md / acceptance-scorecard 反映新对齐度
[ ] reviewer 启动 v3 spec 评审
[ ] implementer 接收 v3 spec + v4 prototype 启动实施
```

### 10.3 验证阶段同步

- 本报告应在 **Phase 3 Spec 修订阶段** 同步发布
- **实施前必须 100% 通过**（当前 93%，P1 决策后可达 100%）
- **P2 增补**可在实施过程中滚动更新

### 10.4 与其他模块的对照

| 模块 | 对齐度 | 状态 |
|------|:-:|------|
| 02-asset-management | **93%** | CONDITIONAL_PASS（本次验证）|
| 03-default-asset-mount | 待验证 | 下一轮 |
| 06-tag-system | 待验证 | 后续 |

---

## 11. 附录

### 11.1 验证输入清单

**Spec 文件**（5 份）：
- `docs/specs/changes/02-asset-management/specs/c2-scanner/spec.md`
- `docs/specs/changes/02-asset-management/specs/c5-gallery/spec.md`
- `docs/specs/changes/02-asset-management/specs/c8-search-filter/spec.md`
- `docs/specs/changes/02-asset-management/specs/c9-favorites/spec.md`（边界）
- `docs/specs/changes/02-asset-management/specs/c10-batch/spec.md`（边界）

**v4 原型文件**（14 份 + 1 README + 1 交互树）：
- `prototypes/README.md`（索引）
- `prototypes/UI-INTERACTION-TREE.md`（设计基础）
- `prototypes/assets-module-view.md`（主视图）
- `prototypes/sidebar-explorer.md`（Sidebar 资源 Tab）
- `prototypes/sidebar-filter.md`（Sidebar 筛选 Tab）
- `prototypes/lightbox.md`（Lightbox 全屏预览）
- `prototypes/metadata-sidebar.md`（元数据侧边栏）
- `prototypes/scan-states.md`（8 种扫描状态）
- `prototypes/batch-states.md`（4 种批量状态）
- `prototypes/empty-states.md`（9 种空状态）
- `prototypes/responsive-breakpoints.md`（3 档断点）
- `prototypes/keyboard-shortcuts.md`（7 类快捷键）
- `prototypes/context-menus.md`（4 类右键菜单）
- `prototypes/default-mount-states.md`（6 种默认挂载点状态）
- `prototypes/assets-page.md`（已废弃，参考）
- `prototypes/gallery.md`（已废弃，参考）

**参考文档**（2 份）：
- `proposal.md`（10 capabilities 权威定义）
- `docs/standards/module-integration.md §7`（响应式 + 紧凑 UI 条款）

### 11.2 验证方法学

1. **提取**：从每个 spec.md 提取所有 BDD Scenario 标题和 Given/When/Then
2. **扫描**：从每个原型提取所有视觉/交互元素（ASCII 框图 + 交互表 + 状态表）
3. **交叉**：为每个 Scenario 在原型中找证据
4. **判定**：4 类差异（类型 1 spec 模糊 / 类型 2 spec 漏写 / 类型 3 原型漏做 / 类型 4 冲突）
5. **定级**：🔴 P0 阻塞 / 🟡 P1 体验 / 🟢 P2 细节
6. **汇总**：覆盖率矩阵 + 严重度排序

### 11.3 不修改约束

本报告生成过程中：
- ❌ 未修改任何 spec.md
- ❌ 未修改任何原型文件
- ❌ 未修改状态卡 / proposal / 标准
- ❌ 未委派子代理
- ❌ 未读取 .docindex.json / .docmap.json / DOCSMAP.md

仅新增文件：`docs/specs/changes/02-asset-management/reports/spec-vs-prototype-alignment.md`（本报告）

---

## 12. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-10 | **初始版本** — 5 spec × 14 原型 v4 验证完成，整体对齐度 93%，CONDITIONAL_PASS |
