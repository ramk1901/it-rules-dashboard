import { NextResponse } from 'next/server';
import { desc, eq, gte, sql, count } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { findings, agentRuns, weeklyBriefings } from '@/lib/schema';
import type { Category } from '@/lib/schema';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category') as Category | null;
  const limit = Math.min(Number(searchParams.get('limit') || 50), 100);
  const offset = Number(searchParams.get('offset') || 0);
  const minScore = Number(searchParams.get('min_score') || 0.4);

  const db = getDb();

  try {
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);

    const [rows, totalResult, lastRun, categoryStats, monthlyStats, latestBriefing] =
      await Promise.all([
        // Paginated findings
        db
          .select()
          .from(findings)
          .where(
            sql`${findings.relevanceScore} >= ${minScore}${category ? sql` AND ${findings.category} = ${category}` : sql``}`,
          )
          .orderBy(desc(findings.foundAt))
          .limit(limit)
          .offset(offset),

        // Total count for pagination
        db
          .select({ value: count() })
          .from(findings)
          .where(
            sql`${findings.relevanceScore} >= ${minScore}${category ? sql` AND ${findings.category} = ${category}` : sql``}`,
          ),

        // Last completed agent run (any model)
        db
          .select()
          .from(agentRuns)
          .where(eq(agentRuns.status, 'done'))
          .orderBy(desc(agentRuns.completedAt))
          .limit(1),

        // Category breakdown (all findings)
        db.execute(sql`
          SELECT category, COUNT(*)::int as count
          FROM findings
          WHERE relevance_score >= ${minScore}
          GROUP BY category
          ORDER BY count DESC
        `),

        // Monthly findings (last 12 months) with model breakdown
        db.execute(sql`
          SELECT
            TO_CHAR(found_at, 'YYYY-MM') as month,
            COUNT(*)::int as count,
            COUNT(*) FILTER (WHERE model_used = 'sonnet')::int as sonnet_count,
            COUNT(*) FILTER (WHERE model_used = 'opus')::int as opus_count
          FROM findings
          WHERE found_at >= ${twelveMonthsAgo.toISOString()}
            AND relevance_score >= ${minScore}
          GROUP BY TO_CHAR(found_at, 'YYYY-MM')
          ORDER BY month
        `),

        // Latest weekly briefing
        db
          .select()
          .from(weeklyBriefings)
          .orderBy(desc(weeklyBriefings.generatedAt))
          .limit(1),
      ]);

    return NextResponse.json({
      findings: rows,
      total: Number(totalResult[0]?.value ?? 0),
      lastRun: lastRun[0] ?? null,
      latestBriefing: latestBriefing[0] ?? null,
      categoryStats: categoryStats.rows ?? [],
      monthlyStats: monthlyStats.rows ?? [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[api/findings] error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
