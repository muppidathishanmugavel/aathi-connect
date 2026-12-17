# Aathi Connect Studio

**Aathi Connect Studio** is a mobile-first, installable Progressive Web App (PWA) built to help turn verified public-interest opportunities across India (government schemes, internships, jobs, free courses, skill programmes, scholarships, youth camps, career guidance) into accurate **Tamil & English** social media posts and downloadable posters.

## Phase 1 Delivered Features

- **Installable PWA + Offline Support**: Web App Manifest, Workbox Service Worker, app icons, offline IndexedDB persistence for drafts, generated content, and posters, plus live online/offline status.
- **Secure Admin Access**:
  - **Production Cloud Mode**: Supabase Auth + strict admin-only Row Level Security (`profiles.role = 'admin'`).
  - **Local Offline Mode**: Salted Web Crypto SHA-256 admin passphrase lock with IndexedDB persistence when Supabase keys are not yet configured.
- **Manual Content Input + Document Extraction**:
  - All 21 opportunity fields, zero auto-scraping.
  - Client-side PDF text extraction (`pdfjs-dist` with local offline worker), TXT/MD/CSV parsing, image previews, automatic URL/email/phone hint detection, and missing-fact warnings.
- **Bilingual Content Generator (English & Tamil)**:
  - 100% free deterministic template engine across 6 writing styles (`professional`, `youth_friendly`, `educational`, `government_info`, `simple_language`, `urgent_factual`) + optional Supabase Edge Function AI adapter (`generate-content`).
  - Outputs all 13 formats (A–M): headline, detailed post, Instagram caption, Facebook description, YouTube title & description, WhatsApp message, Telegram message, dates & eligibility summary, CTA, relevant hashtags, SEO keywords, short poster text, and website/blog article.
- **Interactive Poster Studio**:
  - 6 formats (`1080×1350`, `1080×1080`, `1080×1920`, `1200×630`, `1280×720`, `1080×1350`), 8 design styles, live Tamil (`Noto Sans Tamil`) & English (`Noto Sans`) typography, custom colors, logo/photo upload, drag-to-move & resize layers, automatic Application URL QR code, and full-resolution PNG/JPG export.
- **Preview, Mandatory Human Approval & Library**:
  - Editable previews, audit-logged approval checklist (Approve / Request Edits / Reject), downloadable manual publishing text packages, deadline view, and searchable library.

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), and [docs/TESTING_CHECKLIST.md](docs/TESTING_CHECKLIST.md) for setup, deployment, API connection, and testing details.
