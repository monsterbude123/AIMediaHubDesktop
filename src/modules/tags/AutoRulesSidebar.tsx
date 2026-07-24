// src/modules/tags/AutoRulesSidebar.tsx
// Sidebar Tab: 自动规则 (26-ui-redesign F3: B→A 升级)

import { Zap } from 'lucide-react';
import { useTagStore } from '@shared/stores/tagStore';

export default function AutoRulesSidebar() {
  const tags = useTagStore((s) => s.tags);
  const rules = tags.filter((t) => t.autoRule).map((t) => t.autoRule!);

  return (
    <div className="flex-1 overflow-y-auto p-3" data-scroll-region="sidebar">
      {rules.length === 0 ? (
        <div className="text-xs text-muted-foreground text-center py-8">
          暂无自动规则，去为标签添加自动标记规则吧
        </div>
      ) : (
        <div className="space-y-2">
          {rules.map((rule) => {
            const tag = tags.find((t) => t.autoRule?.id === rule.id);
            return (
              <div
                key={rule.id}
                className="p-2.5 rounded-lg bg-muted border border-border-subtle"
              >
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Zap className={`w-3 h-3 ${rule.enabled ? 'text-state-success' : 'text-muted-foreground'}`} />
                  <span className="text-xs font-medium text-sidebar-foreground">{rule.name}</span>
                  {tag && (
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded-full"
                      style={{ backgroundColor: `${tag.color}1A`, color: tag.color }}
                    >
                      {tag.name}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-muted-foreground space-y-0.5 ml-5">
                  <div>触发: {rule.trigger}</div>
                  <div>动作: {rule.action}</div>
                </div>
                <div className="flex items-center justify-between mt-2 ml-5">
                  <span className="text-[10px] text-muted-foreground">
                    {rule.enabled ? '已启用' : '已禁用'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
