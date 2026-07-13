#!/usr/bin/env python3
"""23-modules-shrink 三次精修: 01-asset 307→≤300"""
import os

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'
TARGET = 300


def safe_read(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


def safe_write(path, content):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(content)


def verify_no_bom(path):
    with open(path, 'rb') as f:
        head = f.read(3)
    if head == b'\xef\xbb\xbf':
        raise RuntimeError(f'BOM detected in {path}')
    return head


def count_lines(text):
    if not text:
        return 0
    return text.count('\n') + (0 if text.endswith('\n') else 1)


f1 = os.path.join(BASE, '01-asset-management.md')
c1 = safe_read(f1)
print(f'01 起始行数: {count_lines(c1)}')

# 替换 §11 Phase 范围为更紧凑
old_11 = '''## 11. Phase 范围

| 功能 | Phase 1 | 说明 |
|------|---------|------|
| 本地路径扫描 | ✅ | walkdir + SHA256 去重 + mtime 增量 |
| PNG AIGC 元数据提取 | ✅ | ComfyUI + SD WebUI |
| 视频元数据（ffprobe） | ✅ | |
| 音频元数据（ffprobe） | ✅ | |
| 图片/视频缩略图 | ✅ | image-rs + ffmpeg |
| 文本/3D 元数据提取 | ✅ | 基础格式检测 |
| SFTP 挂载 | Phase 2 | feature gate |
| S3 挂载 | Phase 2 | feature gate |
| 3D 模型缩略图 | Phase 3 | |
| 音频波形图 | Phase 3 | |
| 资产集合（Project/Playlist） | Phase 2 | |

---'''
new_11 = '''## 11. Phase 范围

| Phase 1 ✅ | Phase 2 | Phase 3 |
|------------|---------|---------|
| 本地路径扫描 (walkdir + SHA256 + mtime 增量) | SFTP / S3 挂载 (feature gate) | 3D 模型缩略图 |
| PNG AIGC 元数据 (ComfyUI + SD WebUI) | 资产集合 (Project/Playlist) | 音频波形图 |
| 视频/音频元数据 (ffprobe) | | |
| 图片/视频缩略图 (image-rs + ffmpeg) | | |
| 文本/3D 元数据 (基础检测) | | |

---'''
assert old_11 in c1, 'old_11 not found'
c1 = c1.replace(old_11, new_11)
print(f'  替换 §11: {count_lines(c1)} 行')

# 替换 §9 事件表 → 简化
old_9 = '''## 9. 与其他模块的交互事件

| 事件 | SSE event 名称 | 触发时机 | 订阅者 |
|------|---------------|----------|--------|
| `ScanEvent::Started` | `scan:started` | 扫描启动 | 前端 UI（SSE） |
| `ScanEvent::Progress` | `progress` | 扫描进度更新 | 前端 UI（SSE） |
| `ScanEvent::Completed` | `complete` | 扫描完成 | 前端 UI、插件 |
| `ScanEvent::Error` | `error` | 扫描出错 | 前端 UI |
| `ScanEvent::Stopped` | `stopped` | 扫描被用户中断 | 前端 UI |

---'''
new_9 = '''## 9. 与其他模块的交互事件

| ScanEvent variant | SSE event | 触发时机 | 订阅者 |
|-------------------|-----------|----------|--------|
| `Started` | `scan:started` | 扫描启动 | 前端 UI |
| `Progress` | `progress` | 进度更新 | 前端 UI |
| `Completed` | `complete` | 扫描完成 | 前端 UI + 插件 |
| `Error` | `error` | 扫描出错 | 前端 UI |
| `Stopped` | `stopped` | 用户中断 | 前端 UI |

---'''
assert old_9 in c1, 'old_9 not found'
c1 = c1.replace(old_9, new_9)
print(f'  替换 §9: {count_lines(c1)} 行')

safe_write(f1, c1)
verify_no_bom(f1)
final_lines = count_lines(c1)
print(f'01 最终行数: {final_lines}')
assert final_lines <= TARGET, f'01-asset: {final_lines} > {TARGET}'
print('✅ 01-asset 三次精修完成')
