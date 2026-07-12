// src/types/diagnostic.ts
// 15-bottom-panel-problems: DiagnosticIssue TS 类型镜像
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/domain-models.md §2-3
// ⛔ 字段定义权威源 = 18-diagnostic-issues-api，18 契约变更时须双向校准

/** 问题严重级别（18 提供，15 消费） */
export type IssueLevel = 'error' | 'warning' | 'info';

/** 问题来源（业务模块名，18 提供，15 消费） */
export type IssueSource =
  | 'api'
  | 'react'
  | 'scanner'
  | 'plugin'
  | 'manual'
  | 'unhandledrejection';

/** 诊断问题（18 提供，15 消费） */
export interface DiagnosticIssue {
  /** 后端唯一 ID */
  id: string;
  /** 问题等级 */
  level: IssueLevel;
  /** 来源标识 */
  source: IssueSource;
  /** 用户可读描述（≤ 200 字符） */
  description: string;
  /** ISO 8601 时间戳 */
  timestamp: string;
  /** 已解决标记 */
  resolved: boolean;
  /** 错误码（可选） */
  code?: number;
  /** 原始堆栈（可选） */
  stack?: string;
}

/** GET /api/diagnostics/issues 响应 */
export interface GetIssuesResponse {
  issues: DiagnosticIssue[];
  /** 过滤前总数 */
  total: number;
  /** 未解决数（StatusBar 计数来源，spec I3） */
  unresolved: number;
}

/** DELETE /api/diagnostics/issues/{id} 响应 */
export interface DeleteIssueResponse {
  deleted: 1;
}

/** DELETE /api/diagnostics/issues?resolved=true 响应 */
export interface DeleteResolvedResponse {
  /** 实际清除数 */
  deleted: number;
}

/** GET /api/diagnostics/export 响应（application/zip blob） */
export interface ExportIssuesResponse {
  /** 二进制 ZIP blob */
  blob: Blob;
  /** 从响应头解析出的文件名 */
  filename: string;
}
