/**
 * Sonnet Collection Agent — runs daily.
 * Implements a tool-use loop with:
 * - Phase-structured execution (tier-1 → govt → twitter → news → chain-follow)
 * - Message history compression to control token costs
 * - 240s hard timeout (Vercel default is 300s)
 * - Run tracking in agent_runs table
 */

import Anthropic from '@anthropic-ai/sdk';
import { eq, count } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { agentRuns, findings } from '@/lib/schema';
import { MODEL_CONFIG, AGENT_CONFIG } from '@/lib/constants';
import { getSonnetSystemPrompt } from './prompts';
import { compressHistory } from './history-compressor';
import {
  TOOL_DEFINITIONS,
  fetchTier1Candidates,
  exaSearch,
  exaFindSimilar,
  firecrawlScrape,
  firecrawlSearch,
  firecrawlCrawl,
  tavilySearch,
  saveFinding,
  getRecentFindings,
} from './tools';

export interface AgentRunResult {
  runId: string;
  findingsCount: number;
  toolCallsMade: number;
  queriesUsed: string[];
  status: 'done' | 'failed';
  error?: string;
}

export async function runSonnetAgent(): Promise<AgentRunResult> {
  const db = getDb();
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const startTime = Date.now();

  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().split('T')[0];

  // Create the run record
  const [run] = await db
    .insert(agentRuns)
    .values({ modelUsed: 'sonnet', runType: 'daily', status: 'running' })
    .returning();

  const runId = run.id;
  const queriesUsed: string[] = [];
  let toolCallsMade = 0;

  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `Begin your research sweep. Today is ${today}. Focus on the past 24-48 hours. Follow your phase instructions carefully. Start with Phase 1: fetch_tier1_candidates.`,
    },
  ];

  try {
    let iterations = 0;

    while (iterations < AGENT_CONFIG.MAX_ITERATIONS) {
      // Timeout check BEFORE calling Claude
      const elapsed = Date.now() - startTime;
      if (elapsed > AGENT_CONFIG.MAX_DURATION_MS) {
        console.warn(`[sonnet] Timeout after ${iterations} iterations (${elapsed}ms)`);
        break;
      }

      iterations++;

      // Compress old tool results to control context window
      const compressedMessages = compressHistory(messages);

      // Dynamically tune max_tokens based on likely response type
      // After iteration 3, Claude is in the tool-use loop — 1024 is enough
      const maxTokens = iterations <= 2 ? 2048 : 1024;

      const response = await client.messages.create({
        model: MODEL_CONFIG.sonnet.id,
        max_tokens: maxTokens,
        system: getSonnetSystemPrompt(today, yesterday),
        tools: TOOL_DEFINITIONS,
        messages: compressedMessages,
      });

      // Add assistant response to history
      messages.push({ role: 'assistant', content: response.content });

      if (response.stop_reason === 'end_turn') break;
      if (response.stop_reason !== 'tool_use') {
        console.warn(`[sonnet] Unexpected stop_reason: ${response.stop_reason}`);
        break;
      }

      // Process all tool calls in this response (Claude may batch multiple)
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of response.content) {
        if (block.type !== 'tool_use') continue;

        toolCallsMade++;
        let result: string;

        try {
          switch (block.name) {
            case 'fetch_tier1_candidates':
              result = await fetchTier1Candidates();
              break;

            case 'exa_search': {
              const input = block.input as Parameters<typeof exaSearch>[0];
              if (input.query) queriesUsed.push(input.query);
              result = await exaSearch(input);
              break;
            }

            case 'exa_find_similar': {
              const input = block.input as Parameters<typeof exaFindSimilar>[0];
              result = await exaFindSimilar(input);
              break;
            }

            case 'firecrawl_scrape': {
              const input = block.input as { url: string };
              result = await firecrawlScrape(input.url);
              break;
            }

            case 'firecrawl_search': {
              const input = block.input as Parameters<typeof firecrawlSearch>[0];
              if (input.query) queriesUsed.push(input.query);
              result = await firecrawlSearch(input);
              break;
            }

            case 'firecrawl_crawl': {
              const input = block.input as Parameters<typeof firecrawlCrawl>[0];
              result = await firecrawlCrawl(input);
              break;
            }

            case 'tavily_search': {
              const input = block.input as { query: string; max_results?: number };
              if (input.query) queriesUsed.push(input.query);
              result = await tavilySearch(input.query, input.max_results);
              break;
            }

            case 'save_finding': {
              const input = block.input as Parameters<typeof saveFinding>[0];
              result = await saveFinding(input, runId, 'sonnet');
              break;
            }

            case 'get_recent_findings': {
              const input = block.input as { days?: number };
              result = await getRecentFindings(input.days);
              break;
            }

            default:
              result = JSON.stringify({ error: `Unknown tool: ${block.name}` });
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Unknown error';
          result = JSON.stringify({ error: `Tool execution failed: ${msg}` });
        }

        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: result,
        });
      }

      // Add all tool results as a single user message (required by Anthropic API)
      messages.push({ role: 'user', content: toolResults });
    }

    // Count findings for this run
    const [countResult] = await db
      .select({ value: count() })
      .from(findings)
      .where(eq(findings.runId, runId));

    const findingsCount = Number(countResult.value);

    // Mark run as done
    await db
      .update(agentRuns)
      .set({
        status: 'done',
        completedAt: new Date(),
        findingsCount,
        toolCallsMade,
        queriesUsed,
      })
      .where(eq(agentRuns.id, runId));

    return { runId, findingsCount, toolCallsMade, queriesUsed, status: 'done' };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';

    await db
      .update(agentRuns)
      .set({
        status: 'failed',
        completedAt: new Date(),
        toolCallsMade,
        queriesUsed,
        errorMessage,
      })
      .where(eq(agentRuns.id, runId));

    return { runId, findingsCount: 0, toolCallsMade, queriesUsed, status: 'failed', error: errorMessage };
  }
}
