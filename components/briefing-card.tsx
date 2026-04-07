'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import { ChevronDown, ChevronUp, FileText } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { WeeklyBriefing } from '@/lib/schema';

interface BriefingCardProps {
  briefing: WeeklyBriefing;
}

export function BriefingCard({ briefing }: BriefingCardProps) {
  const [expanded, setExpanded] = useState(false);

  const weekEnding = briefing.weekEnding
    ? format(new Date(briefing.weekEnding), 'd MMM yyyy')
    : '';

  return (
    <Card className="bg-card border-border border-l-2 border-l-purple-500">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-purple-400 flex-shrink-0" />
            <div>
              <div className="text-xs text-purple-400 font-medium uppercase tracking-wide">
                Weekly Briefing
              </div>
              <div className="text-xs text-muted-foreground">Week ending {weekEnding}</div>
            </div>
          </div>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-muted-foreground hover:text-foreground p-0.5"
            aria-label={expanded ? 'Collapse briefing' : 'Expand briefing'}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {/* Lead development preview */}
        {briefing.leadDevelopment && (
          <p className="text-xs text-muted-foreground mt-3 leading-relaxed line-clamp-2">
            {briefing.leadDevelopment}
          </p>
        )}

        {/* Watchlist pills */}
        {briefing.nextWeekWatchlist && briefing.nextWeekWatchlist.length > 0 && !expanded && (
          <div className="mt-3">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Watch next week:</span>
            <div className="flex flex-wrap gap-1 mt-1">
              {briefing.nextWeekWatchlist.slice(0, 3).map((item, i) => (
                <span
                  key={i}
                  className="text-[10px] bg-purple-500/10 text-purple-300 border border-purple-500/20 px-1.5 py-0.5 rounded"
                >
                  {item.slice(0, 60)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Full briefing */}
        {expanded && (
          <div className="mt-4 pt-4 border-t border-border">
            <div className="prose prose-sm prose-invert max-w-none text-xs text-muted-foreground leading-relaxed">
              {briefing.briefingMarkdown.split('\n').map((line, i) => {
                if (line.startsWith('#### ')) {
                  return (
                    <h4 key={i} className="text-sm font-semibold text-foreground mt-4 mb-1 first:mt-0">
                      {line.replace('#### ', '')}
                    </h4>
                  );
                }
                if (line.startsWith('### ')) {
                  return (
                    <h3 key={i} className="text-sm font-bold text-foreground mt-4 mb-1">
                      {line.replace('### ', '')}
                    </h3>
                  );
                }
                if (line.startsWith('**') && line.endsWith('**')) {
                  return (
                    <p key={i} className="font-semibold text-foreground my-1">
                      {line.replace(/\*\*/g, '')}
                    </p>
                  );
                }
                if (line.startsWith('- ') || line.startsWith('* ')) {
                  return (
                    <div key={i} className="flex gap-2 my-0.5">
                      <span className="text-muted-foreground flex-shrink-0">·</span>
                      <span>{line.slice(2)}</span>
                    </div>
                  );
                }
                if (line === '' || line === '---') {
                  return <div key={i} className="h-2" />;
                }
                return <p key={i} className="my-1">{line}</p>;
              })}
            </div>

            {/* Gap report */}
            {briefing.gapReport && (
              <div className="mt-4 p-3 bg-amber-950/20 border border-amber-900/30 rounded-lg">
                <div className="text-xs font-medium text-amber-400 mb-1">⚠ Gap Analysis</div>
                <div className="text-xs text-amber-200/70 leading-relaxed">{briefing.gapReport}</div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
