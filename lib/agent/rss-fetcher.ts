/**
 * RSS pre-fetcher — runs every 6h via cron, before the Claude agent.
 * Fetches RSS feeds for all tier-1 sources with RSS URLs,
 * keyword-filters entries, and populates the rss_candidates table.
 * This eliminates ~15 tool calls from the daily Sonnet agent run.
 */

import { XMLParser } from 'fast-xml-parser';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { sources, rssCandidates } from '@/lib/schema';
import { RSS_KEYWORDS } from '@/lib/constants';

// ─── Types ────────────────────────────────────────────────────────────────────

interface RssEntry {
  url: string;
  headline: string;
  snippet: string;
  publishedAt: Date | null;
  sourceId: number;
}

// ─── Keyword Filter ───────────────────────────────────────────────────────────

function isRelevant(text: string): boolean {
  const lower = text.toLowerCase();
  return RSS_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase()));
}

// ─── XML Parser ───────────────────────────────────────────────────────────────

function parseRssFeed(xml: string): { title: string; link: string; description: string; pubDate?: string }[] {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
  const parsed = parser.parse(xml);

  const channel = parsed?.rss?.channel ?? parsed?.feed;
  if (!channel) return [];

  const rawItems: unknown[] = Array.isArray(channel.item)
    ? channel.item
    : channel.item
    ? [channel.item]
    : Array.isArray(channel.entry)
    ? channel.entry
    : channel.entry
    ? [channel.entry]
    : [];

  return rawItems.map((item: unknown) => {
    const i = item as Record<string, unknown>;
    return {
      title: String(i.title ?? ''),
      link: String(i.link ?? i.id ?? ''),
      description: String(i.description ?? i.summary ?? i.content ?? ''),
      pubDate: i.pubDate ? String(i.pubDate) : i.updated ? String(i.updated) : undefined,
    };
  });
}

// ─── Single Feed Fetch ────────────────────────────────────────────────────────

async function fetchFeed(rssUrl: string, sourceId: number): Promise<RssEntry[]> {
  const response = await fetch(rssUrl, {
    headers: { 'User-Agent': 'IT-Rules-Tracker/1.0 (legal intelligence monitor)' },
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${rssUrl}`);
  }

  const xml = await response.text();
  const items = parseRssFeed(xml);

  return items
    .filter((item) => {
      const combined = `${item.title} ${item.description}`;
      return isRelevant(combined);
    })
    .map((item) => ({
      url: item.link,
      headline: item.title.slice(0, 500),
      snippet: item.description.replace(/<[^>]+>/g, ' ').slice(0, 800),
      publishedAt: item.pubDate ? new Date(item.pubDate) : null,
      sourceId,
    }));
}

// ─── Main Export ──────────────────────────────────────────────────────────────

export interface RssFetchResult {
  sourcesChecked: number;
  newCandidates: number;
  errors: string[];
}

export async function runRssFetcher(): Promise<RssFetchResult> {
  const db = getDb();
  const errors: string[] = [];
  let newCandidates = 0;

  // Get all active tier-1 sources with RSS URLs
  const rssSourceRows = await db
    .select()
    .from(sources)
    .where(eq(sources.active, true));

  const rssSources = rssSourceRows.filter((s) => s.rssUrl && s.tier === 1);

  const results = await Promise.allSettled(
    rssSources.map(async (source) => {
      const entries = await fetchFeed(source.rssUrl!, source.id);

      let inserted = 0;
      for (const entry of entries) {
        if (!entry.url || !entry.url.startsWith('http')) continue;

        try {
          await db
            .insert(rssCandidates)
            .values({
              url: entry.url,
              headline: entry.headline,
              snippet: entry.snippet,
              publishedAt: entry.publishedAt ?? undefined,
              sourceId: entry.sourceId,
              processed: false,
            })
            .onConflictDoNothing(); // Skip if URL already exists

          inserted++;
        } catch {
          // Skip duplicates
        }
      }

      // Update last crawled timestamp
      await db
        .update(sources)
        .set({ lastCrawledAt: new Date() })
        .where(eq(sources.id, source.id));

      return inserted;
    }),
  );

  for (const result of results) {
    if (result.status === 'fulfilled') {
      newCandidates += result.value;
    } else {
      errors.push(result.reason instanceof Error ? result.reason.message : 'Unknown error');
    }
  }

  return {
    sourcesChecked: rssSources.length,
    newCandidates,
    errors,
  };
}
