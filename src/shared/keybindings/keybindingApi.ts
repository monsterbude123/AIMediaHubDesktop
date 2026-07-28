// src/shared/keybindings/keybindingApi.ts
// å…¬å¼€ç»™åŽç»­æ¨¡å—çš„å¿«æ·é”®æ³¨å†Œ hook
// æ¨¡å—åœ¨ mount æ—¶è°ƒ,unmount æ—¶ unsub
//
// ç”¨é€”: æ¨¡å—ä¸å†éœ€è¦æ‰‹åŠ¨ç®¡ç† commandRegistry,ç»Ÿä¸€å…¥å£
// ç”¨æ³•:
//   useEffect(() => {
//     const off = registerShortcut('models.openScanner', () => setShowScanner(true));
//     return off;  // è‡ªåŠ¨ unsub
//   }, []);

import { registerCommand, type CommandHandler } from './keybindingService';

/** æ³¨å†Œä¸€ä¸ª vscode-style command,è¿”å›ž unsub å‡½æ•° */
export function registerShortcut(
  commandId: string,
  handler: CommandHandler
): () => void {
  return registerCommand(commandId, handler);
}