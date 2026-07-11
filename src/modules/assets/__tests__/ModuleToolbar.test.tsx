/**
 * ModuleToolbar.test.tsx — 工具栏紧凑组件单元测试（v4.1 增量 M6）
 *
 * 覆盖 BDD 场景（T6.4）:
 *   1. TypeDropdown — 类型多选切换触发 store.toggleFileType
 *   2. SelectionModeButton — 切换多选模式 (onEnterSelectionMode / onExitSelectionMode)
 *   3. ScanButton — 启动/停止扫描 (Play/StopCircle 动态)
 *
 * 关联原型: docs/specs/changes/02-asset-management/prototypes/assets-module-view.md §2
 * 关联决策: design.md §3 D1 (ModuleToolbar 紧凑)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModuleToolbar } from '@/modules/assets/AssetsModuleView';
import type { AssetFileType, SortBy } from '@/shared/types/asset';

const defaultProps = {
  searchValue: '',
  onSearchChange: vi.fn(),
  viewMode: 'grid' as 'grid' | 'list',
  onViewModeChange: vi.fn(),
  sortBy: 'date' as SortBy,
  onSortByChange: vi.fn(),
  onRefresh: vi.fn(),
  isScanning: false,
  selectedFileTypes: [] as AssetFileType[],
  onToggleFileType: vi.fn(),
  selectionMode: false,
  onEnterSelectionMode: vi.fn(),
  onExitSelectionMode: vi.fn(),
};

describe('ModuleToolbar (v4.1 增量 M6/D1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('BDD-1: TypeDropdown — 类型多选切换触发 store.toggleFileType', () => {
    render(<ModuleToolbar {...defaultProps} />);

    // 打开 TypeDropdown
    const typeBtn = screen.getByTestId('toolbar-type-dropdown');
    fireEvent.click(typeBtn);

    // 下拉菜单出现
    expect(screen.getByTestId('type-dropdown-menu')).toBeInTheDocument();

    // 选择 "image" + "video"
    fireEvent.click(screen.getByTestId('type-checkbox-image'));
    expect(defaultProps.onToggleFileType).toHaveBeenCalledWith('image');

    fireEvent.click(screen.getByTestId('type-checkbox-video'));
    expect(defaultProps.onToggleFileType).toHaveBeenCalledWith('video');

    expect(defaultProps.onToggleFileType).toHaveBeenCalledTimes(2);
  });

  it('BDD-1.1: TypeDropdown — 选中状态显示蓝色高亮 + 清除按钮', () => {
    render(
      <ModuleToolbar
        {...defaultProps}
        selectedFileTypes={['image', 'video']}
      />,
    );

    // 工具栏按钮应该高亮
    const typeBtn = screen.getByTestId('toolbar-type-dropdown');
    expect(typeBtn.className).toContain('text-primary');
    expect(typeBtn.className).toContain('bg-primary/10');

    // 打开下拉
    fireEvent.click(typeBtn);

    // image checkbox 应该 checked
    const imageCheckbox = screen.getByTestId('type-checkbox-image') as HTMLInputElement;
    expect(imageCheckbox.checked).toBe(true);

    // video checkbox 应该 checked
    const videoCheckbox = screen.getByTestId('type-checkbox-video') as HTMLInputElement;
    expect(videoCheckbox.checked).toBe(true);

    // 清除按钮存在
    expect(screen.getByTestId('type-dropdown-clear')).toBeInTheDocument();
  });

  it('BDD-1.2: TypeDropdown — 点击外部关闭下拉菜单', () => {
    render(<ModuleToolbar {...defaultProps} />);

    // 打开下拉
    fireEvent.click(screen.getByTestId('toolbar-type-dropdown'));
    expect(screen.getByTestId('type-dropdown-menu')).toBeInTheDocument();

    // 点击外部（document body）
    fireEvent.mouseDown(document.body);

    // 下拉应关闭
    expect(screen.queryByTestId('type-dropdown-menu')).toBeNull();
  });

  it('BDD-2: SelectionModeButton — 未在多选时点击触发 onEnterSelectionMode', () => {
    render(<ModuleToolbar {...defaultProps} selectionMode={false} />);

    const btn = screen.getByTestId('toolbar-selection-mode');
    fireEvent.click(btn);

    expect(defaultProps.onEnterSelectionMode).toHaveBeenCalledTimes(1);
    expect(defaultProps.onExitSelectionMode).not.toHaveBeenCalled();
  });

  it('BDD-2.1: SelectionModeButton — 在多选时点击触发 onExitSelectionMode + 显示主色高亮', () => {
    render(<ModuleToolbar {...defaultProps} selectionMode={true} />);

    const btn = screen.getByTestId('toolbar-selection-mode');
    // 高亮样式
    expect(btn.className).toContain('text-primary');
    expect(btn.className).toContain('bg-primary/10');

    fireEvent.click(btn);

    expect(defaultProps.onExitSelectionMode).toHaveBeenCalledTimes(1);
    expect(defaultProps.onEnterSelectionMode).not.toHaveBeenCalled();
  });

  it('BDD-3: ScanButton — 空闲态显示 Play 图标 + 触发 onRefresh', () => {
    render(<ModuleToolbar {...defaultProps} isScanning={false} />);

    const btn = screen.getByTestId('toolbar-scan-button');
    // 标题应该是 "扫描"
    expect(btn.getAttribute('title')).toBe('扫描');
    expect(btn.getAttribute('aria-label')).toBe('扫描');

    fireEvent.click(btn);
    expect(defaultProps.onRefresh).toHaveBeenCalledTimes(1);
  });

  it('BDD-3.1: ScanButton — 扫描中显示 StopCircle + 警告色', () => {
    render(<ModuleToolbar {...defaultProps} isScanning={true} />);

    const btn = screen.getByTestId('toolbar-scan-button');
    // 标题应该是 "停止扫描"
    expect(btn.getAttribute('title')).toBe('停止扫描');
    expect(btn.getAttribute('aria-label')).toBe('停止扫描');
    // 警告色
    expect(btn.className).toContain('text-destructive');
  });

  it('BDD-4: 工具栏高度 h-10 + 按钮 32×32 紧凑（满足 §7.2 紧凑 UI）', () => {
    const { container } = render(<ModuleToolbar {...defaultProps} />);
    const toolbar = container.firstChild as HTMLElement;
    expect(toolbar.className).toContain('h-10');

    // 关键按钮应用 p-1.5 (8px padding + 14px icon = 30px ≈ 32px 触摸目标)
    const typeBtn = screen.getByTestId('toolbar-type-dropdown');
    expect(typeBtn.className).toContain('p-1.5');

    const scanBtn = screen.getByTestId('toolbar-scan-button');
    expect(scanBtn.className).toContain('p-1.5');

    const selectionBtn = screen.getByTestId('toolbar-selection-mode');
    expect(selectionBtn.className).toContain('p-1.5');
  });

  it('BDD-5: 搜索框 onSearchChange 触发 setSearch', () => {
    render(<ModuleToolbar {...defaultProps} />);

    const input = screen.getByPlaceholderText('搜索资产...') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'test query' } });

    expect(defaultProps.onSearchChange).toHaveBeenCalledWith('test query');
  });

  it('BDD-6: 排序下拉 onSortByChange 触发 setSortBy', () => {
    render(<ModuleToolbar {...defaultProps} />);

    const select = screen.getByTestId('toolbar-sort') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'name' } });

    expect(defaultProps.onSortByChange).toHaveBeenCalledWith('name');
  });

  it('BDD-7: 视图切换 onViewModeChange 触发 setViewMode', () => {
    render(<ModuleToolbar {...defaultProps} viewMode="grid" />);

    // grid -> list
    fireEvent.click(screen.getByLabelText('列表视图'));
    expect(defaultProps.onViewModeChange).toHaveBeenCalledWith('list');
  });
});
