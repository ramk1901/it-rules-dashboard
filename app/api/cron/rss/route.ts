import { type NextRequest, NextResponse } from 'next/server';
import { runRssFetcher } from '@/lib/agent/rss-fetcher';

// Runs 4x/day: 0 0,6,12,18 * * * (vercel.json)
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runRssFetcher();
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[cron/rss] failed:', message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
