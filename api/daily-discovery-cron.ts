// Vercel Serverless Cron Proxy -> Supabase Edge Function `daily-discovery`
// Runs daily at 01:30 UTC (07:00 AM Asia/Kolkata IST).
// Requires Vercel Server Env Vars:
//   SUPABASE_URL (or VITE_SUPABASE_URL)
//   CRON_SECRET (matches Supabase Edge Function secret CRON_SECRET)

export default async function handler(req: {
  headers?: Record<string, string | string[] | undefined>;
}, res: {
  status: (code: number) => { json: (body: unknown) => void };
}) {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const cronSecret = (process.env.CRON_SECRET || '').trim();

  if (!supabaseUrl || !cronSecret) {
    return res.status(500).json({
      error: 'MISSING_ENV',
      message: 'Configure SUPABASE_URL and CRON_SECRET in Vercel Environment Variables and Supabase Secrets.',
    });
  }

  const incomingAuth = String(req.headers?.authorization || '');
  const vercelCronHdr = String(req.headers?.['x-vercel-cron'] || '');
  const incomingSecret = String(req.headers?.['x-cron-secret'] || '');
  const authorized =
    vercelCronHdr === '1' ||
    incomingSecret === cronSecret ||
    incomingAuth === `Bearer ${cronSecret}`;

  if (!authorized) {
    return res.status(401).json({ error: 'Unauthorized cron trigger' });
  }

  const fnUrl = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/daily-discovery`;
  const upstream = await fetch(fnUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-cron-secret': cronSecret,
    },
    body: JSON.stringify({ triggerType: 'scheduled_cron' }),
  });

  const body = await upstream.json().catch(() => ({ status: upstream.status }));
  return res.status(upstream.status).json(body);
}
