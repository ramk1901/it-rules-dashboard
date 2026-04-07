'use client';

import { useState } from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import { ExternalLink, ChevronDown, ChevronUp, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { CATEGORY_CONFIG, MODEL_CONFIG } from '@/lib/constants';
import type { Finding } from '@/lib/schema';

interface FindingCardProps {
  finding: Finding;
}

function CategoryBadge({ category }: { category: string }) {
  const cfg = CATEGORY_CONFIG[category as keyof typeof CATEGORY_CONFIG];
  if (!cfg) return <Badge variant="outline">{category}</Badge>;
  return (
    <Badge
      variant="outline"
      className={`${cfg.bgClass} ${cfg.textClass} ${cfg.borderClass} text-xs font-medium`}
    >
      {cfg.label}
    </Badge>
  );
}

function ModelBadge({ model }: { model: string }) {
  const cfg = MODEL_CONFIG[model as keyof typeof MODEL_CONFIG];
  if (!cfg) return null;
  return (
    <Badge
      variant="outline"
      className={`${cfg.badgeBg} ${cfg.badgeText} ${cfg.badgeBorder} text-xs font-mono`}
    >
      {cfg.label}
    </Badge>
  );
}

function EntityPills({ entities }: { entities: Finding['entities'] }) {
  if (!entities || typeof entities !== 'object') return null;
  const e = entities as Record<string, string[]>;
  const all = [
    ...(e.courts ?? []),
    ...(e.platforms ?? []),
    ...(e.ministries ?? []),
    ...(e.ngos ?? []),
    ...(e.rules ?? []),
  ].slice(0, 6);

  if (!all.length) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-2">
      {all.map((entity) => (
        <span
          key={entity}
          className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-mono"
        >
          {entity}
        </span>
      ))}
    </div>
  );
}

export function FindingCard({ finding }: FindingCardProps) {
  const [expanded, setExpanded] = useState(false);

  const isHigh = finding.importance === 'high';
  const domain = finding.sourceDomain ?? '';

  const publishedDate = finding.publishedDate
    ? format(new Date(finding.publishedDate), 'd MMM yyyy')
    : null;

  const discoveredAgo = finding.foundAt
    ? formatDistanceToNow(new Date(finding.foundAt), { addSuffix: true })
    : null;

  const relevancePercent = finding.relevanceScore
    ? Math.round(finding.relevanceScore * 100)
    : null;

  return (
    <Card
      className={`bg-card border-border transition-colors cursor-pointer hover:border-border/80 ${
        isHigh ? 'border-l-2 border-l-amber-500' : ''
      }`}
      onClick={() => setExpanded((v) => !v)}
    >
      <CardContent className="p-4">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            {/* Badges row */}
            <div className="flex items-center gap-2 flex-wrap mb-2">
              {publishedDate && (
                <span className="text-[10px] font-mono text-muted-foreground">{publishedDate}</span>
              )}
              <CategoryBadge category={finding.category} />
              <ModelBadge model={finding.modelUsed} />
              {isHigh && (
                <span className="flex items-center gap-0.5 text-amber-400">
                  <Star className="h-3 w-3 fill-amber-400" />
                  <span className="text-[10px] font-medium">HIGH</span>
                </span>
              )}
            </div>

            {/* Title */}
            <h3 className="text-sm font-medium text-foreground leading-snug">
              {finding.title}
            </h3>

            {/* Source */}
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="text-xs text-muted-foreground">{domain}</span>
              {discoveredAgo && (
                <span className="text-muted-foreground/50 text-[10px]">· found {discoveredAgo}</span>
              )}
            </div>
          </div>

          {/* Expand toggle */}
          <button
            className="text-muted-foreground hover:text-foreground flex-shrink-0 mt-0.5 p-0.5"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((v) => !v);
            }}
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {/* Excerpt (always visible) */}
        {finding.rawExcerpt && (
          <p className="text-xs text-muted-foreground mt-3 leading-relaxed line-clamp-3">
            {finding.rawExcerpt}
          </p>
        )}

        {/* Entity pills (always visible) */}
        <EntityPills entities={finding.entities} />

        {/* Expanded detail */}
        {expanded && (
          <div className="mt-4 pt-4 border-t border-border space-y-3">
            {finding.caseIdentifier && (
              <div>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Case</span>
                <div className="text-xs font-mono text-foreground mt-0.5">{finding.caseIdentifier}</div>
              </div>
            )}

            {relevancePercent !== null && (
              <div>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Relevance Score
                </span>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex-1 bg-muted rounded-full h-1.5">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${relevancePercent}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono text-foreground">{relevancePercent}%</span>
                </div>
              </div>
            )}

            <a
              href={finding.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1.5 text-xs text-primary hover:underline break-all"
            >
              <ExternalLink className="h-3 w-3 flex-shrink-0" />
              {finding.sourceUrl}
            </a>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
