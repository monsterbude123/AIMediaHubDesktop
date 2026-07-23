# 05-queue-platform — Checklist

> 验收清单 | 来源: spec.md §7 不变量 + define.md 5 Capabilities + contracts/ interaction-states.md

---

## 功能验收

### C1: QueuePlatformPage
- [ ] `/queue` 路由可访问，从 ActivityBar list-checks 图标进入
- [ ] 三栏布局：Sidebar(256px) + TaskList(flex-1) + RightPanel(384px)
- [ ] 挂载时 SSE 连接建立 (`/api/tasks/stream`)，卸载时关闭
- [ ] SseReconnectBanner 断连时黄色滑入，3 次自动重连后红色

### C2: QueueSidebar
- [ ] 6 个 CategoryItem 含正确状态图标 + 计数 badge
- [ ] 计数从 queueStore.tasks 实时派生，状态变化时更新
- [ ] 选中 category → 设置 statusFilter → TaskList 按状态过滤
- [ ] StatsSection 三行统计（今日完成/成功率/平均耗时）数值正确
- [ ] MiniBarChart 7 天柱状图（纯 CSS，无库依赖）

### C3: TaskCard ×4 Variants
- [ ] running 卡片：进度条(AIGC绿/普通蓝 h=6px) + 暂停/取消按钮
- [ ] pending 卡片：序号badge #1~#5 + 等待时间
- [ ] completed 卡片：绿色对勾 + 耗时
- [ ] failed 卡片：红色错误描述(truncate) + 重试按钮
- [ ] paused 卡片：⏸️ 暂停态进度 + 恢复/取消
- [ ] cancelling 卡片：spinner + 按钮 disabled
- [ ] model-download 特殊列：speed + ETA（仅 kind='model'）
- [ ] diagnostic 特殊列：Level + Source（仅 kind='diagnostic'）
- [ ] 选中态：左侧 2px 绿色边框 + 浅绿背景（primary-muted）

### C4: TaskList + ModuleViewSwitcher
- [ ] ≥50 条任务启用 react-virtuoso 虚拟滚动，界面 ≥55 FPS
- [ ] StickySectionHeader 粘性定位 + 展开/折叠 + 计数正确
- [ ] 折叠状态 sessionStorage 持久化（会话级）
- [ ] 3 视图模式切换：grouped ↔ switcher ↔ mixed
- [ ] switcher 视图显示 ModuleSwitcher（4 module tab）
- [ ] mixed 视图每行左侧 ModuleTag（📋蓝/📦紫/📁绿/🔍橙）
- [ ] grouped 视图按 module→status 二级分组
- [ ] QueueToolbar 搜索/过滤/批量操作可用
- [ ] 5 态覆盖：Loading(Skeleton) / Empty(暂无活动任务) / Default(虚拟滚动) / Error(服务不可用+重试) / Boundary(truncate/不足一屏)
- [ ] 视图切换不影响已选中任务（RightPanel 保持）

### C5: RightPanel + ProgressRing
- [ ] 未选中任务显示空态（"选择一个任务查看详情"）
- [ ] 预览区 AIGC 任务显示图片，其他显示类型图标
- [ ] 属性列表 6 行正确映射 GenericTask 字段
- [ ] Prompt 原文区 AIGC 任务显示，其他隐藏
- [ ] ParameterTags 显示尺寸/Steps/CFG/采样器
- [ ] TimeSection 显示开始/结束/耗时
- [ ] ProgressRing SVG 环形进度动画(500ms ease-out) + 中心数字
- [ ] TaskLogSection ≤20 条 + 前端关键字过滤 + overflow scroll
- [ ] SSE 推送时 RightPanel 数据实时刷新

---

## 交互验收（interaction-states.md §1 05-queue 行）

- [ ] 默认态: TaskList 分组 + TaskCard 按状态渲染
- [ ] 悬停态: 卡片 hover 浅背景、StatusBar ViewSwitcher hover
- [ ] 激活态: 选中任务 → 绿色左边框 + RightPanel 加载详情
- [ ] 空态: "暂无活动任务" 居中
- [ ] 错误态: SSE 断连 → SseReconnectBanner 黄色滑入 + 3 次自动重连

## 批量操作验收

- [ ] 批量暂停全部: 乐观更新 running→paused + SSE 推送 confirmed
- [ ] 批量取消全部: 乐观更新 + SSE 推送后 confirmed
- [ ] 重试失败项: 逐条 retry API + failed→pending 转换
- [ ] 清空已完成: Confirm Dialog + POST clear + 卡片 fade-out 300ms
- [ ] 操作失败: rollback 恢复原状态 + Toast 提示原因

## 不变量验收（spec.md §7 — 9 条）

- [ ] I1: 排序持久化 — 刷新后排序方式保持（localStorage）
- [ ] I2: SSE 延迟 < 16ms — 单事件推送 ≤ 一帧
- [ ] I3: 乐观更新一致性 — snapshot/rollback 后状态一致
- [ ] I4: 空数据判定 — 无任务时展示空状态，不展示空列表
- [ ] I5: 切 Tab 关闭 SSE — 离开队列视图时 EventSource.close()
- [ ] I6: 状态机合法 — 所有转换符合 pending→running→completed/failed/cancelled/paused 定义
- [ ] I7: 视图状态互斥 — 同一时刻仅 grouped/switcher/mixed 之一生效
- [ ] I8: 跨模块命名空间隔离 — task/model/asset/diagnostic 事件/端点不冲突
- [ ] I9: localStorage key 唯一性 — `amh-task-platform` v2 不与系统其他模块冲突

## 性能验收

- [ ] 虚拟滚动 ≥55 FPS（100+ 任务）
- [ ] 进度条动画 CSS only，无 JS 开销
- [ ] SSE 事件 100ms 批量合并，不触发高频 re-render
- [ ] RightPanel 内容溢出独立滚动，不撑开页面

## 代码质量验收

- [ ] TypeScript strict mode 通过
- [ ] `eslint` 0 errors / 0 warnings
- [ ] 组件测试覆盖率 > 80%
- [ ] 无 `console.log` / `TODO` / `HACK` / `临时` / `workaround`
- [ ] 所有 TaskCard 变体 `npm run test -- -u` snapshot 生成
- [ ] 组件 Props 符合 `component-props.md` 纯展示模式
