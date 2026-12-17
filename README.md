# Aathi Connect Studio

**Aathi Connect Studio** is a mobile-first, installable Progressive Web App (PWA) built to help turn verified public-interest opportunities across India (government schemes, internships, jobs, free courses, skill programmes, scholarships, youth camps, career guidance) into accurate **Tamil & English** social media posts and downloadable posters.

## Phase 1 & Phase 2 Delivered Features

- **Installable PWA + Offline Support**: Web App Manifest, Workbox Service Worker, app icons, offline IndexedDB persistence for drafts, generated content, and posters, plus live online/offline status.
- **Secure Admin Access**:
  - **Production Cloud Mode**: Supabase Auth + strict admin-only Row Level Security (`profiles.role = 'admin'`).
  - **Local Offline Mode**: Salted Web Crypto SHA-256 admin passphrase lock with IndexedDB persistence when Supabase keys are not yet configured.
- **Manual Content Input + Document Extraction**:
  - All 21 opportunity fields, zero auto-scraping, automatic Markdown cleanup on pasted titles.
  - Client-side PDF text extraction (`pdfjs-dist` with local offline worker), TXT/MD/CSV parsing, image previews, automatic URL/email/phone hint detection, and missing-fact warnings.
- **All 22 Scheduled Indian Languages + English (Translation Centre)**:
  - Searchable 23-language selector, automatic script detection, RTL rendering for Urdu/Kashmiri/Sindhi, Noto language fonts, side-by-side manual review/editing, and Gemini Edge Function translation (`generate-content`).
- **Location & District Manager**:
  - India → State/UT (36) → District → City/Town → Local Area multi-select targeting, smart location-language recommendations, and optional paid-campaign planning notes.
- **Smart Hashtag Explorer**:
  - Relevant, Regional, and manual trending keyword groups for Instagram, Facebook, and YouTube with honest metadata relevance scores.
- **Editable Poster Studio + Official Branding**:
  - 6 formats (`1080×1350`, `1080×1080`, `1080×1920`, `1200×630`, `1280×720`, `1080×1350`), 8 design styles, 1-click official Aathi Connect circular logo, all 23 languages with RTL support, custom colors, drag-to-move & resize layers, QR code generation, and full-resolution PNG/JPG export.
- **Preview, Mandatory Human Approval & Library**:
  - Editable previews, audit-logged approval checklist (Approve / Request Edits / Reject), downloadable manual publishing text packages, deadline view, and searchable library.

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), and [docs/TESTING_CHECKLIST.md](docs/TESTING_CHECKLIST.md) for setup, deployment, API connection, and testing details.
