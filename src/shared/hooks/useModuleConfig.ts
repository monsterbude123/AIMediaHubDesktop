// src/shared/hooks/useModuleConfig.ts
// 业务模块配置贡献 Hook — 封装 ModuleConfigContribution 协议
// 与 contracts/domain-models.md §9.4 + spec.md §15.3.2 对齐
//
// 用法（业务模块入口处）：
// ```typescript
// const { contribute, unContribute } = useModuleConfig();
//
// useEffect(() => {
//   contribute({ moduleId: 'ai-services', items: [...] });
//   return () => unContribute('ai-services');
// }, []);
// ```

import { useCallback, useMemo } from 'react';
import { useAppConfigStore } from '@shared/stores/appConfigStore';
import type { ModuleConfigContribution } from '@shared/stores/appConfigStore';

export interface UseModuleConfigReturn {
  /**
   * 注册业务模块贡献的配置项。
   * @throws {Error} E_CONFIG_MODULE_DUPLICATE — 同一 moduleId 重复注册
   */
  contribute: (contribution: ModuleConfigContribution) => void;
  /** 注销业务模块贡献的配置项。模块未注册时静默忽略 */
  unContribute: (moduleId: string) => void;
}

/**
 * 业务模块注册 / 注销配置项的 Hook。
 * 内部消费 useAppConfigStore，订阅通过 Zustand 响应式机制自动处理。
 */
export function useModuleConfig(): UseModuleConfigReturn {
  const registerContribution = useAppConfigStore((s) => s.registerContribution);
  const unregisterContribution = useAppConfigStore((s) => s.unregisterContribution);

  const contribute = useCallback(
    (contribution: ModuleConfigContribution) => {
      registerContribution(contribution);
    },
    [registerContribution],
  );

  const unContribute = useCallback(
    (moduleId: string) => {
      unregisterContribution(moduleId);
    },
    [unregisterContribution],
  );

  return useMemo(
    () => ({ contribute, unContribute }),
    [contribute, unContribute],
  );
}
