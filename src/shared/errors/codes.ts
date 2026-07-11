// src/shared/errors/codes.ts
// 应用配置（AppConfig）相关错误码常量
// 与 contracts/validation-rules.md §X 字段级验证规则表对齐
//
// 错误消息格式：E_CONFIG_<SCOPE>_<REASON>，与契约保持一致。

/** 设置项 ID 格式不合法（不符合 'category.key' 模式） */
export const E_CONFIG_SETTING_ID_INVALID = 'E_CONFIG_SETTING_ID_INVALID';

/** 主题值不在 ['light', 'dark', 'system'] 范围内 */
export const E_CONFIG_THEME_INVALID = 'E_CONFIG_THEME_INVALID';

/** 布尔值字段传入非 boolean */
export const E_CONFIG_BOOLEAN_INVALID = 'E_CONFIG_BOOLEAN_INVALID';

/** Sidebar 宽度超出 [200, 400] 范围 */
export const E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE = 'E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE';

/** BottomPanel 高度超出 [100, 500] 范围 */
export const E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE =
  'E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE';

/** 移动端断点超出 [320, 1024] 范围 */
export const E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE = 'E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE';

/** 字号超出 [10, 32] 范围 */
export const E_CONFIG_FONT_SIZE_OUT_OF_RANGE = 'E_CONFIG_FONT_SIZE_OUT_OF_RANGE';

/** 业务模块未注册（尝试 contribute 时） */
export const E_CONFIG_MODULE_NOT_REGISTERED = 'E_CONFIG_MODULE_NOT_REGISTERED';

/** 业务模块已注册过 contribute（重复注册） */
export const E_CONFIG_MODULE_DUPLICATE = 'E_CONFIG_MODULE_DUPLICATE';

/** 设置项 category 不在 5 种合法分类内 */
export const E_CONFIG_CATEGORY_INVALID = 'E_CONFIG_CATEGORY_INVALID';

/** 设置项 control 不在 5 种合法控件内 */
export const E_CONFIG_CONTROL_INVALID = 'E_CONFIG_CONTROL_INVALID';

/**
 * 构造带错误码的 Error 对象。
 * @param code 错误码常量
 * @param message 错误消息正文
 */
export function makeConfigError(code: string, message: string): Error {
  return new Error(`${code}: ${message}`);
}
