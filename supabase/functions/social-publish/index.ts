// Supabase Edge Function: Official Multi-Account Social Media Publishing & OAuth Status Gateway
// Secrets live strictly server-side (Supabase Edge Function secrets or encrypted server_provider_secrets).
// Preserves all default env credentials:
//   Meta (Instagram Professional + Facebook Page): META_PAGE_ACCESS_TOKEN, META_PAGE_ID, IG_USER_ID
//   YouTube Data API v3: YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN
//   Telegram Channel Bot API: TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID
// And supports additional connected accounts via social_accounts + encrypted per-account overrides!

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { decryptSecret, encryptSecret, maskSecret } from '../_shared/crypto.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PublishPayload {
  action: 'oauth_status' | 'publish' | 'save_account_secret';
  platform?: 'instagram' | 'facebook' | 'youtube' | 'telegram';
  socialAccountId?: string;
  caption?: string;
  imageUrl?: string;
  videoStoragePath?: string;
  youtubeTitle?: string;
  youtubeDescription?: string;
  youtubeVisibility?: 'public' | 'unlisted' | 'private';
  secretAlias?: string;
  accountSecretValue?: string;
  externalAccountId?: string;
}

function sanitizeYouTubeText(input: string, maxChars: number, maxBytes = maxChars * 4): string {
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

async function readEncryptedSecret(serviceClient: SupabaseClient, keyName: string): Promise<string> {
  if (!keyName) return '';
  const { data } = await serviceClient
    .from('server_provider_secrets')
    .select('encrypted_value')
    .eq('secret_key', keyName)
    .maybeSingle();
  if (!data?.encrypted_value) return '';
  try {
    return (await decryptSecret(data.encrypted_value)).trim();
  } catch {
    return '';
  }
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
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const serviceClient = createClient(supabaseUrl, serviceRoleKey || supabaseAnonKey);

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
    const metaPageTokenDefault = (Deno.env.get('META_PAGE_ACCESS_TOKEN') ?? '').trim();
    const metaPageIdDefault = (Deno.env.get('META_PAGE_ID') ?? '').trim();
    const igUserIdDefault = (Deno.env.get('IG_USER_ID') ?? '').trim();
    const ytClientId = (Deno.env.get('YOUTUBE_CLIENT_ID') ?? '').trim();
    const ytClientSecret = (Deno.env.get('YOUTUBE_CLIENT_SECRET') ?? '').trim();
    const ytRefreshTokenDefault = (Deno.env.get('YOUTUBE_REFRESH_TOKEN') ?? '').trim();
    const telegramBotTokenDefault = (Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '').trim();
    const telegramChannelIdDefault = (Deno.env.get('TELEGRAM_CHANNEL_ID') ?? '').trim();

    if (body.action === 'save_account_secret') {
      if (!serviceRoleKey) {
        return new Response(
          JSON.stringify({ error: 'SERVICE_ROLE_MISSING', message: 'SUPABASE_SERVICE_ROLE_KEY is required.' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      const alias = (body.secretAlias || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const tokenVal = (body.accountSecretValue || '').trim();
      if (!alias || !body.platform) {
        return new Response(
          JSON.stringify({ error: 'INVALID_PARAMS', message: 'platform and secretAlias are required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      const keyName = `SOCIAL_${body.platform.toUpperCase()}_${alias}`;
      if (!tokenVal) {
        await serviceClient.from('server_provider_secrets').delete().eq('secret_key', keyName);
        return new Response(JSON.stringify({ saved: true, cleared: true, keyName }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const encryptedValue = await encryptSecret(tokenVal);
      await serviceClient.from('server_provider_secrets').upsert(
        {
          secret_key: keyName,
          encrypted_value: encryptedValue,
          key_hint: maskSecret(tokenVal),
          provider: body.platform,
          updated_by: userData.user.id,
        },
        { onConflict: 'secret_key' },
      );
      return new Response(JSON.stringify({ saved: true, keyName, hint: maskSecret(tokenVal) }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.action === 'oauth_status') {
      const hasRealMetaToken =
        Boolean(metaPageTokenDefault) &&
        !metaPageTokenDefault.startsWith('YOUR_') &&
        metaPageTokenDefault.length > 25;
      const hasRealPageId = /^\d+$/.test(metaPageIdDefault);
      const hasRealIgId = /^\d+$/.test(igUserIdDefault);
      const hasRealTelegram =
        Boolean(telegramBotTokenDefault) &&
        !telegramBotTokenDefault.startsWith('YOUR_') &&
        Boolean(telegramChannelIdDefault);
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
            configured: Boolean(ytClientId && ytClientSecret && ytRefreshTokenDefault),
            note:
              ytClientId && ytClientSecret && ytRefreshTokenDefault
                ? 'Server-side YouTube Data API v3 OAuth configured'
                : 'Missing YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN (requires Google OAuth verification).',
          },
          telegram: {
            configured: hasRealTelegram,
            note: hasRealTelegram
              ? `Server-side Telegram Bot API configured (${telegramChannelIdDefault})`
              : 'Set TELEGRAM_BOT_TOKEN (@BotFather) and TELEGRAM_CHANNEL_ID (@aathisidea or -100...) in Supabase Secrets.',
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.action === 'publish') {
      // Resolve custom channel/page overrides ONLY for non-default multi-accounts;
      // default accounts always use the verified Supabase Secrets credentials.
      let targetExternalId = (body.externalAccountId || '').trim();
      let targetAlias = (body.secretAlias || 'default').trim();
      if (body.socialAccountId) {
        const { data: accRow } = await serviceClient
          .from('social_accounts')
          .select('external_account_id, secret_alias')
          .eq('id', body.socialAccountId)
          .maybeSingle();
        if (accRow) {
          if (accRow.secret_alias) targetAlias = String(accRow.secret_alias);
          if (targetAlias !== 'default' && !targetExternalId && accRow.external_account_id) {
            if (body.platform === 'telegram' || /^\d+$/.test(String(accRow.external_account_id))) {
              targetExternalId = String(accRow.external_account_id);
            }
          }
        }
      }

      if (body.platform === 'facebook') {
        const customToken =
          targetAlias !== 'default'
            ? await readEncryptedSecret(serviceClient, `SOCIAL_FACEBOOK_${targetAlias}`)
            : '';
        const metaPageToken = customToken || metaPageTokenDefault;
        const metaPageId = /^\d+$/.test(targetExternalId) ? targetExternalId : metaPageIdDefault;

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
        const postId = fbJson.post_id || fbJson.id;
        return new Response(
          JSON.stringify({
            published: true,
            externalPostId: postId,
            externalPostUrl: postId ? `https://www.facebook.com/${postId}` : undefined,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'instagram') {
        const customToken =
          targetAlias !== 'default'
            ? await readEncryptedSecret(serviceClient, `SOCIAL_INSTAGRAM_${targetAlias}`)
            : '';
        const metaPageToken = customToken || metaPageTokenDefault;
        const igUserId = /^\d+$/.test(targetExternalId) ? targetExternalId : igUserIdDefault;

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
          JSON.stringify({
            published: true,
            externalPostId: pubJson.id,
            externalPostUrl: 'https://www.instagram.com/aathi_connect/',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'youtube') {
        const customRefresh =
          targetAlias !== 'default'
            ? await readEncryptedSecret(serviceClient, `SOCIAL_YOUTUBE_${targetAlias}`)
            : '';
        const ytRefreshToken = customRefresh || ytRefreshTokenDefault;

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
                categoryId: '27',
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
          JSON.stringify({
            published: true,
            externalPostId: ytJson.id,
            externalPostUrl: `https://www.youtube.com/watch?v=${ytJson.id}`,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'telegram') {
        const customTgToken =
          targetAlias !== 'default'
            ? await readEncryptedSecret(serviceClient, `SOCIAL_TELEGRAM_${targetAlias}`)
            : '';
        const telegramBotToken = customTgToken || telegramBotTokenDefault;
        const telegramChannelId = targetExternalId || telegramChannelIdDefault;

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

        const cleanHandle = telegramChannelId.replace(/^@/, '');
        return new Response(
          JSON.stringify({
            published: true,
            externalPostId: `${telegramChannelId}/${tgJson.result.message_id}`,
            externalPostUrl: telegramChannelId.startsWith('@')
              ? `https://t.me/${cleanHandle}/${tgJson.result.message_id}`
              : undefined,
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
