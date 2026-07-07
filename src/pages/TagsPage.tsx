import { Tags } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";
import { useWorkbenchStore } from "@/shared/stores/workbenchStore";

export default function TagsPage() {
  const openModule = useWorkbenchStore((s) => s.openModule);

  return (
    <ModulePlaceholder
      icon={Tags}
      title="标签管理"
      description="创建多维标签体系，为资产自动/手动打标"
      completedFeatures={[
        "标签 CRUD",
        "维度树结构",
      ]}
      plannedFeatures={[
        "自动标签规则",
        "标签推荐",
      ]}
      onBackToAssets={() => openModule("assets")}
    />
  );
}
