# Aathi Connect Studio — Architecture, Cost & API Reality Audit

## 1. System Architecture

```
+-------------------------------------------------------------------+
|            AATHI CONNECT STUDIO (Mobile-First PWA)                |
|  React 19 + Vite + TypeScript + Tailwind CSS + Workbox PWA        |
|                                                                   |
|  [Admin Auth Gate] -> Supabase Auth (Cloud) / PBKDF2-SHA256 Local |
|  [Manual Input]    -> Form + PDF/Text Extractor (pdfjs-dist)      |
|  [Content Engine]  -> Modular Provider:                           |
|                         1. Template/Rule Generator (100% Free)    |
|                         2. Optional Edge Function AI Adapter      |
|  [Poster Studio]   -> Editable HTML/SVG Canvas + QR + Export      |
|  [Offline Cache]   -> IndexedDB (Drafts, Versions, Posters)       |
+---------------------------------+---------------------------------+
                                  | HTTPS (Public Anon Key + JWT)
                                  v
+-------------------------------------------------------------------+
|                   BACKEND & STORAGE (Supabase)                    |
|  - PostgreSQL + Strict Admin-Only Row Level Security (RLS)        |
|  - Supabase Auth (Email/Password + Profile Role Approval)         |
|  - Supabase Storage (Private Buckets: assets & posters)           |
|  - Supabase Edge Functions (Server-side secrets for AI/OAuth)     |
+-------------------------------------------------------------------+
```

## 2. API Integrations Requiring External Account Approval

1. **Instagram Publishing (Meta Graph API)**
   - Requires an Instagram Professional Account (Business or Creator) linked to a Facebook Page.
   - Requires a Meta Developer App, App Review, and approved permissions (`instagram_basic`, `instagram_content_publish`, `pages_show_list`).
   - Direct image/reel publishing happens server-side via Edge Functions; personal Instagram accounts are NOT supported by Meta's API.

2. **Facebook Page Publishing (Meta Graph API)**
   - Requires a Facebook Page (personal profiles cannot be automated).
   - Requires Meta App Review for `pages_manage_posts` and `pages_read_engagement`.

3. **YouTube Video Upload (YouTube Data API v3)**
   - Requires a Google Cloud Project with OAuth 2.0 consent screen verification for public/production upload (`youtube.upload` scope).
   - Note: Unverified OAuth apps are restricted by Google (e.g., videos uploaded by unverified apps are locked to private until Google API audit/verification is completed).
   - **Important limitation**: YouTube does NOT provide a general public API for Community Tab image posts. Posters must be converted to MP4 slideshow videos (Phase 4) or published manually.

4. **AI / Translation APIs (Optional Modular Adapters)**
   - Free-tier providers (e.g., Google Gemini API free tier) have strict rate limits (RPM/RPD) and require an API key stored strictly in server-side environment variables.
   - Some Indian languages among the 22 scheduled languages (such as Santali, Bodo, Dogri, Kashmiri, Konkani, Manipuri) have uneven or limited machine translation accuracy across free APIs; manual review and editing are always mandatory.

## 3. Features That Cannot Realistically Be Delivered 100% Free at Scale

1. **High-Volume Automated Lip-Sync / Talking Photo Video Generation**
   - Realistic neural talking-head / lip-sync rendering requires heavy GPU inference. Third-party services (e.g., HeyGen, D-ID, Sync Labs) are paid or have tiny one-time trial credits.
   - *Free-first alternative*: Browser-side poster slideshows (Canvas + MediaRecorder / WebCodecs) and Web Speech API / downloadable audio packages, with optional external API hook only if the admin explicitly supplies a key and approves usage.

2. **Unlimited AI Content Generation & High-Volume Translation**
   - Free tiers have daily/minute request quotas. The app must never promise unlimited free AI; Phase 1 includes a **100% free, zero-API deterministic structured template generator** so core workflows never break when offline or out of quota.

3. **Live Social Media Trending Hashtag Feeds**
   - Instagram, Facebook, and YouTube do not offer open, unlimited unauthenticated trending-hashtag APIs for third-party tools.
   - *Honest approach*: Suggest relevant + regional hashtags using opportunity metadata and clearly label them as **Rule/AI-generated relevant hashtags (not verified live trends)**, while allowing manual trending keyword entry.

4. **Large-Scale Cloud Storage & Bandwidth**
   - Supabase Free and Vercel Hobby have clear monthly quotas (e.g., 500 MB DB, 1 GB storage on Supabase Free; 100 GB bandwidth on Vercel Hobby). Client-side poster generation and IndexedDB offline caching minimise server storage consumption.
