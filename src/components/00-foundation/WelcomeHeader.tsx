// WelcomeHeader — 欢迎页标题 + 版本
// 原型: ui-ux-logic.md §1 WelcomeHeader

export interface WelcomeHeaderProps {
  version: string;
}

export function WelcomeHeader({ version }: WelcomeHeaderProps) {
  return (
    <div className="flex items-start gap-3 mb-8">
      <div className="flex-1">
        <h1 className="text-2xl font-bold text-foreground">AIGC Media Hub</h1>
        <p className="text-sm text-muted-foreground mt-1">
          一站式 AIGC 媒资管理中心 — 资产管理 · AI 服务 · 任务调度 · 插件生态
        </p>
      </div>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary-muted text-primary shrink-0 mt-1">
        v{version}
      </span>
    </div>
  );
}
