import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useModuleConfig } from '@/shared/hooks/useModuleConfig';
import { useAppConfigStore, type ModuleConfigContribution } from '@/shared/stores/appConfigStore';

const buildContribution = (moduleId: string): ModuleConfigContribution => ({
  moduleId,
  items: [
    {
      id: `${moduleId}.timeout`,
      label: '超时',
      control: 'number',
      defaultValue: 30,
      value: 30,
      category: 'extensions',
    },
  ],
});

describe('useModuleConfig (Contract)', () => {
  beforeEach(() => {
    act(() => {
      // 清空所有 contributions（幂等）
      const current = useAppConfigStore.getState().config.contributions;
      Object.keys(current).forEach((moduleId) => {
        useAppConfigStore.getState().unregisterContribution(moduleId);
      });
    });
  });

  it('happy: contribute({ moduleId: "ai-services", items: [...] }) 注册贡献', () => {
    const { result } = renderHook(() => useModuleConfig());
    expect(() => {
      act(() => {
        result.current.contribute(buildContribution('ai-services'));
      });
    }).not.toThrow();
  });

  it('error: 重复 contribute 同一 moduleId → 抛出 E_CONFIG_MODULE_DUPLICATE', () => {
    const { result } = renderHook(() => useModuleConfig());
    const contribution = buildContribution('ai-services');
    act(() => {
      result.current.contribute(contribution);
    });
    expect(() => {
      act(() => {
        result.current.contribute(contribution);
      });
    }).toThrow(/E_CONFIG_MODULE_DUPLICATE/);
  });

  it('happy: unContribute("ai-services") 后 contributions 中无该模块', () => {
    const { result } = renderHook(() => useModuleConfig());
    act(() => {
      result.current.contribute(buildContribution('ai-services'));
    });
    act(() => {
      result.current.unContribute('ai-services');
    });
    const contributions = useAppConfigStore.getState().config.contributions;
    expect(contributions['ai-services']).toBeUndefined();
  });
});
