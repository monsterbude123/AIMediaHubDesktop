---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 03-06-bottom-panel — 底部面板

> 纯产品规格，不包含技术实现细节。设计决策见 `design.md`。

---

## 1. 共享基础设施

### 1.1 底部可折叠多 Tab 面板容器

- **5-Tab 并列**：logs / terminal / output / problems / queue
- **高度可拖拽**：120px ~ 600px
- **集成位置**：00-02-app-shell 的 BottomPanel（C7 插槽）
- **状态管理**：`panelStore` 管理当前活跃 Tab

### 1.2 各面板独立维护

每个 Tab 内容作为独立模块开发，通过容器注册机制挂载。

---

## 2. 日志面板

### 2.1 SSE 实时日志流

- `useLogStream` hook：管理 SSE 连接、自动重连、缓冲区
- 日志按级别着色（error 红 / warn 黄 / info 蓝 / debug 灰）

### 2.2 LogFilterBar

| 组件        | 行为           |
| --------- | ------------ |
| source 按钮组 | 按日志来源过滤（后端/前端/插件）|
| 搜索过滤      | 文本搜索 + 正则模式切换 |

### 2.3 SseReconnectBanner

- SSE 断连时显示重连提示横幅
- 自动重连倒计时 + 手动重连按钮
- 重连成功后自动消失

### 2.4 视图状态

| 状态        | 触发条件      |
| --------- | --------- |
| loading   | 初始连接中     |
| streaming | SSE 流活跃   |
| idle      | 连接正常但无新日志 |
| error     | 连接失败/超时   |

---

## 3. 终端面板

- **Phase 1 占位**：不引入 xterm.js
- 展示占位 UI，提示"终端功能即将上线"
- 预留 Shell 命令执行接口（`executeCommand`），但不实现

---

## 4. 输出面板

- **Phase 1 占位**
- 展示占位 UI，提示"输出面板即将上线"
- 预留给任务执行输出 / AI 生成结果展示

---

## 5. 问题面板

### 5.1 诊断问题列表

- 消费 `00-03-diagnostic` 系统数据
- 问题卡片展示：level 图标、source、摘要、时间

### 5.2 过滤

| 过滤维度     | 选项                           |
| -------- | ---------------------------- |
| level    | error / warn / info / debug  |
| source   | 按诊断来源模块                      |
| resolved | 已解决 / 未解决 / 全部                |

### 5.3 单条操作

| 操作     | 行为         |
| ------ | ---------- |
| 查看详情   | 展开问题完整信息   |
| 标记已解决  | 更新 resolved 状态 |
| 删除     | 从列表中移除     |

### 5.4 批量操作

- 批量清除已解决问题
- ZIP 导出诊断包（收集所有问题 + 关联日志）

---

## 6. 不变量

| #   | 不变量            | 说明                  |
| --- | -------------- | ------------------- |
| 1   | Tab 切换不丢失滚动位置  | 切换 Tab 后返回，滚动位置恢复  |
| 2   | 面板高度在合法范围内     | 拖拽不超出 120-600px    |
| 3   | SSE 连接按需建立/关闭   | 仅在日志 Tab 活跃时建立连接   |
| 4   | 面板内容懒加载        | 非活跃 Tab 不渲染内容      |
| 5   | 问题面板数据与诊断系统同步  | 诊断系统新增问题实时反映到面板   |
| 6   | ZIP 导出完整性       | 导出包含所有选中问题及关联日志   |
