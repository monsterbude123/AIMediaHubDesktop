// src/components/shared/ModulePlaceholder.tsx
// 统一模块占位组件 — 用于尚未完整实现的模块页面

import { ArrowLeft, CheckCircle2, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface ModulePlaceholderProps {
  icon: LucideIcon;
  title: string;
  description: string;
  completedFeatures: string[];
  plannedFeatures: string[];
  onBackToAssets: () => void;
}

export function ModulePlaceholder({
  icon: Icon,
  title,
  description,
  completedFeatures,
  plannedFeatures,
  onBackToAssets,
}: ModulePlaceholderProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full p-6">
      <Card className="max-w-lg w-full">
        {/* 头部：图标 + 标题 */}
        <CardHeader className="items-center text-center pb-4">
          <Icon className="w-14 h-14 text-primary mb-3" />
          <CardTitle className="text-xl">{title}</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* 功能预告区域 */}
          <div className="space-y-4">
            {/* 已完成 */}
            {completedFeatures.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  已完成
                </h4>
                <ul className="space-y-1.5">
                  {completedFeatures.map((feature) => (
                    <li key={feature} className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 计划中 */}
            {plannedFeatures.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  计划中
                </h4>
                <ul className="space-y-1.5">
                  {plannedFeatures.map((feature) => (
                    <li key={feature} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock className="w-4 h-4 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* 返回按钮 */}
          <div className="pt-2 border-t border-border">
            <Button
              variant="outline"
              onClick={onBackToAssets}
              className="w-full"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              回到资产管理
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
