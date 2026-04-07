import { Suspense } from 'react';
import { Scale } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { StatsBar } from '@/components/stats-bar';
import { TimelineChart } from '@/components/timeline-chart';
import { CategoryChart } from '@/components/category-chart';
import { FindingsFeed, FindingsFeedSkeleton } from '@/components/findings-feed';
import { BriefingCard } from '@/components/briefing-card';

// Always fetch fresh data — findings update when the cron runs
export const dynamic = 'force-dynamic';

interface DashboardData {
  findings: import('@/lib/schema').Finding[];
  total: number;
  lastRun: import('@/lib/schema').AgentRun | null;
  latestBriefing: import('@/lib/schema').WeeklyBriefing | null;
  categoryStats: { category: string; count: number }[];
  monthlyStats: { month: string; count: number; sonnet_count: number; opus_count: number }[];
}

async function getDashboardData(): Promise<DashboardData> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const res = await fetch(`${baseUrl}/api/findings?limit=100&min_score=0.4`, {
    cache: 'no-store',
  });

  if (!res.ok) {
    return { findings: [], total: 0, lastRun: null, latestBriefing: null, categoryStats: [], monthlyStats: [] };
  }

  return res.json();
}

export default async function DashboardPage() {
  const data = await getDashboardData();

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 sticky top-0 z-10 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Scale className="h-5 w-5 text-primary" />
            <div>
              <h1 className="text-sm font-semibold text-foreground leading-none">
                IT Rules 2026 Intelligence Dashboard
              </h1>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                India IT (Intermediary Guidelines) Amendment Rules, 2026
              </p>
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground font-mono hidden sm:block">
            Auto-updated daily by Claude AI
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Stats bar */}
        <StatsBar total={data.total} lastRun={data.lastRun} categoryStats={data.categoryStats} />

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-card border border-border rounded-xl p-5">
            <TimelineChart data={data.monthlyStats} />
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <CategoryChart data={data.categoryStats} />
          </div>
        </div>

        {/* Weekly briefing */}
        {data.latestBriefing && (
          <>
            <BriefingCard briefing={data.latestBriefing} />
            <Separator className="opacity-30" />
          </>
        )}

        {/* Findings feed */}
        <section>
          <h2 className="text-sm font-semibold text-foreground mb-4 uppercase tracking-wide">
            All Findings
          </h2>
          <Suspense fallback={<FindingsFeedSkeleton />}>
            <FindingsFeed findings={data.findings} total={data.total} />
          </Suspense>
        </section>
      </main>

      <footer className="border-t border-border mt-16 py-6 text-center">
        <p className="text-xs text-muted-foreground">
          Monitored by Claude Sonnet (daily) · Claude Opus (weekly) ·
          Sources: IFF · Medianama · LiveLaw · Bar & Bench · MeitY · eGazette · eCourts
        </p>
      </footer>
    </div>
  );
}
