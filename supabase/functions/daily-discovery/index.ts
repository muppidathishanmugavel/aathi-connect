// Supabase Edge Function: Cloud Daily Discovery Engine (7:00 AM IST / 01:30 UTC)
// Searches permitted official RSS / Atom / JSON feeds (NO prohibited scraping), verifies source URLs,
// deduplicates against existing opportunities, separates measured signals from AI estimates,
// and generates pending-approval drafts (NEVER auto-publishes).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  loadAiSettings,
  parseJsonSafe,
  resolveProviderKeys,
  runStructuredAiTask,
} from '../_shared/aiRouter.ts';
import {
  getStorageUsageSummary,
  runStorageAndContentCleanup,
} from '../_shared/retentionCleanup.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

interface FeedItem {
  title: string;
  link: string;
  pubDate: string;
  summary: string;
}

interface SourceRow {
  id: string;
  name: string;
  source_kind: string;
  category: string;
  feed_url: string;
  homepage_url: string;
  scope: string;
  state_name: string | null;
  default_languages: string[];
  is_permitted: boolean;
  is_active: boolean;
}

function getIstDateString(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function stripTags(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTextHash(title: string, url: string): string {
  const cleanTitle = title.toLowerCase().replace(/[^a-z0-9\u0b80-\u0bff]+/g, ' ').trim().slice(0, 80);
  const cleanUrl = url.toLowerCase().replace(/[?#].*$/, '').trim();
  return `${cleanTitle}::${cleanUrl}`;
}

export function parseFeedXml(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  const rssBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of rssBlocks) {
    const title = stripTags(block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const link = stripTags(block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? '');
    const pubDate = stripTags(
      block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ??
        block.match(/<dc:date\b[^>]*>([\s\S]*?)<\/dc:date>/i)?.[1] ??
        '',
    );
    const summary = stripTags(
      block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? '',
    );
    if (title && link) {
      items.push({ title, link, pubDate, summary: summary.slice(0, 600) });
    }
  }

  if (items.length > 0) return items;

  const atomEntries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const entry of atomEntries) {
    const title = stripTags(entry.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const hrefMatch = entry.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/i);
    const link = hrefMatch?.[1]?.trim() ?? '';
    const pubDate = stripTags(
      entry.match(/<updated\b[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ??
        entry.match(/<published\b[^>]*>([\s\S]*?)<\/published>/i)?.[1] ??
        '',
    );
    const summary = stripTags(
      entry.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ??
        entry.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i)?.[1] ??
        '',
    );
    if (title && link) {
      items.push({ title, link, pubDate, summary: summary.slice(0, 600) });
    }
  }

  return items;
}

function inferCategory(title: string, summary: string, defaultCategory: string): string {
  const hay = `${title} ${summary}`.toLowerCase();
  if (/scholarship|fellowship|stipend|nsp|छात्रवृत्ति|फेलोशिप|உதவித்தொகை/.test(hay)) return 'scholarship_education';
  if (/intern|apprentice|nats|naps/.test(hay)) return 'internship_apprenticeship';
  if (/recruit|vacancy|upsc|ssc|tnpsc|rrb|exam|hiring|job|post|रोजगार|भर्ती|வேலை/.test(hay)) return 'job_recruitment';
  if (/skill|training|iti|pmkvy|vocational|entrepreneur|कौशल|प्रशिक्षण|பயிற்சி/.test(hay)) return 'skill_development';
  if (/course|mooc|swayam|nptel|aicte|certificate|शिक्षा|கல்வி/.test(hay)) return 'free_course_training';
  if (/youth|nss|camp|hackathon|competition|student|विद्यार्थी|மாணவர்|இளைஞர்/.test(hay)) return 'youth_programme_event';
  if (/scheme|yojana|subsidy|mission|ministry|cabinet|योजना|अभियान|திட்டம்/.test(hay)) return 'government_scheme';
  if (defaultCategory === 'Skill Development') return 'skill_development';
  if (defaultCategory === 'Educational Opportunities' || defaultCategory === 'Scholarships') return 'scholarship_education';
  if (defaultCategory === 'Job Recruitment') return 'job_recruitment';
  return 'government_scheme';
}

function isPublicOpportunityCandidate(title: string, summary: string, sourceCategory: string): boolean {
  const hay = `${title} ${summary}`.toLowerCase();
  if (/job recruitment|educational opportunities|internships|scholarships|skill development/i.test(sourceCategory)) {
    return hay.length > 15;
  }
  return /scheme|yojana|scholar|fellow|intern|apprentice|recruit|job|vacancy|skill|training|course|student|youth|farmer|women|education|exam|aicte|ugc|admission|grant|subsidy|startup|employment|career|योजना|फेलोशिप|छात्रवृत्ति|कौशल|रोजगार|भर्ती|प्रशिक्षण|शिक्षा|विद्यार्थी|अभियान|திட்டம்|வேலை|பயிற்சி|கல்வி|உதவித்தொகை|மாணவர்|இளைஞர்/.test(
    hay,
  );
}

async function verifySourceUrl(url: string): Promise<{
  reachable: boolean;
  httpStatus: number;
  contentType: string;
  pageTitle: string;
  publishedDetected: string;
  excerpt: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'AathiConnectStudio-RSSVerifier/1.0 (+https://aathi-connect.vercel.app)' },
    });
    const contentType = res.headers.get('content-type') || 'text/html';
    const rawHtml = await res.text();
    const slice = rawHtml.slice(0, 12000);
    const pageTitle = stripTags(slice.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const pubMeta =
      slice.match(/property=["']article:published_time["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
      slice.match(/name=["'](?:publishdate|date|DC\.date\.issued)["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
      '';
    const excerpt = stripTags(slice).slice(0, 500);
    return {
      reachable: res.ok,
      httpStatus: res.status,
      contentType,
      pageTitle: pageTitle.slice(0, 180),
      publishedDetected: pubMeta.slice(0, 64),
      excerpt,
    };
  } catch {
    return {
      reachable: false,
      httpStatus: 0,
      contentType: '',
      pageTitle: '',
      publishedDetected: '',
      excerpt: '',
    };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const cronSecret = (Deno.env.get('CRON_SECRET') ?? '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(
      JSON.stringify({
        error: 'MISSING_SERVER_KEYS',
        message: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for daily-discovery.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey);

  try {
    const reqBody = req.method === 'POST' ? ((await req.json().catch(() => ({}))) as {
      action?: 'storage_status' | 'run_storage_cleanup';
      retentionDays?: number;
      quotaLimitGb?: number;
      triggerType?: 'scheduled_cron' | 'manual' | 'retry';
      force?: boolean;
      maxDrafts?: number;
    }) : {};

    // Authenticate via x-cron-secret OR authenticated Admin JWT
    const headerCronSecret = (req.headers.get('x-cron-secret') ?? '').trim();
    const authHeader = (req.headers.get('Authorization') ?? '').trim();
    let triggerType: 'scheduled_cron' | 'manual' | 'retry' = reqBody.triggerType ?? 'manual';

    if (cronSecret && headerCronSecret === cronSecret) {
      triggerType = reqBody.triggerType ?? 'scheduled_cron';
    } else if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
      triggerType = 'scheduled_cron';
    } else if (authHeader) {
      const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: u } = await userClient.auth.getUser();
      if (!u?.user) {
        return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: prof } = await serviceClient
        .from('profiles')
        .select('role, is_active')
        .eq('id', u.user.id)
        .single();
      if (!prof || prof.role !== 'admin' || !prof.is_active) {
        return new Response(JSON.stringify({ error: 'ADMIN_ROLE_REQUIRED' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    } else {
      return new Response(
        JSON.stringify({ error: 'UNAUTHORIZED', message: 'Provide Admin JWT or valid x-cron-secret.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { data: autoSettings } = await serviceClient
      .from('automation_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (reqBody.action === 'storage_status') {
      const usage = await getStorageUsageSummary(serviceClient);
      return new Response(
        JSON.stringify({
          usage,
          lastCleanupAt: autoSettings?.last_cleanup_at ?? null,
          lastCleanupSummary: autoSettings?.last_cleanup_summary ?? null,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (reqBody.action === 'run_storage_cleanup') {
      const cleanup = await runStorageAndContentCleanup(serviceClient, {
        retentionDays: reqBody.retentionDays,
        quotaLimitGb: reqBody.quotaLimitGb,
      });
      const usage = await getStorageUsageSummary(serviceClient);
      return new Response(
        JSON.stringify({ cleanup, usage }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const storageAutoEnabled = autoSettings?.storage_auto_cleanup_enabled !== false;

    const isPaused = Boolean(autoSettings?.paused) || autoSettings?.daily_discovery_enabled === false;
    if (isPaused && !reqBody.force) {
      let cleanupSummary = null;
      if (triggerType === 'scheduled_cron' && storageAutoEnabled) {
        try {
          cleanupSummary = await runStorageAndContentCleanup(serviceClient);
        } catch {
          // Non-fatal
        }
      }
      await serviceClient.from('automation_logs').insert({
        workflow_name: 'daily_research',
        level: 'info',
        message: 'Daily discovery skipped because automation is paused or disabled in Automation Settings.',
        metadata: { triggerType, cleanupSummary },
      });
      return new Response(
        JSON.stringify({ skipped: true, reason: 'Automation is paused or disabled.', cleanupSummary }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const runDateIst = getIstDateString();

    // Acquire IST daily run lock (fail gracefully if already running right now)
    const { data: runRow, error: runInsertErr } = await serviceClient
      .from('research_runs')
      .insert({
        run_date_ist: runDateIst,
        trigger_type: triggerType,
        status: 'running',
        summary: 'Starting daily discovery across permitted official sources...',
      })
      .select()
      .single();

    if (runInsertErr || !runRow) {
      return new Response(
        JSON.stringify({
          error: 'RUN_LOCK_ACTIVE',
          message: 'A Daily Discovery run is already in progress for today (IST). Try again in a moment.',
        }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const runId = runRow.id as string;
    const maxCandidates = Number(autoSettings?.max_daily_candidates ?? 15);
    const maxDrafts = reqBody.maxDrafts ?? Number(autoSettings?.max_daily_drafts ?? 5);
    const autoLangs = (autoSettings?.auto_translate_languages as string[] | undefined) ?? ['en', 'ta'];

    // Fetch permitted active RSS/Atom/JSON sources
    const { data: sources } = await serviceClient
      .from('research_sources')
      .select('*')
      .eq('is_permitted', true)
      .eq('is_active', true);

    const activeSources = (sources ?? []) as SourceRow[];

    // Preload existing opportunities and recent candidates for duplicate filtering
    const { data: existingOpps } = await serviceClient
      .from('opportunities')
      .select('title, source_url, application_url')
      .limit(400);
    const { data: existingCands } = await serviceClient
      .from('research_candidates')
      .select('canonical_hash, source_url')
      .limit(400);

    const knownUrls = new Set<string>();
    const knownHashes = new Set<string>();
    for (const o of existingOpps ?? []) {
      if (o.source_url) knownUrls.add(String(o.source_url).toLowerCase().trim());
      if (o.application_url) knownUrls.add(String(o.application_url).toLowerCase().trim());
      if (o.title) knownHashes.add(String(o.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
    }
    for (const c of existingCands ?? []) {
      if (c.source_url) knownUrls.add(String(c.source_url).toLowerCase().trim());
      if (c.canonical_hash) knownHashes.add(String(c.canonical_hash));
    }

    const discoveredPool: Array<{
      source: SourceRow;
      item: FeedItem;
      canonicalHash: string;
      isDuplicate: boolean;
      measuredScore: number;
      freshnessDays: number | null;
      officialDomain: boolean;
    }> = [];

    let sourcesChecked = 0;
    let duplicatesSkipped = 0;

    for (const src of activeSources) {
      sourcesChecked += 1;
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 14000);
        const feedRes = await fetch(src.feed_url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'AathiConnectStudio-RSS/1.0' },
        });
        clearTimeout(t);

        await serviceClient
          .from('research_sources')
          .update({
            last_fetched_at: new Date().toISOString(),
            last_status: `HTTP ${feedRes.status}`,
          })
          .eq('id', src.id);

        if (!feedRes.ok) continue;

        let items: FeedItem[] = [];
        if (src.source_kind === 'json_feed') {
          const j = (await feedRes.json()) as { items?: Array<Record<string, unknown>> };
          items = (j.items ?? []).map((x) => ({
            title: String(x.title ?? ''),
            link: String(x.url ?? x.link ?? ''),
            pubDate: String(x.date_published ?? x.pubDate ?? ''),
            summary: String(x.summary ?? x.content_text ?? ''),
          }));
        } else {
          const xml = await feedRes.text();
          items = parseFeedXml(xml);
        }

        for (const item of items.slice(0, 20)) {
          if (!isPublicOpportunityCandidate(item.title, item.summary, src.category)) continue;

          const canonicalHash = normalizeTextHash(item.title, item.link);
          const cleanTitleKey = item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          const urlLower = item.link.toLowerCase().trim();
          const isDuplicate =
            knownUrls.has(urlLower) ||
            knownHashes.has(canonicalHash) ||
            knownHashes.has(cleanTitleKey);

          if (isDuplicate) {
            duplicatesSkipped += 1;
            continue;
          }
          knownUrls.add(urlLower);
          knownHashes.add(canonicalHash);

          const pubMs = item.pubDate ? Date.parse(item.pubDate) : NaN;
          const freshnessDays = Number.isNaN(pubMs)
            ? null
            : Math.max(0, Math.round((Date.now() - pubMs) / (1000 * 60 * 60 * 24)));

          const officialDomain = /\.(gov\.in|nic\.in|ac\.in|edu\.in|org\.in)/i.test(item.link);
          const hasDeadlineHint = /last date|deadline|apply before|closes on|valid till/i.test(
            `${item.title} ${item.summary}`,
          );

          // Deterministic measured score (clearly labelled as measured signal, max 100)
          let measuredScore = 45;
          if (officialDomain) measuredScore += 20;
          if (freshnessDays !== null && freshnessDays <= 3) measuredScore += 20;
          else if (freshnessDays !== null && freshnessDays <= 10) measuredScore += 10;
          if (hasDeadlineHint) measuredScore += 10;

          discoveredPool.push({
            source: src,
            item,
            canonicalHash,
            isDuplicate: false,
            measuredScore: Math.min(95, measuredScore),
            freshnessDays,
            officialDomain,
          });
        }
      } catch (err) {
        await serviceClient
          .from('research_sources')
          .update({
            last_fetched_at: new Date().toISOString(),
            last_status: err instanceof Error ? err.message.slice(0, 120) : 'Fetch error',
          })
          .eq('id', src.id);
      }
    }

    const ranked = discoveredPool
      .sort((a, b) => b.measuredScore - a.measuredScore)
      .slice(0, maxCandidates);

    if (ranked.length === 0) {
      const reportMd = [
        `# Aathi Connect Daily Discovery Report (${runDateIst} IST)`,
        `- Sources checked: **${sourcesChecked}**`,
        `- Duplicates skipped: **${duplicatesSkipped}**`,
        `- Verified new candidates found: **0**`,
        '',
        'No reliable new public-opportunity announcements matched today beyond already recorded items. No fabricated topics were created.',
      ].join('\n');

      await serviceClient
        .from('research_runs')
        .update({
          status: 'no_new_topics',
          sources_checked: sourcesChecked,
          candidates_found: 0,
          verified_count: 0,
          drafts_created: 0,
          duplicates_skipped: duplicatesSkipped,
          summary: 'Checked permitted feeds; no reliable new unique opportunities found today.',
          report_markdown: reportMd,
          completed_at: new Date().toISOString(),
        })
        .eq('id', runId);

      await serviceClient.from('automation_settings').update({ last_scheduled_run_at: new Date().toISOString() }).eq('id', 'default');

      let cleanupSummary = null;
      if (storageAutoEnabled) {
        try {
          cleanupSummary = await runStorageAndContentCleanup(serviceClient);
        } catch {
          // Non-fatal
        }
      }

      return new Response(
        JSON.stringify({ runId, status: 'no_new_topics', sourcesChecked, duplicatesSkipped, cleanupSummary }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const aiSettings = await loadAiSettings(serviceClient);
    const aiKeys = await resolveProviderKeys(serviceClient);
    const hasAi = Boolean(
      (aiSettings.groq_enabled && aiKeys.groqKey) || (aiSettings.gemini_enabled && aiKeys.geminiKey),
    );

    let verifiedCount = 0;
    let draftsCreated = 0;
    let providerUsed = 'deterministic-rss';
    const reportLines: string[] = [
      `# Aathi Connect Daily Discovery Report (${runDateIst} IST)`,
      `- Sources checked: **${sourcesChecked}** | New candidates: **${ranked.length}** | Duplicates skipped: **${duplicatesSkipped}**`,
      '',
    ];

    for (let idx = 0; idx < ranked.length; idx += 1) {
      const entry = ranked[idx];
      const evidence = await verifySourceUrl(entry.item.link);
      const isVerified = evidence.reachable || entry.officialDomain;
      if (isVerified) verifiedCount += 1;

      const inferredCat = inferCategory(entry.item.title, entry.item.summary, entry.source.category);
      const defaultLocs = entry.source.state_name ? [entry.source.state_name] : ['India'];
      const defaultLangs = entry.source.default_languages?.length ? entry.source.default_languages : autoLangs;

      const measuredSignals = {
        url_reachable: evidence.reachable,
        http_status: evidence.httpStatus,
        official_domain: entry.officialDomain,
        freshness_days: entry.freshnessDays,
        source_feed: entry.source.name,
        measured_confidence_basis: 'HTTP status + official RSS feed metadata (no fabricated search volume)',
      };

      let aiEstimates: Record<string, unknown> = {
        public_usefulness_estimate: entry.measuredScore,
        ai_score_note: 'Rule-based initial score (AI enrichment optional)',
      };

      let candidateTitle = entry.item.title;
      let whyUseful = entry.item.summary || 'Published on an official Indian public-information feed.';
      let deadline = '';
      let targetAudience = 'Students, youth & general public in India';
      let applicableLocations = defaultLocs;
      let suggestedLangs = defaultLangs;
      let suggestedTags = ['#AathiConnect', '#IndiaOpportunities'];

      // Top candidates up to maxDrafts get Groq / Gemini verification & draft generation
      let draftOpportunityId: string | null = null;
      let draftStatus: 'discovered' | 'pending_approval' = 'discovered';

      if (idx < maxDrafts && hasAi && aiSettings.primary_provider !== 'template_only') {
        try {
          const researchPrompt = `Analyze this official announcement candidate for Indian citizens.
STRICT RULES:
1. Base ALL extracted facts strictly on the supplied RSS item and verified page excerpt below. NEVER invent deadlines, phone numbers, fees, or search volume statistics.
2. Provide an AI estimate score (0-100) for usefulness and clearly mark it as an estimate.
3. Return STRICT JSON with exact keys:
   cleanTitle, category ("government_scheme"|"internship_apprenticeship"|"job_recruitment"|"free_course_training"|"skill_development"|"scholarship_education"|"youth_programme_event"|"career_guidance"|"public_awareness"),
   organisationName, summary, eligibility, fees, importantDates, applicationDeadline ("YYYY-MM-DD" or ""), targetAudience,
   applicableLocations (array of strings e.g. ["India"] or ["Tamil Nadu"]), suggestedLanguages (array of ISO codes e.g. ["en","ta"]),
   whyUseful (1-2 clear sentences), aiUsefulnessEstimate (0-100), hashtags (array of 5-7 strings), seoKeywords (array of 5-8 strings),
   englishHeadline, englishInstagramCaption, englishFacebookDescription, englishYoutubeTitle, englishYoutubeDescription, englishWhatsappMessage, englishTelegramMessage.

Source Name: ${entry.source.name}
RSS Title: ${entry.item.title}
RSS Link: ${entry.item.link}
RSS PubDate: ${entry.item.pubDate}
RSS Summary: ${entry.item.summary}
Verified Page Title: ${evidence.pageTitle}
Verified Page Excerpt: ${evidence.excerpt}`;

          const aiRes = await runStructuredAiTask({
            serviceClient,
            purpose: 'research',
            prompt: researchPrompt,
            temperature: 0.2,
            settings: aiSettings,
            keys: aiKeys,
          });
          providerUsed = aiRes.provider;
          const p = aiRes.parsedJson ?? parseJsonSafe(aiRes.rawText);

          if (typeof p.cleanTitle === 'string' && p.cleanTitle.trim()) candidateTitle = p.cleanTitle.trim();
          if (typeof p.whyUseful === 'string' && p.whyUseful.trim()) whyUseful = p.whyUseful.trim();
          if (typeof p.applicationDeadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.applicationDeadline)) {
            deadline = p.applicationDeadline;
          }
          if (typeof p.targetAudience === 'string' && p.targetAudience.trim()) {
            targetAudience = p.targetAudience.trim();
          }
          if (Array.isArray(p.applicableLocations) && p.applicableLocations.length > 0) {
            applicableLocations = p.applicableLocations.map(String);
          }
          if (Array.isArray(p.suggestedLanguages) && p.suggestedLanguages.length > 0) {
            suggestedLangs = p.suggestedLanguages.map(String);
          }
          if (Array.isArray(p.hashtags) && p.hashtags.length > 0) {
            suggestedTags = p.hashtags.map(String);
          }
          aiEstimates = {
            public_usefulness_estimate: Number(p.aiUsefulnessEstimate ?? entry.measuredScore),
            generated_by: aiRes.provider,
            note: 'AI-estimated relevance only; verify official notification before publishing.',
          };

          // Save pending-approval opportunity + English draft (NEVER auto-publish)
          const { data: oppData } = await serviceClient
            .from('opportunities')
            .insert({
              title: candidateTitle,
              category: String(p.category || inferredCat),
              organisation_name: String(p.organisationName || entry.source.name),
              source_url: entry.item.link,
              application_url: entry.item.link,
              description: String(p.summary || whyUseful),
              eligibility: String(p.eligibility || '') || null,
              fees: String(p.fees || '') || null,
              important_dates: String(p.importantDates || entry.item.pubDate || '') || null,
              application_deadline: deadline || null,
              location_scope: applicableLocations.includes('India') ? 'all_india' : 'state',
              location_details: applicableLocations.join(', '),
              source_language: 'en',
              writing_style: 'government_info',
              missing_fields: deadline ? [] : ['Application deadline (verify on source link)'],
              verified_facts_confirmed: false,
              workflow_status: 'awaiting_approval',
              intake_mode: 'daily_discovery',
            })
            .select()
            .single();

          if (oppData?.id) {
            draftOpportunityId = oppData.id as string;
            draftStatus = 'pending_approval';
            draftsCreated += 1;

            const locLabel = applicableLocations.join(', ') || 'India';
            const seo = Array.isArray(p.seoKeywords) ? p.seoKeywords.map(String) : [];

            await serviceClient.from('content_versions').upsert(
              {
                opportunity_id: draftOpportunityId,
                language_code: 'en',
                location_label: locLabel,
                generation_mode: 'ai',
                writing_style: 'government_info',
                short_headline: String(p.englishHeadline || candidateTitle).slice(0, 140),
                detailed_post: String(p.summary || whyUseful),
                instagram_caption: String(p.englishInstagramCaption || p.summary || candidateTitle),
                facebook_description: String(p.englishFacebookDescription || p.summary || candidateTitle),
                youtube_title: String(p.englishYoutubeTitle || candidateTitle).slice(0, 98),
                youtube_description: String(p.englishYoutubeDescription || p.summary || candidateTitle),
                whatsapp_message: String(p.englishWhatsappMessage || `${candidateTitle}\n${entry.item.link}`),
                telegram_message: String(p.englishTelegramMessage || `${candidateTitle}\n${entry.item.link}`),
                dates_eligibility_summary: [p.importantDates, p.eligibility].filter(Boolean).join(' • '),
                call_to_action: `Read official notification: ${entry.item.link}`,
                hashtags: suggestedTags,
                seo_keywords: seo,
                short_poster_text: candidateTitle.slice(0, 110),
                website_blog_article: `# ${candidateTitle}\n\n${String(p.summary || whyUseful)}\n\nSource: ${entry.item.link}`,
                translation_confidence: 'needs_review',
                quality_warning: 'Auto-discovered draft — verify facts before approval.',
                status: 'awaiting_approval',
              },
              { onConflict: 'opportunity_id,language_code,location_label' },
            );

            // Auto-create editable template poster record when enabled
            if (autoSettings?.auto_generate_posters !== false) {
              await serviceClient.from('generated_posters').insert({
                opportunity_id: draftOpportunityId,
                language_code: 'en',
                format_key: 'instagram_portrait',
                width_px: 1080,
                height_px: 1350,
                poster_state: {
                  style: 'government',
                  headline: candidateTitle.slice(0, 110),
                  organisation: String(p.organisationName || entry.source.name),
                  locationLabel: locLabel,
                  deadline: deadline || '',
                  applyUrl: entry.item.link,
                  autoGeneratedBy: 'daily_discovery',
                },
              });
            }
          }
        } catch (aiErr) {
          await serviceClient.from('automation_logs').insert({
            workflow_name: 'daily_research',
            level: 'warning',
            message: `Candidate "${entry.item.title.slice(0, 80)}" AI draft generation fell back to candidate-only: ${aiErr instanceof Error ? aiErr.message : String(aiErr)}`,
          });
        }
      }

      const overallScore = Math.round(
        entry.measuredScore * 0.6 +
          Number(aiEstimates.public_usefulness_estimate ?? entry.measuredScore) * 0.4,
      );

      const { data: candRow } = await serviceClient
        .from('research_candidates')
        .insert({
          run_id: runId,
          source_id: entry.source.id,
          title: candidateTitle,
          category: inferredCat,
          source_url: entry.item.link,
          canonical_hash: entry.canonicalHash,
          publication_date: evidence.publishedDetected || entry.item.pubDate || null,
          deadline: deadline || null,
          target_audience: targetAudience,
          applicable_locations: applicableLocations,
          suggested_languages: suggestedLangs,
          suggested_hashtags: suggestedTags,
          why_useful: whyUseful,
          measured_signals: measuredSignals,
          ai_estimates: aiEstimates,
          overall_score: overallScore,
          verification_status: isVerified ? 'verified_source' : 'partial_source',
          draft_status: draftStatus,
          opportunity_id: draftOpportunityId,
        })
        .select()
        .single();

      if (candRow?.id) {
        await serviceClient.from('research_evidence').insert({
          candidate_id: candRow.id,
          fetched_url: entry.item.link,
          http_status: evidence.httpStatus,
          content_type: evidence.contentType,
          page_title: evidence.pageTitle,
          published_at_detected: evidence.publishedDetected || entry.item.pubDate || null,
          excerpt: evidence.excerpt,
          verified_ok: isVerified,
        });
      }

      if (draftOpportunityId && candRow?.id) {
        await serviceClient
          .from('opportunities')
          .update({ discovery_candidate_id: candRow.id })
          .eq('id', draftOpportunityId);
      }

      reportLines.push(
        `### ${idx + 1}. ${candidateTitle}`,
        `- Category: \`${inferredCat}\` | Status: **${draftStatus}** | Score: **${overallScore}/100**`,
        `- Source: ${entry.item.link} (HTTP ${evidence.httpStatus || 'N/A'})`,
        `- Locations: ${applicableLocations.join(', ')} | Languages: ${suggestedLangs.join(', ')}`,
        `- Why useful: ${whyUseful}`,
        '',
      );
    }

    const reportMarkdown = reportLines.join('\n');
    await serviceClient
      .from('research_runs')
      .update({
        status: 'completed',
        sources_checked: sourcesChecked,
        candidates_found: ranked.length,
        verified_count: verifiedCount,
        drafts_created: draftsCreated,
        duplicates_skipped: duplicatesSkipped,
        provider_used: providerUsed,
        summary: `Found ${ranked.length} candidate(s) (${verifiedCount} source-verified), created ${draftsCreated} pending-approval draft(s).`,
        report_markdown: reportMarkdown,
        completed_at: new Date().toISOString(),
      })
      .eq('id', runId);

    await serviceClient
      .from('automation_settings')
      .update({ last_scheduled_run_at: new Date().toISOString() })
      .eq('id', 'default');

    if (autoSettings?.notify_on_completion !== false) {
      await serviceClient.from('notification_logs').insert({
        category: 'daily_research',
        title: `Daily Discovery Completed (${runDateIst} IST)`,
        body: `Found ${ranked.length} candidate(s) across ${sourcesChecked} official feed(s); ${draftsCreated} draft(s) queued for your approval.`,
        action_tab: 'research_results',
      });
    }

    await serviceClient.from('automation_logs').insert({
      workflow_name: 'daily_research',
      level: 'info',
      message: `Daily discovery ${runId} finished: ${ranked.length} candidates, ${draftsCreated} drafts.`,
      metadata: { runId, sourcesChecked, candidatesFound: ranked.length, draftsCreated, providerUsed },
    });

    let cleanupSummary = null;
    if (storageAutoEnabled) {
      try {
        cleanupSummary = await runStorageAndContentCleanup(serviceClient);
      } catch {
        // Non-fatal
      }
    }

    return new Response(
      JSON.stringify({
        runId,
        status: 'completed',
        runDateIst,
        sourcesChecked,
        candidatesFound: ranked.length,
        verifiedCount,
        draftsCreated,
        duplicatesSkipped,
        providerUsed,
        cleanupSummary,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    await serviceClient.from('automation_logs').insert({
      workflow_name: 'daily_research',
      level: 'error',
      message: `Daily discovery error: ${msg}`,
    });
    return new Response(JSON.stringify({ error: 'DAILY_DISCOVERY_FAILED', message: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
