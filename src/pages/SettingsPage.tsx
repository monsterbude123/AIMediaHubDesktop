// src/pages/SettingsPage.tsx
// 系统设置中心 — 5 分类 + 顶部搜索 + 设置项列表
// Contract: docs/specs/changes/10-app-shell/contracts/domain-models.md §9 + §Z
// Prototype: docs/specs/changes/10-app-shell/prototypes/system-settings.md
//
// 5 分类：appearance / workbench / editor / extensions / about
// 容器配置（10-app-shell 拥有）:
//   - ui.theme (select)
//   - ui.diagnosticModuleEnabled (switch)
//   - workbench.sidebarWidth (slider)
//   - workbench.bottomPanelHeight (slider)
//   - workbench.mobileBreakpoint (slider)
//   - editor.fontSize (number)
// 扩展分类自动聚合来自 useModuleConfig 的 contributions
// 关于分类显示版本号（占位）+ GitHub 链接

import { useState, useMemo, useCallback } from 'react';
import { useShallow } from 'zustand/shallow';
import {
  useAppConfigStore,
  selectContributions,
  type SettingItemDef,
  type SettingCategory,
} from '@shared/stores/appConfigStore';
import { CategoryNav } from '@/components/settings/CategoryNav';
import { SearchBar } from '@/components/settings/SearchBar';
import { SettingItem } from '@/components/settings/SettingItem';
import { Card } from '@/components/ui/card';
import { Github } from 'lucide-react';

const THEME_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
];

export default function SettingsPage() {
  const [activeCategory, setActiveCategory] = useState<SettingCategory>('workbench');
  const [searchQuery, setSearchQuery] = useState('');

  // 实时从 store 拉取（不缓存到本地 state）
  const ui = useAppConfigStore(useShallow((s) => s.config.container.ui));
  const workbench = useAppConfigStore(useShallow((s) => s.config.container.workbench));
  const editor = useAppConfigStore(useShallow((s) => s.config.container.editor));
  const contributions = useAppConfigStore(useShallow(selectContributions));

  // 容器配置 → SettingItemDef[]
  const containerFields: SettingItemDef[] = useMemo(() => {
    const fields: SettingItemDef[] = [];

    // appearance
    fields.push({
      id: 'ui.theme',
      label: '主题',
      description: '控制应用整体颜色方案',
      control: 'select',
      defaultValue: 'system',
      value: ui.theme,
      controlProps: { options: THEME_OPTIONS },
      category: 'appearance',
      keywords: ['theme', 'dark', 'light', '主题', '深色', '浅色', '颜色'],
    });
    fields.push({
      id: 'ui.diagnosticModuleEnabled',
      label: '启用诊断模块',
      description: '控制 ActivityBar 是否显示诊断模块图标',
      control: 'switch',
      defaultValue: true,
      value: ui.diagnosticModuleEnabled,
      category: 'appearance',
      keywords: ['diagnostic', '诊断', 'activitybar'],
    });

    // workbench
    fields.push({
      id: 'workbench.sidebarWidth',
      label: '边栏宽度',
      description: '工作台左侧边栏宽度',
      control: 'slider',
      defaultValue: 260,
      value: workbench.sidebarWidth,
      controlProps: { min: 200, max: 400, step: 10 },
      category: 'workbench',
      keywords: ['sidebar', 'width', '边栏', '宽度'],
    });
    fields.push({
      id: 'workbench.bottomPanelHeight',
      label: '底部面板高度',
      description: 'BottomPanel 默认展开高度',
      control: 'slider',
      defaultValue: 200,
      value: workbench.bottomPanelHeight,
      controlProps: { min: 100, max: 500, step: 10 },
      category: 'workbench',
      keywords: ['bottom', 'panel', 'height', '底部'],
    });
    fields.push({
      id: 'workbench.mobileBreakpoint',
      label: '移动端断点',
      description: '窗口宽度小于此值进入移动端模式',
      control: 'slider',
      defaultValue: 768,
      value: workbench.mobileBreakpoint,
      controlProps: { min: 320, max: 1024, step: 1 },
      category: 'workbench',
      keywords: ['mobile', 'breakpoint', '移动', '断点'],
    });

    // editor
    fields.push({
      id: 'editor.fontSize',
      label: '字号',
      description: '编辑器基础字号',
      control: 'number',
      defaultValue: 14,
      value: editor.fontSize,
      controlProps: { min: 10, max: 32, integer: true },
      category: 'editor',
      keywords: ['font', 'size', '字号', '字体'],
    });

    return fields;
  }, [ui, workbench, editor]);

  // 业务模块贡献的字段
  const contributionFields: SettingItemDef[] = useMemo(() => {
    return contributions.flatMap((c) => c.items);
  }, [contributions]);

  // 合并所有字段
  const allFields = useMemo(
    () => [...containerFields, ...contributionFields],
    [containerFields, contributionFields],
  );

  // 搜索过滤（label / id / description / keywords 包含关键词，不区分大小写）
  const filteredFields = useMemo(() => {
    if (!searchQuery.trim()) return allFields;
    const q = searchQuery.toLowerCase();
    return allFields.filter((f) => {
      if (f.label.toLowerCase().includes(q)) return true;
      if (f.id.toLowerCase().includes(q)) return true;
      if (f.description?.toLowerCase().includes(q)) return true;
      if (f.keywords?.some((k) => k.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [allFields, searchQuery]);

  // 分类字段（搜索时显示全部匹配项；非搜索时按当前分类过滤）
  const visibleFields = useMemo(() => {
    if (searchQuery.trim()) return filteredFields;
    return allFields.filter((f) => f.category === activeCategory);
  }, [filteredFields, allFields, searchQuery, activeCategory]);

  // 分类计数（用于 CategoryNav badge）
  const counts = useMemo(() => {
    const result: Partial<Record<SettingCategory, number>> = {};
    for (const f of allFields) {
      result[f.category] = (result[f.category] ?? 0) + 1;
    }
    return result;
  }, [allFields]);

  const handleCategoryChange = useCallback((cat: SettingCategory) => {
    setActiveCategory(cat);
    setSearchQuery('');
  }, []);

  return (
    <div className="flex h-full bg-background" data-testid="settings-page">
      {/* 左侧分类导航 */}
      <CategoryNav
        activeCategory={activeCategory}
        onCategoryChange={handleCategoryChange}
        counts={counts}
      />

      {/* 右侧内容区 */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* 顶部搜索 + 分类标题 */}
        <header className="shrink-0 border-b border-border bg-card px-6 py-3 flex items-center gap-4">
          <h1 className="text-base font-medium text-foreground">系统设置</h1>
          <div className="flex-1 max-w-md">
            <SearchBar value={searchQuery} onChange={setSearchQuery} />
          </div>
        </header>

        {/* 滚动内容区 */}
        <div className="flex-1 overflow-auto">
          <div className="max-w-3xl mx-auto p-6 space-y-6">
            {searchQuery.trim() && (
              <div className="text-xs text-muted-foreground">
                搜索结果：<span data-testid="search-result-count">{visibleFields.length}</span> 个匹配（输入「{searchQuery}」）
              </div>
            )}

            {activeCategory === 'about' && !searchQuery.trim() ? (
              <AboutSection />
            ) : visibleFields.length === 0 ? (
              <EmptyState query={searchQuery} />
            ) : (
              <Card className="p-2">
                {visibleFields.map((field) => (
                  <SettingItem key={field.id} field={field} />
                ))}
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── AboutSection ──

function AboutSection() {
  return (
    <Card className="p-6 space-y-4">
      <div>
        <h2 className="text-lg font-medium text-foreground">AIGC Media Hub</h2>
        <p className="text-sm text-muted-foreground mt-1">桌面端 AIGC 媒资中心</p>
      </div>
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <div className="text-xs text-muted-foreground">版本</div>
          <div className="text-foreground">alpha.18</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">构建日期</div>
          <div className="text-foreground">2026-07-07</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">技术栈</div>
          <div className="text-foreground">Tauri v2 + React 19</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">许可</div>
          <div className="text-foreground">MIT</div>
        </div>
      </div>
      <div className="pt-2 border-t border-border flex items-center gap-2">
        <a
          href="https://github.com/aigc-media-hub/aigc-media-hub"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
        >
          <Github className="w-4 h-4" />
          GitHub 仓库
        </a>
      </div>
    </Card>
  );
}

// ── EmptyState ──

function EmptyState({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
      <div className="text-4xl">🔍</div>
      <p className="text-sm">没有匹配的设置项</p>
      <p className="text-xs">建议：检查拼写、尝试其他关键词、前往「关于」查看版本</p>
      {query && <p className="text-xs italic">搜索词：{query}</p>}
    </div>
  );
}
