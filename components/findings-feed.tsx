'use client';

import { useState, useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { FindingCard } from './finding-card';
import { CATEGORY_CONFIG, ALL_CATEGORIES } from '@/lib/constants';
import type { Finding, Category } from '@/lib/schema';

interface FindingsFeedProps {
  findings: Finding[];
  total: number;
}

export function FindingsFeed({ findings, total }: FindingsFeedProps) {
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [activeModel, setActiveModel] = useState<'sonnet' | 'opus' | null>(null);
  const [showHighOnly, setShowHighOnly] = useState(false);

  const filtered = useMemo(() => {
    return findings.filter((f) => {
      if (activeCategory && f.category !== activeCategory) return false;
      if (activeModel && f.modelUsed !== activeModel) return false;
      if (showHighOnly && f.importance !== 'high') return false;
      return true;
    });
  }, [findings, activeCategory, activeModel, showHighOnly]);

  return (
    <div>
      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap mb-4">
        <span className="text-xs text-muted-foreground uppercase tracking-wide mr-1">Filter:</span>

        {/* All */}
        <button
          onClick={() => setActiveCategory(null)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
            activeCategory === null
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:text-foreground'
          }`}
        >
          All ({total})
        </button>

        {/* Category filters */}
        {ALL_CATEGORIES.map((cat) => {
          const cfg = CATEGORY_CONFIG[cat];
          const isActive = activeCategory === cat;
          return (
            <button
              key={cat}
              onClick={() => setActiveCategory(isActive ? null : cat)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                isActive
                  ? `${cfg.bgClass} ${cfg.textClass} ${cfg.borderClass}`
                  : 'border-transparent bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              {cfg.label}
            </button>
          );
        })}

        {/* Divider */}
        <span className="text-muted-foreground/30">|</span>

        {/* Model filters */}
        <button
          onClick={() => setActiveModel(activeModel === 'sonnet' ? null : 'sonnet')}
          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
            activeModel === 'sonnet'
              ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
              : 'border-transparent bg-muted text-muted-foreground hover:text-foreground'
          }`}
        >
          Sonnet
        </button>
        <button
          onClick={() => setActiveModel(activeModel === 'opus' ? null : 'opus')}
          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
            activeModel === 'opus'
              ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
              : 'border-transparent bg-muted text-muted-foreground hover:text-foreground'
          }`}
        >
          Opus
        </button>

        {/* High importance filter */}
        <button
          onClick={() => setShowHighOnly((v) => !v)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
            showHighOnly
              ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
              : 'border-transparent bg-muted text-muted-foreground hover:text-foreground'
          }`}
        >
          ★ High Only
        </button>
      </div>

      {/* Results count */}
      <div className="text-xs text-muted-foreground mb-3">
        Showing {filtered.length} of {total} findings
        {(activeCategory || activeModel || showHighOnly) && (
          <button
            onClick={() => {
              setActiveCategory(null);
              setActiveModel(null);
              setShowHighOnly(false);
            }}
            className="ml-2 text-primary hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Findings list */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <div className="text-4xl mb-3">📭</div>
          <div className="text-sm">No findings match the current filters.</div>
          <div className="text-xs mt-1 text-muted-foreground/60">
            The agent runs daily at 6am UTC and weekly on Friday.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((finding) => (
            <FindingCard key={finding.id} finding={finding} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Skeleton for loading state ───────────────────────────────────────────────

export function FindingsFeedSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="border border-border rounded-lg p-4 space-y-2">
          <div className="flex gap-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-8 w-full" />
        </div>
      ))}
    </div>
  );
}
