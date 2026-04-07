'use client';

import { formatDistanceToNow } from 'date-fns';
import { Activity, FileSearch, Clock, AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MODEL_CONFIG, CATEGORY_CONFIG } from '@/lib/constants';
import type { AgentRun } from '@/lib/schema';

interface CategoryStat {
  category: string;
  count: number;
}

interface StatsBarProps {
  total: number;
  lastRun: AgentRun | null;
  categoryStats: CategoryStat[];
}

function ModelBadge({ model }: { model: 'sonnet' | 'opus' }) {
  const cfg = MODEL_CONFIG[model];
  return (
    <Badge
      variant="outline"
      className={`${cfg.badgeBg} ${cfg.badgeText} ${cfg.badgeBorder} text-xs font-mono`}
    >
      {cfg.label}
    </Badge>
  );
}

function RunStatusBadge({ status }: { status: string }) {
  if (status === 'done') {
    return <span className="text-green-400 text-xs">✓ Done</span>;
  }
  if (status === 'failed') {
    return <span className="text-red-400 text-xs">✗ Failed</span>;
  }
  return <span className="text-yellow-400 text-xs animate-pulse">⟳ Running</span>;
}

export function StatsBar({ total, lastRun, categoryStats }: StatsBarProps) {
  const thisWeek = categoryStats.reduce((sum, s) => sum + s.count, 0);

  const topCategory = categoryStats[0];
  const topCategoryConfig = topCategory
    ? CATEGORY_CONFIG[topCategory.category as keyof typeof CATEGORY_CONFIG]
    : null;

  const nextDaily = new Date();
  nextDaily.setUTCHours(6, 0, 0, 0);
  if (nextDaily < new Date()) nextDaily.setDate(nextDaily.getDate() + 1);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Total Findings */}
      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <FileSearch className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground uppercase tracking-wide">Total Findings</span>
          </div>
          <div className="text-3xl font-bold text-foreground">{total.toLocaleString()}</div>
          <div className="text-xs text-muted-foreground mt-1">
            {thisWeek > 0 && <span className="text-green-400">+{thisWeek} this week</span>}
          </div>
        </CardContent>
      </Card>

      {/* Top Category */}
      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground uppercase tracking-wide">Top Category</span>
          </div>
          {topCategory && topCategoryConfig ? (
            <>
              <div className="text-lg font-semibold text-foreground leading-tight">
                {topCategoryConfig.label}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                <span className={topCategoryConfig.textClass}>{topCategory.count}</span> findings
              </div>
            </>
          ) : (
            <div className="text-muted-foreground text-sm">No data yet</div>
          )}
        </CardContent>
      </Card>

      {/* Last Agent Run */}
      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground uppercase tracking-wide">Last Run</span>
          </div>
          {lastRun ? (
            <>
              <div className="flex items-center gap-2 mb-1">
                <ModelBadge model={lastRun.modelUsed as 'sonnet' | 'opus'} />
                <RunStatusBadge status={lastRun.status} />
              </div>
              <div className="text-xs text-muted-foreground">
                {lastRun.completedAt
                  ? formatDistanceToNow(new Date(lastRun.completedAt), { addSuffix: true })
                  : 'In progress'}
              </div>
              {lastRun.findingsCount > 0 && (
                <div className="text-xs text-green-400 mt-0.5">
                  {lastRun.findingsCount} found
                </div>
              )}
            </>
          ) : (
            <div className="text-muted-foreground text-sm">No runs yet</div>
          )}
        </CardContent>
      </Card>

      {/* Failed Run Warning / Next Run */}
      <Card
        className={`border-border ${lastRun?.status === 'failed' ? 'bg-red-950/20 border-red-900/40' : 'bg-card'}`}
      >
        <CardContent className="p-4">
          {lastRun?.status === 'failed' ? (
            <>
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="h-4 w-4 text-red-400" />
                <span className="text-xs text-red-400 uppercase tracking-wide">Run Failed</span>
              </div>
              <div className="text-xs text-red-300 leading-relaxed">
                {lastRun.errorMessage?.slice(0, 100) ?? 'Unknown error'}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs text-muted-foreground uppercase tracking-wide">Next Run</span>
              </div>
              <div className="text-sm font-medium text-foreground">
                {formatDistanceToNow(nextDaily, { addSuffix: true })}
              </div>
              <div className="text-xs text-muted-foreground mt-1">Daily Sonnet sweep</div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
