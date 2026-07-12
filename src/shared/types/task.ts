// src/shared/types/task.ts
// 16-bottom-panel-queue: 任务域模型占位声明
// 消费方契约 — 05-task-queue 实施后用 import 替换
// 字段对齐 docs/modules/03-task-queue.md §4.1 + spec §6.1

/**
 * 7 状态联合类型（与 03-task-queue §3 状态机对齐 + cancelling 乐观更新过渡态）
 */
export type TaskStatus =
  | 'pending'      // ⏳ 等待中
  | 'running'      // 🔄 进行中
  | 'paused'       // ⏸ 已暂停
  | 'completed'    // ✅ 已完成
  | 'failed'       // ❌ 失败
  | 'cancelled'    // 🚫 已取消
  | 'cancelling';  // ⟳ 取消中（乐观更新过渡态，05 端可能不返回此值）

/** 4 优先级 */
export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

/**
 * 任务对象（与 03-task-queue.md §4.1 + spec §6.1 字段对齐）
 * 字段命名 camelCase（前端消费友好）
 */
export interface Task {
  /** 全局唯一任务 ID（UUID/nanoid） */
  id: string;
  /** 任务显示名（如 "图生图 · gen_01.png → AI 增强放大"） */
  name: string;
  /** 模型名称（如 "SD XL"） */
  model: string;
  /** 任务状态 */
  status: TaskStatus;
  /** 任务优先级 */
  priority: TaskPriority;
  /** 进度百分比，0-100 */
  progress: number;
  /** ISO 8601 创建时间 */
  createdAt: string;
  /** ISO 8601 开始时间（pending → running 时填充） */
  startedAt?: string;
  /** ISO 8601 完成时间（completed/failed/cancelled 时填充） */
  completedAt?: string;
  /** 失败原因（status='failed' 时填充） */
  errorMessage?: string;
  /** 产出资产 ID（status='completed' 时填充，用于跳 02 Lightbox） */
  resultAssetId?: string;
  /** 队列位置（status='pending' 时填充，1-based） */
  queuePosition?: number;
}
