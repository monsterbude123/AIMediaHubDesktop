// WorkbenchTabBar — 工作区标签栏 (h-9)
// Phase 3: 纯展示组件，接受显式 Props（向后兼容 store 读取）

import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import Tab from './Tab';
import NewTabButton from './NewTabButton';
import type { Tab as TabType } from '@shared/types/workbench';

interface TabDef {
  id: string;
  moduleId: string;
  title: string;
  icon?: string;
  isDirty: boolean;
}

interface WorkbenchTabBarProps {
  /** Tab 列表（可选，不传则从 store 读取） */
  tabs?: TabDef[];
  /** 当前活跃 Tab ID（可选） */
  activeTabId?: string | null;
  /** leaf 作用域（可选，向后兼容旧接口） */
  leafScope?: {
    leafId: string;
    tabs: TabType[];
  };
  /** 选择 Tab 回调（可选） */
  onSelectTab?: (tabId: string) => void;
  /** 关闭 Tab 回调（可选） */
  onCloseTab?: (tabId: string) => void;
  /** 新建 Tab 回调（可选） */
  onNewTab?: () => void;
}

export default function WorkbenchTabBar(props: WorkbenchTabBarProps = {}) {
  const root = useWorkbenchStore((s) => s.root);
  const activeLeafId = useWorkbenchStore((s) => s.activeLeafId);
  const leafStates = useWorkbenchStore((s) => s.leafStates);
  const openModule = useWorkbenchStore((s) => s.openModule);
  const closeTab = useWorkbenchStore((s) => s.closeTab);
  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);

  // 解析 tabs
  let tabs: TabDef[];
  if (props.tabs) {
    tabs = props.tabs;
  } else if (props.leafScope) {
    tabs = props.leafScope.tabs.map((t) => ({
      id: t.id,
      moduleId: t.moduleId,
      title: t.title,
      icon: t.icon,
      isDirty: t.dirty ?? false,
    }));
  } else {
    // 从 store 读取
    const activeLeaf =
      root.type === 'leaf' && root.id === activeLeafId
        ? root
        : root.type === 'split'
          ? (root.children.find(
              (c) => c.type === 'leaf' && c.id === activeLeafId
            ) as Extract<typeof root, { type: 'leaf' }> | undefined)
          : null;
    tabs =
      activeLeaf?.tabs.map((t) => ({
        id: t.id,
        moduleId: t.moduleId,
        title: t.title,
        icon: t.icon,
        isDirty: t.dirty ?? false,
      })) ?? [];
  }

  // 解析 activeTabId
  let activeTabId: string | null;
  if (props.activeTabId !== undefined) {
    activeTabId = props.activeTabId;
  } else if (props.leafScope) {
    activeTabId = leafStates?.[props.leafScope.leafId]?.activeTabId ?? null;
  } else {
    const leaf =
      root.type === 'leaf' && root.id === activeLeafId
        ? root
        : root.type === 'split'
          ? (root.children.find(
              (c) => c.type === 'leaf' && c.id === activeLeafId
            ) as Extract<typeof root, { type: 'leaf' }> | undefined)
          : null;
    activeTabId = leaf?.activeTabId ?? null;
  }

  const handleSelectTab = props.onSelectTab ?? ((tabId) => {
    if (activeLeafId) setActiveTab(activeLeafId, tabId);
  });

  const handleCloseTab = props.onCloseTab ?? ((tabId) => closeTab(tabId));

  const handleNewTab = props.onNewTab ?? (() => openModule('assets'));

  // 无 tabs 时不渲染 TabBar
  if (tabs.length === 0) return null;

  return (
    <div className="h-9 shrink-0 flex items-end bg-muted overflow-x-auto">
      {tabs.map((tab) => (
        <Tab
          key={tab.id}
          id={tab.id}
          moduleId={tab.moduleId}
          title={tab.title}
          icon={tab.icon}
          isActive={tab.id === activeTabId}
          isDirty={tab.isDirty}
          onClick={() => handleSelectTab(tab.id)}
          onClose={() => handleCloseTab(tab.id)}
        />
      ))}
      <div className="flex-1" />
      <NewTabButton onClick={handleNewTab} />
    </div>
  );
}
