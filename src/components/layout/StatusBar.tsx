// StatusBar — 状态栏 (h-7)
// 00-foundation: 用 ConnectionStatus 组件替换内联连接状态
// 原型对齐: ui-ux-logic.md §1 StatusBar, §2.1

import { useWorkbenchStore, selectActiveTabModuleId } from '@shared/stores/workbenchStore';
import { ConnectionStatus } from '@/components/00-foundation/ConnectionStatus';
import type { ConnectionStatusType } from '@/components/00-foundation/ConnectionStatus';

// ponytail: 连接状态当前硬编码为 connected，后续接入 health hook 后改为动态 |
// 触发条件: useHealth hook 就绪后替换 connectionStatus 来源 | 添加日期: 2026-07-23
const CONNECTION_STATUS: ConnectionStatusType = 'connected';

interface StatusItem {
  left: string;
  right?: string;
}

const MODULE_STATUS: Record<string, StatusItem> = {
  assets: { left: '资产: 248 个' },
  models: { left: '已安装模型: 27' },
  'ai-services': { left: 'ComfyUI: 正常 · OpenAI: 正常' },
  tasks: { left: '运行中: 2 · 排队: 4' },
  tags: { left: '标签: 42' },
  diagnostic: { left: '5/6 服务正常 · 1 异常', right: 'GPU: 78%' },
  plugins: { left: '3 已启用 · 1 错误 · 1 禁用' },
  'system-settings': { left: '设置已自动保存', right: '配置文件: config.yaml' },
};

const DEFAULT_STATUS: StatusItem = { left: '已连接' };

function getStatusForModule(moduleId: string | null): StatusItem {
  if (!moduleId) return DEFAULT_STATUS;
  return MODULE_STATUS[moduleId] ?? DEFAULT_STATUS;
}

export default function StatusBar() {
  const activeModuleId = useWorkbenchStore(selectActiveTabModuleId);
  const statusItem = getStatusForModule(activeModuleId);

  return (
    <footer className="h-7 shrink-0 flex items-center px-3 gap-4 border-t bg-card border-border text-[11px]">
      <ConnectionStatus status={CONNECTION_STATUS} />
      <span className="text-muted-foreground">{statusItem.left}</span>
      <div className="flex-1" />
      {statusItem.right && (
        <span className="text-muted-foreground">{statusItem.right}</span>
      )}
      <span className="text-muted-foreground">UTF-8</span>
    </footer>
  );
}
