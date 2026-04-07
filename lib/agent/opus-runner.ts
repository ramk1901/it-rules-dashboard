/**
 * Opus Analysis Agent — runs weekly (Friday 7am UTC).
 * Makes ZERO tool calls. Instead:
 * 1. Assembles this week's findings from DB
 * 2. Queries pending cases and trend data
 * 3. Sends ONE Opus call with all context
 * 4. Saves the weekly briefing to weekly_briefings table
 *
 * Cost: ~29k input tokens + 3k output = ~$0.66/week
 */

import Anthropic from '@anthropic-ai/sdk';
import { desc, eq, gte, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { agentRuns, findings, cases, weeklyBriefings } from '@/lib/schema';
import { MODEL_CONFIG } from '@/lib/constants';
import { getOpusSystemPrompt } from './prompts';
import type { AgentRunResult } from './sonnet-runner';

// ─── Data Assembly ────────────────────────────────────────────────────────────

async function assembleWeekData() {
  const db = getDb();
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [thisWeekFindings, pendingCases, categoryTrends] = await Promise.all([
    // All findings from this week
    db
      .select({
        id: findings.id,
        title: findings.title,
        sourceUrl: findings.sourceUrl,
        sourceDomain: findings.sourceDomain,
        sourceType: findings.sourceType,
        publishedDate: findings.publishedDate,
        foundAt: findings.foundAt,
        category: findings.category,
        rawExcerpt: findings.rawExcerpt,
        entities: findings.entities,
        relevanceScore: findings.relevanceScore,
        importance: findings.importance,
        modelUsed: findings.modelUsed,
        caseIdentifier: findings.caseIdentifier,
      })
      .from(findings)
      .where(gte(findings.foundAt, weekAgo))
      .orderBy(desc(findings.relevanceScore)),

    // Cases with hearings expected this week
    db
      .select()
      .from(cases)
      .where(sql`status = 'pending' AND next_hearing_date IS NOT NULL`)
      .limit(20),

    // Category trends: this week vs last week
    db.execute(sql`
      SELECT
        category,
        COUNT(*) FILTER (WHERE found_at >= NOW() - INTERVAL '7 days') AS this_week,
        COUNT(*) FILTER (WHERE found_at >= NOW() - INTERVAL '14 days' AND found_at < NOW() - INTERVAL '7 days') AS last_week
      FROM findings
      GROUP BY category
    `),
  ]);

  return { thisWeekFindings, pendingCases, categoryTrends };
}

// ─── Briefing Parser ──────────────────────────────────────────────────────────

function extractBriefingSections(briefingText: string) {
  const leadMatch = briefingText.match(/####\s*LEAD DEVELOPMENT\s*\n([\s\S]*?)(?=####|$)/i);
  const gapMatch = briefingText.match(/####\s*GAP ANALYSIS\s*\n([\s\S]*?)(?=####|$)/i);
  const watchlistMatch = briefingText.match(/####\s*WHAT TO WATCH NEXT WEEK\s*\n([\s\S]*?)(?=####|$)/i);

  const leadDevelopment = leadMatch ? leadMatch[1].trim() : null;
  const gapReport = gapMatch ? gapMatch[1].trim() : null;

  // Extract watchlist as array of bullet points
  const watchlistText = watchlistMatch ? watchlistMatch[1].trim() : '';
  const nextWeekWatchlist = watchlistText
    .split('\n')
    .map((l) => l.replace(/^[-*]\s*/, '').trim())
    .filter((l) => l.length > 10);

  return { leadDevelopment, gapReport, nextWeekWatchlist };
}

// ─── Main Export ──────────────────────────────────────────────────────────────

export async function runOpusAgent(): Promise<AgentRunResult> {
  const db = getDb();
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const today = new Date().toISOString().split('T')[0];
  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  // Create run record
  const [run] = await db
    .insert(agentRuns)
    .values({ modelUsed: 'opus', runType: 'weekly', status: 'running' })
    .returning();

  const runId = run.id;

  try {
    const { thisWeekFindings, pendingCases, categoryTrends } = await assembleWeekData();

    // Format findings as compact JSON for Opus input
    const findingsBlock = JSON.stringify(
      thisWeekFindings.map((f) => ({
        id: f.id,
        title: f.title,
        source: f.sourceDomain,
        url: f.sourceUrl,
        category: f.category,
        date: f.publishedDate ?? f.foundAt,
        relevance: f.relevanceScore,
        importance: f.importance,
        excerpt: f.rawExcerpt?.slice(0, 800) ?? '',
        entities: f.entities,
        case: f.caseIdentifier,
      })),
      null,
      2,
    );

    const pendingCasesBlock = JSON.stringify(
      pendingCases.map((c) => ({
        identifier: c.caseIdentifier,
        name: c.shortName,
        court: c.court,
        status: c.status,
        next_hearing: c.nextHearingDate,
        subject: c.subject,
      })),
      null,
      2,
    );

    const trendsBlock = JSON.stringify(categoryTrends.rows ?? [], null, 2);

    const userMessage = `Here is the monitoring data for the week of ${weekStart} to ${today}.

## THIS WEEK'S FINDINGS (${thisWeekFindings.length} total)

\`\`\`json
${findingsBlock}
\`\`\`

## PENDING CASES (expected updates this week)

\`\`\`json
${pendingCasesBlock}
\`\`\`

## CATEGORY TRENDS (this week vs last week)

\`\`\`json
${trendsBlock}
\`\`\`

Please produce the weekly briefing now, following the format in your instructions exactly.`;

    const response = await client.messages.create({
      model: MODEL_CONFIG.opus.id,
      max_tokens: 6000,
      system: getOpusSystemPrompt(today, weekStart),
      messages: [{ role: 'user', content: userMessage }],
    });

    const briefingText =
      response.content[0].type === 'text' ? response.content[0].text : '';

    const { leadDevelopment, gapReport, nextWeekWatchlist } = extractBriefingSections(briefingText);

    // Save briefing to DB
    await db.insert(weeklyBriefings).values({
      weekEnding: today,
      briefingMarkdown: briefingText,
      leadDevelopment,
      gapReport,
      nextWeekWatchlist,
      findingsCount: thisWeekFindings.length,
      opusRunId: runId,
    });

    // Mark run as done
    await db
      .update(agentRuns)
      .set({
        status: 'done',
        completedAt: new Date(),
        findingsCount: thisWeekFindings.length,
        toolCallsMade: 0,
      })
      .where(eq(agentRuns.id, runId));

    return {
      runId,
      findingsCount: thisWeekFindings.length,
      toolCallsMade: 0,
      queriesUsed: [],
      status: 'done',
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';

    await db
      .update(agentRuns)
      .set({
        status: 'failed',
        completedAt: new Date(),
        toolCallsMade: 0,
        errorMessage,
      })
      .where(eq(agentRuns.id, runId));

    return {
      runId,
      findingsCount: 0,
      toolCallsMade: 0,
      queriesUsed: [],
      status: 'failed',
      error: errorMessage,
    };
  }
}
