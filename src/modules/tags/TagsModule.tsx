// src/modules/tags/TagsModule.tsx
// 标签管理模块主视图 — C 级 → B 级升级
// 对齐: docs/standards/ui-component-guide.md §3.4

import { useState, useMemo, useCallback } from 'react';
import {
  FolderTree,
  Zap,
  Search,
  Plus,
  ListChecks,
  Filter,
  ChevronRight,
  ChevronDown,
  Tag,
  X,
  Pencil,
  Trash2,
} from 'lucide-react';

// ── 类型 ──

interface TagData {
  id: string;
  name: string;
  dimensionId: string;
  color: string;
  assetCount: number;
  autoRule: AutoRule | null;
  createdAt: string;
}

interface AutoRule {
  id: string;
  name: string;
  trigger: string;
  action: string;
  enabled: boolean;
}

interface Dimension {
  id: string;
  name: string;
  color: string;
  tags: string[];
}

// ── 示例数据 ──

const MOCK_DIMENSIONS: Dimension[] = [
  { id: 'dim-style', name: '风格', color: '#60A5FA', tags: ['tag-style-realistic', 'tag-style-anime', 'tag-style-oil', 'tag-style-watercolor', 'tag-style-sketch'] },
  { id: 'dim-theme', name: '主题', color: '#4ADE80', tags: ['tag-theme-landscape', 'tag-theme-portrait', 'tag-theme-architecture', 'tag-theme-animal'] },
  { id: 'dim-quality', name: '质量', color: '#FBBF24', tags: ['tag-quality-masterpiece', 'tag-quality-high', 'tag-quality-medium', 'tag-quality-low'] },
  { id: 'dim-source', name: '来源', color: '#C084FC', tags: ['tag-source-comfyui', 'tag-source-openai', 'tag-source-manual', 'tag-source-import'] },
];

const MOCK_TAGS: TagData[] = [
  { id: 'tag-style-realistic', name: '写实', dimensionId: 'dim-style', color: '#60A5FA', assetCount: 245, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-style-anime', name: '动漫', dimensionId: 'dim-style', color: '#C084FC', assetCount: 189, autoRule: { id: 'rule-001', name: 'ComfyUI 动漫模型自动标记', trigger: '模型文件包含 anime', action: '打标 动漫', enabled: true }, createdAt: '2026-07-11 14:20:00' },
  { id: 'tag-style-oil', name: '油画', dimensionId: 'dim-style', color: '#FBBF24', assetCount: 56, autoRule: null, createdAt: '2026-07-12 10:00:00' },
  { id: 'tag-style-watercolor', name: '水彩', dimensionId: 'dim-style', color: '#2DD4BF', assetCount: 34, autoRule: null, createdAt: '2026-07-13 08:30:00' },
  { id: 'tag-style-sketch', name: '素描', dimensionId: 'dim-style', color: '#94A3B8', assetCount: 22, autoRule: null, createdAt: '2026-07-14 16:00:00' },
  { id: 'tag-theme-landscape', name: '风景', dimensionId: 'dim-theme', color: '#4ADE80', assetCount: 312, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-theme-portrait', name: '人物', dimensionId: 'dim-theme', color: '#FB7185', assetCount: 267, autoRule: { id: 'rule-002', name: 'OpenAI 人像标记', trigger: 'prompt 包含 portrait', action: '打标 人物', enabled: true }, createdAt: '2026-07-11 11:15:00' },
  { id: 'tag-theme-architecture', name: '建筑', dimensionId: 'dim-theme', color: '#FB923C', assetCount: 98, autoRule: null, createdAt: '2026-07-15 09:45:00' },
  { id: 'tag-theme-animal', name: '动物', dimensionId: 'dim-theme', color: '#F472B6', assetCount: 45, autoRule: null, createdAt: '2026-07-16 13:20:00' },
  { id: 'tag-quality-masterpiece', name: '杰作', dimensionId: 'dim-quality', color: '#FBBF24', assetCount: 120, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-quality-high', name: '高质量', dimensionId: 'dim-quality', color: '#F59E0B', assetCount: 345, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-quality-medium', name: '中等', dimensionId: 'dim-quality', color: '#9CA3AF', assetCount: 180, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-quality-low', name: '低质量', dimensionId: 'dim-quality', color: '#6B7280', assetCount: 56, autoRule: { id: 'rule-003', name: '分辨率自动标记', trigger: '分辨率 < 512x512', action: '打标 低质量', enabled: true }, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-comfyui', name: 'ComfyUI', dimensionId: 'dim-source', color: '#22C55E', assetCount: 425, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-openai', name: 'OpenAI', dimensionId: 'dim-source', color: '#3B82F6', assetCount: 89, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-manual', name: '手动导入', dimensionId: 'dim-source', color: '#8B5CF6', assetCount: 134, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-import', name: '批量导入', dimensionId: 'dim-source', color: '#EC4899', assetCount: 67, autoRule: null, createdAt: '2026-07-10 09:00:00' },
];

// ── 工具 ──

function getDimensionName(id: string): string {
  return MOCK_DIMENSIONS.find((d) => d.id === id)?.name ?? id;
}

// ── 子组件 ──

function DimensionTreeNode({
  dimension,
  tags,
  expanded,
  onToggle,
  onTagClick,
  selectedTagId,
}: {
  dimension: Dimension;
  tags: TagData[];
  expanded: boolean;
  onToggle: () => void;
  onTagClick: (id: string) => void;
  selectedTagId: string | null;
}) {
  const tagCount = tags.length;

  return (
    <div>
      {/* 维度标题 */}
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-1.5 h-7 px-2 text-xs text-sidebar-foreground hover:bg-hover transition-colors"
      >
        {expanded ? (
          <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
        )}
        <span className="truncate flex-1 text-left font-medium">{dimension.name}</span>
        <span className="text-[10px] text-muted-foreground shrink-0">{tagCount} 标签</span>
      </button>

      {/* 标签列表 */}
      {expanded && (
        <div className="pl-5">
          {tags.map((tag) => (
            <button
              key={tag.id}
              onClick={() => onTagClick(tag.id)}
              className={`w-full flex items-center gap-1.5 h-6 px-2 text-xs transition-colors ${
                selectedTagId === tag.id
                  ? 'bg-accent text-foreground'
                  : 'text-sidebar-foreground hover:bg-hover'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: tag.color }}
              />
              <span className="truncate flex-1 text-left">{tag.name}</span>
              <span className="text-[10px] text-muted-foreground shrink-0">{tag.assetCount}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AutoRulePanel() {
  const rules = MOCK_TAGS.filter((t) => t.autoRule).map((t) => t.autoRule!);

  return (
    <div className="flex-1 overflow-y-auto p-3" data-scroll-region="sidebar">
      {rules.length === 0 ? (
        <div className="text-xs text-muted-foreground text-center py-8">
          暂无自动规则，去为标签添加自动标记规则吧
        </div>
      ) : (
        <div className="space-y-2">
          {rules.map((rule) => {
            const tag = MOCK_TAGS.find((t) => t.autoRule?.id === rule.id);
            return (
              <div key={rule.id} className="p-2 rounded bg-sidebar-accent border border-border-subtle">
                <div className="flex items-center gap-1.5 mb-1">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${rule.enabled ? 'bg-state-success' : 'bg-muted-foreground'}`}
                  />
                  <span className="text-xs font-medium text-sidebar-foreground">{rule.name}</span>
                </div>
                <div className="text-[10px] text-muted-foreground space-y-0.5">
                  <div>触发: {rule.trigger}</div>
                  <div>动作: {rule.action}</div>
                </div>
                {tag && (
                  <div className="mt-1.5">
                    <span
                      className="inline-block px-2 py-0.5 text-[10px] rounded-full"
                      style={{
                        backgroundColor: `${tag.color}1A`,
                        color: tag.color,
                      }}
                    >
                      {tag.name}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TagDetailPanel({ tag }: { tag: TagData }) {
  const dimensionName = getDimensionName(tag.dimensionId);
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-semibold text-foreground">标签详情</span>
        <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
          <X className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      </div>
      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* 标签名预览 */}
        <div className="flex justify-center py-4">
          <span
            className="px-4 py-2 rounded-full text-sm font-medium"
            style={{
              backgroundColor: `${tag.color}1A`,
              color: tag.color,
              border: `1px solid ${tag.color}33`,
            }}
          >
            {tag.name}
          </span>
        </div>

        {/* 属性列表 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">基本信息</h4>
          <div className="space-y-1.5">
            {[
              ['ID', tag.id],
              ['标签名', tag.name],
              ['维度', dimensionName],
              ['颜色', tag.color],
              ['关联资产', `${tag.assetCount} 个`],
              ['创建时间', tag.createdAt],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between text-xs">
                <span className="text-muted-foreground w-20">{label}</span>
                <span className="text-foreground flex-1 text-right font-mono text-[11px]">
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 自动规则 */}
        {tag.autoRule && (
          <div>
            <h4 className="text-[11px] text-muted-foreground mb-2">自动规则</h4>
            <div className="p-2 rounded bg-muted border border-border-subtle space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">规则名</span>
                <span className="text-foreground">{tag.autoRule.name}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">触发条件</span>
                <span className="text-foreground">{tag.autoRule.trigger}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">执行动作</span>
                <span className="text-foreground">{tag.autoRule.action}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">状态</span>
                <span className={tag.autoRule.enabled ? 'text-state-success' : 'text-muted-foreground'}>
                  {tag.autoRule.enabled ? '已启用' : '已禁用'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 关联资产 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">关联资产</h4>
          <div className="p-2 rounded bg-muted border border-border-subtle">
            <p className="text-xs text-muted-foreground">
              {tag.assetCount} 个资产使用此标签
            </p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="p-3 border-t border-border flex gap-2">
        <button className="flex-1 h-8 flex items-center justify-center gap-1.5 text-xs rounded-md border border-border hover:bg-accent">
          <Pencil className="w-3 h-3" />编辑
        </button>
        <button className="flex-1 h-8 flex items-center justify-center gap-1.5 text-xs rounded-md border border-border hover:bg-accent text-state-error">
          <Trash2 className="w-3 h-3" />删除
        </button>
      </div>
    </div>
  );
}

// ── 主组件 ──

export default function TagsModule() {
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'tree' | 'rules'>('tree');
  const [expandedDimensions, setExpandedDimensions] = useState<Set<string>>(
    new Set(MOCK_DIMENSIONS.map((d) => d.id))
  );
  const [search, setSearch] = useState('');
  const [dimensionFilter, setDimensionFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;

  const toggleDimension = (id: string) => {
    setExpandedDimensions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredTags = useMemo(() => {
    let tags = MOCK_TAGS;
    if (search) {
      const q = search.toLowerCase();
      tags = tags.filter((t) => t.name.toLowerCase().includes(q));
    }
    if (dimensionFilter !== 'all') {
      tags = tags.filter((t) => t.dimensionId === dimensionFilter);
    }
    return tags;
  }, [search, dimensionFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTags.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  if (safePage !== currentPage) {
    setCurrentPage(safePage);
  }
  const pagedTags = filteredTags.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    for (let i = 1; i <= totalPages; i++) pages.push(i);
    return pages;
  }, [totalPages]);

  const handleSearch = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearch(e.target.value);
      setCurrentPage(1);
    },
    [],
  );

  const handleDimensionChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      setDimensionFilter(e.target.value);
      setCurrentPage(1);
    },
    [],
  );

  const selectedTag = MOCK_TAGS.find((t) => t.id === selectedTagId) ?? null;

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <div className="w-64 shrink-0 border-r border-border bg-sidebar flex flex-col">
          <div className="h-9 shrink-0 flex items-center px-3 border-b border-border">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              标签管理
            </span>
          </div>
          {/* Tabs */}
          <div className="flex border-b border-border shrink-0">
            <button
              onClick={() => setSidebarTab('tree')}
              className={`flex-1 h-8 text-xs font-medium border-b-2 transition-colors flex items-center justify-center gap-1 ${
                sidebarTab === 'tree'
                  ? 'text-foreground border-primary'
                  : 'text-muted-foreground border-transparent'
              }`}
            >
              <FolderTree className="w-3 h-3" /> 维度树
            </button>
            <button
              onClick={() => setSidebarTab('rules')}
              className={`flex-1 h-8 text-xs font-medium border-b-2 transition-colors flex items-center justify-center gap-1 ${
                sidebarTab === 'rules'
                  ? 'text-foreground border-primary'
                  : 'text-muted-foreground border-transparent'
              }`}
            >
              <Zap className="w-3 h-3" /> 自动规则
            </button>
          </div>
          {/* Tab Content */}
          {sidebarTab === 'tree' ? (
            <div className="flex-1 overflow-y-auto py-1" data-scroll-region="sidebar">
              {MOCK_DIMENSIONS.map((dim) => {
                const tags = MOCK_TAGS.filter((t) => t.dimensionId === dim.id);
                return (
                  <DimensionTreeNode
                    key={dim.id}
                    dimension={dim}
                    tags={tags}
                    expanded={expandedDimensions.has(dim.id)}
                    onToggle={() => toggleDimension(dim.id)}
                    onTagClick={setSelectedTagId}
                    selectedTagId={selectedTagId}
                  />
                );
              })}
            </div>
          ) : (
            <AutoRulePanel />
          )}
        </div>

        {/* Center */}
        <div className="flex-1 min-w-0 flex flex-col bg-background overflow-hidden">
          {/* Toolbar */}
          <div className="h-10 shrink-0 flex items-center gap-2 px-3 border-b border-border bg-card">
            <div className="relative flex-1 max-w-64">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                className="w-full h-7 pl-7 pr-2 text-xs rounded-md bg-input border border-border text-foreground placeholder:text-muted-foreground"
                placeholder="搜索标签..."
                value={search}
                onChange={handleSearch}
              />
            </div>
            <button className="h-7 px-3 flex items-center gap-1.5 text-xs rounded-md bg-primary text-primary-foreground hover:bg-primary-hover">
              <Plus className="w-3.5 h-3.5" />新建标签
            </button>
            <button className="h-7 px-3 flex items-center gap-1.5 text-xs rounded-md border border-border hover:bg-accent text-muted-foreground">
              <ListChecks className="w-3.5 h-3.5" />批量标记
            </button>
            <div className="flex items-center gap-1 ml-auto">
              <Filter className="w-3.5 h-3.5 text-muted-foreground" />
              <select
                className="h-7 px-2 text-xs rounded-md bg-input border border-border text-foreground"
                value={dimensionFilter}
                onChange={handleDimensionChange}
              >
                <option value="all">全部维度</option>
                {MOCK_DIMENSIONS.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* TagsTable */}
          <div className="flex-1 overflow-y-auto" data-scroll-region="primary">
            {/* 表头 */}
            <div className="sticky top-0 z-10 grid grid-cols-[20%_12%_12%_14%_18%_12%_12%] h-8 bg-muted border-b border-border text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
              <div className="flex items-center px-3">标签名</div>
              <div className="flex items-center px-2">维度</div>
              <div className="flex items-center px-2">关联资产</div>
              <div className="flex items-center px-2">自动规则</div>
              <div className="flex items-center px-2">创建时间</div>
              <div className="flex items-center px-2">颜色</div>
              <div className="flex items-center px-2">操作</div>
            </div>
            {/* 行 */}
            {pagedTags.map((tag) => (
              <div
                key={tag.id}
                onClick={() => setSelectedTagId(tag.id)}
                className={`grid grid-cols-[20%_12%_12%_14%_18%_12%_12%] h-9 border-b border-border-subtle text-xs hover:bg-accent cursor-pointer transition-colors ${
                  selectedTagId === tag.id ? 'bg-accent' : ''
                }`}
              >
                <div className="flex items-center px-3 truncate">
                  <span
                    className="px-2 py-0.5 rounded-full text-[11px] font-medium truncate"
                    style={{
                      backgroundColor: `${tag.color}1A`,
                      color: tag.color,
                    }}
                  >
                    {tag.name}
                  </span>
                </div>
                <div className="flex items-center px-2 text-muted-foreground">
                  {getDimensionName(tag.dimensionId)}
                </div>
                <div className="flex items-center px-2 text-muted-foreground">
                  {tag.assetCount}
                </div>
                <div className="flex items-center px-2">
                  {tag.autoRule ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary-muted text-primary truncate">
                      {tag.autoRule.name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </div>
                <div className="flex items-center px-2 text-muted-foreground font-mono text-[10px]">
                  {tag.createdAt}
                </div>
                <div className="flex items-center px-2">
                  <span
                    className="w-4 h-4 rounded border border-border-subtle"
                    style={{ backgroundColor: tag.color }}
                  />
                </div>
                <div className="flex items-center px-2 gap-1">
                  <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
                    <Pencil className="w-3 h-3 text-muted-foreground" />
                  </button>
                  <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
                    <Trash2 className="w-3 h-3 text-muted-foreground" />
                  </button>
                </div>
              </div>
            ))}
            {filteredTags.length === 0 && (
              <div className="flex items-center justify-center py-20">
                <div className="text-center">
                  <Tag className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">暂无匹配的标签</p>
                </div>
              </div>
            )}
          </div>

          {/* Pagination Bar */}
          <div className="shrink-0 h-9 flex items-center justify-between px-3 border-t border-border bg-card">
            <span className="text-xs text-muted-foreground">
              共 {filteredTags.length} 个标签
            </span>
            <div className="flex items-center gap-1">
              <button
                className="w-6 h-6 flex items-center justify-center rounded text-xs border border-border hover:bg-accent text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                &lt;
              </button>
              {pageNumbers.map((n) => (
                <button
                  key={n}
                  onClick={() => setCurrentPage(n)}
                  className={`w-6 h-6 flex items-center justify-center rounded text-xs border transition-colors ${
                    safePage === n
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'border-border hover:bg-accent text-muted-foreground'
                  }`}
                >
                  {n}
                </button>
              ))}
              <button
                className="w-6 h-6 flex items-center justify-center rounded text-xs border border-border hover:bg-accent text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                &gt;
              </button>
            </div>
          </div>
        </div>

        {/* RightPanel: TagDetail */}
        {selectedTag && (
          <div className="w-96 shrink-0 border-l border-border bg-card">
            <TagDetailPanel tag={selectedTag} />
          </div>
        )}
      </div>
    </div>
  );
}

