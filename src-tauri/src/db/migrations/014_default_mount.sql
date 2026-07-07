-- Add is_default column to storage_mounts
ALTER TABLE storage_mounts ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0;

-- Add UNIQUE index on base_path for INSERT OR IGNORE idempotency
CREATE UNIQUE INDEX IF NOT EXISTS idx_storage_mounts_base_path ON storage_mounts(base_path);
