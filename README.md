# Aathi Connect Studio

**Aathi Connect Studio** is a mobile-first, installable Progressive Web App (PWA) built to help turn verified public-interest opportunities across India (government schemes, internships, jobs, free courses, skill programmes, scholarships, youth camps, career guidance) into accurate **Tamil & English** social media posts and downloadable posters.

## Phases 1–5 Complete Feature Set

- **Phase 1 — PWA, Auth & Bilingual Core**: Installable offline-first PWA, Supabase Auth + Admin RLS (or Local SHA-256 fallback), 21-field manual input + PDF text extraction, English/Tamil A–M generator, Editable Poster Studio (6 formats, 8 styles, QR codes, PNG/JPG), and mandatory approval gate.
- **Phase 2 — Multilingual India & Targeting**: All 22 scheduled Indian languages + English with RTL support (`ur`, `ks`, `sd`) and Noto script fonts, Translation Centre + Gemini Edge Function, India → State/UT → District → City/Local Area manager, Smart Hashtag Explorer, and official Aathi Connect branding.
- **Phase 3 — Publishing Centre & Matrix**: Instagram, Facebook Page & YouTube OAuth connection dashboard + `social-publish` Edge Function, Location × Language Publishing Matrix with duplicate prevention, IST scheduling, bulk approval gate (requires all selected versions reviewed), audit logs, and Manual Publishing Packages.
- **Phase 4 — Browser Video Studio & Content Calendar**: Zero-cost browser-side Poster Slideshow & Background Explainer rendering (`Canvas` + `MediaRecorder`), Talking Photo presenter card + Web Speech preview + AI disclosure checkbox, monthly Content Calendar & 10-status pipeline view.
- **Phase 5 — Monetisation & Platform Policy Compliance Centre**: 10-point per-post compliance checklist, official platform policy references with manual verification dates, real studio analytics, and CSV report export.
- **Preview, Mandatory Human Approval & Library**:
  - Editable previews, audit-logged approval checklist (Approve / Request Edits / Reject), downloadable manual publishing text packages, deadline view, and searchable library.

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), and [docs/TESTING_CHECKLIST.md](docs/TESTING_CHECKLIST.md) for setup, deployment, API connection, and testing details.
