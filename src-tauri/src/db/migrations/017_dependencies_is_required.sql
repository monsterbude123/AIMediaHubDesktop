-- Migration 017: dependencies.is_required column add
-- 来源: Phase B Step 4 Sweep 1 — 让 c4_reverse_dependencies_returns_200 测试 SQL 合法
-- 背景: 09-model-management Phase B 测试 c4 用 `INSERT INTO dependencies (..., is_required)` 直接写列,
--       但 V1 schema 漏了 is_required 列。本次补列 + dependencies.rs 实际写入。
-- 前置: 016_09_model_management.sql (dependencies 表已存在)
-- 设计原则: nullable default 0 (false),向后兼容 V1 数据(已有行 is_required=0)
-- 范围: 仅 schema 增量 + B4-1 metadata_enrich_service 不受影响
--
-- ponytail: schema 增量最小化 | 触发条件: 无
-- 添加日期: 2026-07-14

ALTER TABLE dependencies ADD COLUMN is_required INTEGER NOT NULL DEFAULT 0;
