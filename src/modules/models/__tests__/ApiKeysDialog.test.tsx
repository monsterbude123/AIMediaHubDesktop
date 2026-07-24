// src/modules/models/__tests__/ApiKeysDialog.test.tsx
// L6 治本: API Key 管理 (C1) — 验证 3 provider 状态渲染 + CRUD

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ApiKeysDialog } from '../ApiKeysDialog';

// Mock api-client
vi.mock('../api-client', async () => {
  return {
    listApiKeys: vi.fn(),
    upsertApiKey: vi.fn(),
    deleteApiKey: vi.fn(),
  };
});

import * as apiClient from '../api-client';

describe('L6 治本 — ApiKeysDialog (C1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('AK-01 渲染 3 个 provider 行 (civitai/huggingface/modelscope)', async () => {
    vi.mocked(apiClient.listApiKeys).mockResolvedValue([
      { provider: 'civitai', configured: false, masked_key: null, source: 'none' },
      { provider: 'huggingface', configured: true, masked_key: 'hf_a****', source: 'user' },
      { provider: 'modelscope', configured: true, masked_key: 'ms-e****', source: 'env' },
    ]);

    render(<ApiKeysDialog onClose={() => {}} />);
    await waitFor(() => {
      expect(screen.getByTestId('api-key-row-civitai')).toBeInTheDocument();
      expect(screen.getByTestId('api-key-row-huggingface')).toBeInTheDocument();
      expect(screen.getByTestId('api-key-row-modelscope')).toBeInTheDocument();
    });
  });

  it('AK-02 未配置的 provider 显示输入框', async () => {
    vi.mocked(apiClient.listApiKeys).mockResolvedValue([
      { provider: 'civitai', configured: false, masked_key: null, source: 'none' },
      { provider: 'huggingface', configured: false, masked_key: null, source: 'none' },
      { provider: 'modelscope', configured: false, masked_key: null, source: 'none' },
    ]);

    render(<ApiKeysDialog onClose={() => {}} />);
    await waitFor(() => {
      expect(screen.getByTestId('api-key-input-civitai')).toBeInTheDocument();
      expect(screen.getByTestId('api-key-input-huggingface')).toBeInTheDocument();
      expect(screen.getByTestId('api-key-input-modelscope')).toBeInTheDocument();
    });
  });

  it('AK-03 已配置的 provider 显示 masked_key', async () => {
    vi.mocked(apiClient.listApiKeys).mockResolvedValue([
      { provider: 'civitai', configured: true, masked_key: 'civ_****', source: 'user' },
      { provider: 'huggingface', configured: false, masked_key: null, source: 'none' },
      { provider: 'modelscope', configured: false, masked_key: null, source: 'none' },
    ]);

    render(<ApiKeysDialog onClose={() => {}} />);
    await waitFor(() => {
      expect(screen.getByTestId('api-key-masked-civitai').textContent).toContain('civ_****');
    });
  });

  it('AK-04 点击保存触发 upsertApiKey', async () => {
    vi.mocked(apiClient.listApiKeys).mockResolvedValue([
      { provider: 'civitai', configured: false, masked_key: null, source: 'none' },
      { provider: 'huggingface', configured: false, masked_key: null, source: 'none' },
      { provider: 'modelscope', configured: false, masked_key: null, source: 'none' },
    ]);
    vi.mocked(apiClient.upsertApiKey).mockResolvedValue({
      provider: 'civitai',
      configured: true,
      masked_key: 'civi****',
      source: 'user',
    });

    render(<ApiKeysDialog onClose={() => {}} />);
    await waitFor(() => {
      expect(screen.getByTestId('api-key-input-civitai')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByTestId('api-key-input-civitai'), {
      target: { value: 'civitai-secret-12345' },
    });
    fireEvent.click(screen.getByTestId('api-key-save-civitai'));

    await waitFor(() => {
      expect(apiClient.upsertApiKey).toHaveBeenCalledWith('civitai', 'civitai-secret-12345');
    });
  });
});
