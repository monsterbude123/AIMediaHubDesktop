// src/components/layout/WorkbenchArea.tsx
// 工作区主区域 — 条件渲染 WelcomePanel / SplitRoot
// Design §2 — 订阅 workbenchStore.root

import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import WelcomePanel from './WelcomePanel';
import SplitRoot from './SplitRoot';

export default function WorkbenchArea() {
  const root = useWorkbenchStore((s) => s.root);

  // 判断是否有任何 Tab
  const hasTabs = (() => {
    if (root.type === 'leaf') return root.tabs.length > 0;
    // Split 情况下递归检查
    function checkTabs(node: typeof root): boolean {
      if (node.type === 'leaf') return node.tabs.length > 0;
      return node.children.some(checkTabs);
    }
    return checkTabs(root);
  })();

  return (
    <div className="flex-1 overflow-hidden bg-background">
      {hasTabs ? <SplitRoot node={root} /> : <WelcomePanel />}
    </div>
  );
}
