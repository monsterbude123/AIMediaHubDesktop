import { ListTodo } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";
import { useWorkbenchStore } from "@/shared/stores/workbenchStore";

export default function TasksPage() {
  const openModule = useWorkbenchStore((s) => s.openModule);

  return (
    <ModulePlaceholder
      icon={ListTodo}
      title="任务队列"
      description="查看和管理 AIGC 生成任务，实时追踪进度"
      completedFeatures={[
        "SQLite 持久化",
        "任务优先级",
      ]}
      plannedFeatures={[
        "SSE 进度推送",
        "任务重试机制",
      ]}
      onBackToAssets={() => openModule("assets")}
    />
  );
}
