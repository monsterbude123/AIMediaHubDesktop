// src/shared/api/asset/__tests__/dedupe.test.ts
// 25-asset-deduplication T9: API Client 单测
// 覆盖 BDD:
//   - getDuplicateGroups → GET /assets/duplicates
//   - previewDedupe → POST /assets/dedupe {preview:true}
//   - executeDedupe → POST /assets/dedupe {preview:false}
//
// ponytail: TDD 骨架，断言后端契约字段名 (snake_case) 与 api-contracts.md §1-3 严格一致
// | 触发条件: 端点路径或字段名变更 | 添加日期: 2026-07-19

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getDuplicateGroups, previewDedupe, executeDedupe } from '@/shared/api/asset/dedupe';
import type {
  DuplicateGroupList,
  DedupeResponse,
  DedupeStrategy,
} from '@/shared/types/asset';
import { apiClient } from '@/shared/api-client';

vi.mock('@/shared/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const mockedGet = vi.mocked(apiClient.get);
const mockedPost = vi.mocked(apiClient.post);

describe('25-asset-deduplication T9: dedupeApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('类型导出', () => {
    it('T9.1 暴露 4 个核心类型符号', () => {
      // 静态类型检查 — 通过 type-only import 验证导出
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const _typeCheck: {
        groups: DedupeStrategy;
        list: DuplicateGroupList;
        response: DedupeResponse;
      } = {
        groups: 'keep_newest' as DedupeStrategy,
        list: {} as DuplicateGroupList,
        response: {} as DedupeResponse,
      };
      expect(_typeCheck.groups).toBe('keep_newest');
    });
  });

  describe('getDuplicateGroups', () => {
    it('T9.2 调 GET /assets/duplicates + 默认 page=1 page_size=50', async () => {
      const fixture: DuplicateGroupList = {
        groups: [
          {
            file_hash: 'h1',
            count: 3,
            total_size: 3145728,
            earliest_modified: '2024-01-01T00:00:00Z',
            latest_modified: '2024-01-10T00:00:00Z',
            mount_ids: ['mount-1'],
            items: [
              {
                id: 1,
                file_path: '/D/img1.png',
                file_size: 1048576,
                modified_time: '2024-01-01T00:00:00Z',
                tag_count: 2,
                mount_id: 'mount-1',
                thumbnail_path: '/var/thumb/1.webp',
              },
            ],
          },
        ],
        total_groups: 1,
        total_duplicates: 2,
      };
      mockedGet.mockResolvedValue({ success: true, data: fixture, request_id: 'r1' });

      const result = await getDuplicateGroups();
      expect(mockedGet).toHaveBeenCalledWith('/assets/duplicates', {
        file_type: undefined,
        page: 1,
        page_size: 50,
      });
      expect(result).toEqual(fixture);
    });

    it('T9.3 传 file_type 时写入 query', async () => {
      mockedGet.mockResolvedValue({
        success: true,
        data: { groups: [], total_groups: 0, total_duplicates: 0 },
        request_id: 'r2',
      });
      await getDuplicateGroups('image,video', 2, 20);
      expect(mockedGet).toHaveBeenCalledWith('/assets/duplicates', {
        file_type: 'image,video',
        page: 2,
        page_size: 20,
      });
    });
  });

  describe('previewDedupe', () => {
    it('T9.4 调 POST /assets/dedupe {strategy, file_type, preview:true}', async () => {
      const resp: DedupeResponse = {
        deleted_ids: [1, 2],
        kept_ids: [3],
        skipped: [],
        failed: [],
        freed_bytes: 2097152,
        thumbnail_cleanup_warnings: 0,
        note: 'preview mode — no DB changes',
      };
      mockedPost.mockResolvedValue({ success: true, data: resp, request_id: 'r3' });
      const result = await previewDedupe('keep_newest', 'image,video');
      expect(mockedPost).toHaveBeenCalledWith('/assets/dedupe', {
        strategy: 'keep_newest',
        file_type: 'image,video',
        preview: true,
      });
      expect(result).toEqual(resp);
    });

    it('T9.5 keep_oldest 策略正确序列化', async () => {
      mockedPost.mockResolvedValue({
        success: true,
        data: {
          deleted_ids: [],
          kept_ids: [],
          skipped: [],
          failed: [],
          freed_bytes: 0,
          thumbnail_cleanup_warnings: 0,
          note: null,
        },
        request_id: 'r4',
      });
      await previewDedupe('keep_oldest');
      expect(mockedPost).toHaveBeenCalledWith('/assets/dedupe', {
        strategy: 'keep_oldest',
        file_type: undefined,
        preview: true,
      });
    });
  });

  describe('executeDedupe', () => {
    it('T9.6 调 POST /assets/dedupe {strategy, file_type, preview:false}', async () => {
      const resp: DedupeResponse = {
        deleted_ids: [1, 2],
        kept_ids: [3],
        skipped: [],
        failed: [],
        freed_bytes: 2097152,
        thumbnail_cleanup_warnings: 0,
        note: null,
      };
      mockedPost.mockResolvedValue({ success: true, data: resp, request_id: 'r5' });
      const result = await executeDedupe('keep_newest', 'image,video');
      expect(mockedPost).toHaveBeenCalledWith('/assets/dedupe', {
        strategy: 'keep_newest',
        file_type: 'image,video',
        preview: false,
      });
      expect(result.deleted_ids).toEqual([1, 2]);
    });

    it('T9.7 keep_all 策略不传 file_type 时不写 query', async () => {
      mockedPost.mockResolvedValue({
        success: true,
        data: {
          deleted_ids: [],
          kept_ids: [],
          skipped: [],
          failed: [],
          freed_bytes: 0,
          thumbnail_cleanup_warnings: 0,
          note: 'strategy=keep_all is no-op',
        },
        request_id: 'r6',
      });
      await executeDedupe('keep_all');
      expect(mockedPost).toHaveBeenCalledWith('/assets/dedupe', {
        strategy: 'keep_all',
        file_type: undefined,
        preview: false,
      });
    });
  });
});
