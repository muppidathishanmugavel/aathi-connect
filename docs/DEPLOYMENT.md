# Deployment, PWA Installation & API Connection Guide

## 1. Supabase Setup (PostgreSQL + Auth + Storage + RLS)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase dashboard and run the complete schema in [`supabase/schema.sql`](../supabase/schema.sql).
3. In **Authentication → Providers → Email**, ensure Email login is enabled.
4. Register your first admin user through the app's **Register Admin Candidate** form (or create a user in Supabase Auth → Users).
5. Promote your user to `admin` in the SQL Editor (required by Row Level Security):
   ```sql
   UPDATE public.profiles
   SET role = 'admin', is_active = true
   WHERE email = 'your-admin@example.com';
   ```
6. Copy your Project URL and Anon Key into `.env.local` (for local dev) or Vercel Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

## 2. Optional Free-Tier Edge AI Setup (Never Put Keys in Frontend)

The app works 100% free without an AI API key using built-in factual templates. If you wish to enable optional Gemini free-tier generation:

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase secrets set GEMINI_API_KEY=<your-gemini-api-key>
supabase functions deploy generate-content
```

## 3. Vercel Deployment (Hobby / Free Plan)

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Import the project in [vercel.com](https://vercel.com):
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_ALLOW_LOCAL_FALLBACK=false` (recommended in production so Supabase Auth is enforced)
4. Deploy! Vercel automatically serves HTTPS, which is required for PWA Service Workers and installation.

## 4. PWA Installation Instructions

- **Android (Chrome / Edge)**: Open the deployed HTTPS URL, tap **Install App** in the top bar or browser menu → **Install app**.
- **iOS (Safari)**: Open the URL in Safari → tap the **Share** button → **Add to Home Screen**.
- **Windows / macOS Desktop (Chrome / Edge)**: Click the **Install** icon in the address bar or the **Install App** button in the top bar.

## 5. Phase 3 Social Media API Connection Notes (Future Phase)

- **Instagram & Facebook (Meta Graph API)**: Requires an Instagram Professional account linked to a Facebook Page, plus a Meta Developer App passing App Review for `instagram_content_publish` and `pages_manage_posts`. Store `META_APP_SECRET` and user tokens strictly in server-side Edge Functions / Vault.
- **YouTube (YouTube Data API v3)**: Requires a Google Cloud project with `youtube.upload` scope and OAuth verification. Unverified apps have uploaded videos restricted to private by Google. Posters must be converted to MP4 slideshows (Phase 4) because YouTube has no general Community image-post API.
