// ── JSONViewer (T16 P0 — JSON 折叠/语法高亮) ──
// 轻量级 JSON viewer: 折叠/展开节点 + 语法高亮(字符串/数字/布尔/null/键)
//
// ponytail: 零外部依赖,自实现折叠 | 触发条件: 需要 JSONPath 查询/搜索时换库
// 添加日期: 2026-07-16

import { useState, useMemo } from 'react';

export interface JSONViewerProps {
  data: unknown;
  /** 初始展开深度 (默认 2) */
  initialDepth?: number;
  /** 根节点 testid */
  testId?: string;
  /** 节点 key 名（仅在父容器调用时传入） */
  nodeKey?: string;
  /** 当前嵌套深度（内部使用） */
  depth?: number;
}

const TYPE_COLOR: Record<string, string> = {
  string: 'text-green-600',
  number: 'text-blue-600',
  boolean: 'text-purple-600',
  null: 'text-gray-500',
  key: 'text-sky-700',
};

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** T16 P0: JSON 折叠/语法高亮查看器
 *  - 缩进展示嵌套对象/数组
 *  - 每层可展开/折叠
 *  - 语法高亮: string(绿)/number(蓝)/boolean(紫)/null(灰)
 */
export function JSONViewer({
  data,
  initialDepth = 2,
  testId = 'json-viewer',
  nodeKey,
  depth = 0,
}: JSONViewerProps) {
  const [expanded, setExpanded] = useState(depth < initialDepth);

  const isContainer = Array.isArray(data) || isObject(data);
  const containerIsArray = Array.isArray(data);
  const entryCount = isContainer
    ? containerIsArray
      ? (data as unknown[]).length
      : Object.keys(data as Record<string, unknown>).length
    : 0;

  const label = useMemo(() => {
    if (depth === 0) return null;
    return (
      <span className={TYPE_COLOR.key}>
        {nodeKey}
        <span className="text-gray-500">: </span>
      </span>
    );
  }, [depth, nodeKey]);

  if (!isContainer) {
    // 叶子节点
    let type: 'string' | 'number' | 'boolean' | 'bigint' | 'undefined' | 'symbol' | 'object' | 'function' | 'null' = typeof data as
      | 'string'
      | 'number'
      | 'boolean'
      | 'bigint'
      | 'undefined'
      | 'symbol'
      | 'object'
      | 'function';
    let display: string;
    if (data === null) {
      type = 'null';
      display = 'null';
    } else if (type === 'string') {
      display = `"${data as string}"`;
    } else {
      display = String(data);
    }
    return (
      <div
        className="font-mono text-xs leading-5"
        data-testid={`${testId}-leaf`}
        data-type={type}
      >
        <span className="ml-4 inline-block" />
        {label}
        <span className={TYPE_COLOR[type]}>{display}</span>
      </div>
    );
  }

  // 容器: 数组或对象
  const open = expanded;
  const openBracket = containerIsArray ? '[' : '{';
  const closeBracket = containerIsArray ? ']' : '}';

  return (
    <div
      className="font-mono text-xs leading-5"
      data-testid={`${testId}-${containerIsArray ? 'array' : 'object'}`}
      data-depth={depth}
    >
      <div className="flex items-start">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="mr-1 inline-block w-3 cursor-pointer text-slate-500 hover:text-slate-300"
          data-testid={`${testId}-toggle`}
          aria-expanded={open}
          aria-label={open ? '折叠' : '展开'}
        >
          {open ? '▾' : '▸'}
        </button>
        {label}
        <span className="text-gray-700">{openBracket}</span>
        {!open && (
          <span className="ml-1 text-gray-500" data-testid={`${testId}-collapsed-preview`}>
            {entryCount === 0 ? '' : ` ${entryCount} 项... `}
            {closeBracket}
          </span>
        )}
      </div>
      {open && (
        <div className="ml-4 border-l border-gray-200 pl-2">
          {entryCount === 0 ? (
            <div className="text-gray-500">空</div>
          ) : containerIsArray ? (
            (data as unknown[]).map((item, idx) => (
              <JSONViewer
                key={idx}
                data={item}
                initialDepth={initialDepth}
                testId={`${testId}-item-${idx}`}
                nodeKey={String(idx)}
                depth={depth + 1}
              />
            ))
          ) : (
            Object.entries(data as Record<string, unknown>).map(([k, v]) => (
              <JSONViewer
                key={k}
                data={v}
                initialDepth={initialDepth}
                testId={`${testId}-key-${k}`}
                nodeKey={k}
                depth={depth + 1}
              />
            ))
          )}
          <div className="text-gray-700">{closeBracket}</div>
        </div>
      )}
    </div>
  );
}
