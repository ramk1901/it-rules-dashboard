import type { Category } from './schema';

// ─── Category Config ──────────────────────────────────────────────────────────

export const CATEGORY_CONFIG: Record<Category, { label: string; color: string; bgClass: string; textClass: string; borderClass: string }> = {
  court_ruling:         { label: 'Court Ruling',         color: '#3b82f6', bgClass: 'bg-blue-500/15',    textClass: 'text-blue-400',    borderClass: 'border-blue-500/30' },
  legal_challenge:      { label: 'Legal Challenge',      color: '#8b5cf6', bgClass: 'bg-violet-500/15',  textClass: 'text-violet-400',  borderClass: 'border-violet-500/30' },
  govt_order:           { label: 'Govt Order',           color: '#ef4444', bgClass: 'bg-red-500/15',     textClass: 'text-red-400',     borderClass: 'border-red-500/30' },
  takedown_notice:      { label: 'Takedown Notice',      color: '#f97316', bgClass: 'bg-orange-500/15',  textClass: 'text-orange-400',  borderClass: 'border-orange-500/30' },
  compliance_incident:  { label: 'Compliance Incident',  color: '#eab308', bgClass: 'bg-yellow-500/15',  textClass: 'text-yellow-400',  borderClass: 'border-yellow-500/30' },
  platform_response:    { label: 'Platform Response',    color: '#22c55e', bgClass: 'bg-green-500/15',   textClass: 'text-green-400',   borderClass: 'border-green-500/30' },
};

export const ALL_CATEGORIES = Object.keys(CATEGORY_CONFIG) as Category[];

// ─── Model Config ─────────────────────────────────────────────────────────────

export const MODEL_CONFIG = {
  sonnet: {
    id: 'claude-sonnet-4-6',
    label: 'Claude Sonnet',
    badgeBg: 'bg-blue-500/15',
    badgeText: 'text-blue-400',
    badgeBorder: 'border-blue-500/30',
    description: 'Daily collection agent',
  },
  opus: {
    id: 'claude-opus-4-6',
    label: 'Claude Opus',
    badgeBg: 'bg-purple-500/15',
    badgeText: 'text-purple-400',
    badgeBorder: 'border-purple-500/30',
    description: 'Weekly analysis agent',
  },
} as const;

// ─── Tier-1 Sources (seeded into DB on first run) ─────────────────────────────

export const TIER1_SOURCES = [
  { name: 'Internet Freedom Foundation', tier: 1, baseUrl: 'https://internetfreedom.in', rssUrl: 'https://internetfreedom.in/rss/', crawlStrategy: 'rss', twitterHandle: '@internetfreedom' },
  { name: 'Medianama', tier: 1, baseUrl: 'https://medianama.com', rssUrl: 'https://medianama.com/feed/', crawlStrategy: 'rss', twitterHandle: '@medianama' },
  { name: 'LiveLaw', tier: 1, baseUrl: 'https://livelaw.in', rssUrl: 'https://livelaw.in/feed/', crawlStrategy: 'rss', twitterHandle: '@LiveLawIndia' },
  { name: 'Bar and Bench', tier: 1, baseUrl: 'https://barandbench.com', rssUrl: 'https://barandbench.com/feed/', crawlStrategy: 'rss', twitterHandle: '@barandbench' },
  { name: 'The Leaflet', tier: 1, baseUrl: 'https://theleaflet.in', rssUrl: 'https://theleaflet.in/feed/', crawlStrategy: 'rss', twitterHandle: null },
  { name: 'SFLC.in', tier: 1, baseUrl: 'https://sflc.in', rssUrl: null, crawlStrategy: 'direct_crawl', twitterHandle: '@sflcin' },
  { name: 'PIB India', tier: 1, baseUrl: 'https://pib.gov.in', rssUrl: null, crawlStrategy: 'search', twitterHandle: null },
  { name: 'MeitY', tier: 1, baseUrl: 'https://meity.gov.in', rssUrl: null, crawlStrategy: 'search', twitterHandle: null },
  { name: 'eGazette', tier: 1, baseUrl: 'https://egazette.gov.in', rssUrl: null, crawlStrategy: 'direct_crawl', twitterHandle: null },
  { name: 'Supreme Court of India', tier: 1, baseUrl: 'https://sci.gov.in', rssUrl: null, crawlStrategy: 'direct_crawl', twitterHandle: null },
  { name: 'eCourts', tier: 1, baseUrl: 'https://ecourts.gov.in', rssUrl: null, crawlStrategy: 'direct_crawl', twitterHandle: null },
];

export const TIER2_SOURCES = [
  { name: 'Inc42', tier: 2, baseUrl: 'https://inc42.com', rssUrl: null, crawlStrategy: 'search', twitterHandle: null },
  { name: 'Entrackr', tier: 2, baseUrl: 'https://entrackr.com', rssUrl: null, crawlStrategy: 'search', twitterHandle: null },
  { name: 'The Wire', tier: 2, baseUrl: 'https://thewire.in', rssUrl: null, crawlStrategy: 'search', twitterHandle: null },
  { name: 'Newslaundry', tier: 2, baseUrl: 'https://newslaundry.com', rssUrl: null, crawlStrategy: 'search', twitterHandle: null },
];

// ─── RSS Keyword Filter ───────────────────────────────────────────────────────

export const RSS_KEYWORDS = [
  'IT Rules', 'IT Amendment Rules', 'Intermediary Guidelines',
  'Section 79', 'MeitY', 'CERT-In', 'CERT In',
  'takedown', 'content removal', 'platform liability',
  'digital rights', 'internet freedom', 'social media rules',
  'information technology rules', 'grievance officer',
  'traceability', 'significant social media intermediary',
  'IT नियम', 'intermediary liability',
];

// ─── Agent Config ─────────────────────────────────────────────────────────────

export const AGENT_CONFIG = {
  MAX_DURATION_MS: 240_000,       // 240s hard stop (Vercel default is 300s)
  MAX_ITERATIONS: 60,             // Safety ceiling for tool-use loop
  MAX_EXCERPT_CHARS: 1600,        // ~400 words for raw_excerpt
  MAX_FETCH_CHARS: 8000,          // Cap on page fetch content
  MIN_RELEVANCE_TO_SAVE: 0.3,     // Below this, agent should not save
  PHASE_4_THRESHOLD: 5,           // Only expand to tier-2 if < 5 new findings
} as const;
