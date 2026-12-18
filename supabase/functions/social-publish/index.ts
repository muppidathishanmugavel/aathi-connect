// Supabase Edge Function: Official Social Media Publishing & OAuth Status Gateway
// Secrets live strictly in Supabase Edge Function secrets (never in frontend VITE_*).
// Required secrets for live publishing:
//   Meta (Instagram Professional + Facebook Page): META_PAGE_ACCESS_TOKEN, META_PAGE_ID, IG_USER_ID
//   YouTube Data API v3: YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN
//   Telegram Channel Bot API: TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID (@channel or -100...)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PublishPayload {
  action: 'oauth_status' | 'publish';
  platform?: 'instagram' | 'facebook' | 'youtube' | 'telegram';
  caption?: string;
  imageUrl?: string;
  videoStoragePath?: string;
  youtubeTitle?: string;
  youtubeDescription?: string;
  youtubeVisibility?: 'public' | 'unlisted' | 'private';
}

function sanitizeYouTubeText(input: string, maxChars: number, maxBytes = maxChars * 4): string {
  // YouTube Data API v3 rejects < / >, control characters, unpaired surrogates, and >5000 char/byte metadata.
  const noControl = Array.from(input.replace(/\r\n?/g, '\n'))
    .filter((ch) => {
      const cp = ch.codePointAt(0) ?? 0;
      return cp === 9 || cp === 10 || (cp >= 32 && cp !== 127);
    })
    .join('');

  const cleaned = noControl
    .replace(/->/g, '→')
    .replace(/<-/g, '←')
    .replace(/[<>]/g, '')
    .trim();

  const encoder = new TextEncoder();
  const codePoints = Array.from(cleaned).slice(0, maxChars);
  let out = codePoints.join('').trim();
  while (out.length > 0 && encoder.encode(out).length > maxBytes) {
    codePoints.pop();
    out = codePoints.join('').trim();
  }
  return out;
}

async function getYouTubeAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string,
): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to refresh YouTube OAuth token');
  }
  return String(data.access_token);
}

async function resolvePageAccessToken(pageId: string, token: string): Promise<string> {
  try {
    const res = await fetch(
      `https://graph.facebook.com/v22.0/${pageId}?fields=access_token&access_token=${encodeURIComponent(token)}`,
    );
    const data = await res.json();
    if (res.ok && typeof data?.access_token === 'string' && data.access_token.length > 10) {
      return data.access_token;
    }
  } catch {
    // Fall back to provided token if already a Page token
  }
  return token;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', userData.user.id)
      .single();

    if (!profile || profile.role !== 'admin' || !profile.is_active) {
      return new Response(JSON.stringify({ error: 'Admin role required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as PublishPayload;
    const metaPageToken = (Deno.env.get('META_PAGE_ACCESS_TOKEN') ?? '').trim();
    const metaPageId = (Deno.env.get('META_PAGE_ID') ?? '').trim();
    const igUserId = (Deno.env.get('IG_USER_ID') ?? '').trim();
    const ytClientId = (Deno.env.get('YOUTUBE_CLIENT_ID') ?? '').trim();
    const ytClientSecret = (Deno.env.get('YOUTUBE_CLIENT_SECRET') ?? '').trim();
    const ytRefreshToken = (Deno.env.get('YOUTUBE_REFRESH_TOKEN') ?? '').trim();
    const telegramBotToken = (Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '').trim();
    const telegramChannelId = (Deno.env.get('TELEGRAM_CHANNEL_ID') ?? '').trim();

    if (body.action === 'oauth_status') {
      const hasRealMetaToken =
        Boolean(metaPageToken) && !metaPageToken.startsWith('YOUR_') && metaPageToken.length > 25;
      const hasRealPageId = /^\d+$/.test(metaPageId);
      const hasRealIgId = /^\d+$/.test(igUserId);
      const hasRealTelegram =
        Boolean(telegramBotToken) &&
        !telegramBotToken.startsWith('YOUR_') &&
        Boolean(telegramChannelId);
      return new Response(
        JSON.stringify({
          instagram: {
            configured: Boolean(hasRealMetaToken && hasRealIgId),
            note:
              hasRealMetaToken && hasRealIgId
                ? 'Server-side Meta Graph credentials configured'
                : 'Set a real numeric IG_USER_ID and real META_PAGE_ACCESS_TOKEN in Supabase Secrets.',
          },
          facebook: {
            configured: Boolean(hasRealMetaToken && hasRealPageId),
            note:
              hasRealMetaToken && hasRealPageId
                ? 'Server-side Facebook Page credentials configured'
                : 'Set a real numeric META_PAGE_ID and real META_PAGE_ACCESS_TOKEN in Supabase Secrets.',
          },
          youtube: {
            configured: Boolean(ytClientId && ytClientSecret && ytRefreshToken),
            note:
              ytClientId && ytClientSecret && ytRefreshToken
                ? 'Server-side YouTube Data API v3 OAuth configured'
                : 'Missing YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN (requires Google OAuth verification).',
          },
          telegram: {
            configured: hasRealTelegram,
            note: hasRealTelegram
              ? `Server-side Telegram Bot API configured (${telegramChannelId})`
              : 'Set TELEGRAM_BOT_TOKEN (@BotFather) and TELEGRAM_CHANNEL_ID (@aathisidea or -100...) in Supabase Secrets.',
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.action === 'publish') {
      if (body.platform === 'facebook') {
        if (!metaPageToken || metaPageToken.startsWith('YOUR_') || !/^\d+$/.test(metaPageId)) {
          return new Response(
            JSON.stringify({
              error: 'OAUTH_NOT_CONFIGURED',
              message:
                'Facebook Page secrets still have placeholders or are missing. Set real numeric META_PAGE_ID and EAAP... META_PAGE_ACCESS_TOKEN in Supabase Secrets.',
            }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        const pageToken = await resolvePageAccessToken(metaPageId, metaPageToken);

        // If an imageUrl is supplied, publish as a Page Photo; otherwise publish to Page Feed
        const endpoint = body.imageUrl
          ? `https://graph.facebook.com/v22.0/${metaPageId}/photos`
          : `https://graph.facebook.com/v22.0/${metaPageId}/feed`;

        const payload = body.imageUrl
          ? { url: body.imageUrl, caption: body.caption ?? '', access_token: pageToken }
          : { message: body.caption ?? '', access_token: pageToken };

        const fbRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const fbJson = await fbRes.json();
        if (!fbRes.ok) {
          return new Response(
            JSON.stringify({
              error: 'META_GRAPH_ERROR',
              message: fbJson?.error?.message ?? 'Facebook Graph API rejected the request',
              detail: fbJson,
            }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ published: true, externalPostId: fbJson.post_id || fbJson.id }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'instagram') {
        if (!metaPageToken || metaPageToken.startsWith('YOUR_') || !/^\d+$/.test(igUserId)) {
          return new Response(
            JSON.stringify({
              error: 'OAUTH_NOT_CONFIGURED',
              message:
                'Instagram secrets still have placeholders or are missing. Set a real numeric IG_USER_ID (e.g. 178414...) and real EAAP... META_PAGE_ACCESS_TOKEN in Supabase Secrets.',
            }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
        if (!body.imageUrl) {
          return new Response(
            JSON.stringify({
              error: 'INSTAGRAM_IMAGE_REQUIRED',
              message:
                'Instagram Graph API requires an image poster (upload/attach a PNG/JPG poster image before publishing).',
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        const containerRes = await fetch(
          `https://graph.facebook.com/v22.0/${igUserId}/media`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              image_url: body.imageUrl,
              caption: body.caption ?? '',
              access_token: metaPageToken,
            }),
          },
        );
        const containerJson = await containerRes.json();
        if (!containerRes.ok || !containerJson.id) {
          return new Response(
            JSON.stringify({
              error: 'IG_CONTAINER_ERROR',
              message: containerJson?.error?.message ?? 'Failed to create Instagram media container',
              detail: containerJson,
            }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        const pubRes = await fetch(
          `https://graph.facebook.com/v22.0/${igUserId}/media_publish`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              creation_id: containerJson.id,
              access_token: metaPageToken,
            }),
          },
        );
        const pubJson = await pubRes.json();
        if (!pubRes.ok) {
          return new Response(
            JSON.stringify({
              error: 'IG_PUBLISH_ERROR',
              message: pubJson?.error?.message ?? 'Failed to publish Instagram container',
              detail: pubJson,
            }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ published: true, externalPostId: pubJson.id }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'youtube') {
        if (!ytClientId || !ytClientSecret || !ytRefreshToken) {
          return new Response(
            JSON.stringify({
              error: 'YOUTUBE_OAUTH_NOT_CONFIGURED',
              message:
                'YouTube OAuth secrets (YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN) are not set in Supabase Secrets.',
            }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
        if (!body.videoStoragePath) {
          return new Response(
            JSON.stringify({
              error: 'YOUTUBE_VIDEO_FILE_REQUIRED',
              message:
                'Attach a rendered MP4/WebM video file from Video Studio before publishing to YouTube.',
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        const { data: videoBlob, error: dlErr } = await supabase.storage
          .from('generated-posters')
          .download(body.videoStoragePath);

        if (dlErr || !videoBlob) {
          return new Response(
            JSON.stringify({
              error: 'VIDEO_STORAGE_READ_FAILED',
              message: dlErr?.message ?? 'Could not read staged video from Supabase Storage',
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        const accessToken = await getYouTubeAccessToken(ytClientId, ytClientSecret, ytRefreshToken);

        const safeTitle =
          sanitizeYouTubeText(body.youtubeTitle || 'Aathi Connect Opportunity', 100, 100) ||
          'Aathi Connect Opportunity';
        const safeDescription = sanitizeYouTubeText(body.youtubeDescription || '', 4800, 4800);

        // Initiate YouTube Data API v3 Resumable Upload
        const initRes = await fetch(
          'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json; charset=UTF-8',
              'X-Upload-Content-Length': String(videoBlob.size),
              'X-Upload-Content-Type': videoBlob.type || 'video/webm',
            },
            body: JSON.stringify({
              snippet: {
                title: safeTitle,
                description: safeDescription,
                categoryId: '27', // Education
              },
              status: {
                privacyStatus: body.youtubeVisibility || 'private',
                selfDeclaredMadeForKids: false,
              },
            }),
          },
        );

        const uploadLocation = initRes.headers.get('location');
        if (!initRes.ok || !uploadLocation) {
          const errTxt = await initRes.text();
          return new Response(
            JSON.stringify({
              error: 'YOUTUBE_INIT_FAILED',
              message: `YouTube upload init failed (${initRes.status}): ${errTxt.slice(0, 250)}`,
            }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        const uploadRes = await fetch(uploadLocation, {
          method: 'PUT',
          headers: {
            'Content-Type': videoBlob.type || 'video/webm',
          },
          body: videoBlob,
        });
        const ytJson = await uploadRes.json();
        if (!uploadRes.ok || !ytJson.id) {
          return new Response(
            JSON.stringify({
              error: 'YOUTUBE_UPLOAD_FAILED',
              message: ytJson?.error?.message ?? 'YouTube upload failed',
              detail: ytJson,
            }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        return new Response(
          JSON.stringify({ published: true, externalPostId: ytJson.id }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'telegram') {
        if (!telegramBotToken || telegramBotToken.startsWith('YOUR_') || !telegramChannelId) {
          return new Response(
            JSON.stringify({
              error: 'TELEGRAM_NOT_CONFIGURED',
              message:
                'Telegram Bot secrets are not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID (@aathisidea or -100...) in Supabase Secrets.',
            }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        const rawCaption = (body.caption || 'Aathi Connect Studio Announcement').trim();
        const mediaCaption =
          rawCaption.length > 1024 ? `${rawCaption.slice(0, 1021)}...` : rawCaption;
        const textBody =
          rawCaption.length > 4096 ? `${rawCaption.slice(0, 4093)}...` : rawCaption;

        let tgRes: Response;
        if (body.videoStoragePath) {
          const { data: videoBlob, error: dlErr } = await supabase.storage
            .from('generated-posters')
            .download(body.videoStoragePath);
          if (dlErr || !videoBlob) {
            return new Response(
              JSON.stringify({
                error: 'VIDEO_STORAGE_READ_FAILED',
                message: dlErr?.message ?? 'Could not read staged video from Supabase Storage',
              }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
            );
          }
          const formData = new FormData();
          formData.append('chat_id', telegramChannelId);
          formData.append('caption', mediaCaption);
          const filename = body.videoStoragePath.split('/').pop() || 'aathi-connect-video.webm';
          formData.append('video', videoBlob, filename);
          tgRes = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendVideo`, {
            method: 'POST',
            body: formData,
          });
        } else if (body.imageUrl) {
          tgRes = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendPhoto`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: telegramChannelId,
              photo: body.imageUrl,
              caption: mediaCaption,
            }),
          });
        } else {
          tgRes = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: telegramChannelId,
              text: textBody,
            }),
          });
        }

        const tgJson = await tgRes.json();
        if (!tgRes.ok || !tgJson?.ok || !tgJson?.result?.message_id) {
          return new Response(
            JSON.stringify({
              error: 'TELEGRAM_API_ERROR',
              message:
                tgJson?.description ??
                'Telegram Bot API failed. Confirm the bot is an Administrator in your Telegram channel.',
              detail: tgJson,
            }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        return new Response(
          JSON.stringify({
            published: true,
            externalPostId: `${telegramChannelId}/${tgJson.result.message_id}`,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: 'SOCIAL_PUBLISH_EXCEPTION',
        message: err instanceof Error ? err.message : 'Unknown error',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
