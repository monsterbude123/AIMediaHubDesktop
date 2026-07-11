# C3: Metadata Extraction

> **Capability**: 从资产文件中提取技术元数据和 AIGC 生成参数
> **依赖**: C2 (Scanner 调用提取器) + `aigc_meta` 表
> **产出**: `services/scanner/metadata/` — 5 种提取器 + Registry

---

## BDD Scenarios

### Scenario 1: PNG 文件含 ComfyUI workflow

```
Given 一张由 ComfyUI 生成的 PNG 文件（tEXt chunk 含 "workflow" key）
When  Scanner 调用 PngMetadataExtractor.extract(path)
Then  返回 ExtractedMeta {
       aigc: Some(AigcMeta {
         source_tool: "comfyui",
         prompt: "a beautiful sunset...",
         negative_prompt: "blurry, low quality",
         steps: 20, sampler: "euler", cfg_scale: 7.0,
         seed: 1234567890, width: 1024, height: 1024,
         workflow_json: "{...完整 ComfyUI JSON...}"
       }),
       technical: TechnicalMeta { width: 1024, height: 1024, ... }
     }
```

### Scenario 2: PNG 文件含 SD WebUI parameters

```
Given 一张由 Stable Diffusion WebUI 生成的 PNG（tEXt chunk 含 "parameters" key）
When  调用 PngMetadataExtractor.extract(path)
Then  从 parameters 文本解析：
     "prompt\nNegative prompt: neg\nSteps: 30, Sampler: DPM++ 2M Karras, CFG scale: 7, Seed: 987654, Size: 512x768, Model: sd_xl"
     →
     AigcMeta { source_tool: "automatic1111", prompt: "prompt", negative_prompt: "neg",
                steps: 30, sampler: "DPM++ 2M Karras", cfg_scale: 7.0,
                seed: 987654, width: 512, height: 768, model_name: "sd_xl" }
```

### Scenario 3: 普通 PNG（无 AIGC chunk）

```
Given 一张普通截图 PNG（无 tEXt "parameters" 或 "workflow" chunk）
When  调用 PngMetadataExtractor.extract(path)
Then  返回 ExtractedMeta { aigc: None, technical: TechnicalMeta { width, height } }
And   资产正常入库（作为普通图片，不写入 aigc_meta 表）
```

### Scenario 4: 视频文件元数据提取

```
Given 一个 MP4 视频文件（duration=120s, codec=h264, fps=30, resolution=1920x1080）
When  调用 VideoMetadataExtractor.extract(path)（依赖 ffprobe）
Then  返回 ExtractedMeta {
       aigc: None,
       technical: TechnicalMeta {
         duration: 120.0, codec: "h264", fps: 30.0,
         width: 1920, height: 1080, bitrate: ...
       }
     }
```

### Scenario 5: 元数据提取失败不阻塞入库

```
Given 一个损坏的 PNG 文件（无法解析）
When  调用 PngMetadataExtractor.extract(path)
Then  返回 Err(AppError::MetadataExtractionFailed)
And  扫描器捕获错误 → 记录 warning 日志
And   文件仍作为普通资产入库（file_type=image, technical_meta=null）
And   继续处理下一个文件
```

---

## Invariants

### I1: 提取器注册表模式

```rust
pub trait MetadataExtractor: Send + Sync {
    fn supported_types(&self) -> Vec<AssetType>;
    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError>;
}

// Registry: HashMap<AssetType, Vec<Box<dyn MetadataExtractor>>>
// find(file_type) 返回第一个匹配的提取器
```

| 提取器 | 支持类型 | 外部依赖 |
|--------|---------|----------|
| `PngMetadataExtractor` | Image (PNG/JPEG) | `image` crate |
| `VideoMetadataExtractor` | Video | ffprobe |
| `AudioMetadataExtractor` | Audio | ffprobe |
| `TextMetadataExtractor` | Text | 无 |
| `ModelMetadataExtractor` | Model3D | 无（Phase 1 仅格式检测） |

### I2: AIGC 元数据与资产 1:1 绑定

- `aigc_meta.asset_id` UNIQUE REFERENCES assets(id) ON DELETE CASCADE
- 一个资产最多一条 AIGC 元数据
- 资产删除时 CASCADE 自动删除 aigc_meta
- 重新扫描时 UPDATE（非 INSERT）已有 aigc_meta 记录

### I3: PNG chunk 解析容错

- 非关键 chunk 损坏 → 跳过该 chunk，继续解析其他
- "parameters" 文本解析失败 → `raw_parameters` 保留原文，解析字段为 null
- "workflow" JSON 解析失败 → `workflow_json` 保留原文，不解析具体字段
- 绝不因元数据问题导致文件不入库

---

## E2E Scenarios

### E2E-1: 混合目录扫描

```
1. 准备测试目录：
   - comfyui_output.png（含 workflow chunk）
   - sd_output.png（含 parameters chunk）
   - normal_screenshot.png（无 AIGC chunk）
   - video.mp4（正常视频）
   - corrupt.png（损坏文件）
2. 触发扫描
3. 验证：
   - 5 条 assets 记录（corrupt.png 也入库）
   - 2 条 aigc_meta 记录（comfyui_output + sd_output）
   - normal_screenshot.png 的 aigc_meta 关联为 null
   - corrupt.png 的 technical_meta 为 null
```

### E2E-2: ffprobe 不可用时的降级

```
1. 系统未安装 ffprobe
2. 扫描含视频/音频的目录
3. 验证：
   - VideoMetadataExtractor 返回 warning
   - 视频文件仍入库（file_type=video, technical_meta=null）
   - 不生成视频缩略图
   - 扫描不中断
```

### E2E-3: 重新扫描更新元数据

```
1. 初始扫描：sd_output.png → seed=111
2. 外部替换 sd_output.png 为新图片（seed=222）
3. 增量扫描（mtime 变更）→ 重新提取
4. aigc_meta 记录更新：seed=222
```

---

## Error Codes

| 码 | 场景 |
|----|------|
| 101003 | 元数据提取失败（文件损坏、格式不支持）— 非致命，文件仍入库 |

---

## Out of Scope

- AI 视觉模型自动描述图片（vision_description 字段保留，Phase 2+）
- 自定义元数据提取器插件（Phase 3）
- 视频/音频流级别元数据（章节、字幕轨道等）
- 3D 模型详细解析（poly_count、材质等 → Phase 3）
- EXIF/GPS 地理信息提取

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| MetadataSidebar 宽度 | 固定 320px（`w-80`），紧凑模式下保持 |
| 分区标题 | `text-xs font-semibold uppercase tracking-wider` |
| Prompt 框 | `max-h-24 overflow-y-auto`，紧凑模式下 `max-h-20` |
| Workflow JSON 框 | `max-h-48`，紧凑模式下 `max-h-32`，`font-mono text-xs` |
| 参数网格 | 2×2 网格，标签 `text-xs`，值 `text-sm` |

**关联 UI 规范文档**: [prototypes/metadata-sidebar.md §1 颜色规范](../../../prototypes/metadata-sidebar.md)

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 元数据提取 BDD/Invariants/E2E 场景 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节 |
