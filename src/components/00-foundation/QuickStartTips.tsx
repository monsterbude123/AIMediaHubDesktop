// QuickStartTips — 快捷键提示
// 原型: ui-ux-logic.md §1 QuickStartTips §4 键盘快捷键 + §5.2 无障碍

import { Keyboard } from 'lucide-react';

const TIPS = [
  { icon: Keyboard, text: '按 ⌘K / Ctrl+K 打开命令面板' },
  { icon: Keyboard, text: '拖拽标签页可分屏' },
  { icon: Keyboard, text: '右键文件可打开属性面板' },
];

export function QuickStartTips() {
  return (
    <div>
      <h2 className="text-sm font-medium text-foreground mb-3">快速开始</h2>
      <ul className="space-y-2">
        {TIPS.map((tip, index) => (
          <li
            key={index}
            className="flex items-center gap-2 text-xs text-muted-foreground"
          >
            <tip.icon
              className="w-3.5 h-3.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>{tip.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
