import type { ChatMessage } from '../../types';
import { latestContextWindowUsage } from '../../services/contextUsage';

function compactTokens(value: number): string {
  return value >= 1_000_000 ? (value / 1_000_000).toFixed(1) + 'm'
    : value >= 10_000 ? Math.round(value / 1000) + 'k'
    : value >= 1000 ? (value / 1000).toFixed(1) + 'k'
    : String(value);
}

export function ContextUsageRing({ messages }: { messages?: ChatMessage[] }) {
  const usage = latestContextWindowUsage(messages);
  const radius = 11;
  const circumference = 2 * Math.PI * radius;
  const percent = usage?.percent;
  const offset = percent === undefined ? circumference : circumference * (1 - percent / 100);
  const label = percent === undefined ? usage ? compactTokens(usage.usedTokens) : '—' : percent + '%';
  const description = !usage ? '尚无服务商实报的输入 Token 用量'
    : usage.windowTokens ? `当前上下文 ${usage.usedTokens.toLocaleString()} / ${usage.windowTokens.toLocaleString()} Token（${percent}%）`
    : `服务商实报输入 ${usage.usedTokens.toLocaleString()} Token，模型上下文上限未知`;

  return (
    <div role="img" aria-label={percent === undefined ? '上下文用量未知' : `上下文使用率 ${percent}%`} title={description}
      data-testid="context-usage-ring" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--color-rule)] px-1.5 text-[9px] text-[var(--color-ink-2)]">
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-7 w-7 -rotate-90">
        <circle cx="14" cy="14" r={radius} fill="none" stroke="var(--color-rule-2)" strokeWidth="2.5" />
        <circle cx="14" cy="14" r={radius} fill="none" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={circumference}
          strokeDashoffset={offset} className="transition-[stroke-dashoffset] duration-300" />
      </svg>
      <span className="min-w-6 text-center font-mono">{label}</span>
    </div>
  );
}
