// src/shared/types/index.ts — 统一导出 barrel

export type {
  ApiResponse,
  ApiErrorDetail,
  ApiWarningDetail,
  HealthCheckResponse,
  Pagination,
} from './common';

export { ApiRequestError } from './common';

export type {
  PluginInfo,
  PluginDetail,
  PluginTagDimension,
  PluginUIContributions,
  PluginPermission,
  RescanResult,
} from './plugin';

export type {
  StorageMountDetail,
  CreateMountRequest,
  UpdateMountRequest,
} from './asset';

export type {
  SidebarTabDef,
  ModuleDef,
  Tab,
  LeafNode,
  SplitBranch,
  SplitNode,
  DropZone,
  BottomPanelTab,
  RightPanelTab,
} from './workbench';

export type {
  ModuleOpenEvent,
  ModuleCloseEvent,
  TabDragEndEvent,
  LayoutResizeEvent,
  ResponsiveChangeEvent,
  PanelToggleEvent,
  WorkbenchEventMap,
} from './workbench-events';

export { onWorkbenchEvent, emitWorkbenchEvent } from './workbench-events';
