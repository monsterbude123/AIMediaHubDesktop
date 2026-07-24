// V4-C 全局深色主题硬编码颜色审计
// 背景: V4-B 仅修了 ScannerDialog 底部信息框,用户截图反馈 ModelsPage 列表
//   第三行 hover 时仍显示白底深字(ModelsPage.tsx:318 hover:bg-gray-50)。
// 任务: 全局扫描 src 下所有 tsx,禁止 P0 浅色背景/文字硬编码,
//   全部走 shadcn/ui 主题色(bg-muted / bg-accent / bg-card / color-500/10 等)。
// 设计:
//   P0: bg-white / bg-{gray,slate,zinc,neutral,stone}-50/100 + text-{gray,slate,...}-500/600/700/800/900
//   P1: bg-{red,green,blue,yellow,...}-50/100 + text-{red,green,...}-600/700
// 本测试聚焦 P0 必修。P1 在测试中以 warning 形式标记,不在 fail 集合。
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

interface Hit {
  file: string;
  line: number;
  text: string;
  pattern: string;
  severity: 'P0' | 'P1';
}

function findSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '__tests__' || entry.startsWith('.')) {
      continue;
    }
    const path = join(dir, entry);
    const st = statSync(path);
    if (st.isDirectory()) {
      findSourceFiles(path, out);
    } else if (entry.endsWith('.tsx') || entry.endsWith('.ts')) {
      out.push(path);
    }
  }
  return out;
}

const P0_PATTERNS: Array<{ re: RegExp; label: string }> = [
  // 浅色背景 (深色主题下完全不可读)
  { re: /\bbg-white\b/, label: 'bg-white' },
  { re: /\bbg-(gray|slate|zinc|neutral|stone)-50\b/, label: 'bg-{gray,slate,zinc,neutral,stone}-50' },
  { re: /\bbg-(gray|slate|zinc|neutral|stone)-100\b/, label: 'bg-{gray,slate,zinc,neutral,stone}-100' },
  { re: /\bbg-(red|green|blue|yellow|amber|emerald|sky|teal|cyan|rose|indigo|purple|pink|violet|fuchsia|orange|lime)-50\b/, label: 'bg-{color}-50' },
  { re: /\bbg-(red|green|blue|yellow|amber|emerald|sky|teal|cyan|rose|indigo|purple|pink|violet|fuchsia|orange|lime)-100\b/, label: 'bg-{color}-100' },
  // text-white / text-black (深色主题反色)
  { re: /\btext-black\b/, label: 'text-black' },
  // text-gray/slate -900 (深色背景下极深)
  { re: /\btext-(gray|slate|zinc|neutral|stone)-(800|900)\b/, label: 'text-{gray,slate,...}-800/900' },
];

const P1_PATTERNS: Array<{ re: RegExp; label: string }> = [
  // 次要文本(深色主题下勉强可读)
  { re: /\btext-(gray|slate|zinc|neutral|stone)-(500|600|700)\b/, label: 'text-{gray,slate,...}-500/600/700' },
  { re: /\btext-(red|green|blue|yellow|amber|emerald|sky|teal|cyan|rose|indigo|purple|pink|violet|fuchsia|orange|lime)-(600|700|800|900)\b/, label: 'text-{color}-600/700/800/900' },
];

// 允许的反白按钮(深色主题下 OK,反而是正确设计)
const ALLOWLIST_PATTERNS: RegExp[] = [
  // bg-{color}-500/600/700 + text-white 组合 → 反白按钮
  /\bbg-(red|green|blue|yellow|amber|emerald|sky|teal|cyan|rose|indigo|purple|pink|violet|fuchsia|orange|lime)-(400|500|600|700|800|900)\b[^"]*text-white/,
  /\bbg-(red|green|blue|yellow|amber|emerald|sky|teal|cyan|rose|indigo|purple|pink|violet|fuchsia|orange|lime)-(400|500|600|700|800|900)\b[^"]*\btext-white\b/,
];

function scanFile(file: string): { p0: Hit[]; p1: Hit[] } {
  const content = readFileSync(file, 'utf-8');
  const lines = content.split('\n');
  const p0: Hit[] = [];
  const p1: Hit[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    // 跳过纯注释行
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
    // 跳过包含"修复前"等描述性字样的注释/字符串(历史记录,不影响运行时)
    if (/修复前|修复后|Before|After|DEPRECATED|deprecated/i.test(trimmed) && !/className=/.test(trimmed)) continue;
    // 跳过 jest/vitest 字符串(测试断言里的字符串)
    if (trimmed.includes("'bg-white'") || trimmed.includes('"bg-white"')) continue;
    // 跳过允许的反白按钮组合(text-white + 彩色 bg)
    if (ALLOWLIST_PATTERNS.some((re) => re.test(line))) {
      // 这种行即使包含 text-white 也 OK
      if (line.includes('text-white') && /bg-\w+-\d{3}/.test(line)) continue;
    }

    for (const { re, label } of P0_PATTERNS) {
      if (re.test(line)) {
        p0.push({ file, line: i + 1, text: trimmed, pattern: label, severity: 'P0' });
      }
    }
    for (const { re, label } of P1_PATTERNS) {
      if (re.test(line)) {
        p1.push({ file, line: i + 1, text: trimmed, pattern: label, severity: 'P1' });
      }
    }
  }
  return { p0, p1 };
}

describe('V4-C 全局深色主题硬编码颜色审计', () => {
  const files = findSourceFiles(SRC);
  const allP0: Hit[] = [];
  const allP1: Hit[] = [];
  for (const f of files) {
    const { p0, p1 } = scanFile(f);
    allP0.push(...p0);
    allP1.push(...p1);
  }

  it('🔴 RED→GREEN 阶段 1: 列出 P0 命中清单(改前)', () => {
    // 这个测试是 diagnostic 性质:不 fail,只报告
    if (allP0.length > 0) {
      console.log(`\n📋 P0 命中 ${allP0.length} 处,按文件分组:`);
      const byFile = new Map<string, Hit[]>();
      for (const h of allP0) {
        const key = relative(ROOT, h.file);
        if (!byFile.has(key)) byFile.set(key, []);
        byFile.get(key)!.push(h);
      }
      for (const [file, hits] of byFile) {
        console.log(`  ${file}: ${hits.length} 处`);
        for (const h of hits) {
          console.log(`    L${h.line}: ${h.pattern} → ${h.text.slice(0, 100)}`);
        }
      }
    }
    expect(true).toBe(true); // diagnostic
  });

  it('🟢 GREEN 阶段 2: P0 命中数 = 0', () => {
    if (allP0.length > 0) {
      const summary = allP0
        .map((h) => `  ${relative(ROOT, h.file)}:${h.line} (${h.pattern})`)
        .join('\n');
      throw new Error(
        `❌ 发现 ${allP0.length} 处 P0 硬编码颜色 (深色主题下不可读):\n${summary}\n\n` +
          `修复策略:\n` +
          `  - bg-white / bg-{gray,slate,...}-50/100 → bg-muted / bg-accent / bg-card\n` +
          `  - bg-{color}-50/100 → bg-{color}-500/10 (透明叠加)\n` +
          `  - text-{color}-800/900 → text-foreground / text-{color}-400`,
      );
    }
    expect(allP0.length).toBe(0);
  });

  it('🟡 P1 警告清单(不 fail,仅信息)', () => {
    if (allP1.length > 0) {
      console.log(`\n⚠️ P1 命中 ${allP1.length} 处(次要文本,深色主题下勉强可读):`);
      const byFile = new Map<string, number>();
      for (const h of allP1) {
        const key = relative(ROOT, h.file);
        byFile.set(key, (byFile.get(key) ?? 0) + 1);
      }
      for (const [file, n] of byFile) {
        console.log(`  ${file}: ${n} 处`);
      }
    }
    expect(true).toBe(true);
  });
});
