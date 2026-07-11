# Closure Checklist: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: Phase 5.6 Closure-Define
> **设计**: [design.md](./design.md) ✅ Approved | **任务**: [tasks.md](./tasks.md) ✅ Approved
> **契约**: [contracts/](./contracts/) ✅ Approved (5 files + 12 contract test 100% pass)
> **日期**: 2026-07-11 | **目标**: 验证最小业务闭环链可工作
> **框架**: fullstack4traev7 V7 + strict.md Phase 5.6 门禁

---

## 最小业务闭环链

```
S1: 启动应用 → 等待 1.5s → 看到 LogFilterBar 10 source 圆点
S2: 启动失败 source → 圆点变红 + SourceHealthBanner 显示「启动失败」
S3: 运行时 → source 沉寂 30s+ → 圆点变灰 + Banner 显示「已沉寂 Xs」+ emit diagnostic 日志
S4: 用户调整阈值滑块 → 圆点状态实时变化 → 持久化生效
S5: 旧路径 /api/diagnostic/* 调用 → 301 重定向到 /api/diagnostics/* → 业务正常
S6: 圆点 hover → tooltip 显示「最后消息 / 沉寂时长 / 启动失败原因」
```

---

## P0 闭环步骤（缺一不可交付）

### 闭环 1: 启动联通 → 圆点显示（用户视角）

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:---:|
| 1.1 | **P0** | 启动应用（`pnpm tauri dev`）| 终端命令 | — | [ ] |
| 1.2 | **P0** | 等待 2s | 计时 | — | [ ] |
| 1.3 | **P0** | 截图 LogFilterBar（10 source 按钮）| Playwright screenshot | [prototypes/01-wireframes.md](./prototypes/01-wireframes.md) | [ ] |
| 1.4 | **P0** | 断言：10 source 全部有 2×2 圆点（绿/红/灰）| `getByTestId('source-health-dot-{source}')` × 10 | [spec §6.1](./spec.md) + [domain-models §1.3](./contracts/domain-models.md) | [ ] |
| 1.5 | **P0** | 断言：启动失败的 source（如 db）显示红点 | `getByTestId('source-health-dot-db')` className 包含 `source-health--unhealthy` | [validation-rules §3.2 SH-CONNECTIVITY-001](./contracts/validation-rules.md) | [ ] |
| 1.6 | **P0** | 联通 API 响应 < 200ms（健康路径）| `curl -w "%{time_total}"` | [spec §7.1 性能](./spec.md) | [ ] |

**P0 通过条件**: 圆点显示正确（10 个圆点 + 红点位置正确 + 无 undefined）

---

### 闭环 2: 沉寂检测 → 灰点 + Banner（用户视角）

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:---:|
| 2.1 | **P0** | 启动应用后，mock SCANNER source 停止输出日志（lastSeenMs 冻结在 t=1s）| 后端 mock 或 DevTools 拦截 | [events §1.1 INV-EV-01](./contracts/events.md) | [ ] |
| 2.2 | **P0** | 等待 35s（超过默认 30s 阈值）| 计时 | [domain-models §1.5 INV-SH-03](./contracts/domain-models.md) | [ ] |
| 2.3 | **P0** | 截图 LogFilterBar，验证 SCANNER 圆点变灰 | `getByTestId('source-health-dot-scanner')` className 包含 `source-health--idle` | [spec BDD-2](./spec.md) | [ ] |
| 2.4 | **P0** | 截图 SourceHealthBanner，验证显示「SCANNER 已沉寂 35s」| `getByText(/SCANNER.*已沉寂.*35s/)` | [spec §6.3](./spec.md) | [ ] |
| 2.5 | **P0** | 同一 source 60s 内仅 emit 1 次 diagnostic 日志（幂等性）| `curl /api/diagnostics/issues?source=manual` 计数 | [validation-rules §2.4 R4](./contracts/validation-rules.md) | [ ] |

**P0 通过条件**: 灰点 + banner 文字正确（"已沉寂 Xs" 文案 + 圆点 className 切换 + emit 幂等）

---

### 闭环 3: 配置变更 → 实时生效（用户视角）

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:---:|
| 3.1 | **P0** | 打开 SystemSettingsPage（`Ctrl+,` 或菜单入口）| Playwright click | [prototypes/05-handoff.md](./prototypes/05-handoff.md) | [ ] |
| 3.2 | **P0** | 找到「扩展 → 诊断 → 源健康度 → 源活跃度阈值」滑块 | `getByLabel(/源活跃度阈值/)` | [domain-models §2.5](./contracts/domain-models.md) | [ ] |
| 3.3 | **P0** | 拖动滑块到 5000ms（最低值）| Playwright fill 或 drag | [validation-rules §1.2.1](./contracts/validation-rules.md) | [ ] |
| 3.4 | **P0** | 等待 7s（> 5s 阈值）| 计时 | — | [ ] |
| 3.5 | **P0** | 截图，验证：之前活跃但 7s 无新消息的 source 全部变灰 | 10 source 圆点状态断言 | [spec BDD-3](./spec.md) | [ ] |
| 3.6 | **P0** | 刷新页面（`F5`），断言：阈值仍为 5000ms（持久化生效）| Playwright reload + check | [domain-models §2.4 INV-SHC-03](./contracts/domain-models.md) | [ ] |

**P0 通过条件**: 阈值实时生效（设置页修改 → UI 立即变化 + 刷新后保持）

---

### 闭环 4: 异常反馈 → diagnostic 日志（机器视角）

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:---:|
| 4.1 | **P0** | 启动应用后，mock AXUM 沉寂 35s | 后端 mock | [events §1.3](./contracts/events.md) | [ ] |
| 4.2 | **P0** | 等待 1s | 计时 | — | [ ] |
| 4.3 | **P0** | `curl GET /api/diagnostics/issues?source=manual` | curl 命令 | [api-contracts §2.2](./contracts/api-contracts.md) | [ ] |
| 4.4 | **P0** | 验证：响应中有 level=warning 的条目 + description 包含「AXUM 已沉寂 35s」| jq `.data[] | select(.description | contains("AXUM"))` | [domain-models §4.2](./contracts/domain-models.md) | [ ] |
| 4.5 | **P0** | 60s 后再次查询，断言：同一 source 无新 warn 条目（幂等生效）| curl + 计数 | [validation-rules §2.4 R4](./contracts/validation-rules.md) | [ ] |

**P0 通过条件**: diagnostic 日志条目存在（描述正确 + level=warning + 60s 幂等窗口生效）

---

### 闭环 5: 18-diagnostic 双路由兼容（API 视角）

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:---:|
| 5.1 | **P0** | `curl -i http://localhost:1430/api/diagnostic/issues` | curl 命令 | [api-contracts §2.2 旧路径](./contracts/api-contracts.md) | [ ] |
| 5.2 | **P0** | 验证：返回 301 Moved Permanently | `HTTP/1.1 301` | [spec §5.2](./spec.md) | [ ] |
| 5.3 | **P0** | 验证：`Location: /api/diagnostics/issues` 响应头 | `-i` 输出 | [validation-rules §3.2 SH-LEGACY-301](./contracts/validation-rules.md) | [ ] |
| 5.4 | **P0** | 跟随重定向 `curl -i -L http://localhost:1430/api/diagnostic/issues` | curl 命令 | — | [ ] |
| 5.5 | **P0** | 验证：业务响应正常（JSON 格式正确）| jq `.data` | [18 contract §1.1](../../18-diagnostic-issues-api/contracts/api-contracts.md) | [ ] |
| 5.6 | **P0** | 对 4 个端点重复步骤 5.1-5.5：issues / issues/{id} / export | curl 多次 | [api-contracts §2.2-2.5](./contracts/api-contracts.md) | [ ] |

**P0 通过条件**: 旧路径 301 重定向（4 个端点全部 301 + Location 头正确 + 业务响应正常）

---

### 闭环 6: 圆点 hover tooltip（用户视角）

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:---:|
| 6.1 | **P0** | 启动应用，hover SCANNER 圆点 | Playwright hover | [prototypes/02-interactions.md](./prototypes/02-interactions.md) | [ ] |
| 6.2 | **P0** | 验证：tooltip 显示「最后消息: X秒前」| `getByText(/最后消息/)` | [spec §7.3 可观察性](./spec.md) | [ ] |
| 6.3 | **P0** | 等待 source 沉寂 35s 后再次 hover | 计时 + hover | — | [ ] |
| 6.4 | **P0** | 验证：tooltip 包含「已沉寂 35s」| `getByText(/沉寂.*35s/)` | [spec §7.3](./spec.md) | [ ] |
| 6.5 | **P0** | mock AXUM 启动失败后 hover AXUM 圆点 | 后端 mock + hover | — | [ ] |
| 6.6 | **P0** | 验证：tooltip 显示「启动失败: connection refused」| `getByText(/启动失败.*connection refused/)` | [spec §6.1 + BDD-1](./spec.md) | [ ] |

**P0 通过条件**: tooltip 文案正确（最后消息 / 沉寂时长 / 启动失败原因 三种文案均正确显示）

---

## P0 闭环全部通过 = Phase 6 Code 可启动

```
[ ] 闭环 1: 启动联通 → 圆点显示
[ ] 闭环 2: 沉寂检测 → 灰点 + Banner
[ ] 闭环 3: 配置变更 → 实时生效
[ ] 闭环 4: 异常反馈 → diagnostic 日志
[ ] 闭环 5: 18-diagnostic 双路由兼容
[ ] 闭环 6: 圆点 hover tooltip
```

**任一闭环 FAIL → 回到设计阶段（design.md / tasks.md）检查，不要直接进 Phase 6 Code**

---

## 闭环验证脚本（可选，一键验证）

```bash
# 启动应用（dev 服务）
& "C:\Program Files\Git\bin\bash.exe" -c "cd 'D:/workspace/ai-dev/AIGCMediaDesktop' && bash ./scripts/dev-service.sh start"
sleep 5

# 闭环 1: 启动联通验证
curl -w "Response time: %{time_total}s\n" -o /tmp/connectivity.json http://localhost:1430/api/diagnostics/connectivity
jq -e '.sources | keys | length == 10' /tmp/connectivity.json && echo "✅ 闭环 1: 10 source 完整"

# 闭环 5: 18-diagnostic 旧路径 301
curl -sI http://localhost:1430/api/diagnostic/issues | head -3 | grep -q "301" && \
  curl -sI http://localhost:1430/api/diagnostic/issues | grep -q "Location: /api/diagnostics/issues" && \
  echo "✅ 闭环 5: 旧路径 301 重定向"

# 闭环 4: diagnostic 日志（mock AXUM 沉寂后）
curl -s http://localhost:1430/api/diagnostics/issues | \
  jq '.data[] | select(.description | contains("AXUM 已沉寂"))' | \
  grep -q "level.*warning" && echo "✅ 闭环 4: diagnostic 日志存在"

# 闭环 2/3/6: 需 Playwright（E2E）
pnpm playwright test e2e-1-connectivity e2e-2-idle-detection e2e-3-threshold
```

---

## 非 P0（Phase 7+ 验证）

> 这些项不在 Phase 5.6 闭环内，Phase 7+（E2E + Review）验证。

- A11y（键盘导航 / 屏幕阅读器 / ARIA 标签）
- 性能压测（10 source × 5s 扫描 < 5ms / 1000 source 极限）
- 视觉回归（Storybook 截图对比 3 状态 + tooltip）
- 跨平台（Windows / macOS / Linux 圆点渲染一致性）
- 18-diagnostic M4 删除旧路径（v0.2 独立 change）
- 暗色 / 亮色主题切换（圆点对比度 ≥ 3:1）

---

## 完成标准

**全部 P0 闭环 ✅ + 全部 contract test 22 个 PASS + 全部单元测试 PASS + 全部 E2E PASS → 闭环完整 → 可交付 Phase 6 Code**

**当前状态**: [ ] 待验证（Checklist 已定义，等待 implementer 逐项验证）

---

## 关联文档

- [design.md](./design.md) — Phase 5 Plan 设计（D1-D8 + M1-M5 + 风险矩阵）
- [tasks.md](./tasks.md) — Phase 5 Plan 任务清单（29 任务 + 6 🔴RED）
- [spec.md](./spec.md) — 5 BDD + 3 Invariants + 4 E2E 场景
- [proposal.md](./proposal.md) — v2 决策基础（C1-C28 + M1-M5 + R1-R11）
- [contracts/](./contracts/) — 5 文件契约（api-contracts / domain-models / events / validation-rules / contract-tests）
- [prototypes/](./prototypes/) — 5 段必出原型
- [18-diagnostic-issues-api/](../../18-diagnostic-issues-api/) — 迁移源（4 端点）
- [15-bottom-panel-problems/](../../15-bottom-panel-problems/) — 15 contract 回流目标
