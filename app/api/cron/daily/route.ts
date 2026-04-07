import { type NextRequest, NextResponse } from 'next/server';
import { runSonnetAgent } from '@/lib/agent/sonnet-runner';

// Runs daily at 6am UTC: 0 6 * * * (vercel.json)
// Upgrade to 800 on Vercel Pro if needed: export const maxDuration = 800
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runSonnetAgent();
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[cron/daily] failed:', message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
