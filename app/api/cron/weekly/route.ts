import { type NextRequest, NextResponse } from 'next/server';
import { runOpusAgent } from '@/lib/agent/opus-runner';

// Runs every Friday at 7am UTC: 0 7 * * 5 (vercel.json)
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runOpusAgent();
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[cron/weekly] failed:', message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
