// â”€â”€ 09-model-management Module Root â”€â”€
// Phase A mock-first éªŒè¯: 6 é—­çŽ¯ UI ç«¯åˆ°ç«¯å¯æ¼”ç¤º
// æ¥æº: docs/specs/changes/09-model-management/contracts/api-contracts.md
//
// Contract 3 demo (2026-07-28): æ¼”ç¤ºæ¨¡å—ç”¨ registerShortcut() æ³¨å†Œå¿«æ·é”®
//   - 'm' é”® â†’ æ‰“å¼€ ScannerDialog (å¿«æ·é”® + onMount é’©å­)
//
// å…¶ä»–æ¨¡å—æŒ‰æœ¬æ¨¡æ¿æŒ‚è½½å³å¯,æ— éœ€ç›´æŽ¥ç›‘å¬ keydown

import { useEffect } from 'react';
import { registerShortcut } from '@shared/keybindings/keybindingApi';
import { eventBus } from '@shared/events';
import { ModelsPage } from './ModelsPage';
import { ScannerDialog } from './ScannerDialog';
import { ModelDetailPanel } from './ModelDetailPanel';
import { AuxiliaryFilesDialog } from './AuxiliaryFilesDialog';
import { TagPicker } from './TagPicker';
import { TagManagementDialog } from './TagManagementDialog';
import { RecommendPanel } from './RecommendPanel';
import { ArchiveDialog } from './ArchiveDialog';
import { DownloadSubmitMini } from './DownloadSubmitMini';
import { DependencyGraph } from './DependencyGraph';
export * from './types';
export * from './api-client';

/** æ¨¡å— mount hook â€” åœ¨ React ç»„ä»¶ mount æ—¶è°ƒç”¨ä¸€æ¬¡ */
export function useModelsModuleShortcuts(onOpenScanner: () => void) {
  useEffect(() => {
    const off = registerShortcut('models.openScanner', () => {
      onOpenScanner();
    });
    return off;
  }, [onOpenScanner]);
}

/** æ¨¡å—äº‹ä»¶è®¢é˜… hook â€” æ¼”ç¤º eventBus.on(<domain>:<action>, ...) */
export function useModelsEvents(handler: (event: string, payload: unknown) => void) {
  useEffect(() => {
    const off = eventBus.on('plugin:enabled', (p) => handler('plugin:enabled', p));
    return off;
  }, [handler]);
}