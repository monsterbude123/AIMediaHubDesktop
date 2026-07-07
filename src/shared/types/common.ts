// src/shared/types/common.ts
// 与 Rust ApiResponse<T> 1:1 对齐

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiErrorDetail;
  warning?: ApiWarningDetail;
  request_id: string;
  page?: number;
  page_size?: number;
  total?: number;
}

export interface ApiErrorDetail {
  code: number;
  severity: 'critical' | 'error';
  message: string;
}

export interface ApiWarningDetail {
  code: number;
  message: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  version: string;
  db_connected: boolean;
  uptime_seconds?: number;
}

export interface Pagination {
  page: number;
  page_size: number;
}

export class ApiRequestError extends Error {
  readonly code: number;
  readonly severity: 'critical' | 'error' | 'warning' | 'info';
  readonly status: number;
  readonly requestId: string;

  constructor(params: {
    code: number;
    severity: string;
    message: string;
    status: number;
    requestId: string;
  }) {
    super(params.message);
    this.name = 'ApiRequestError';
    this.code = params.code;
    this.severity = params.severity as ApiRequestError['severity'];
    this.status = params.status;
    this.requestId = params.requestId;
  }
}
