// Supabase Edge Function: Official Social Media Publishing & OAuth Status Gateway
// Secrets live strictly in Supabase Edge Function secrets (never in frontend VITE_*).
// Required secrets for live publishing:
//   Meta (Instagram Professional + Facebook Page): META_PAGE_ACCESS_TOKEN, META_PAGE_ID, IG_USER_ID
//   YouTube Data API v3: YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PublishPayload {
  action: 'oauth_status' | 'publish';
  platform?: 'instagram' | 'facebook' | 'youtube';
  caption?: string;
  imageUrl?: string;
  youtubeTitle?: string;
  youtubeDescription?: string;
  youtubeVisibility?: 'public' | 'unlisted' | 'private';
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

    if (body.action === 'oauth_status') {
      return new Response(
        JSON.stringify({
          instagram: {
            configured: Boolean(metaPageToken && igUserId),
            note:
              metaPageToken && igUserId
                ? 'Server-side Meta Graph credentials configured'
                : 'Missing META_PAGE_ACCESS_TOKEN / IG_USER_ID in Supabase Secrets (requires Meta App Review).',
          },
          facebook: {
            configured: Boolean(metaPageToken && metaPageId),
            note:
              metaPageToken && metaPageId
                ? 'Server-side Facebook Page credentials configured'
                : 'Missing META_PAGE_ACCESS_TOKEN / META_PAGE_ID in Supabase Secrets (requires Meta App Review).',
          },
          youtube: {
            configured: Boolean(ytClientId && ytClientSecret && ytRefreshToken),
            note:
              ytClientId && ytClientSecret && ytRefreshToken
                ? 'Server-side YouTube Data API v3 OAuth configured'
                : 'Missing YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN (requires Google OAuth verification).',
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.action === 'publish') {
      if (body.platform === 'facebook') {
        if (!metaPageToken || !metaPageId) {
          return new Response(
            JSON.stringify({
              error: 'OAUTH_NOT_CONFIGURED',
              message:
                'Facebook Page Graph API secrets are not configured. Use the Manual Publishing Package to post on your Page.',
            }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
        const fbRes = await fetch(`https://graph.facebook.com/v22.0/${metaPageId}/feed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: body.caption ?? '',
            access_token: metaPageToken,
          }),
        });
        const fbJson = await fbRes.json();
        if (!fbRes.ok) {
          return new Response(
            JSON.stringify({ error: 'META_GRAPH_ERROR', detail: fbJson }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ published: true, externalPostId: fbJson.id }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'instagram') {
        if (!metaPageToken || !igUserId || !body.imageUrl) {
          return new Response(
            JSON.stringify({
              error: 'OAUTH_OR_MEDIA_NOT_CONFIGURED',
              message:
                'Instagram Graph API requires META_PAGE_ACCESS_TOKEN, IG_USER_ID, and a public HTTPS image URL. Use the Manual Publishing Package otherwise.',
            }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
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
            JSON.stringify({ error: 'IG_CONTAINER_ERROR', detail: containerJson }),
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
            JSON.stringify({ error: 'IG_PUBLISH_ERROR', detail: pubJson }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ published: true, externalPostId: pubJson.id }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (body.platform === 'youtube') {
        return new Response(
          JSON.stringify({
            error: 'YOUTUBE_VIDEO_UPLOAD_REQUIRES_BINARY_FILE',
            message:
              'YouTube Data API v3 requires a rendered MP4/WebM video file (YouTube has no general Community image-post API). Export a Poster Slideshow video in Video Studio and upload via YouTube Studio or configured OAuth pipeline.',
          }),
          { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
