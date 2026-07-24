// SidebarExplorer — 资源浏览器侧边栏
// 26-ui-redesign: 新增「智能收藏」+「标签维度」Section
// 完全对齐原型: assets.html L260-296

import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Star,
  Clock,
  AlertTriangle,
  Palette,
  User,
  Image,
  Plus,
} from 'lucide-react';

interface TreeNode {
  id: string;
  label: string;
  type: 'folder' | 'file';
  children?: TreeNode[];
  count?: number;
  color?: string;
}

// ponytail: mock 树形数据，待后端 API 支持嵌套目录后替换
// 添加日期：2026-07-21
const MOCK_TREE: TreeNode[] = [
  {
    id: 'root1',
    label: 'D:\\素材库',
    type: 'folder',
    color: 'text-primary',
    children: [
      {
        id: 'folder1',
        label: '项目 A',
        type: 'folder',
        color: 'text-primary',
        children: [
          { id: 'sub1', label: '风景素材', type: 'folder', count: 3 },
          { id: 'sub2', label: '人物素材', type: 'folder', count: 5 },
          { id: 'sub3', label: '下载缓存', type: 'folder' },
        ],
      },
    ],
  },
  {
    id: 'root2',
    label: 'E:\\Downloads',
    type: 'folder',
  },
];

// ponytail: mock 智能收藏数据，待后端 API 后替换
// 添加日期：2026-07-22
const SMART_COLLECTIONS = [
  { id: 'favorites', label: '收藏夹', count: 12, icon: Star },
  { id: 'recent', label: '最近 7 天', count: 89, icon: Clock },
  { id: 'untagged', label: '未标签', count: 34, icon: AlertTriangle },
] as const;

// ponytail: mock 标签维度数据，待后端 tag dimension API 后替换
// 添加日期：2026-07-22
const TAG_DIMENSIONS = [
  {
    id: 'style',
    label: '风格',
    icon: Palette,
    children: [
      { id: 'realistic', label: '写实', count: 156 },
      { id: 'anime', label: '二次元', count: 89 },
    ],
  },
  {
    id: 'character',
    label: '角色',
    icon: User,
    children: [
      { id: 'original', label: '原创角色', count: 32 },
      { id: 'fan', label: '同人角色', count: 15 },
    ],
  },
  {
    id: 'type',
    label: '类型',
    icon: Image,
    children: [
      { id: 'illustration', label: '插画', count: 55 },
      { id: 'photo', label: '照片', count: 20 },
    ],
  },
] as const;

function TreeItem({ node, depth = 0 }: { node: TreeNode; depth?: number }) {
  const [expanded, setExpanded] = useState(depth < 2);
  const hasChildren = node.children && node.children.length > 0;
  const paddingLeft = depth * 16 + 8;

  return (
    <div>
      <div
        className="flex items-center gap-1 py-1 cursor-pointer hover:bg-accent rounded-sm mx-1"
        style={{ paddingLeft }}
        onClick={() => hasChildren && setExpanded(!expanded)}
      >
        {hasChildren ? (
          expanded ? (
            <ChevronDown className="w-3 h-3 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0" />
          )
        ) : (
          <span className="w-3 shrink-0" />
        )}
        {expanded && hasChildren ? (
          <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${node.color ?? 'text-muted-foreground'}`} />
        ) : (
          <Folder className={`w-3.5 h-3.5 shrink-0 ${node.color ?? 'text-muted-foreground'}`} />
        )}
        <span className="text-xs truncate flex-1">{node.label}</span>
        {node.count != null && (
          <span className="text-[10px] text-muted-foreground shrink-0">{node.count}</span>
        )}
      </div>
      {expanded && hasChildren && (
        <div>
          {node.children!.map((child) => (
            <TreeItem key={child.id} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Section 头部 — 标题 + 添加按钮 */
function SectionHeader({ title, onAdd }: { title: string; onAdd?: () => void }) {
  return (
    <div className="flex items-center justify-between px-2 py-1.5">
      <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </span>
      {onAdd && (
        <button
          onClick={onAdd}
          className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          title={`添加到${title}`}
        >
          <Plus className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

/** 智能收藏行项 */
function SmartCollectionItem({
  item,
}: {
  item: (typeof SMART_COLLECTIONS)[number];
}) {
  const Icon = item.icon;
  return (
    <div className="flex items-center gap-1.5 px-2 py-1 mx-1 cursor-pointer hover:bg-accent rounded-sm text-xs">
      <Icon className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate flex-1">{item.label}</span>
      <span className="text-[10px] text-muted-foreground shrink-0">({item.count})</span>
    </div>
  );
}

/** 标签维度行项（可展开） */
function TagDimensionItem({
  dimension,
}: {
  dimension: (typeof TAG_DIMENSIONS)[number];
}) {
  const [expanded, setExpanded] = useState(false);
  const Icon = dimension.icon;

  return (
    <div>
      <div
        className="flex items-center gap-1.5 px-2 py-1 mx-1 cursor-pointer hover:bg-accent rounded-sm text-xs"
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? (
          <ChevronDown className="w-3 h-3 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="w-3 h-3 shrink-0 text-muted-foreground" />
        )}
        <Icon className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate flex-1">{dimension.label}</span>
      </div>
      {expanded && (
        <div>
          {dimension.children.map((child) => (
            <div
              key={child.id}
              className="flex items-center gap-1.5 py-1 mx-1 pl-8 pr-2 cursor-pointer hover:bg-accent rounded-sm text-xs"
            >
              <span className="truncate flex-1">{child.label}</span>
              <span className="text-[10px] text-muted-foreground shrink-0">
                ({child.count})
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SidebarExplorer() {
  return (
    <div className="flex-1 overflow-y-auto py-1 flex flex-col" data-scroll-region="sidebar">
      {/* ── Section 1: 目录树 ── */}
      {MOCK_TREE.map((node) => (
        <TreeItem key={node.id} node={node} />
      ))}

      {/* ── Section 2: 智能收藏 ── */}
      <div className="mt-2 border-t border-border/40 pt-1">
        <SectionHeader title="智能收藏" onAdd={() => {/* ponytail: 待接入添加收藏 dialog */}} />
        {SMART_COLLECTIONS.map((item) => (
          <SmartCollectionItem key={item.id} item={item} />
        ))}
      </div>

      {/* ── Section 3: 标签维度 ── */}
      <div className="mt-2 border-t border-border/40 pt-1">
        <SectionHeader title="标签维度" onAdd={() => {/* ponytail: 待接入添加维度 dialog */}} />
        {TAG_DIMENSIONS.map((dim) => (
          <TagDimensionItem key={dim.id} dimension={dim} />
        ))}
      </div>
    </div>
  );
}
