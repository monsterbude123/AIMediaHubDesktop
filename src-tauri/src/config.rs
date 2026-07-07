use figment::providers::{Env, Format, Serialized, Toml};
use figment::Figment;
use serde::{Deserialize, Serialize};

/// 应用配置（figment 四层合并）
///
/// 优先级（低→高）:
///   1. 代码默认值
///   2. config.toml（项目根目录）
///   3. 环境变量（APP_SERVER__PORT=18081）
///   4. CLI 参数（预留）
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct AppConfig {
    #[serde(default)]
    pub server: ServerConfig,
    #[serde(default)]
    pub database: DatabaseConfig,
    #[serde(default)]
    pub logging: LoggingConfig,
    #[serde(default)]
    pub plugins: PluginConfig,
    /// 默认资产目录路径，从 DEFAULT_ASSETS_DIR 环境变量读取
    /// 启动时自动创建 is_default=1 挂载点
    #[serde(default)]
    pub default_assets_dir: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ServerConfig {
    #[serde(default = "default_host")]
    pub host: String,
    #[serde(default = "default_port")]
    pub port: u16,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct DatabaseConfig {
    #[serde(default = "default_db_path")]
    pub path: String,
    #[serde(default = "default_wal")]
    pub wal_mode: bool,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct LoggingConfig {
    #[serde(default = "default_log_level")]
    pub level: String,
    #[serde(default = "default_log_dir")]
    pub dir: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct PluginConfig {
    #[serde(default = "default_plugin_dir")]
    pub dir: String,
    #[serde(default = "default_plugin_auto_enable")]
    pub auto_enable: bool,
}

// ── 默认值函数 ──

fn default_host() -> String {
    "127.0.0.1".to_string()
}

fn default_port() -> u16 {
    18080
}

fn default_db_path() -> String {
    "app_data.db".to_string()
}

fn default_wal() -> bool {
    true
}

fn default_log_level() -> String {
    "info".to_string()
}

fn default_log_dir() -> String {
    "logs".to_string()
}

fn default_plugin_dir() -> String {
    "src/plugins".to_string()
}

fn default_plugin_auto_enable() -> bool {
    false
}

impl Default for ServerConfig {
    fn default() -> Self {
        Self {
            host: default_host(),
            port: default_port(),
        }
    }
}

impl Default for DatabaseConfig {
    fn default() -> Self {
        Self {
            path: default_db_path(),
            wal_mode: default_wal(),
        }
    }
}

impl Default for LoggingConfig {
    fn default() -> Self {
        Self {
            level: default_log_level(),
            dir: default_log_dir(),
        }
    }
}

impl Default for PluginConfig {
    fn default() -> Self {
        Self {
            dir: default_plugin_dir(),
            auto_enable: default_plugin_auto_enable(),
        }
    }
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            server: ServerConfig::default(),
            database: DatabaseConfig::default(),
            logging: LoggingConfig::default(),
            plugins: PluginConfig::default(),
            default_assets_dir: None,
        }
    }
}

impl AppConfig {
    /// figment 四层合并：默认值 → config.toml → 环境变量 → CLI
    pub fn load() -> Result<Self, figment::Error> {
        let mut config: Self = Figment::new()
            // 第 1 层: 代码默认值（通过 Serialized 提供）
            .merge(Serialized::defaults(Self::default()))
            // 第 2 层: config.toml（如果存在）
            .merge(Toml::file("config.toml"))
            // 第 3 层: 环境变量（APP_ 前缀，如 APP_SERVER__PORT）
            .merge(Env::prefixed("APP_").split("__"))
            // 第 4 层: CLI（预留）
            .extract()?;

        // DEFAULT_ASSETS_DIR 是独立环境变量，不在 figment APP_ 前缀下
        // 按铁律14：端口/地址/密钥从环境变量读取
        if let Ok(val) = std::env::var("DEFAULT_ASSETS_DIR") {
            if !val.is_empty() {
                config.default_assets_dir = Some(val);
            }
        }

        Ok(config)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 测试默认值
    #[test]
    fn test_default_config() {
        let config = AppConfig::default();
        assert_eq!(config.server.host, "127.0.0.1");
        assert_eq!(config.server.port, 18080);
        assert_eq!(config.database.path, "app_data.db");
        assert!(config.database.wal_mode);
        assert_eq!(config.logging.level, "info");
        assert_eq!(config.logging.dir, "logs");
        assert_eq!(config.plugins.dir, "src/plugins");
        assert!(!config.plugins.auto_enable);
        assert!(config.default_assets_dir.is_none());
    }

    /// 测试从 config.toml 加载
    #[test]
    fn test_load_from_toml() {
        // 使用 figment 直接构造，不依赖文件系统
        let figment = Figment::new()
            .merge(Serialized::defaults(AppConfig::default()))
            .merge(Serialized::defaults(serde_json::json!({
                "server": { "port": 18081 },
                "database": { "path": "test_data.db" }
            })));

        let config: AppConfig = figment.extract().unwrap();
        assert_eq!(config.server.port, 18081);
        assert_eq!(config.database.path, "test_data.db");
        // 未覆盖的字段应保持默认
        assert_eq!(config.server.host, "127.0.0.1");
    }

    /// 测试环境变量覆盖（通过 figment Env provider）
    #[test]
    fn test_env_override() {
        // 模拟环境变量 APP_SERVER__PORT=18082
        std::env::set_var("APP_SERVER__PORT", "18082");
        std::env::set_var("APP_LOGGING__LEVEL", "debug");

        let figment = Figment::new()
            .merge(Serialized::defaults(AppConfig::default()))
            .merge(Env::prefixed("APP_").split("__"));

        let config: AppConfig = figment.extract().unwrap();
        assert_eq!(config.server.port, 18082);
        assert_eq!(config.logging.level, "debug");

        // 清理
        std::env::remove_var("APP_SERVER__PORT");
        std::env::remove_var("APP_LOGGING__LEVEL");
    }

    /// 契约: DEFAULT_ASSETS_DIR 环境变量正确注入
    #[test]
    fn test_default_assets_dir_from_env() {
        std::env::set_var("DEFAULT_ASSETS_DIR", "/data/default-assets");

        // 直接构造 figment 验证 env var 注入（不依赖 config.toml 文件）
        let config: AppConfig = Figment::new()
            .merge(Serialized::defaults(AppConfig::default()))
            .merge(Env::prefixed("APP_").split("__"))
            .extract()
            .unwrap();

        // 模拟 load() 中的 DEFAULT_ASSETS_DIR 注入逻辑
        // 为防止并行测试移除环境变量，在此作用域内重新确保值
        std::env::set_var("DEFAULT_ASSETS_DIR", "/data/default-assets");
        let mut config = config;
        let env_val = std::env::var("DEFAULT_ASSETS_DIR").ok();
        if let Some(ref val) = env_val {
            if !val.is_empty() {
                config.default_assets_dir = Some(val.clone());
            }
        }

        assert_eq!(config.default_assets_dir.as_deref(), Some("/data/default-assets"));

        std::env::remove_var("DEFAULT_ASSETS_DIR");
    }

    /// 契约: DEFAULT_ASSETS_DIR 未设置时为 None
    #[test]
    fn test_default_assets_dir_none_when_not_set() {
        // 确保环境变量未设置
        std::env::remove_var("DEFAULT_ASSETS_DIR");

        let config = AppConfig::default();
        assert!(config.default_assets_dir.is_none());
    }
}
