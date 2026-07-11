// src/shared/types/plugin.ts
// 与 Rust PluginInfo / PluginDetail / PluginTagDimension 1:1 对齐

export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  status: 'enabled' | 'disabled' | 'incompatible' | 'error';
  description?: string;
  permissions: PluginPermission[];
  tag_dimensions: PluginTagDimension[];
  ui_contributions?: PluginUIContributions;
  installed_at: string;
  updated_at: string;
}

export interface PluginDetail extends PluginInfo {
  manifest_json: Record<string, unknown>;
  data_dir?: string;
}

export interface PluginTagDimension {
  key: string;
  name: string;
  parent: string | null;
  preset_values: string[];
}

export interface PluginUIContributions {
  sidebar_menu?: {
    label: string;
    icon: string;
    order: number;
  };
  routes?: string[];
}

export type PluginPermission =
  | 'assets:read'
  | 'assets:write'
  | 'tasks:create'
  | 'tasks:read'
  | 'tasks:cancel'
  | 'tags:read'
  | 'tags:write'
  | 'config:read'
  | 'config:write';

export interface RescanResult {
  scanned: number;
  new: number;
  updated: number;
  unchanged: number;
  failed: number;
}
