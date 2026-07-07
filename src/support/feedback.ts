// src/support/feedback.ts
// 纯数据层：类型定义 + 环形缓冲 + 诊断包构建/序列化
//
// ponytail: 环形缓冲 FIFO max 20, 去重 Map max 50, 3s 窗口 | 触发条件: 诊断反馈系统 | 添加日期: 2026-07-06

// ── 类型定义 ──

/** 事故记录 */
export interface FeedbackIncident {
  timestamp: string;        // ISO 8601
  level: 'error' | 'warning' | 'info';
  source: 'api' | 'react' | 'unhandledrejection' | 'manual';
  method?: string;          // HTTP 方法（api 来源）
  url?: string;             // 请求 URL（api 来源）
  status?: number;          // HTTP 状态码
  code?: number;            // 后端错误码
  message: string;          // 用户可读消息
  stack?: string;           // 原始错误堆栈
  requestId?: string;       // 后端返回的 request_id
}

/** 诊断包 */
export interface FeedbackBundle {
  app: string;
  version: string;
  generated_at: string;
  incident_count: number;
  incidents: FeedbackIncident[];
}

// ── 模块级闭包 ──

/** 环形缓冲：最多 20 条，FIFO 淘汰 */
let recentIncidents: FeedbackIncident[] = [];

/** 去重 Map：key = `${method}:${url}:${status}`, value = 最近展示时间戳 */
const recentShown: Map<string, number> = new Map();

/** 去重窗口（毫秒） */
const DEDUP_WINDOW_MS = 3000;

/** 去重 GC 阈值（毫秒） */
const DEDUP_GC_THRESHOLD_MS = 5000;

/** 去重 Map 上限 */
const DEDUP_MAP_MAX_SIZE = 50;

/** 环形缓冲上限 */
const RING_BUFFER_MAX = 20;

// ── 公开函数 ──

/**
 * 记录事故（自动附加 timestamp）
 * 返回完整的 FeedbackIncident（含 timestamp）
 */
export function recordIncident(incident: Omit<FeedbackIncident, 'timestamp'>): FeedbackIncident {
  const full: FeedbackIncident = {
    ...incident,
    timestamp: new Date().toISOString(),
  };

  recentIncidents.push(full);
  // FIFO 淘汰
  if (recentIncidents.length > RING_BUFFER_MAX) {
    recentIncidents.shift();
  }

  return full;
}

/**
 * 查看近期事故（返回只读副本）
 */
export function peekRecentIncidents(): readonly FeedbackIncident[] {
  return [...recentIncidents];
}

/**
 * 检查是否应跳过通知（去重逻辑）
 * 返回 true 表示应跳过（已在去重窗口内）
 */
export function shouldSkipNotification(key: string): boolean {
  const lastShown = recentShown.get(key);
  if (lastShown !== undefined && Date.now() - lastShown < DEDUP_WINDOW_MS) {
    return true;
  }
  return false;
}

/**
 * 记录通知已展示
 */
export function markShown(key: string): void {
  recentShown.set(key, Date.now());

  // Map 上限保护
  if (recentShown.size > DEDUP_MAP_MAX_SIZE) {
    // 删除最旧条目
    let oldestKey = '';
    let oldestTime = Infinity;
    for (const [k, t] of recentShown) {
      if (t < oldestTime) {
        oldestTime = t;
        oldestKey = k;
      }
    }
    if (oldestKey) {
      recentShown.delete(oldestKey);
    }
  }

  // 异步 GC：清除距今 > 5s 的条目
  scheduleDedupGC();
}

let gcScheduled = false;

function scheduleDedupGC(): void {
  if (gcScheduled) return;
  gcScheduled = true;

  // 使用 setTimeout 异步清理，避免阻塞当前调用
  setTimeout(() => {
    const now = Date.now();
    for (const [key, timestamp] of recentShown) {
      if (now - timestamp > DEDUP_GC_THRESHOLD_MS) {
        recentShown.delete(key);
      }
    }
    gcScheduled = false;
  }, 0);
}

/**
 * 生成去重 key
 */
export function buildDedupKey(method: string, url: string, status: number): string {
  return `${method}:${url}:${status}`;
}

/**
 * 生成诊断包
 */
export function buildFeedbackBundle(appVersion: string): FeedbackBundle {
  return {
    app: 'AIGC Media Hub',
    version: appVersion,
    generated_at: new Date().toISOString(),
    incident_count: recentIncidents.length,
    incidents: [...recentIncidents].slice(-20), // 最近 20 条
  };
}

/**
 * 序列化诊断包为 Markdown 文本
 * Invariant I3: 不包含敏感字段（token/password/key/secret 等）
 */
export function serializeBundleToText(bundle: FeedbackBundle): string {
  const lines: string[] = [];

  lines.push(`${bundle.app} v${bundle.version} 诊断包`);
  lines.push(`生成时间: ${bundle.generated_at}`);
  lines.push(`事故数: ${bundle.incident_count}`);
  lines.push('');

  for (const incident of bundle.incidents) {
    const levelTag = `[${incident.level.toUpperCase()}]`;
    lines.push(`## ${levelTag} ${incident.timestamp} — ${incident.source}`);

    if (incident.method && incident.url) {
      lines.push(`请求: ${incident.method} ${incident.url}`);
    }
    if (incident.status !== undefined) {
      lines.push(`状态码: ${incident.status}`);
    }
    if (incident.code !== undefined && incident.code > 0) {
      lines.push(`错误码: ${incident.code}`);
    }
    if (incident.requestId) {
      lines.push(`请求ID: ${incident.requestId}`);
    }
    lines.push(`消息: ${incident.message}`);

    if (incident.stack) {
      lines.push(`堆栈: ${incident.stack}`);
    }

    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

/**
 * 清空缓冲（仅测试用）
 * @internal
 */
export function _resetForTest(): void {
  recentIncidents = [];
  recentShown.clear();
  gcScheduled = false;
}
