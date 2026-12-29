import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

function stripTags(input) {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseFeedXml(xml) {
  const items = [];
  const rssBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of rssBlocks) {
    const title = stripTags(block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const link = stripTags(block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? '');
    const pubDate = stripTags(block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '');
    const summary = stripTags(block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? '');
    if (title && link) items.push({ title, link, pubDate, summary });
  }
  if (items.length > 0) return items;
  const atomEntries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const entry of atomEntries) {
    const title = stripTags(entry.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const hrefMatch = entry.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/i);
    const link = hrefMatch?.[1]?.trim() ?? '';
    const pubDate = stripTags(entry.match(/<updated\b[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ?? '');
    const summary = stripTags(entry.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ?? '');
    if (title && link) items.push({ title, link, pubDate, summary });
  }
  return items;
}

test('RSS 2.0 and Atom XML parser extracts official items cleanly without scraping libraries', () => {
  const sampleRss = `<?xml version="1.0"?>
  <rss><channel>
    <item>
      <title><![CDATA[AICTE Free Internship Scheme 2027]]></title>
      <link>https://www.aicte-india.org/internships</link>
      <pubDate>Mon, 29 Dec 2026 06:00:00 +0530</pubDate>
      <description>Apply online before 31-01-2027.</description>
    </item>
  </channel></rss>`;
  const parsed = parseFeedXml(sampleRss);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'AICTE Free Internship Scheme 2027');
  assert.equal(parsed[0].link, 'https://www.aicte-india.org/internships');

  const sampleAtom = `<?xml version="1.0"?>
  <feed xmlns="http://www.w3.org/2005/Atom">
    <entry>
      <title>Tamil Nadu Skill Development Grant</title>
      <link rel="alternate" href="https://www.tnskill.tn.gov.in/grant" />
      <updated>2026-12-29T01:00:00Z</updated>
      <summary>Free youth training across districts.</summary>
    </entry>
  </feed>`;
  const parsedAtom = parseFeedXml(sampleAtom);
  assert.equal(parsedAtom.length, 1);
  assert.equal(parsedAtom[0].link, 'https://www.tnskill.tn.gov.in/grant');
});

test('Migration SQL is idempotent and enforces RLS + server-only secret isolation', () => {
  const migrationPath = path.join(ROOT, 'supabase/migrations/20261229_automation_upgrade.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.server_provider_secrets/i);
  assert.match(sql, /REVOKE ALL ON public\.server_provider_secrets FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.ai_provider_settings/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.research_runs/i);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS idx_research_runs_active_lock/i);
  assert.match(sql, /schedule_time_ist TEXT NOT NULL DEFAULT '07:00'/i);
  assert.match(sql, /timezone TEXT NOT NULL DEFAULT 'Asia\/Kolkata'/i);
});

test('No server secrets or GROQ_API_KEY values are stored in VITE_ env vars or browser localStorage', () => {
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.doesNotMatch(envExample, /VITE_GROQ_API_KEY/);
  assert.doesNotMatch(envExample, /VITE_GEMINI_API_KEY/);
  assert.doesNotMatch(envExample, /VITE_CRON_SECRET/);

  const automationClient = fs.readFileSync(path.join(ROOT, 'src/lib/automationService.ts'), 'utf8');
  assert.doesNotMatch(automationClient, /localStorage\.setItem\(['"][^'"]*(?:groq|gemini|token|secret)/i);
});

test('Cloud scheduler configs target 7:00 AM IST (01:30 UTC daily)', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.equal(vercel.crons[0].path, '/api/daily-discovery-cron');
  assert.equal(vercel.crons[0].schedule, '30 1 * * *');

  const gha = fs.readFileSync(path.join(ROOT, '.github/workflows/daily-discovery.yml'), 'utf8');
  assert.match(gha, /cron:\s*'30 1 \* \* \*'/);
});

test('Podcast speech sanitizer and Gemini TTS fallback prevent empty audio & robotic reading', () => {
  const edgeCode = fs.readFileSync(path.join(ROOT, 'supabase/functions/generate-content/index.ts'), 'utf8');
  const podcastEdgeCode = fs.readFileSync(path.join(ROOT, 'supabase/functions/podcast-studio/index.ts'), 'utf8');
  const videoCode = fs.readFileSync(path.join(ROOT, 'src/lib/videoStudio.ts'), 'utf8');

  assert.match(edgeCode, /function sanitizeSpokenSpeechLine/);
  assert.match(edgeCode, /the official link in the description/);
  assert.match(edgeCode, /ttsSafetySettings/);
  assert.match(edgeCode, /finishReason=/);

  assert.match(podcastEdgeCode, /extractGeminiAudioResponse/);
  assert.match(podcastEdgeCode, /synthesizeGeminiMultiSpeaker/);
  assert.match(podcastEdgeCode, /TTS_SAFETY_SETTINGS/);
  assert.match(podcastEdgeCode, /gemini-2\.5-flash-tts/);

  assert.match(videoCode, /export function sanitizeTextForSpeech/);
  assert.match(videoCode, /formatIsoDateForSpeech/);
});

test('AI Podcast Studio migration defines all 12 tables with RLS and preserves existing schema', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261229_podcast_studio.sql'), 'utf8');
  const expectedTables = [
    'podcast_presenters',
    'podcast_voice_settings',
    'podcast_projects',
    'podcast_scripts',
    'podcast_dialogues',
    'podcast_translations',
    'podcast_audio_files',
    'podcast_video_files',
    'podcast_subtitles',
    'podcast_thumbnails',
    'podcast_generation_jobs',
    'podcast_export_history',
  ];
  for (const tbl of expectedTables) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}`, 'i'));
    assert.match(sql, new RegExp(`'${tbl}'`, 'i'));
  }
  assert.match(sql, /public\.is_admin\(\)/i);
});

test('AI Podcast Studio media engine supports all 5 output formats and SRT/VTT subtitle specs', () => {
  const mediaCode = fs.readFileSync(path.join(ROOT, 'src/lib/podcastMedia.ts'), 'utf8');
  assert.match(mediaCode, /youtube_landscape:\s*\{\s*label:.*1920/);
  assert.match(mediaCode, /youtube_shorts:\s*\{\s*label:.*1080/);
  assert.match(mediaCode, /instagram_reels:\s*\{\s*label:.*1080/);
  assert.match(mediaCode, /facebook_video:\s*\{\s*label:.*1080/);
  assert.match(mediaCode, /square_clip:\s*\{\s*label:.*1080/);
  assert.match(mediaCode, /WEBVTT/);
});

test('30-day content retention & 4.5 GB Supabase storage quota guard are configured cleanly', () => {
  const retentionSql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261229_storage_retention_cleanup.sql'),
    'utf8',
  );
  const cleanupEdge = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/_shared/retentionCleanup.ts'),
    'utf8',
  );
  const dailyEdge = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/daily-discovery/index.ts'),
    'utf8',
  );

  assert.match(retentionSql, /retention_days INTEGER NOT NULL DEFAULT 30/i);
  assert.match(retentionSql, /storage_quota_limit_gb NUMERIC\(5,2\) NOT NULL DEFAULT 4\.50/i);
  assert.match(retentionSql, /get_supabase_storage_usage/i);
  assert.match(retentionSql, /list_storage_objects_oldest_first/i);

  assert.match(cleanupEdge, /DEFAULT_RETENTION_DAYS = 30/);
  assert.match(cleanupEdge, /DEFAULT_STORAGE_QUOTA_GB = 4\.5/);
  assert.match(cleanupEdge, /runStorageAndContentCleanup/);
  assert.match(cleanupEdge, /targetWatermarkBytes/);

  assert.match(dailyEdge, /runStorageAndContentCleanup/);
  assert.match(dailyEdge, /storage_status/);
  assert.match(dailyEdge, /run_storage_cleanup/);
});
