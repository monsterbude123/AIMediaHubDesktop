// ── ModelsPage (V2 REDESIGN 修复 — 21 接入 + 缺失组件补齐) ──
// Phase A 6 闭环 mock-first → V2: 21 TaskPlatformView + TopTaskStatusBar + DependencyGraph + TagManagement
// Phase D BUG-C 修复 (2026-07-14): 移除 "mock 数据" 残留文案
// V2 REDESIGN 修复 (2026-07-15): 超前归档纠正
//   - 新增 TopTaskStatusBar (21 活跃任务状态栏)
//   - 新增 DependencyGraph 对话框
//   - TagPicker → TagManagementDialog (CRUD)
//   - [+] 菜单拆分为 4 子项
//   - 网格/列表双视图切换
// T13 P0 (2026-07-16): 3 视图模式 + 抽出 ModelList/ModelCard/ViewModeSwitcher
//   - grouped (按 model_type 分组) / list / grid
//   - 卡片 React.memo: 视图模式切换不重渲染卡片
// T17 P0 (2026-07-19): UI/UX 全面优化
//   - 「有重复」筛选 (GET /api/v1/models/duplicates + isDuplicate 标记)
//   - react-resizable-panels: 左列表 + 右详情可拖拽分隔
//   - 字号合规化 (text-[10px] → text-xs) 配合 ModelCard
// T19 P0 (2026-07-19): 详情面板改为 "默认收起 + 全屏 Drawer"
//   - 移除 react-resizable-panels (列表 25% / 详情 75% 拖拽模式废弃)
//   - 列表占父容器 100% 整宽 (无 PanelGroup 包裹)
//   - 详情用 DetailDrawer 组件 (fixed inset-y-0 right-0, translate 切换)
//   - 顶部 sticky 关闭按钮, 300ms ease-out transition
//   - 切换其他模型: 列表点击 → selectedModel 更新 → drawer 内容随之更新 (不收起)

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Search, LayoutGrid, List, ChevronDown, Download, Upload, AlertCircle, Plus, FolderSync } from 'lucide-react';
import {
  listModels,
  listDuplicates,
  startScan,
  getRecommend,
  archiveModel,
  restoreModel,
  submitDownload,
  patchModel,
  patchAuxiliaryFiles,
  syncModelMetadata,
  viewToModel,
} from './api-client';
import type { Model, ModelView, ModelType, Capability, Storage, DuplicateGroup } from './types';
import { ScannerDialog } from './ScannerDialog';
import { ModelDetailPanel } from './ModelDetailPanel';
import { TagManagementDialog } from './TagManagementDialog';
import { RecommendPanel } from './RecommendPanel';
import { ArchiveDialog } from './ArchiveDialog';
import { DownloadSubmitMini } from './DownloadSubmitMini';
import { DependencyGraph } from './DependencyGraph';
import { ApiKeysDialog } from './ApiKeysDialog';
import { DetailDrawer } from './DetailDrawer';
import TopTaskStatusBar from '../../components/bottom-panel/queue/TopTaskStatusBar';

// T13 P0: 抽出列表/卡片/视图切换组件（独立可测试）
import { ModelList } from './components/model-list/ModelList';
import type { ViewMode } from './components/model-list/ViewModeSwitcher';

const VALID_CAPABILITIES: Capability[] = [
  'text_to_image',
  'image_to_image',
  'inpainting',
  'outpainting',
  'text_to_video',
  'image_to_video',
  'video_to_video',
  'text_to_audio',
  'text_to_speech',
  'voice_conversion',
  'text_to_3d',
  'image_to_3d',
  'upscaling',
  'controlnet',
];

export function ModelsPage() {
  // L8 治本: state 用 ModelView (L7+ 标准),与 ModelList/ModelCard 对齐
  // selectedModel 仍用 @deprecated Model — ModelDetailPanel 旧组件需要 (L9 重构)
  const [models, setModels] = useState<ModelView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Phase D BUG-C: listModels 错误独立 state,避免被其他操作 error 覆盖
  const [listModelsError, setListModelsError] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<Model | null>(null);

  // 闭环 A
  const [showScanner, setShowScanner] = useState(false);
  // 闭环 C
  const [showTagManagement, setShowTagManagement] = useState(false);
  // 闭环 D
  const [showRecommend, setShowRecommend] = useState(false);
  // 闭环 E
  const [showArchive, setShowArchive] = useState(false);
  // 闭环 F
  const [showDownload, setShowDownload] = useState(false);
  // 依赖图
  const [showDependencyGraph, setShowDependencyGraph] = useState(false);
  // 磁盘使用
  const [showDiskUsage, setShowDiskUsage] = useState(false);
  // L6: API Key 管理 (C1)
  const [showApiKeys, setShowApiKeys] = useState(false);
  // 网格/列表视图 (T13 P0: 3 模式 grouped/list/grid)
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  // [+] 菜单
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  // Change #26: 页面内 Tab (模型管理 / 对比 / 分析)
  const [activeTab, setActiveTab] = useState<'models' | 'compare' | 'analyze'>('models');

  // B5-2: model_type 筛选 + 搜索(D-11 单值)
  const [modelTypeFilter, setModelTypeFilter] = useState<ModelType | 'all'>('all');
  // L6: storage 筛选 (C4 治本)
  const [storageFilter, setStorageFilter] = useState<Storage | 'all'>('all');
  // L6: 搜索带防抖 (C3 治本)
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  // T17 D-3: duplicate hashPrefix 集合 (Set<string>) — 用于 "有重复" chip 筛选
  const [duplicateIds, setDuplicateIds] = useState<Set<string>>(new Set());
  // T18: 完整重复组数据(用于详情面板重复项卡片)
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  // T17 D-3: "有重复" 筛选开关
  const [hasDuplicatesFilter, setHasDuplicatesFilter] = useState(false);
  // 批量操作选择
  const [selectedModelIds, setSelectedModelIds] = useState<Set<string>>(new Set());
  // 类型筛选下拉
  const [showTypeFilter, setShowTypeFilter] = useState(false);
  // 排序下拉
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  // 排序: 'name_asc' | 'name_desc' | 'date_desc' | 'size_desc'
  const [sortOrder, setSortOrder] = useState<string>('name_asc');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // L6 治本: 300ms 防抖 — 用户停止输入 300ms 后才真正发 API 请求
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [search]);

  // 6 chip + all = 7 个筛选项 (prototype model-list §10.4: all/checkpoint/lora/vae/llm/tts/embedding)
  const FILTER_CHIPS: Array<{ key: ModelType | 'all'; label: string }> = useMemo(
    () => [
      { key: 'all', label: '全部' },
      { key: 'checkpoint', label: 'Checkpoint' },
      { key: 'lora', label: 'LoRA' },
      { key: 'vae', label: 'VAE' },
      { key: 'llm', label: 'LLM' },
      { key: 'tts', label: 'TTS' },
      { key: 'embedding', label: 'Embedding' },
    ],
    []
  );

  // L6: 存储 chip (C4 治本 — 真实过滤)
  const STORAGE_CHIPS: Array<{ key: Storage | 'all'; label: string; color: string }> = useMemo(
    () => [
      { key: 'all', label: '全部存储', color: 'slate' },
      { key: 'hot', label: '🔥 热库', color: 'green' },
      { key: 'cold', label: '❄ 冷库', color: 'blue' },
      { key: 'external', label: '🔗 外部', color: 'amber' },
    ],
    []
  );

  const loadModels = useCallback(
    async (
      filter: ModelType | 'all' = modelTypeFilter,
      keyword: string = debouncedSearch,
      storage: Storage | 'all' = storageFilter
    ) => {
      setLoading(true);
      setListModelsError(null);
      try {
        const [data, dupResult] = await Promise.all([
          listModels({
            model_type: filter === 'all' ? null : filter,
            search: keyword || undefined,
            storage: storage === 'all' ? undefined : storage,
          }),
          // T17 D-3: 同步拉取重复组, 用于 "有重复" 筛选 + isDuplicate 标记
          listDuplicates().catch(() => ({ groups: [] })),
        ]);
        // B5-2 修复: 后端返回 { items, total, page, page_size },必须取 data.items
        // L8 治本: state 用 ModelView (L7+ 标准),与 ModelList/ModelCard 对齐
        setModels(data.items);
        // T17 D-3: 用 hashPrefix 匹配 (model view 不暴露 db id, 后端 duplicate groups 也不带 model.shortId 字段)
        const hashSet = new Set<string>();
        for (const g of dupResult.groups) {
          hashSet.add(g.hash_prefix);
        }
        setDuplicateIds(hashSet);
        // T18: 保存完整重复组(供详情面板重复项卡片)
        setDuplicateGroups(dupResult.groups);
        setListModelsError(null);
      } catch (e) {
        // Phase D BUG-C: 错误信息写到独立 listModelsError state
        const message = e instanceof Error ? e.message : String(e);
        setListModelsError(message);
        setError(null);
      } finally {
        setLoading(false);
      }
    },
    [modelTypeFilter, debouncedSearch, storageFilter]
  );

  useEffect(() => {
    loadModels(modelTypeFilter, debouncedSearch, storageFilter);
  }, [loadModels, modelTypeFilter, debouncedSearch, storageFilter]);

  // T17 D-3: 客户端二次过滤 — hasDuplicates chip 触发
  // 后端 listModels 不支持 has_duplicates 参数, 在前端用 duplicateIds Set<string> (hashPrefix) 过滤
  const displayModels = useMemo(() => {
    let result = hasDuplicatesFilter
      ? models.filter((m) => m.hashPrefix != null && duplicateIds.has(m.hashPrefix))
      : models;
    // 排序
    return [...result].sort((a, b) => {
      switch (sortOrder) {
        case 'name_desc': return b.displayName.localeCompare(a.displayName);
        case 'date_desc': return 0; // ponytail: date sort not yet supported by ModelView
        case 'size_desc': return 0;
        default: return a.displayName.localeCompare(b.displayName); // name_asc
      }
    });
  }, [models, hasDuplicatesFilter, duplicateIds, sortOrder]);

  const sortLabel: Record<string, string> = {
    name_asc: '名称 ↑',
    name_desc: '名称 ↓',
    date_desc: '日期 ↓',
    size_desc: '大小 ↓',
  };

  // 批量选择
  const selectAllModels = useCallback(() => {
    setSelectedModelIds(new Set(displayModels.map((m) => m.shortId)));
  }, [displayModels]);

  const clearSelection = useCallback(() => {
    setSelectedModelIds(new Set());
  }, []);

  const handleFilterClick = (filter: ModelType | 'all') => {
    setModelTypeFilter(filter);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
  };

  // 闭环 A: 扫描
  // Phase D BUG-2 修复 (2026-07-14): 不再立即 setShowScanner(false)
  //   - 修复前: handleScan 在 try 块前调用 setShowScanner(false),ScannerDialog 被卸载
  //            之后 startScan 抛错,ScannerDialog 内部 setState('error') 永远不会渲染
  //            → Playwright capture-scanner 04-error 截图失败
  //   - 修复后: 仅在 success 路径关闭 dialog;error 路径由 ScannerDialog 自己切到 error 状态
  //            并通过 onError 回调把错误信息传给父组件显示在 error-banner
  //            → ScannerDialog 保持挂载,5 状态机可正常切换 (idle→scanning→error/completed)
  const handleScan = async (paths: string[]) => {
    try {
      const resp = await startScan(paths);
      setError(null);
      // 1.5s 后刷新列表(dialog 保持显示,等 SSE completed 事件由 ScannerDialog 自己切到 completed)
      setTimeout(() => loadModels(), 1500);
      return resp;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };

  // Phase D BUG-2: ScannerDialog error 回调,把 ScannerDialog 内部捕获的错误
  // 同步到 ModelsPage 的 error banner(让用户在关闭 dialog 后仍能看到错误)
  const handleScannerError = (error: { code: number; message: string }) => {
    setError(`[Scanner ${error.code}] ${error.message}`);
  };

  // 闭环 B: 选择模型
  // L8: ModelList onSelect 给 ModelView,转 @deprecated Model 给 ModelDetailPanel
  const handleSelectModel = (view: ModelView) => {
    setSelectedModel(viewToModel(view));
  };

  // 闭环 C: 标签变更后刷新
  const handleTagChanged = useCallback(async () => {
    await loadModels();
  }, [loadModels]);

  // 闭环 D: 推荐
  const handleRecommend = async (caps: Capability[], minScore?: number) => {
    try {
      return await getRecommend(caps, minScore);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return { models: [], cache_hit: false };
    }
  };

  // 闭环 E: 归档
  const handleArchive = async () => {
    if (!selectedModel) return;
    setShowArchive(false);
    try {
      await archiveModel(selectedModel.id);
      await loadModels();
      setSelectedModel(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // 闭环 E: 恢复
  const handleRestore = async (id: number) => {
    try {
      await restoreModel(id);
      await loadModels();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // 闭环 F: 下载 — T21 (2026-07-19) 双模式 URL / Hash
  // 错误展示区分: Hash 不合法 (907005) / 算法不合法 (907006) / URL 不合法 (907004)
  // T23-B (2026-07-19): 返回 task_id (string) 供 DownloadSubmitMini 展示成功反馈
  const handleDownload = async (
    payload: import('./DownloadSubmitMini').DownloadPayload
  ): Promise<string | undefined> => {
    setShowDownload(false);
    try {
      const resp = await submitDownload(payload);
      setError(null);
      return resp.task_id;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (payload.mode === 'hash') {
        setError(`Hash 下载失败: ${message}`);
      } else {
        setError(`URL 下载失败: ${message}`);
      }
      return undefined;
    }
  };

  // L6 闭环 C2: 联网同步元数据
  const [success, setSuccess] = useState<string | null>(null);
  const handleSyncMetadata = async () => {
    if (!selectedModel) return;
    try {
      const resp = await syncModelMetadata(selectedModel.id, 'civitai');
      setError(null);
      setSuccess(`已提交同步任务 (${resp.task_id})`);
      // 5s 后自动清除成功提示
      setTimeout(() => setSuccess(null), 5000);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(`同步失败: ${message}`);
    }
  };

  return (
    <div
      className="flex h-full min-w-0 flex-col bg-background text-foreground"
      data-testid="models-page"
    >
      {/* Change #26: 页面内 Tab 栏 */}
      <div className="shrink-0 flex items-center gap-0 border-b border-border bg-card px-3">
        {([
          { key: 'models' as const, label: '模型管理' },
          { key: 'compare' as const, label: '对比' },
          { key: 'analyze' as const, label: '分析' },
        ]).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`relative h-9 px-3 text-xs font-medium transition-colors ${
              activeTab === tab.key
                ? 'text-foreground'
                : 'text-muted-foreground hover:text-subtle-foreground'
            }`}
            data-testid={`tab-${tab.key}`}
          >
            {tab.label}
            {activeTab === tab.key && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t" />
            )}
          </button>
        ))}
      </div>

      {/* 工具栏 — prototype models.html L373: h-10, bg-card, border-b */}
      <div className="sticky top-0 z-40 border-b border-border bg-card">
        <div className="flex h-10 items-center gap-2 px-3">
          {/* H2 标题 — V3-A 修复: 不应被 truncate, 需 shrink-0 防 flex 挤压 */}
          <h2
            data-testid="models-page-title"
            className="shrink-0 text-sm font-semibold text-foreground"
          >
            模型管理
          </h2>
          <div className="w-px h-4 bg-border mx-1" />
          {/* 搜索: w-56 */}
          <div className="relative w-56">
            <Search size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="搜索模型…"
              className="h-7 w-full rounded border border-border bg-input pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none"
              data-testid="models-search"
            />
          </div>

          {/* 视图切换: grid/list segmented */}
          <div className="flex rounded border border-border text-xs" data-testid="view-mode-toggle" role="group">
            {(['grid', 'list'] as ViewMode[]).map((mode, idx) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-2 py-1 ${
                  mode === 'grouped' ? '' : ''
                } ${
                  viewMode === mode
                    ? 'bg-primary-muted text-primary'
                    : 'bg-input text-muted-foreground'
                } ${idx === 0 ? 'rounded-l' : 'border-l border-border'}`}
                data-testid={`view-${mode}`}
              >
                {mode === 'grid' ? <LayoutGrid size={13} /> : <List size={13} />}
              </button>
            ))}
          </div>

          {/* 类型筛选下拉 */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTypeFilter(!showTypeFilter)}
              className="flex h-7 items-center gap-1 rounded border border-border bg-input px-2 text-xs text-subtle-foreground hover:text-foreground"
              data-testid="type-filter-dropdown"
            >
              <span>{modelTypeFilter === 'all' ? '全部类型' : FILTER_CHIPS.find((c) => c.key === modelTypeFilter)?.label || '全部类型'}</span>
              <ChevronDown size={12} />
            </button>
            {showTypeFilter && (
              <div className="absolute left-0 top-full z-50 mt-1 w-36 rounded border border-border bg-card shadow-lg">
                {FILTER_CHIPS.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => { handleFilterClick(chip.key); setShowTypeFilter(false); }}
                    className={`block w-full px-3 py-1.5 text-left text-xs ${
                      modelTypeFilter === chip.key ? 'bg-primary-muted text-primary' : 'text-foreground hover:bg-accent'
                    }`}
                    data-testid={`type-filter-option-${chip.key}`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 排序下拉 */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSortDropdown(!showSortDropdown)}
              className="flex h-7 items-center gap-1 rounded border border-border bg-input px-2 text-xs text-subtle-foreground hover:text-foreground"
              data-testid="sort-dropdown"
            >
              <span>{sortLabel[sortOrder] || '排序'}</span>
              <ChevronDown size={12} />
            </button>
            {showSortDropdown && (
              <div className="absolute left-0 top-full z-50 mt-1 w-28 rounded border border-border bg-card shadow-lg">
                {Object.entries(sortLabel).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => { setSortOrder(key); setShowSortDropdown(false); }}
                    className={`block w-full px-3 py-1.5 text-left text-xs ${
                      sortOrder === key ? 'bg-primary-muted text-primary' : 'text-foreground hover:bg-accent'
                    }`}
                    data-testid={`sort-option-${key}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1" />

          {/* Change #26: 添加模型按钮 */}
          <button
            type="button"
            className="flex h-7 items-center gap-1 rounded border border-border px-2 text-xs text-subtle-foreground hover:text-foreground"
            data-testid="btn-add-model"
          >
            <Plus size={13} />
            添加模型
          </button>

          {/* Change #26: 扫描目录按钮 */}
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="flex h-7 items-center gap-1 rounded border border-border px-2 text-xs text-subtle-foreground hover:text-foreground"
            data-testid="btn-scan-directory"
          >
            <FolderSync size={13} />
            扫描目录
          </button>

          {/* 扫描 CTA */}
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="flex h-7 items-center gap-1 rounded bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
            data-testid="btn-open-scanner"
          >
            <Search size={13} />
            扫描入库
          </button>

          {/* 下载 */}
          <button
            type="button"
            onClick={() => setShowDownload(true)}
            className="flex h-7 items-center gap-1 rounded border border-border px-2 text-xs text-subtle-foreground hover:text-foreground"
            data-testid="btn-open-download"
          >
            <Download size={13} />
            下载
          </button>

          {/* 重复检测 badge */}
          <button
            type="button"
            onClick={() => setHasDuplicatesFilter((v) => !v)}
            className={`flex h-7 items-center gap-1 rounded border px-2 text-xs ${
              hasDuplicatesFilter || duplicateIds.size > 0
                ? 'border-state-warning/30 bg-state-warning/10 text-state-warning'
                : 'border-border text-muted-foreground'
            }`}
            data-testid="duplicate-badge"
          >
            <AlertCircle size={12} />
            重复
            {duplicateIds.size > 0 && (
              <span className={`ml-0.5 rounded-full px-1 text-[10px] leading-4 ${
                hasDuplicatesFilter ? 'bg-state-warning text-background' : 'bg-state-warning/20'
              }`}>
                {duplicateIds.size}
              </span>
            )}
          </button>

          {/* 更多菜单：推荐 / API Key / +导入 */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPlusMenu(!showPlusMenu)}
              className="flex h-7 items-center rounded border border-border px-2 text-xs text-subtle-foreground hover:text-foreground"
              data-testid="btn-plus-menu"
            >
              + 导入
            </button>
            {showPlusMenu && (
              <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded border border-border bg-card text-sm text-foreground shadow-lg" data-testid="plus-menu-dropdown">
                <button type="button" onClick={() => { setShowDownload(true); setShowPlusMenu(false); }} className="block w-full px-3 py-2 text-left hover:bg-accent" data-testid="plus-download-civitai">
                  ⬇ 从 Civitai 下载
                </button>
                <button type="button" onClick={() => { setShowDownload(true); setShowPlusMenu(false); }} className="block w-full px-3 py-2 text-left hover:bg-accent" data-testid="plus-download-huggingface">
                  🤗 从 HuggingFace 下载
                </button>
                <button type="button" onClick={() => { setShowDownload(true); setShowPlusMenu(false); }} className="block w-full px-3 py-2 text-left hover:bg-accent" data-testid="plus-download-modelscope">
                  🏭 从 ModelScope 下载
                </button>
                <div className="border-t border-border" />
                <button type="button" onClick={() => { setShowRecommend(true); setShowPlusMenu(false); }} className="block w-full px-3 py-2 text-left hover:bg-accent" data-testid="plus-recommend">
                  ⭐ 智能推荐
                </button>
                <button type="button" onClick={() => { setShowApiKeys(true); setShowPlusMenu(false); }} className="block w-full px-3 py-2 text-left hover:bg-accent" data-testid="plus-api-keys">
                  🔑 API Key
                </button>
                <button type="button" onClick={() => { setShowScanner(true); setShowPlusMenu(false); }} className="block w-full px-3 py-2 text-left hover:bg-accent" data-testid="plus-add-local">
                  📁 添加本地路径
                </button>
                <div className="border-t border-border" />
                <button type="button" onClick={() => { setShowDiskUsage(true); setShowPlusMenu(false); }} className="block w-full px-3 py-2 text-left hover:bg-accent" data-testid="plus-disk-usage">
                  💾 磁盘使用
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 错误提示 (红色 banner) */}
        {error && (
          <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-400" data-testid="error-banner">
            ⚠ {error}
          </div>
        )}

        {/* L6: 成功提示 (绿色 banner) */}
        {success && (
          <div className="border-b border-green-500/30 bg-green-500/10 px-4 py-2 text-sm text-green-400" data-testid="success-banner">
            ✓ {success}
          </div>
        )}

        {/* 21 活跃任务状态栏 */}
        <TopTaskStatusBar moduleKind="model" onViewQueue={() => {}} />
      </div>

      {/* ImportDropZone — prototype models.html L399 */}
      <div className="mx-3 mt-2 flex h-10 items-center justify-center gap-2 rounded-md border border-dashed border-primary/30 bg-primary-muted text-xs text-muted-foreground">
        <Upload size={14} />
        <span>拖拽模型文件到此处导入</span>
        <span className="cursor-pointer underline hover:text-foreground">或点击选择文件</span>
      </div>

      {/* SourceModeSwitcher — prototype L406: 本地/CivitAI/HuggingFace */}
      <div className="mx-3 mt-2 flex rounded text-xs" data-testid="source-mode-switcher" role="group">
        {[
          { key: 'local', label: '本地模型' },
          { key: 'civitai', label: 'CivitAI 浏览' },
          { key: 'huggingface', label: 'HuggingFace 浏览' },
        ].map((opt, idx) => {
          const active = true; // 当前仅本地模型有数据
          return (
            <button
              key={opt.key}
              type="button"
              disabled={opt.key !== 'local'}
              className={`px-3 py-1.5 ${
                idx === 0 ? 'rounded-l' : ''
              } ${
                idx === 2 ? 'rounded-r' : ''
              } ${
                active
                  ? 'border border-primary/20 bg-primary-muted text-primary'
                  : 'border border-border bg-input text-muted-foreground'
              } ${opt.key !== 'local' ? 'opacity-50' : ''}`}
              data-testid={`source-mode-${opt.key}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* BatchOpsBar — prototype L422: 批量操作栏 */}
      {selectedModelIds.size > 0 && (
        <div className="mx-3 mt-2 flex h-8 items-center gap-2 rounded-md border border-border bg-accent/50 px-2 text-xs" data-testid="batch-ops-bar">
          <span className="text-foreground">
            已选择 <span className="font-medium">{selectedModelIds.size}</span> 个模型
          </span>
          <button
            type="button"
            onClick={selectAllModels}
            className="rounded border border-border px-1.5 py-0.5 text-muted-foreground hover:text-foreground"
            data-testid="batch-select-all"
          >
            全选
          </button>
          <button
            type="button"
            className="ml-auto rounded border border-border px-1.5 py-0.5 text-muted-foreground hover:text-foreground"
            data-testid="batch-move"
            disabled
          >
            批量移动
          </button>
          <button
            type="button"
            className="rounded border border-state-error/30 px-1.5 py-0.5 text-state-error hover:bg-state-error/10"
            data-testid="batch-delete"
            disabled
          >
            批量删除
          </button>
          <button
            type="button"
            className="rounded border border-border px-1.5 py-0.5 text-muted-foreground hover:text-foreground"
            data-testid="batch-update-meta"
            disabled
          >
            批量更新元数据
          </button>
          <button
            type="button"
            onClick={clearSelection}
            className="rounded border border-border px-1.5 py-0.5 text-muted-foreground hover:text-foreground"
            data-testid="batch-cancel"
          >
            取消选择
          </button>
        </div>
      )}

      {/* Filter chips: type + storage */}
      <div className="border-b border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5" data-testid="model-type-filter">
          {FILTER_CHIPS.map((chip) => {
            const isActive = modelTypeFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => handleFilterClick(chip.key)}
                className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                  isActive
                    ? 'border-primary/30 bg-primary-muted text-primary'
                    : 'border-border bg-input text-muted-foreground hover:border-border-strong hover:text-subtle-foreground'
                }`}
                data-testid={`filter-chip-${chip.key}`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="storage-filter">
          {STORAGE_CHIPS.map((chip) => {
            const isActive = storageFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setStorageFilter(chip.key)}
                className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                  isActive
                    ? 'border-state-info/30 bg-state-info/10 text-state-info'
                    : 'border-border bg-input text-muted-foreground hover:border-border-strong hover:text-subtle-foreground'
                }`}
                data-testid={`storage-chip-${chip.key}`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 主体: 列表 100% 整宽 + Drawer 覆盖 (T19) */}
      <div className="flex-1 overflow-hidden bg-background">
        <div
          className="h-full overflow-auto p-4"
          data-testid="models-list-panel"
        >
          {loading && (
            <>
              <div className="mb-2 text-sm text-muted-foreground" data-testid="loading-indicator">
                加载中…
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-40 animate-pulse rounded border border-border bg-card"
                    data-testid="model-skeleton-card"
                  />
                ))}
              </div>
            </>
          )}
          {/* listModels 失败独立红框(区别于通用 error) */}
          {listModelsError && (
            <div
              className="m-3 rounded border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
              data-testid="list-models-error"
            >
              <div className="mb-1 flex items-center gap-2">
                <span className="text-amber-500">⚠</span>
                <strong>无法连接后端服务</strong>
              </div>
              <div className="text-red-400">{listModelsError}</div>
              <div className="mt-1 text-xs text-red-500">
                请确认 dev-service.sh start 已启动 18080 axum 后端
              </div>
              <button
                onClick={() => loadModels()}
                className="mt-2 rounded border border-red-500/30 px-3 py-1 text-xs text-red-300 hover:bg-red-500/20"
                data-testid="list-models-retry"
              >
                重试
              </button>
            </div>
          )}
          {/* 0 models + 无错误时显示新文案,移除 "mock 数据" */}
          {!loading && displayModels.length === 0 && !listModelsError && (
            <div
              className="flex flex-col items-center justify-center py-16 text-center"
              data-testid="empty-state"
            >
              <div className="mb-4 text-6xl text-muted-foreground">📦</div>
              <div className="text-base font-medium text-subtle-foreground">
                {hasDuplicatesFilter
                  ? '当前筛选下没有重复模型。'
                  : '暂无模型。点击「扫描入库」开始扫描本地模型仓库。'}
              </div>
              {!hasDuplicatesFilter && (
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => setShowScanner(true)}
                    className="rounded border border-green-500/30 bg-green-500/10 px-4 py-1.5 text-sm text-green-400 hover:bg-green-500/20"
                    data-testid="empty-state-scan-btn"
                  >
                    立即扫描
                  </button>
                </div>
              )}
            </div>
          )}
          {/* 使用 ModelList 组件 (3 视图模式 + React.memo 卡片) */}
          {/* T17 P0: hasDuplicates 过滤 — displayModels 已二次过滤 */}
          {!loading && displayModels.length > 0 && (
            <ModelList
              models={displayModels}
              viewMode={viewMode}
              // L8: ModelList selectedId 是 string|null,Model.id 是 number — 转字符串
              selectedId={selectedModel ? String(selectedModel.id) : null}
              onSelect={handleSelectModel}
            />
          )}
        </div>

        {/* 详情 Drawer (T19): 默认收起, selectedModel 设置后滑入 */}
        <DetailDrawer
          open={!!selectedModel}
          onClose={() => setSelectedModel(null)}
        >
          {selectedModel && (
            <ModelDetailPanel
              model={selectedModel}
              onPatchModel={async (patch) => {
                // L8: patchModel 返回 ModelView,转 @deprecated Model 给 selectedModel state
                const updated = await patchModel(selectedModel.id, patch);
                setSelectedModel(viewToModel(updated));
                await loadModels();
              }}
              onPatchAux={async (files) => {
                const updated = await patchAuxiliaryFiles(selectedModel.id, files);
                setSelectedModel(viewToModel(updated));
              }}
              onOpenTagManagement={() => setShowTagManagement(true)}
              onOpenDependencyGraph={() => setShowDependencyGraph(true)}
              onArchive={() => setShowArchive(true)}
              onRestore={() => handleRestore(selectedModel.id)}
              onSyncMetadata={handleSyncMetadata}
              // T18: 传递本模型相关的重复组(按 hash prefix 匹配, 0 或 1 个)
              duplicateGroups={(() => {
                const myHash = selectedModel.blake3_hash?.slice(0, 12) ?? selectedModel.sha256_hash?.slice(0, 12);
                if (!myHash) return [];
                return duplicateGroups.filter((g) => g.hash_prefix === myHash);
              })()}
            />
          )}
        </DetailDrawer>
      </div>

      {/* 对话框 */}
      {showScanner && (
        <ScannerDialog
          onSubmit={handleScan}
          onClose={() => setShowScanner(false)}
          onError={handleScannerError}
        />
      )}
      {showTagManagement && selectedModel && (
        <TagManagementDialog
          modelId={selectedModel.id}
          modelName={selectedModel.name}
          onClose={() => setShowTagManagement(false)}
          onTagChanged={handleTagChanged}
        />
      )}
      {showDependencyGraph && selectedModel && (
        <DependencyGraph
          modelId={selectedModel.id}
          modelName={selectedModel.name}
          onClose={() => setShowDependencyGraph(false)}
        />
      )}
      {showRecommend && (
        <RecommendPanel
          capabilities={VALID_CAPABILITIES}
          onRecommend={handleRecommend}
          onClose={() => setShowRecommend(false)}
        />
      )}
      {showArchive && selectedModel && (
        <ArchiveDialog
          mode="archive"
          modelName={selectedModel.name}
          modelId={selectedModel.id}
          onConfirm={handleArchive}
          onClose={() => setShowArchive(false)}
        />
      )}
      {showDiskUsage && (
        <ArchiveDialog
          mode="disk-usage"
          onConfirm={() => setShowDiskUsage(false)}
          onClose={() => setShowDiskUsage(false)}
        />
      )}
      {showDownload && (
        <DownloadSubmitMini
          onSubmit={handleDownload}
          onClose={() => setShowDownload(false)}
        />
      )}
      {showApiKeys && (
        <ApiKeysDialog onClose={() => setShowApiKeys(false)} />
      )}
    </div>
  );
}
