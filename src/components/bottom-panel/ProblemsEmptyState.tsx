// src/components/bottom-panel/ProblemsEmptyState.tsx
// 15-bottom-panel-problems: 空数据状态
// Authority: spec §S5 + design §2.7 D7 方案 A
// 文案遵循 11 状态 emoji 规范

export default function ProblemsEmptyState() {
  return (
    <div
      data-testid="problems-empty-state"
      className="flex flex-col items-center justify-center h-full w-full text-xs text-muted-foreground"
    >
      <p className="text-base mb-1">✅</p>
      <p className="font-medium">未检测到问题</p>
      <p className="text-muted-foreground/70 mt-0.5">应用运行正常</p>
    </div>
  );
}
