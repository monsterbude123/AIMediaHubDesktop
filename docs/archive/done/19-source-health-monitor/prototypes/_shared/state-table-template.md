# _shared/state-table-template.md — 状态表模板

> **目的**：为所有 change 的状态机设计提供统一的状态表模板
> **适用范围**：所有含状态机的 change（健康度 / 连接 / 同步 / 加载等）

---

## 1. 状态枚举表

| 状态 | 含义 | 视觉 | 用户可见提示 |
|------|------|------|-------------|
| `state_A` | 一句话描述 | 颜色 / 图标 / 文案 | 一句话 |
| `state_B` | 一句话描述 | 颜色 / 图标 / 文案 | 一句话 |
| `state_C` | 一句话描述 | 颜色 / 图标 / 文案 | 一句话 |

> **原则**：
> - 状态数 ≤ 5（多了考虑拆状态机）
> - 状态名用 snake_case 或 camelCase（与项目风格一致）
> - 每个状态必须有**可观察的视觉差异**（否则合并）

---

## 2. 状态转换表

| From | To | 触发条件 | 副作用 | 用户感知 |
|------|----|--------- |--------|----------|
| `state_A` | `state_B` | `xxx === yyy` | 调用 emit / 更新 store | 看到 xxx 变化 |
| `state_B` | `state_A` | `zzz > threshold` | 重置 lastSeenMs | 看到 xxx 恢复 |
| `state_C` | `state_A` | 手动 retry 成功 | banner 移除 | 异常消失 |

> **原则**：
> - 转换条件必须**明确无歧义**（不能有「自动」「应该」等模糊词）
> - 副作用必须列出（emit / banner / store / log）
> - 每个转换对应至少 1 个测试用例

---

## 3. 状态机不变量（Invariants）

> 状态机的**永真性质**，测试时必须验证

```
- Invariant 1: 任意状态 ∈ {A, B, C}，无第四态
- Invariant 2: A → C 仅当 condition_1
- Invariant 3: B → A 仅当 condition_2
- Invariant 4: 副作用幂等性（同条件 N 次触发仅 1 次副作用）
```

> **原则**：
> - Invariant 数量 ≤ 5
> - 每条必须**可被测试断言**（不能是「应该」「原则上」）
> - 与 spec.md §3 Invariants 一一对应

---

## 4. 边界条件表

| 边界 | 行为 | 测试覆盖 |
|------|------|---------|
| `value = 0` | 视为 healthy | ✅ |
| `value = threshold` | 归入 idle（边界值归后态） | ✅ |
| `value = max` | 同上 | ✅ |
| 首次进入 | 默认 state_A | ✅ |
| 网络断开 | 降级为 state_C（保守） | ✅ |
| 数据缺失 | 视为 state_A + console.warn | ✅ |

---

## 5. 错误处理决策表

| 错误场景 | 检测点 | 降级行为 | 恢复条件 |
|----------|--------|----------|----------|
| API 5xx | catch | state_C | 下次成功 |
| API 超时 | AbortController | state_C | 下次成功 |
| JSON 解析失败 | then | state_C + console.error | 下次成功 |
| 数据格式错误 | schema 校验 | state_C + toast 提示 | 用户修正 |

---

## 6. 状态测试矩阵

每个状态 + 每个转换至少 1 个测试：

| 状态 / 转换 | 测试类型 | 测试名 |
|------------|---------|--------|
| state_A 初始 | 单元 | `xxx.test.ts` |
| state_A → state_B | 单元 / E2E | `xxx.test.ts` / `e2e-1` |
| state_B → state_A | 单元 / E2E | `xxx.test.ts` / `e2e-2` |
| 边界 value = threshold | 单元 | `xxx.test.ts` |
| 错误降级 | 单元 | `xxx.test.ts` |

---

## 7. 19 change 引用示例

本 change 的状态表见 [../04-states.md §1](../04-states.md#1-source-健康度状态机)

直接复制本模板填充：

```markdown
## 1. Source 健康度状态枚举

| 状态 | 含义 | 视觉 | 用户可见提示 |
|------|------|------|-------------|
| `healthy` | 启动成功 + 当前活跃 | 🟢 绿点 | 无（默认） |
| `idle` | 启动成功 + 当前沉寂 | ⚫ 灰点 | Banner「AXUM 已沉寂 35s」 |
| `unhealthy` | 启动失败 | 🔴 红点 | Banner「SCANNER 启动失败」 |
```

---

## 8. 填写要求

- ✅ 所有状态必须有视觉差异
- ✅ 所有转换必须有明确触发条件
- ✅ 所有不变量必须可被测试断言
- ✅ 所有错误场景必须有降级行为
- ✅ 所有状态 + 转换必须有对应测试

---

## 9. 反例（不要这样写）

❌ 状态名模糊：「正常」「异常」「未知」
❌ 转换条件歧义：「自动恢复」「可能失败」
❌ 不变量不可测：「应该没问题」
❌ 错误无降级：「报错给用户看就行」
