import { Bot } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";
import { useWorkbenchStore } from "@/shared/stores/workbenchStore";

export default function AIServicesPage() {
  const openModule = useWorkbenchStore((s) => s.openModule);

  return (
    <ModulePlaceholder
      icon={Bot}
      title="AI 服务"
      description="配置 OpenAI/Gemini/ComfyUI 等 AI 服务端点"
      completedFeatures={[
        "多 Provider 管理",
        "API Key 安全存储",
        "故障转移",
      ]}
      plannedFeatures={[
        "ComfyUI 集成",
        "请求限流",
      ]}
      onBackToAssets={() => openModule("assets")}
    />
  );
}
