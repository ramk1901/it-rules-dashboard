/**
 * Agent tool implementations.
 * Each function is called when Claude invokes the corresponding tool.
 * Returns JSON strings — Claude only receives string tool results.
 */

import Exa from 'exa-js';
import FirecrawlApp from '@mendable/firecrawl-js';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { findings, rssCandidates, sources } from '@/lib/schema';
import { AGENT_CONFIG } from '@/lib/constants';
import type { NewFinding, ModelUsed, Category } from '@/lib/schema';

// ─── Clients (lazily initialised) ────────────────────────────────────────────

function getExa() {
  return new Exa(process.env.EXA_API_KEY!);
}

function getFirecrawl() {
  return new FirecrawlApp({ apiKey: process.env.FIRECRAWL_API_KEY! });
}

// ─── Tool: fetch_tier1_candidates ─────────────────────────────────────────────
// Returns unprocessed RSS candidates pre-filtered by the RSS cron.
// The agent ALWAYS calls this first.

export async function fetchTier1Candidates(): Promise<string> {
  try {
    const db = getDb();
    const rows = await db
      .select({
        url: rssCandidates.url,
        headline: rssCandidates.headline,
        snippet: rssCandidates.snippet,
        publishedAt: rssCandidates.publishedAt,
        sourceName: sources.name,
        sourceTier: sources.tier,
      })
      .from(rssCandidates)
      .leftJoin(sources, eq(rssCandidates.sourceId, sources.id))
      .where(eq(rssCandidates.processed, false))
      .limit(50);

    // Mark as processed so next run doesn't see them again
    if (rows.length > 0) {
      const urls = rows.map((r) => r.url);
      for (const url of urls) {
        await db
          .update(rssCandidates)
          .set({ processed: true })
          .where(eq(rssCandidates.url, url));
      }
    }

    return JSON.stringify({
      count: rows.length,
      candidates: rows.map((r) => ({
        url: r.url,
        headline: r.headline,
        snippet: r.snippet,
        published_at: r.publishedAt,
        source: r.sourceName,
        tier: r.sourceTier,
      })),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Tool: exa_search ────────────────────────────────────────────────────────

export interface ExaSearchInput {
  query: string;
  num_results?: number;
  start_date?: string;       // ISO date string e.g. "2026-04-01"
  end_date?: string;
  include_domains?: string[];
  include_full_text?: boolean;
}

export async function exaSearch(input: ExaSearchInput): Promise<string> {
  try {
    const exa = getExa();

    const contentsConfig = input.include_full_text
      ? { text: { maxCharacters: AGENT_CONFIG.MAX_FETCH_CHARS } }
      : {
          highlights: {
            numSentences: 8,
            highlightsPerUrl: 3,
          },
        };

    const result = await exa.searchAndContents(input.query, {
      numResults: Math.min(input.num_results ?? 8, 15),
      startPublishedDate: input.start_date,
      endPublishedDate: input.end_date,
      includeDomains: input.include_domains,
      contents: contentsConfig,
    });

    return JSON.stringify({
      count: result.results.length,
      results: result.results.map((r) => ({
        title: r.title,
        url: r.url,
        published_date: r.publishedDate,
        // @ts-expect-error — highlights or text depending on config
        content: r.highlights?.join(' ') ?? r.text?.slice(0, 2000) ?? '',
      })),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Tool: exa_find_similar ───────────────────────────────────────────────────

export interface ExaFindSimilarInput {
  url: string;
  num_results?: number;
  start_date?: string;
}

export async function exaFindSimilar(input: ExaFindSimilarInput): Promise<string> {
  try {
    const exa = getExa();

    const result = await exa.findSimilarAndContents(input.url, {
      numResults: Math.min(input.num_results ?? 8, 12),
      startPublishedDate: input.start_date,
      contents: {
        highlights: {
          numSentences: 8,
          highlightsPerUrl: 3,
        },
      },
    });

    return JSON.stringify({
      count: result.results.length,
      results: result.results.map((r) => ({
        title: r.title,
        url: r.url,
        published_date: r.publishedDate,
        // @ts-expect-error — highlights
        content: r.highlights?.join(' ') ?? '',
      })),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Tool: firecrawl_scrape ───────────────────────────────────────────────────
// For JS-rendered pages (court portals, eGazette, MeitY) that Exa can't fully index.

export async function firecrawlScrape(url: string): Promise<string> {
  try {
    const app = getFirecrawl();
    const result = await app.scrape(url, {
      formats: ['markdown'],
      onlyMainContent: true,
    });

    const content = (result.markdown ?? '').slice(0, AGENT_CONFIG.MAX_FETCH_CHARS);
    if (!content) {
      return JSON.stringify({ error: 'Scrape returned no content', url });
    }

    return JSON.stringify({ url, content, length: content.length });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Tool: firecrawl_search ───────────────────────────────────────────────────
// Web + news search via Firecrawl. Complements Exa for recency-heavy queries.

export interface FirecrawlSearchInput {
  query: string;
  limit?: number;
  sources?: Array<'web' | 'news'>;
}

export async function firecrawlSearch(input: FirecrawlSearchInput): Promise<string> {
  try {
    const app = getFirecrawl();
    const result = await app.search(input.query, {
      limit: Math.min(input.limit ?? 8, 15),
      sources: input.sources ?? ['web', 'news'],
    });

    const webResults = (result.web ?? []).map((r) => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      title: (r as any).title ?? '',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      url: (r as any).url ?? '',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      content: (r as any).description ?? (r as any).markdown ?? '',
      type: 'web',
    }));

    const newsResults = (result.news ?? []).map((r) => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      title: (r as any).title ?? '',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      url: (r as any).url ?? '',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      content: (r as any).snippet ?? (r as any).markdown ?? '',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      published_date: (r as any).date,
      type: 'news',
    }));

    const all = [...newsResults, ...webResults];

    return JSON.stringify({ count: all.length, results: all });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Tool: firecrawl_crawl ────────────────────────────────────────────────────
// Crawls a site starting from a root URL — good for court portals and govt sites
// with multiple pages (e.g., MeitY press releases section, eCourts cause list page).

export interface FirecrawlCrawlInput {
  url: string;
  max_pages?: number;
  max_depth?: number;
  include_paths?: string[];
}

export async function firecrawlCrawl(input: FirecrawlCrawlInput): Promise<string> {
  try {
    const app = getFirecrawl();
    const job = await app.crawl(input.url, {
      limit: Math.min(input.max_pages ?? 5, 10),
      maxDiscoveryDepth: Math.min(input.max_depth ?? 2, 3),
      includePaths: input.include_paths,
    });

    const pages = (job.data ?? []).slice(0, 8).map((doc) => ({
      url: doc.metadata?.sourceURL ?? doc.metadata?.url ?? '',
      title: doc.metadata?.title ?? '',
      content: (doc.markdown ?? '').slice(0, AGENT_CONFIG.MAX_FETCH_CHARS),
    }));

    return JSON.stringify({ count: pages.length, pages });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Tool: tavily_search ──────────────────────────────────────────────────────
// Used for the last-24h recency pass — Tavily's news index updates faster.

export async function tavilySearch(query: string, maxResults: number = 8): Promise<string> {
  try {
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.TAVILY_API_KEY}`,
      },
      body: JSON.stringify({
        query,
        max_results: Math.min(maxResults, 15),
        search_depth: 'advanced',
        include_answer: false,
      }),
    });

    if (!response.ok) {
      return JSON.stringify({ error: `Tavily ${response.status}` });
    }

    const data = await response.json();
    return JSON.stringify({
      count: data.results?.length ?? 0,
      results: (data.results ?? []).map((r: { title: string; url: string; content: string; published_date?: string }) => ({
        title: r.title,
        url: r.url,
        content: r.content?.slice(0, 600) ?? '',
        published_date: r.published_date,
      })),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Tool: save_finding ───────────────────────────────────────────────────────

export interface SaveFindingInput {
  title: string;
  source_url: string;
  published_date?: string;
  category: Category;
  raw_excerpt: string;
  entities?: {
    platforms?: string[];
    courts?: string[];
    ministries?: string[];
    ngos?: string[];
    rules?: string[];
    persons?: string[];
  };
  relevance_score: number;
  importance?: 'normal' | 'high';
  case_identifier?: string;
}

export async function saveFinding(
  input: SaveFindingInput,
  runId: string,
  modelUsed: ModelUsed,
): Promise<string> {
  try {
    const db = getDb();

    // Pre-check for duplicate (cheaper than failed insert)
    const existing = await db
      .select({ id: findings.id })
      .from(findings)
      .where(eq(findings.sourceUrl, input.source_url))
      .limit(1);

    if (existing.length > 0) {
      return JSON.stringify({ status: 'skipped', reason: 'duplicate', url: input.source_url });
    }

    // Derive source domain
    let sourceDomain: string | null = null;
    let sourceType: string | null = null;
    try {
      const u = new URL(input.source_url);
      sourceDomain = u.hostname.replace(/^www\./, '');
      if (sourceDomain.includes('twitter.com') || sourceDomain.includes('x.com')) {
        sourceType = 'twitter';
      } else if (['sci.gov.in', 'ecourts.gov.in', 'barandbench.com', 'livelaw.in'].some((d) => sourceDomain?.includes(d))) {
        sourceType = 'court';
      } else if (['gov.in', 'nic.in', 'pib.gov.in'].some((d) => sourceDomain?.includes(d))) {
        sourceType = 'govt';
      } else {
        sourceType = 'news';
      }
    } catch {
      // URL parse failed — continue without domain
    }

    const row: NewFinding = {
      runId,
      title: input.title.slice(0, 300),
      sourceUrl: input.source_url,
      sourceDomain,
      sourceType,
      publishedDate: input.published_date ?? null,
      category: input.category,
      rawExcerpt: input.raw_excerpt.slice(0, AGENT_CONFIG.MAX_EXCERPT_CHARS),
      entities: input.entities ?? null,
      relevanceScore: Math.max(0, Math.min(1, input.relevance_score)),
      importance: input.importance ?? 'normal',
      modelUsed,
      caseIdentifier: input.case_identifier ?? null,
    };

    const [saved] = await db.insert(findings).values(row).returning({ id: findings.id });

    return JSON.stringify({ status: 'saved', id: saved.id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    // Unique constraint race condition
    if (msg.includes('23505') || msg.includes('unique')) {
      return JSON.stringify({ status: 'skipped', reason: 'duplicate_race' });
    }
    return JSON.stringify({ status: 'error', error: msg });
  }
}

// ─── Tool: get_recent_findings ────────────────────────────────────────────────
// Agent uses this to know what's already in the DB before starting.

export async function getRecentFindings(days: number = 3): Promise<string> {
  try {
    const db = getDb();
    const since = new Date();
    since.setDate(since.getDate() - days);

    const rows = await db
      .select({
        title: findings.title,
        sourceUrl: findings.sourceUrl,
        category: findings.category,
        foundAt: findings.foundAt,
      })
      .from(findings)
      .limit(100);

    return JSON.stringify({
      count: rows.length,
      findings: rows.map((r) => ({
        title: r.title,
        url: r.sourceUrl,
        category: r.category,
        found_at: r.foundAt,
      })),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return JSON.stringify({ error: msg });
  }
}

// ─── Anthropic Tool Definitions ───────────────────────────────────────────────
// These are passed to claude.messages.create({ tools: TOOL_DEFINITIONS })

import type Anthropic from '@anthropic-ai/sdk';

export const TOOL_DEFINITIONS: Anthropic.Tool[] = [
  {
    name: 'fetch_tier1_candidates',
    description:
      'Returns unprocessed RSS candidates from tier-1 sources collected since the last run. ALWAYS call this tool FIRST before any search operations. Returns pre-filtered articles likely relevant to IT Rules 2026.',
    input_schema: {
      type: 'object' as const,
      properties: {},
      required: [],
    },
  },
  {
    name: 'exa_search',
    description:
      'Semantic/neural web search using Exa. Unlike keyword search, this matches meaning — use it to find articles even when they don\'t use exact terminology. Also searches Twitter/X when include_domains is set.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Search query (can be in English or Hindi)' },
        num_results: { type: 'number', description: 'Number of results (1–15, default 8)' },
        start_date: { type: 'string', description: 'Only return results published after this date (ISO format: YYYY-MM-DD)' },
        end_date: { type: 'string', description: 'Only return results published before this date (ISO format: YYYY-MM-DD)' },
        include_domains: { type: 'array', items: { type: 'string' }, description: 'Restrict search to these domains (e.g. ["twitter.com", "x.com"])' },
        include_full_text: { type: 'boolean', description: 'Return full article text (use only for official documents/court orders, not general news)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'exa_find_similar',
    description:
      'Given a URL you already found, returns semantically similar content from across the web. This is the key chain-following tool — use it on any high-relevance finding to discover regional coverage, follow-up reporting, or related documents you wouldn\'t find via keyword search.',
    input_schema: {
      type: 'object' as const,
      properties: {
        url: { type: 'string', description: 'URL of the article/document to find similar content for' },
        num_results: { type: 'number', description: 'Number of results (1–12, default 8)' },
        start_date: { type: 'string', description: 'Only return results published after this date (ISO: YYYY-MM-DD)' },
      },
      required: ['url'],
    },
  },
  {
    name: 'firecrawl_scrape',
    description:
      'Fetches and extracts clean markdown from a webpage, rendering JavaScript. Use this for court portals (Delhi HC, Bombay HC, eCourts, sci.gov.in), government sites (egazette.gov.in, meity.gov.in, pib.gov.in), and any page where Exa returned incomplete/stale content.',
    input_schema: {
      type: 'object' as const,
      properties: {
        url: { type: 'string', description: 'URL to fetch and extract' },
      },
      required: ['url'],
    },
  },
  {
    name: 'firecrawl_search',
    description:
      'Web and news search via Firecrawl. Use for broad news sweeps and catching recent coverage that Exa may miss. Supports "web" and "news" sources. Complements exa_search — use both for important topics.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Search query' },
        limit: { type: 'number', description: 'Max results (1–15, default 8)' },
        sources: {
          type: 'array',
          items: { type: 'string', enum: ['web', 'news'] },
          description: 'Which indexes to search — default ["web","news"]',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'firecrawl_crawl',
    description:
      'Crawls a site from a root URL, following links up to max_depth pages deep. Use for court portals with multiple pages (eCourts cause list, Delhi HC orders section, MeitY press releases), where a single scrape would miss related documents. Limit to 10 pages max.',
    input_schema: {
      type: 'object' as const,
      properties: {
        url: { type: 'string', description: 'Starting URL to crawl from' },
        max_pages: { type: 'number', description: 'Max pages to visit (1–10, default 5)' },
        max_depth: { type: 'number', description: 'Max link depth from root (1–3, default 2)' },
        include_paths: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional path patterns to restrict crawl (e.g. ["/orders/", "/press-release/"])',
        },
      },
      required: ['url'],
    },
  },
  {
    name: 'tavily_search',
    description:
      'News-focused web search with a faster-updating index. Use for the last-24h recency pass to catch breaking news.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string' },
        max_results: { type: 'number', description: 'Max results (1–15, default 8)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'save_finding',
    description:
      'Save a verified, relevant finding to the database. Only call this for concrete, sourced information directly related to India\'s IT (Intermediary Guidelines and Digital Media Ethics Code) Amendment Rules, 2026. Do NOT save opinion pieces, speculative content, or articles that only tangentially mention IT Rules.',
    input_schema: {
      type: 'object' as const,
      properties: {
        title: { type: 'string', description: 'Short descriptive title (max 200 chars)' },
        source_url: { type: 'string', description: 'Canonical URL of the source' },
        published_date: { type: 'string', description: 'Publication date (YYYY-MM-DD), omit if unknown' },
        category: {
          type: 'string',
          enum: ['legal_challenge', 'takedown_notice', 'compliance_incident', 'govt_order', 'platform_response', 'court_ruling'],
        },
        raw_excerpt: { type: 'string', description: '3-5 sentence factual excerpt from the article, in your own words. Include the key facts: who did what, when, why it matters.' },
        entities: {
          type: 'object',
          properties: {
            platforms: { type: 'array', items: { type: 'string' }, description: 'e.g. ["Twitter/X", "Meta", "Google"]' },
            courts: { type: 'array', items: { type: 'string' }, description: 'e.g. ["Delhi HC", "Supreme Court of India"]' },
            ministries: { type: 'array', items: { type: 'string' }, description: 'e.g. ["MeitY", "Ministry of Home Affairs"]' },
            ngos: { type: 'array', items: { type: 'string' }, description: 'e.g. ["IFF", "SFLC.in"]' },
            rules: { type: 'array', items: { type: 'string' }, description: 'e.g. ["Rule 4(2)", "Section 69A IT Act"]' },
            persons: { type: 'array', items: { type: 'string' }, description: 'Named advocates, judges, ministers' },
          },
        },
        relevance_score: {
          type: 'number',
          description:
            'How directly relevant to IT Rules 2026: 1.0=official order/gazette directly about IT Rules 2026, 0.8=specific case/enforcement news, 0.6=analysis with IT Rules as primary subject, 0.4=IT Rules mentioned in passing, 0.2=tangential. Do NOT save below 0.4.',
        },
        importance: {
          type: 'string',
          enum: ['normal', 'high'],
          description: 'Mark "high" only for: Supreme Court rulings, major MeitY orders, gazette notifications.',
        },
        case_identifier: {
          type: 'string',
          description: 'If this is about a court case, provide the case identifier e.g. "WP(C) 4521/2026 Bombay HC"',
        },
      },
      required: ['title', 'source_url', 'category', 'raw_excerpt', 'relevance_score'],
    },
  },
  {
    name: 'get_recent_findings',
    description: 'Returns recent findings already in the database. Call this at the start of your research to avoid re-saving content from previous runs.',
    input_schema: {
      type: 'object' as const,
      properties: {
        days: { type: 'number', description: 'How many days back to look (default 3)' },
      },
      required: [],
    },
  },
];
