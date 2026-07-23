// src/components/layout/SplitPane.tsx
// Phase 3: 分屏面板 — 纯展示组件，接收显式 Props
// 从 SplitRoot 中提取 SplitBranch 渲染逻辑

import { Fragment } from 'react';
import { PanelRightOpen, PanelLeftOpen, PanelBottomOpen } from 'lucide-react';
import type { SplitBranch, SplitNode } from '@shared/types/workbench';
import SplitResizeHandle from './SplitResizeHandle';

interface SplitPaneProps {
  split: SplitBranch;
  /** 渲染 Leaf 子节点 */
  renderLeaf: (child: SplitNode) => React.ReactNode;
  /** 渲染 Split 子节点（递归） */
  renderSplit: (child: SplitNode) => React.ReactNode;
  /** 获取 child 是否收起 */
  isCollapsed: (leafId: string) => boolean;
  /** 展开收起的面板 */
  onToggleCollapse: (leafId: string) => void;
  /** 更新分屏比例 */
  onSetSplitSizes: (splitId: string, sizes: number[]) => void;
}

export default function SplitPane({
  split,
  renderLeaf,
  renderSplit,
  isCollapsed,
  onToggleCollapse,
  onSetSplitSizes,
}: SplitPaneProps) {
  return (
    <div
      className="flex flex-1 overflow-hidden"
      style={{ flexDirection: split.direction === 'row' ? 'row' : 'column' }}
    >
      {split.children.map((child, i) => {
        const collapsed =
          child.type === 'leaf' && isCollapsed(child.id);

        return (
          <Fragment key={child.id}>
            <div
              className="flex flex-col overflow-hidden transition-[flex] duration-200 ease-out"
              style={
                collapsed
                  ? child.type === 'leaf'
                    ? split.direction === 'row'
                      ? { flex: '0 0 24px', width: '24px' }
                      : { flex: '0 0 24px', height: '24px' }
                    : { flex: split.sizes[i] ?? 1, flexBasis: 0 }
                  : { flex: split.sizes[i] ?? 1, flexBasis: 0 }
              }
            >
              {collapsed && child.type === 'leaf' ? (
                <CollapsedLeafRail
                  leafId={child.id}
                  title={child.tabs[0]?.title ?? '面板'}
                  direction={split.direction}
                  childIndex={i}
                  onExpand={onToggleCollapse}
                />
              ) : child.type === 'leaf' ? (
                renderLeaf(child)
              ) : (
                renderSplit(child)
              )}
            </div>
            {i < split.children.length - 1 && (
              <SplitResizeHandle
                splitId={split.id}
                childIndex={i}
                direction={split.direction === 'row' ? 'horizontal' : 'vertical'}
                sizes={split.sizes}
                onSetSplitSizes={onSetSplitSizes}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

// ── CollapsedLeafRail — 收起状态下的窄条 + 展开按钮 ──

interface CollapsedLeafRailProps {
  leafId: string;
  title: string;
  direction: 'row' | 'column';
  childIndex: number;
  onExpand: (leafId: string) => void;
}

function CollapsedLeafRail({ leafId, title, direction, childIndex, onExpand }: CollapsedLeafRailProps) {
  const isHorizontal = direction === 'row';
  const isLeftOrTop = childIndex === 0;
  const ExpandIcon = isHorizontal
    ? (isLeftOrTop ? PanelLeftOpen : PanelRightOpen)
    : (isLeftOrTop ? PanelBottomOpen : PanelRightOpen);

  if (isHorizontal) {
    return (
      <div className="flex flex-col items-center justify-start py-2 gap-2 w-6 h-full border-r border-border bg-card overflow-hidden">
        <button
          onClick={() => onExpand(leafId)}
          className="p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground shrink-0"
          aria-label={`展开 ${title}`}
          title={`展开 ${title}`}
        >
          <ExpandIcon className="w-3.5 h-3.5" />
        </button>
        <div
          className="text-[10px] text-muted-foreground whitespace-nowrap select-none"
          style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
        >
          {title}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-start px-2 gap-2 h-6 w-full border-b border-border bg-card overflow-hidden">
      <button
        onClick={() => onExpand(leafId)}
        className="p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground shrink-0"
        aria-label={`展开 ${title}`}
        title={`展开 ${title}`}
      >
        <ExpandIcon className="w-3.5 h-3.5" />
      </button>
      <span className="text-[10px] text-muted-foreground truncate select-none">{title}</span>
    </div>
  );
}
