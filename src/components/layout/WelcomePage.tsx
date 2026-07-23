// src/components/layout/WelcomePage.tsx
// 全屏欢迎页 — 独立页面（无 TitleBar/ActivityBar/Sidebar 外壳）
// Change #26 (ui-redesign): 首次启动引导

import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  FolderOpen,
  Bot,
  Play,
  ArrowRight,
  Zap,
} from 'lucide-react';

const steps = [
  {
    icon: FolderOpen,
    title: '导入资产',
    desc: '将您的图片、视频、音频文件导入媒资库，自动提取 AIGC 元数据',
  },
  {
    icon: Bot,
    title: '连接 AI 服务',
    desc: '配置 ComfyUI、OpenAI、Gemini 等 AI 服务提供商',
  },
  {
    icon: Play,
    title: '开始创作',
    desc: '使用 AI 能力生成内容，管理您的创意资产',
  },
];

export default function WelcomePage() {
  const navigate = useNavigate();

  const goWorkbench = () => navigate('/workbench');

  return (
    <div className="h-screen bg-background text-foreground flex flex-col items-center justify-center overflow-hidden">
      <div className="flex flex-col items-center max-w-lg w-full px-6">
        {/* Logo */}
        <div className="w-16 h-16 rounded-full bg-primary/15 flex items-center justify-center mb-6">
          <Sparkles className="w-8 h-8 text-primary" />
        </div>

        {/* Title */}
        <h1 className="text-2xl font-bold mb-2">欢迎使用 AIGC Media Hub</h1>
        <p className="text-sm text-muted-foreground mb-10">
          一站式 AI 生成内容管理中心
        </p>

        {/* 3-step guide cards */}
        <div className="w-full flex flex-col gap-3 mb-10">
          {steps.map((step, i) => {
            const Icon = step.icon;
            const isLast = i === steps.length - 1;
            return (
              <div
                key={step.title}
                className="flex items-center gap-4 p-4 rounded-lg border border-border bg-card"
              >
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-medium">
                    <span className="text-muted-foreground mr-2">
                      Step {i + 1}
                    </span>
                    {step.title}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {step.desc}
                  </p>
                </div>
                {isLast ? (
                  <button
                    onClick={goWorkbench}
                    className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    开始使用
                  </button>
                ) : (
                  <button
                    onClick={goWorkbench}
                    className="shrink-0 p-2 rounded-md hover:bg-accent transition-colors text-muted-foreground"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-col items-center gap-2">
          <p className="text-xs text-muted-foreground">
            您可以随时在设置中修改这些配置
          </p>
          <button
            onClick={goWorkbench}
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors"
          >
            跳过引导，直接进入
          </button>
        </div>
      </div>
    </div>
  );
}
