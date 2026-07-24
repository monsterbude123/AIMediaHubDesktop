// src/modules/tasks/TasksModule.tsx
// 任务队列模块主视图 — C 级 → B 级升级
// 对齐: docs/standards/ui-component-guide.md §3.3

import { useState, useMemo } from 'react';
import {
  Loader,
  Clock,
  CheckCircle2,
  XCircle,
  PauseCircle,
  BarChart3,
  Search,
  Pause,
  X,
  RotateCcw,
  FileText,
  Image,
  Video,
  Music,
  Download,
  WandSparkles,
  RefreshCw,
} from 'lucide-react';

type TaskStatus = 'running' | 'queued' | 'completed' | 'failed' | 'paused';
type TaskType = 'image-gen' | 'video-gen' | 'download' | 'batch' | 'upscale' | 'watermark';

interface Task {
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  progress: number;
  provider: string;
  model: string | null;
  prompt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
}

// ── 示例数据 ──

const MOCK_TASKS: Task[] = [
  {
    id: 'task-001',
    title: '生成赛博朋克城市夜景',
    type: 'image-gen',
    status: 'running',
    progress: 67,
    provider: 'ComfyUI Local',
    model: 'FLUX.1-dev',
    prompt: 'cyberpunk city at night, neon lights, rain, cinematic lighting, 8k',
    startedAt: '2026-07-21 14:23:00',
    completedAt: null,
    error: null,
  },
  {
    id: 'task-002',
    title: 'AI 视频生成 - 樱花飘落慢动作',
    type: 'video-gen',
    status: 'queued',
    progress: 0,
    provider: 'ComfyUI Local',
    model: 'Wan2.1',
    prompt: 'cherry blossoms falling in slow motion, spring garden, cinematic',
    startedAt: null,
    completedAt: null,
    error: null,
  },
  {
    id: 'task-003',
    title: '下载 CivitAI 模型文件',
    type: 'download',
    status: 'running',
    progress: 45,
    provider: 'CivitAI',
    model: null,
    prompt: null,
    startedAt: '2026-07-21 14:30:00',
    completedAt: null,
    error: null,
  },
  {
    id: 'task-004',
    title: '批量图片超分辨率放大',
    type: 'batch',
    status: 'completed',
    progress: 100,
    provider: 'ComfyUI Local',
    model: 'RealESRGAN',
    prompt: null,
    startedAt: '2026-07-21 13:00:00',
    completedAt: '2026-07-21 13:15:00',
    error: null,
  },
  {
    id: 'task-005',
    title: '生成动漫角色立绘',
    type: 'image-gen',
    status: 'completed',
    progress: 100,
    provider: 'OpenAI',
    model: 'dall-e-3',
    prompt: 'anime character full body illustration, fantasy armor, clean lineart',
    startedAt: '2026-07-21 12:00:00',
    completedAt: '2026-07-21 12:02:00',
    error: null,
  },
  {
    id: 'task-006',
    title: '视频去水印处理',
    type: 'watermark',
    status: 'failed',
    progress: 23,
    provider: 'ComfyUI Local',
    model: 'ProPainter',
    prompt: null,
    startedAt: '2026-07-21 11:45:00',
    completedAt: '2026-07-21 11:48:00',
    error: 'GPU 内存不足 (OOM), 需要 ≥ 8GB VRAM',
  },
  {
    id: 'task-007',
    title: '生成风景油画风格图片 x4',
    type: 'batch',
    status: 'paused',
    progress: 50,
    provider: 'Stable Diffusion API',
    model: 'SDXL',
    prompt: 'landscape oil painting, impressionist style, vibrant colors',
    startedAt: '2026-07-21 10:00:00',
    completedAt: null,
    error: null,
  },
  {
    id: 'task-008',
    title: '4K 图片超分放大',
    type: 'upscale',
    status: 'queued',
    progress: 0,
    provider: 'ComfyUI Local',
    model: '4x-UltraSharp',
    prompt: null,
    startedAt: null,
    completedAt: null,
    error: null,
  },
  {
    id: 'task-009',
    title: '生成产品展示视频',
    type: 'video-gen',
    status: 'failed',
    progress: 88,
    provider: 'Gemini',
    model: 'Veo 2',
    prompt: 'product showcase, rotating view, studio lighting',
    startedAt: '2026-07-21 09:00:00',
    completedAt: '2026-07-21 09:15:00',
    error: 'API 配额已耗尽',
  },
];

// ── 工具函数 ──

function getTaskIcon(type: TaskType) {
  switch (type) {
    case 'image-gen':
      return Image;
    case 'video-gen':
      return Video;
    case 'download':
      return Download;
    case 'batch':
      return WandSparkles;
    case 'upscale':
      return RefreshCw;
    case 'watermark':
      return Music;
  }
}

function getTaskGradient(type: TaskType): string {
  switch (type) {
    case 'image-gen':
      return 'linear-gradient(135deg, rgba(59,130,246,0.3), rgba(168,85,247,0.3))';
    case 'video-gen':
      return 'linear-gradient(135deg, rgba(239,68,68,0.3), rgba(245,158,11,0.3))';
    case 'download':
      return 'linear-gradient(135deg, rgba(34,197,94,0.3), rgba(59,130,246,0.3))';
    case 'batch':
      return 'linear-gradient(135deg, rgba(168,85,247,0.3), rgba(236,72,153,0.3))';
    default:
      return 'linear-gradient(135deg, rgba(100,116,139,0.3), rgba(148,163,184,0.3))';
  }
}

function getStatusText(status: TaskStatus): string {
  switch (status) {
    case 'running':
      return '进行中';
    case 'queued':
      return '排队中';
    case 'completed':
      return '已完成';
    case 'failed':
      return '失败';
    case 'paused':
      return '已暂停';
  }
}

function getStatusColor(
  status: TaskStatus
): { text: string; icon: string; progress: string } {
  switch (status) {
    case 'running':
      return { text: 'text-state-info', icon: 'text-state-info', progress: 'bg-primary' };
    case 'queued':
      return { text: 'text-state-warning', icon: 'text-state-warning', progress: 'bg-muted' };
    case 'completed':
      return { text: 'text-state-success', icon: 'text-state-success', progress: 'bg-primary' };
    case 'failed':
      return { text: 'text-state-error', icon: 'text-state-error', progress: 'bg-muted' };
    case 'paused':
      return { text: 'text-state-warning', icon: 'text-state-warning', progress: 'bg-state-warning' };
  }
}

// ── 子组件 ──

function TaskItem({ task }: { task: Task }) {
  const Icon = getTaskIcon(task.type);
  const colors = getStatusColor(task.status);
  const StatusIconComp =
    task.status === 'running'
      ? Loader
      : task.status === 'queued'
        ? Clock
        : task.status === 'completed'
          ? CheckCircle2
          : task.status === 'failed'
            ? XCircle
            : PauseCircle;

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 border-b border-border-subtle hover:bg-accent transition-colors group">
      {/* 缩略图 */}
      <div
        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: getTaskGradient(task.type) }}
      >
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>

      {/* 内容 */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-foreground truncate">{task.title}</span>
          <StatusIconComp className={`w-3 h-3 shrink-0 ${colors.icon} ${task.status === 'running' ? 'animate-spin' : ''}`} />
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] text-muted-foreground">{task.provider}</span>
          {task.model && (
            <>
              <span className="text-[10px] text-muted-foreground">·</span>
              <span className="text-[10px] text-muted-foreground">{task.model}</span>
            </>
          )}
          <span className="text-[10px] text-muted-foreground">·</span>
          <span className={`text-[10px] ${colors.text}`}>{getStatusText(task.status)}</span>
        </div>
        {/* 进度条 */}
        {(task.status === 'running' || task.status === 'completed' || task.status === 'paused') && (
          <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${colors.progress}`}
              style={{ width: `${task.progress}%` }}
            />
          </div>
        )}
      </div>

      {/* 操作按钮 */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
          <FileText className="w-3 h-3 text-muted-foreground" />
        </button>
        {task.status === 'running' && (
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <Pause className="w-3 h-3 text-muted-foreground" />
          </button>
        )}
        {(task.status === 'running' || task.status === 'queued') && (
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <X className="w-3 h-3 text-muted-foreground" />
          </button>
        )}
        {task.status === 'failed' && (
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <RotateCcw className="w-3 h-3 text-muted-foreground" />
          </button>
        )}
      </div>
    </div>
  );
}

function CircularProgress({ pct }: { pct: number }) {
  const r = 36;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <svg className="w-20 h-20 shrink-0" viewBox="0 0 80 80">
      <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-muted)" strokeWidth="5" />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform="rotate(-90 40 40)"
        className="transition-all"
      />
      <text x="40" y="40" textAnchor="middle" dominantBaseline="central" className="text-sm font-semibold fill-foreground">
        {Math.round(pct)}%
      </text>
    </svg>
  );
}

function TaskDetail({ task }: { task: Task }) {
  const StatusIconComp =
    task.status === 'running'
      ? Loader
      : task.status === 'completed'
        ? CheckCircle2
        : task.status === 'failed'
          ? XCircle
          : PauseCircle;
  const colors = getStatusColor(task.status);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-semibold text-foreground">任务详情</span>
        <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
          <XCircle className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      </div>
      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4" data-scroll-region="primary">
        {/* 标题 + 状态 */}
        <div>
          <h3 className="text-sm font-medium text-foreground">{task.title}</h3>
          <div className="flex items-center gap-1.5 mt-1">
            <StatusIconComp className={`w-3.5 h-3.5 ${colors.text} ${task.status === 'running' ? 'animate-spin' : ''}`} />
            <span className={`text-xs ${colors.text}`}>{getStatusText(task.status)}</span>
          </div>
        </div>

        {/* 输出预览 */}
        <div className="h-40 bg-muted rounded-lg flex items-center justify-center border border-border-subtle">
          <span className="text-xs text-muted-foreground">
            {task.status === 'completed' ? '输出预览区域' : '生成中...'}
          </span>
        </div>

        {/* 属性列表 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">基本信息</h4>
          <div className="space-y-1.5">
            {[
              ['ID', task.id],
              ['状态', getStatusText(task.status)],
              ['类型', task.type],
              ['Provider', task.provider],
              ...(task.model ? [['模型', task.model] as [string, string]] : []),
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between text-xs">
                <span className="text-muted-foreground w-20">{label}</span>
                <span className="text-foreground flex-1 text-right truncate">{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 提示词 (AIGC 任务) */}
        {task.prompt && (
          <div>
            <h4 className="text-[11px] text-muted-foreground mb-2">提示词</h4>
            <div className="p-2 rounded bg-muted border border-border-subtle">
              <p className="text-xs text-foreground leading-relaxed">{task.prompt}</p>
            </div>
          </div>
        )}

        {/* 时间信息 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">时间信息</h4>
          <div className="space-y-1.5">
            {[
              ['开始时间', task.startedAt || '—'],
              ['完成时间', task.completedAt || '—'],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between text-xs">
                <span className="text-muted-foreground w-20">{label}</span>
                <span className="text-foreground text-right font-mono text-[11px]">{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 圆形进度 */}
        <div className="flex justify-center py-2">
          <CircularProgress pct={task.progress} />
        </div>

        {/* 错误信息 */}
        {task.error && (
          <div>
            <h4 className="text-[11px] text-muted-foreground mb-2">错误信息</h4>
            <div className="p-2 rounded bg-state-error/10 border border-state-error/30">
              <p className="text-xs text-state-error">{task.error}</p>
            </div>
          </div>
        )}

        {/* 任务日志 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">任务日志</h4>
          <div className="p-2 rounded bg-card border border-border-subtle font-mono text-[11px] text-subtle-foreground max-h-32 overflow-y-auto">
            <div className="text-muted-foreground">[14:23:00] INFO  任务已创建</div>
            <div className="text-state-info">[14:23:01] INFO  正在连接 {task.provider}...</div>
            {task.status !== 'queued' && (
              <div className="text-state-info">[14:23:02] INFO  开始执行任务</div>
            )}
            {task.status === 'running' && (
              <div className="text-state-info">[14:23:05] INFO  进度: {task.progress}%</div>
            )}
            {task.status === 'completed' && (
              <>
                <div className="text-state-success">[{task.completedAt?.split(' ')[1]}] OK    任务完成</div>
              </>
            )}
            {task.status === 'failed' && (
              <div className="text-state-error">[{task.completedAt?.split(' ')[1]}] ERR   {task.error}</div>
            )}
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex gap-2 pt-2 border-t border-border-subtle">
          {task.status === 'running' && (
            <>
              <button className="flex-1 h-8 flex items-center justify-center gap-1.5 text-xs rounded-md border border-border hover:bg-accent">
                <Pause className="w-3 h-3" />暂停
              </button>
              <button className="flex-1 h-8 flex items-center justify-center gap-1.5 text-xs rounded-md border border-border hover:bg-accent text-state-error">
                <X className="w-3 h-3" />取消
              </button>
            </>
          )}
          {task.status === 'failed' && (
            <button className="flex-1 h-8 flex items-center justify-center gap-1.5 text-xs rounded-md bg-primary text-primary-foreground hover:bg-primary-hover">
              <RotateCcw className="w-3 h-3" />重试
            </button>
          )}
          {task.status === 'paused' && (
            <button className="flex-1 h-8 flex items-center justify-center gap-1.5 text-xs rounded-md bg-primary text-primary-foreground hover:bg-primary-hover">
              <PlayIcon className="w-3 h-3" />继续
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PlayIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polygon points="5,3 19,12 5,21" fill="currentColor" />
    </svg>
  );
}

// ── Sidebar: 任务分类 ──

function CategoryList({
  counts,
  selectedCategory,
  onSelect,
}: {
  counts: Record<string, number>;
  selectedCategory: string;
  onSelect: (cat: string) => void;
}) {
  const categories = [
    { id: 'running', label: '进行中', icon: Loader, iconClass: 'text-state-info' },
    { id: 'queued', label: '排队中', icon: Clock, iconClass: 'text-state-warning' },
    { id: 'completed', label: '已完成', icon: CheckCircle2, iconClass: 'text-state-success' },
    { id: 'failed', label: '失败', icon: XCircle, iconClass: 'text-state-error' },
    { id: 'paused', label: '已暂停', icon: PauseCircle, iconClass: 'text-state-warning' },
    { id: 'all', label: '全部任务', icon: BarChart3, iconClass: 'text-muted-foreground' },
  ];

  return (
    <div className="flex-1 overflow-y-auto" data-scroll-region="sidebar">
      <div className="py-1">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => onSelect(cat.id)}
            className={`w-full flex items-center gap-2 h-7 px-3 text-xs transition-colors ${
              selectedCategory === cat.id
                ? 'bg-accent text-foreground'
                : 'text-sidebar-foreground hover:bg-hover'
            }`}
          >
            <cat.icon className={`w-3.5 h-3.5 ${cat.iconClass}`} />
            <span>{cat.label}</span>
            <span className="ml-auto text-[10px] text-muted-foreground">{counts[cat.id] ?? 0}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function TaskStats({ tasks }: { tasks: Task[] }) {
  const todayCompleted = tasks.filter(
    (t) => t.status === 'completed' && t.completedAt?.startsWith('2026-07-21')
  ).length;
  const succeeded = tasks.filter((t) => t.status !== 'failed' && t.status !== 'queued' && t.status !== 'paused');
  const successRate =
    tasks.filter((t) => t.status !== 'queued' && t.status !== 'paused').length > 0
      ? Math.round(
          (succeeded.length /
            tasks.filter((t) => t.status !== 'queued' && t.status !== 'paused').length) *
            100
        )
      : 0;

  return (
    <div className="p-3 border-t border-border bg-sidebar">
      <div className="space-y-2">
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">今日完成</span>
          <span className="text-foreground font-medium">{todayCompleted}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">成功率</span>
          <span className="text-state-success font-medium">{successRate}%</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">平均耗时</span>
          <span className="text-foreground font-medium">2.3min</span>
        </div>
        {/* 迷你柱状图 */}
        <div className="flex items-end gap-0.5 h-8 mt-1">
          {[40, 65, 30, 80, 50, 25, 70].map((h, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-sm bg-primary/30"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 主组件 ──

export default function TasksModule() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const filteredTasks = useMemo(() => {
    let tasks = MOCK_TASKS;
    if (selectedCategory !== 'all') {
      tasks = tasks.filter((t) => t.status === selectedCategory);
    }
    if (search) {
      const q = search.toLowerCase();
      tasks = tasks.filter((t) => t.title.toLowerCase().includes(q));
    }
    if (typeFilter !== 'all') {
      tasks = tasks.filter((t) => t.type === typeFilter);
    }
    if (statusFilter !== 'all') {
      tasks = tasks.filter((t) => t.status === statusFilter);
    }
    if (providerFilter !== 'all') {
      tasks = tasks.filter((t) => {
        if (providerFilter === 'ComfyUI') return t.provider.includes('ComfyUI');
        if (providerFilter === 'OpenAI') return t.provider === 'OpenAI';
        return true;
      });
    }
    if (dateFilter !== 'all') {
      const now = new Date('2026-07-21T15:00:00');
      tasks = tasks.filter((t) => {
        const dateStr = t.startedAt ?? t.completedAt;
        if (!dateStr) return false;
        const d = new Date(dateStr.replace(' ', 'T'));
        if (dateFilter === 'today') {
          return d.toDateString() === now.toDateString();
        }
        if (dateFilter === 'week') {
          const weekAgo = new Date(now);
          weekAgo.setDate(weekAgo.getDate() - 7);
          return d >= weekAgo;
        }
        if (dateFilter === 'month') {
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }
        return true;
      });
    }
    return tasks;
  }, [search, typeFilter, statusFilter, selectedCategory, providerFilter, dateFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of MOCK_TASKS) {
      counts[t.status] = (counts[t.status] ?? 0) + 1;
    }
    counts.all = MOCK_TASKS.length;
    return counts;
  }, []);

  const selectedTask = MOCK_TASKS.find((t) => t.id === selectedTaskId) ?? null;

  // 分组
  const groupedTasks = useMemo(() => {
    const groups: { title: string; tasks: Task[] }[] = [];
    const running = filteredTasks.filter((t) => t.status === 'running');
    const queued = filteredTasks.filter((t) => t.status === 'queued');
    const others = filteredTasks.filter(
      (t) => t.status !== 'running' && t.status !== 'queued'
    );
    if (running.length) groups.push({ title: '进行中', tasks: running });
    if (queued.length) groups.push({ title: '排队中', tasks: queued });
    if (others.length) groups.push({ title: '其他', tasks: others });
    return groups;
  }, [filteredTasks]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <div className="w-64 shrink-0 border-r border-border bg-sidebar flex flex-col">
          <div className="h-9 shrink-0 flex items-center px-3 border-b border-border">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              任务队列
            </span>
          </div>
          {/* Tabs */}
          <div className="flex border-b border-border shrink-0">
            <button className="flex-1 h-8 text-xs font-medium text-foreground border-b-2 border-primary">
              任务分类
            </button>
            <button className="flex-1 h-8 text-xs font-medium text-muted-foreground border-b-2 border-transparent">
              筛选器
            </button>
          </div>
          <CategoryList
            counts={categoryCounts}
            selectedCategory={selectedCategory}
            onSelect={setSelectedCategory}
          />
          {/* Provider 筛选 */}
          <div className="shrink-0 border-t border-border px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
              Provider 筛选
            </span>
            <div className="flex flex-wrap gap-1">
              {(['all', 'ComfyUI', 'OpenAI'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setProviderFilter(p)}
                  className={`px-2 h-6 text-[11px] rounded-md transition-colors ${
                    providerFilter === p
                      ? 'bg-primary-muted text-primary border border-primary/20'
                      : 'text-muted-foreground hover:bg-accent border border-border'
                  }`}
                >
                  {p === 'all' ? '全部' : p}
                </button>
              ))}
            </div>
          </div>
          {/* 日期筛选 */}
          <div className="shrink-0 border-t border-border px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
              日期筛选
            </span>
            <div className="flex flex-wrap gap-1">
              {([
                { id: 'all', label: '全部' },
                { id: 'today', label: '今天' },
                { id: 'week', label: '本周' },
                { id: 'month', label: '本月' },
              ] as const).map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDateFilter(d.id)}
                  className={`px-2 h-6 text-[11px] rounded-md transition-colors ${
                    dateFilter === d.id
                      ? 'bg-primary-muted text-primary border border-primary/20'
                      : 'text-muted-foreground hover:bg-accent border border-border'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <TaskStats tasks={MOCK_TASKS} />
        </div>

        {/* Center */}
        <div className="flex-1 min-w-0 flex flex-col bg-background overflow-hidden">
          {/* Toolbar */}
          <div className="h-10 shrink-0 flex items-center gap-2 px-3 border-b border-border bg-card">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                className="w-full h-7 pl-7 pr-2 text-xs rounded-md bg-input border border-border text-foreground placeholder:text-muted-foreground"
                placeholder="搜索任务..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {/* 类型筛选 */}
            <div className="flex border border-border rounded-md overflow-hidden h-7">
              {['all', 'image-gen', 'video-gen', 'download'].map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`px-2 text-xs transition-colors ${
                    typeFilter === t
                      ? 'bg-primary-muted text-primary'
                      : 'text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {t === 'all' ? '全部' : t === 'image-gen' ? '图像' : t === 'video-gen' ? '视频' : '下载'}
                </button>
              ))}
            </div>
            {/* 状态筛选 pills */}
            <div className="flex items-center gap-1">
              {(['all', 'running', 'queued', 'completed', 'failed'] as (TaskStatus | 'all')[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s === statusFilter ? 'all' : s)}
                  className={`px-2 h-6 text-xs rounded-full transition-colors ${
                    statusFilter === s
                      ? 'bg-primary-muted text-primary'
                      : 'text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {s === 'all' ? '全部' : getStatusText(s)}
                </button>
              ))}
            </div>
            {/* 操作 */}
            <div className="ml-auto flex items-center gap-1">
              {/* 自动刷新 Toggle */}
              <button
                onClick={() => setAutoRefresh((v) => !v)}
                className={`h-7 px-2 text-xs flex items-center gap-1 rounded border transition-colors ${
                  autoRefresh
                    ? 'bg-primary-muted text-primary border-primary/20'
                    : 'border-border hover:bg-accent text-muted-foreground'
                }`}
                title={autoRefresh ? '自动刷新: 开' : '自动刷新: 关'}
              >
                <RefreshCw className={`w-3 h-3 ${autoRefresh ? 'animate-spin' : ''}`} />
                <span>{autoRefresh ? '刷新中' : '自动刷新'}</span>
              </button>
              <button className="h-7 px-2 text-xs flex items-center gap-1 rounded border border-border hover:bg-accent text-muted-foreground">
                <Pause className="w-3 h-3" />
                批量暂停
              </button>
              <button className="h-7 px-2 text-xs flex items-center gap-1 rounded border border-border hover:bg-accent text-muted-foreground">
                <X className="w-3 h-3" />
                清空已完成
              </button>
            </div>
          </div>

          {/* TaskList */}
          <div className="flex-1 overflow-y-auto" data-scroll-region="primary">
            {groupedTasks.map((group) => (
              <div key={group.title}>
                <div className="sticky top-0 z-10 h-6 flex items-center px-3 bg-muted text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                  {group.title} ({group.tasks.length})
                </div>
                {group.tasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => setSelectedTaskId(task.id)}
                    className={selectedTaskId === task.id ? 'bg-accent/50' : ''}
                  >
                    <TaskItem task={task} />
                  </div>
                ))}
              </div>
            ))}
            {filteredTasks.length === 0 && (
              <div className="flex-1 flex items-center justify-center py-20">
                <div className="text-center">
                  <BarChart3 className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">暂无匹配的任务</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RightPanel: TaskDetail */}
        {selectedTask && (
          <div className="w-96 shrink-0 border-l border-border bg-card">
            <TaskDetail task={selectedTask} />
          </div>
        )}
      </div>
    </div>
  );
}
