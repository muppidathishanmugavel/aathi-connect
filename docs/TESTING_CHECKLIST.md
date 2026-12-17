# Phase 1 Testing Checklist & Future Roadmap

## Phase 1 Verification Checklist

- [ ] **Type Check & Production Build**: Run `npm run build` (`tsc -b && vite build`) with zero TypeScript or Vite errors.
- [ ] **Admin Security**:
  - [ ] In Local Mode, confirm studio is locked behind passphrase setup/unlock.
  - [ ] In Supabase Mode, confirm unauthenticated users cannot read/write tables and non-admin (`role = 'pending'`) users are blocked by RLS.
- [ ] **Manual Opportunity Input & PDF Extraction**:
  - [ ] Click **Load Sample Opportunity** and verify missing-fields checker reacts dynamically when fields are cleared.
  - [ ] Upload a `.pdf` or `.txt` file and verify client-side text extraction + **Import Text & Hints** populates URLs/emails/phones.
- [ ] **Content Generator (English & Tamil)**:
  - [ ] Click **GENERATE CONTENT** with both `English` and `தமிழ்` selected.
  - [ ] Verify all 13 sections (A–M) generate accurately without inventing missing dates or fees.
  - [ ] Verify quality/translation review warnings appear when source language differs from target language or fields are missing.
- [ ] **Poster Studio**:
  - [ ] Switch between all 6 formats (`1080×1350`, `1080×1080`, `1080×1920`, `1200×630`, `1280×720`).
  - [ ] Switch across design styles and verify crisp Tamil (`Noto Sans Tamil`) and English text rendering.
  - [ ] Drag a block on the canvas, resize via inspector sliders, upload a test logo, verify QR code renders for Application URL.
  - [ ] Export **PNG** and **JPG** and verify downloaded image dimensions and legible Tamil script.
- [ ] **Approval Workflow & Library**:
  - [ ] Attempt to approve without checking the 3 verification boxes (must be blocked).
  - [ ] Confirm all 3 checkboxes, approve, and verify audit log entry and `Approved` status in Library.
- [ ] **Mobile & Offline PWA**:
  - [ ] Open Chrome DevTools → Application → Manifest & Service Workers: verify manifest icons and active Service Worker.
  - [ ] Toggle Offline mode in DevTools Network tab: verify saved drafts, content versions, and posters remain accessible and poster PNG export still works.

## Phase 2 Verification Checklist

- [ ] **All 22 Scheduled Indian Languages + English**: Searchable picker, side-by-side Translation Centre, Urdu/Kashmiri/Sindhi RTL direction, and manual verification button.
- [ ] **Gemini Edge Function**: Deploy `generate-content`, set `GEMINI_API_KEY` via `supabase secrets set`, and test both AI content generation and translation into Hindi/Malayalam/Tamil.
- [ ] **Location & District Manager**: Test multi-state selection (e.g., Tamil Nadu + Kerala), district chips, smart language recommendation button, and paid-campaign planning toggle.
- [ ] **Hashtag Explorer**: Test Instagram/Facebook/YouTube tag limits, add manual trending keywords, and apply hashtags to a content version.
- [ ] **Regional Posters & Logo**: Click **Add Aathi Logo** in Poster Studio, switch to Hindi/Urdu/Tamil, and download PNG/JPG.

## Future Development Roadmap (Phases 3–5)

- **Phase 3**: Secure server-side OAuth + Meta Graph API (Instagram/Facebook) + YouTube Data API v3 publishing matrix and scheduler.
- **Phase 4**: Browser-side Poster Slideshow MP4/WebM generator, Background Explainer, and optional Talking Photo adapters with AI media disclosures.
- **Phase 5**: Monetisation & Platform Policy Compliance Centre with verified official policy links and per-post compliance checklists.
