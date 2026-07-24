/**
 * AiServicesModule.test.tsx — AI 服务模块基础渲染测试
 *
 * BDD 场景:
 *   1. AiServicesModule 正确渲染（Sidebar + ProviderCards + RightPanel 结构）
 *   2. 默认选中第一个 Provider 并显示详情
 *   3. Sidebar Tab 切换（Provider 列表 ↔ 密钥管理）
 *
 * 关联: docs/standards/ui-component-guide.md §3.2
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AiServicesModule from '@/modules/ai-services/AiServicesModule';

describe('AiServicesModule — 基础渲染', () => {
  it('BDD-1: 组件完整渲染，Sidebar 显示 "AI 服务" 标题', () => {
    render(<AiServicesModule />);

    // Sidebar 标题
    expect(screen.getByText('AI 服务')).toBeInTheDocument();

    // Provider 名称存在于页面中（Sidebar + Card 均重复，用 getAllByText）
    expect(screen.getAllByText('ComfyUI Local').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('OpenAI').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Gemini').length).toBeGreaterThanOrEqual(2);
  });

  it('BDD-2: 默认显示第一个 Provider 的详情和统计数据', () => {
    render(<AiServicesModule />);

    // 默认选中 ComfyUI Local，详情区域应显示其描述（Card+Detail 均渲染，用 getAllByText）
    expect(screen.getAllByText('本地 ComfyUI 实例，用于 Stable Diffusion 图像生成').length).toBeGreaterThanOrEqual(2);
    // 显示统计数据（每个 ProviderCard 都有 "成功率" → 用 getAllByText）
    expect(screen.getByText('总请求')).toBeInTheDocument();
    expect(screen.getAllByText('成功率').length).toBeGreaterThanOrEqual(1);
  });

  it('BDD-3: 点击另一个 Provider Card 切换详情', () => {
    render(<AiServicesModule />);

    // 点击 OpenAI card 的描述文本
    fireEvent.click(screen.getAllByText('GPT-4o / DALL-E 3 文本与图像生成')[0]);
    // 应当看到 OpenAI 的连接信息
    expect(screen.getByText('https://api.openai.com/v1')).toBeInTheDocument();
  });

  it('BDD-4: Sidebar Tab 支持 Provider 列表和密钥管理切换', () => {
    render(<AiServicesModule />);

    // 默认在 Provider 列表 Tab（Sidebar + Card 中均出现）
    expect(screen.getAllByText('ComfyUI Local').length).toBeGreaterThanOrEqual(2);

    // 切换到密钥管理 Tab
    fireEvent.click(screen.getByText('密钥管理'));
    expect(screen.getByText('添加密钥')).toBeInTheDocument();
  });

  it('BDD-5: 未配置 Provider 的卡片存在且测试连接按钮可见', () => {
    render(<AiServicesModule />);

    // Stable Diffusion API 未配置，验证其卡片存在（Sidebar + Card 中均出现）
    expect(screen.getAllByText('Stable Diffusion API').length).toBeGreaterThanOrEqual(2);
    // 测试连接按钮应存在
    expect(screen.getAllByText('测试连接').length).toBeGreaterThan(0);
  });
});
