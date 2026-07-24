// ModelSidebar — 模型浏览器侧边栏
// 完全对齐原型: models.html L238-352

import { useState } from 'react';
import { ChevronDown, ChevronRight, Folder, File, Search, Package } from 'lucide-react';

interface TreeNode {
  id: string;
  label: string;
  type: 'folder' | 'file';
  children?: TreeNode[];
  count?: number;
  color?: string;
}

// ponytail: mock 树形数据，待后端 API 支持后替换
// 添加日期：2026-07-21
const MOCK_TREE: TreeNode[] = [
  {
    id: 'checkpoints',
    label: 'Checkpoints',
    type: 'folder',
    color: 'text-state-info',
    count: 12,
    children: [
      {
        id: 'sd15',
        label: 'SD 1.5',
        type: 'folder',
        color: 'text-state-info',
        count: 4,
        children: [
          { id: 'rv5', label: 'realisticVision_v5.safetensors', type: 'file' },
          { id: 'mmr7', label: 'majicmixRealistic_v7.safetensors', type: 'file' },
          { id: 'cr41', label: 'cyberrealistic_v4.1.safetensors', type: 'file' },
          { id: 'ar18', label: 'absolutereality_v1.8.safetensors', type: 'file' },
        ],
      },
      {
        id: 'sdxl',
        label: 'SDXL',
        type: 'folder',
        color: 'text-state-info',
        count: 5,
        children: [
          { id: 'dsxl2', label: 'dreamshaperXL_v2.safetensors', type: 'file' },
          { id: 'jxl9', label: 'juggernautXL_v9.safetensors', type: 'file' },
          { id: 'sdxl1', label: 'sd_xl_base_1.0.safetensors', type: 'file' },
          { id: 'axl31', label: 'animagineXL_v3.1.safetensors', type: 'file' },
          { id: 'txl1', label: 'turboVisionXL_v1.safetensors', type: 'file' },
        ],
      },
      {
        id: 'flux',
        label: 'FLUX',
        type: 'folder',
        color: 'text-state-info',
        count: 3,
      },
    ],
  },
  {
    id: 'lora',
    label: 'LoRA',
    type: 'folder',
    color: 'text-state-warning',
    count: 28,
    children: [
      {
        id: 'lora-style',
        label: '风格',
        type: 'folder',
        color: 'text-state-warning',
        count: 15,
      },
      {
        id: 'lora-character',
        label: '人物',
        type: 'folder',
        color: 'text-state-warning',
        count: 8,
      },
      {
        id: 'lora-scene',
        label: '场景',
        type: 'folder',
        color: 'text-state-warning',
        count: 5,
      },
    ],
  },
  {
    id: 'vae',
    label: 'VAE',
    type: 'folder',
    color: 'text-state-success',
    count: 3,
  },
  {
    id: 'controlnet',
    label: 'ControlNet',
    type: 'folder',
    color: 'text-state-info',
    count: 6,
  },
  {
    id: 'embeddings',
    label: 'Embeddings',
    type: 'folder',
    count: 4,
  },
];

function TreeItem({ node, depth = 0 }: { node: TreeNode; depth?: number }) {
  const [expanded, setExpanded] = useState(depth < 2);
  const hasChildren = node.children && node.children.length > 0;
  const paddingLeft = depth * 16 + 12;

  return (
    <div>
      <div
        className="flex items-center h-5 cursor-pointer hover:bg-accent"
        style={{ paddingLeft }}
        onClick={() => hasChildren && setExpanded(!expanded)}
      >
        {hasChildren ? (
          expanded ? (
            <ChevronDown className="w-3 h-3 mr-1 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 mr-1 shrink-0" />
          )
        ) : (
          <span className="w-3 mr-1 shrink-0" />
        )}
        {node.type === 'folder' ? (
          <Folder className={`w-3.5 h-3.5 mr-1.5 shrink-0 ${node.color ?? 'text-muted-foreground'}`} />
        ) : (
          <File className="w-3 h-3 mr-1.5 shrink-0" />
        )}
        <span className="text-xs truncate flex-1">{node.label}</span>
        {node.count != null && (
          <span className="text-[10px] text-muted-foreground shrink-0 ml-auto">{node.count}</span>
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

// ponytail: mock 已安装列表，待后端 API 支持后替换
const MOCK_INSTALLED = [
  { id: 'inst-1', name: 'dreamshaperXL_v2', size: '6.47 GB' },
  { id: 'inst-2', name: 'realisticVision_v5', size: '2.1 GB' },
  { id: 'inst-3', name: 'majicmixRealistic_v7', size: '1.8 GB' },
];

export default function ModelSidebar() {
  const [sidebarSearch, setSidebarSearch] = useState('');

  return (
    <>
      {/* 搜索框 */}
      <div className="shrink-0 px-3 py-2">
        <div className="flex items-center gap-1.5 rounded-md border border-border bg-input px-2">
          <Search className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="搜索模型..."
            className="bg-transparent text-xs outline-none w-full text-foreground placeholder:text-muted-foreground"
          />
        </div>
      </div>

      {/* 模型树 */}
      <div className="flex-1 overflow-y-auto py-2" data-scroll-region="sidebar">
        {MOCK_TREE.map((node) => (
          <TreeItem key={node.id} node={node} />
        ))}
      </div>

      {/* 已安装 Section */}
      <div className="shrink-0 border-t border-border">
        <div className="flex items-center h-7 px-3">
          <Package className="w-3.5 h-3.5 mr-1.5 shrink-0 text-muted-foreground" />
          <span className="text-xs font-medium text-foreground">已安装</span>
          <span className="ml-auto text-[10px] text-muted-foreground">共 {MOCK_INSTALLED.length} 个</span>
        </div>
        {MOCK_INSTALLED.map((m) => (
          <div
            key={m.id}
            className="flex items-center h-6 pl-7 pr-3 cursor-pointer hover:bg-accent text-muted-foreground"
          >
            <span className="text-xs truncate flex-1">{m.name}</span>
            <span className="text-[10px] text-muted-foreground ml-2">{m.size}</span>
            <ChevronRight className="w-3 h-3 ml-1 shrink-0" />
          </div>
        ))}
      </div>
    </>
  );
}
