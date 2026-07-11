// src/shared/stores/panelStore.types.ts
// 11-bottom-panel-shared 协调 change 落定的 TabDataSource<T> 共享抽象
// 12 / 13 / 14 / 15 / 16 各自实现，LogsView 是首个具体实现（LogsDataSource）

/**
 * BottomPanel 5 Tab 共享数据源抽象
 * - 11 协调 change 派生
 * - 12 (Logs) / 13 (Terminal) / 14 (Output) / 15 (Problems) / 16 (Queue) 各自实现
 */
export interface TabDataSource<T> {
  /**
   * 拉取历史数据
   * @param params - Tab 特定过滤参数（Logs 用 LogFilterParams；Terminal/Output/Problems/Queue 各自定义）
   * @returns Promise<T[]> - 倒序（最新在前）
   * @throws 当后端返回 5xx 时抛 ApiRequestError
   */
  fetch: (params?: Record<string, unknown>) => Promise<T[]>;

  /**
   * 订阅增量更新（SSE → EventSource → onUpdate）
   * @param onUpdate - 新条目回调（仅增量，不含历史）
   * @returns unsubscribe 函数
   * @throws EventSource 自身错误由 onUpdate 回调 + status 字段处理，不抛
   */
  subscribe: (onUpdate: (entry: T) => void) => () => void;

  /**
   * 可选：清空数据（仅 Logs / Problems / Queue 支持；Terminal / Output 不支持）
   * @returns Promise<void>
   * @throws 当后端返回 5xx 时抛 ApiRequestError
   */
  clear?: () => Promise<void>;
}
