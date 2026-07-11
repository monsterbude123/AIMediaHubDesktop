# Prototypes: 07-diagnostic-feedback

> **Change**: 07-diagnostic-feedback  
> **Capability**: C0 — Diagnostic Feedback System  
> **产出日期**: 2026-07-06  
> **阶段**: Spec 原型补充（回退补档）

---

## 文件索引

| 文件 | 内容 | 关联 Spec Scenario |
|------|------|-------------------|
| [error-fallback.md](./error-fallback.md) | ErrorBoundary fallback 页面（路由级 + 全局兜底） | BDD S5 |
| [toast-feedback.md](./toast-feedback.md) | Toast 通知 + 复制诊断交互 | BDD S1, S3, S4 |

---

## 设计上下文

- **技术栈**: React 19 + Tailwind 4 + shadcn/ui + sonner
- **主题**: 深色（slate-950 背景 + slate-900 面板 + green-500 CTA）
- **ErrorBoundary 架构**: 路由级（包裹每个 Route）+ 全局兜底（包裹 App）
- **通知库**: sonner (toast)

---

## 原型层次

本目录产出为层次 1（ASCII 线框图）+ 层次 2（交互说明 + 样式说明）。
层次 3（配色/组件库/间距/动效）移交 ui-ux-pro-max 技能完成。
