// Supabase Edge Function: Modular AI Content & Tamil/English Translation Adapter
// Secrets live strictly in Supabase Edge Function env vars (never in frontend VITE_*).
// Deploy with: supabase functions deploy generate-content
// Set secret: supabase secrets set GEMINI_API_KEY=your_key_here

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface GenerateRequest {
  opportunity: Record<string, unknown>;
  targetLanguage: 'en' | 'ta';
  writingStyle: string;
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

    // Verify admin role in profiles table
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

    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiKey) {
      return new Response(
        JSON.stringify({
          error: 'AI_PROVIDER_NOT_CONFIGURED',
          message: 'Server-side GEMINI_API_KEY is not configured. Use built-in template mode.',
        }),
        {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const body = (await req.json()) as GenerateRequest;
    const { opportunity, targetLanguage, writingStyle } = body;

    const systemPrompt = `You are a factual Indian public-interest information editor for Aathi Connect Studio.
STRICT RULES:
1. Never invent missing dates, fees, eligibility, phone numbers, or URLs. If something is missing, omit it or mark it "[Verify with official source]".
2. Preserve official organisation names, scheme names, URLs, phone numbers, and dates accurately.
3. Avoid clickbait, fake urgency, or exaggerated claims.
4. Target language: ${targetLanguage === 'ta' ? 'Tamil (தமிழ் - clear, natural Unicode Tamil)' : 'English (clear Indian public-service English)'}.
5. Writing style: ${writingStyle}.
Return strict JSON with keys:
short_headline, detailed_post, instagram_caption, facebook_description, youtube_title, youtube_description, whatsapp_message, telegram_message, dates_eligibility_summary, call_to_action, hashtags (array of strings), seo_keywords (array of strings), short_poster_text, website_blog_article, quality_warning (string or null).`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${systemPrompt}\n\nOpportunity JSON:\n${JSON.stringify(opportunity, null, 2)}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.3,
          },
        }),
      },
    );

    if (!response.ok) {
      const errText = await response.text();
      return new Response(
        JSON.stringify({ error: 'UPSTREAM_AI_ERROR', status: response.status, detail: errText }),
        {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const result = await response.json();
    const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(rawText);

    return new Response(JSON.stringify({ provider: 'gemini-free-tier', data: parsed }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
});
