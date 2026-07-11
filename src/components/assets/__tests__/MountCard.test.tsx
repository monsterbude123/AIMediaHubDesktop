/**
 * MountCard.test.tsx — StorageMount 卡片组件测试
 *
 * 覆盖: 渲染信息展示, 操作按钮回调, 删除确认
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MountCard } from '@/components/assets/MountCard';
import type { StorageMountDetail } from '@/shared/types/asset';

const mockMount: StorageMountDetail = {
  id: 'mount-1',
  name: '我的图片目录',
  mount_type: 'local',
  base_path: '/home/user/images',
  enabled: true,
  scan_interval: 3600,
  last_scanned_at: '2026-01-15T08:30:00Z',
  asset_count: 128,
};

const noScanMount: StorageMountDetail = {
  id: 'mount-2',
  name: '新目录',
  mount_type: 'local',
  base_path: '/tmp/assets',
  enabled: true,
  scan_interval: 3600,
  last_scanned_at: undefined,
  asset_count: 0,
};

describe('MountCard', () => {
  let onScan: ReturnType<typeof vi.fn<(id: string) => void>>;
  let onVerify: ReturnType<typeof vi.fn<(id: string) => void>>;
  let onEdit: ReturnType<typeof vi.fn<(mount: StorageMountDetail) => void>>;
  let onDelete: ReturnType<typeof vi.fn<(id: string) => void>>;

  beforeEach(() => {
    onScan = vi.fn<(id: string) => void>();
    onVerify = vi.fn<(id: string) => void>();
    onEdit = vi.fn<(mount: StorageMountDetail) => void>();
    onDelete = vi.fn<(id: string) => void>();
  });

  it('渲染挂载名称和路径', () => {
    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText('我的图片目录')).toBeInTheDocument();
    expect(screen.getByText('/home/user/images')).toBeInTheDocument();
  });

  it('显示资产数量', () => {
    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText('128')).toBeInTheDocument();
    expect(screen.getByText('个资产')).toBeInTheDocument();
  });

  it('资产数量为 0 时显示 0', () => {
    render(
      <MountCard
        mount={noScanMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    // "0" 和 "个资产" 可能在不同元素中，用 contains 验证
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('个资产')).toBeInTheDocument();
  });

  it('显示挂载类型 badge', () => {
    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText('local')).toBeInTheDocument();
  });

  it('显示最后扫描时间', () => {
    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    // 验证包含"最后扫描:"标签（日期格式化因 locale 而异）
    expect(screen.getByText(/最后扫描:/)).toBeInTheDocument();
    // 不验证具体日期格式，因为 toLocaleString 依赖 Node 环境
  });

  it('无扫描时间时显示"未扫描"', () => {
    render(
      <MountCard
        mount={noScanMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    // "最后扫描: 未扫描" 中 "未扫描" 在同一文本节点中
    expect(screen.getByText(/最后扫描:\s*未扫描/)).toBeInTheDocument();
  });

  it('点击扫描按钮触发 onScan', () => {
    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    const scanBtn = screen.getByLabelText('扫描');
    fireEvent.click(scanBtn);
    expect(onScan).toHaveBeenCalledWith('mount-1');
  });

  it('点击验证按钮触发 onVerify', () => {
    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    const verifyBtn = screen.getByLabelText('验证');
    fireEvent.click(verifyBtn);
    expect(onVerify).toHaveBeenCalledWith('mount-1');
  });

  it('点击编辑按钮触发 onEdit', () => {
    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    const editBtn = screen.getByLabelText('编辑');
    fireEvent.click(editBtn);
    expect(onEdit).toHaveBeenCalledWith(mockMount);
  });

  it('点击删除按钮弹出确认 → 确认后触发 onDelete', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    const deleteBtn = screen.getByLabelText('删除');
    fireEvent.click(deleteBtn);

    expect(confirmSpy).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalledWith('mount-1');

    confirmSpy.mockRestore();
  });

  it('取消删除确认时不触发 onDelete', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(
      <MountCard
        mount={mockMount}
        onScan={onScan}
        onVerify={onVerify}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    const deleteBtn = screen.getByLabelText('删除');
    fireEvent.click(deleteBtn);

    expect(onDelete).not.toHaveBeenCalled();

    confirmSpy.mockRestore();
  });
});
