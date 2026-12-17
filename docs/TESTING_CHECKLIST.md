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

## Phase 3, 4 & 5 Verification Checklist

- [ ] **Phase 3 — Publishing Centre & Matrix**: Add Instagram/Facebook/YouTube matrix rows, verify duplicate `dedupeKey` blocking, test bulk approval guard on unreviewed versions, download Manual Publishing Package, and verify audit logs.
- [ ] **Phase 4 — Video Studio & Calendar**: Render a Poster Slideshow or Background Explainer video in browser, test Web Speech preview, toggle AI disclosure checkbox, and inspect monthly deadlines/scheduled posts in Content Calendar.
- [ ] **Phase 5 — Monetisation & Policy Checker**: Run the 10-point compliance checklist, verify `Potential policy violation` vs `No obvious issue detected` computation, verify/edit an official policy card date, and export the CSV studio report.
