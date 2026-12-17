import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { CATEGORY_LABELS } from '../data/uiStrings';
import type {
  ContentVersion,
  Opportunity,
  PlatformPolicyRef,
  PolicyCheckRecord,
  PolicyCheckStatus,
  PosterProject,
  PublishingJob,
  UILanguage,
} from '../types/studio';

interface PolicyComplianceViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  posters: PosterProject[];
  publishingJobs: PublishingJob[];
  platformPolicies: PlatformPolicyRef[];
  policyChecks: PolicyCheckRecord[];
  reviewerEmail: string;
  selectedOpportunityId?: string;
  onSelectOpportunity: (id: string) => void;
  onSavePolicyCheck: (record: PolicyCheckRecord) => Promise<void>;
  onSavePlatformPolicy: (policy: PlatformPolicyRef) => Promise<void>;
}

function computePolicyStatus(draft: Omit<PolicyCheckRecord, 'id' | 'policyStatus' | 'createdAt' | 'updatedAt'>): PolicyCheckStatus {
  if (
    !draft.hasCopyrightPermission ||
    !draft.isImageLegallyUsable ||
    !draft.isMusicLicensed ||
    !draft.isNotMisleading ||
    !draft.noUndisclosedSponsorship ||
    !draft.affiliateLinksDisclosed ||
    !draft.followsPlatformPolicies
  ) {
    return 'potential_violation';
  }
  if (
    !draft.isOriginalContent ||
    !draft.isSourceIdentified ||
    (draft.aiDisclosureRequired && !draft.aiDisclosureAdded)
  ) {
    return 'needs_manual_review';
  }
  return 'no_obvious_issue';
}

export const PolicyComplianceView: React.FC<PolicyComplianceViewProps> = ({
  uiLang,
  opportunities,
  contentVersions,
  posters,
  publishingJobs,
  platformPolicies,
  policyChecks,
  reviewerEmail,
  selectedOpportunityId,
  onSelectOpportunity,
  onSavePolicyCheck,
  onSavePlatformPolicy,
}) => {
  const activeOpp = useMemo(
    () =>
      opportunities.find((o) => o.id === selectedOpportunityId) ?? opportunities[0] ?? null,
    [opportunities, selectedOpportunityId],
  );

  const existingCheck = useMemo(
    () => (activeOpp ? policyChecks.find((c) => c.opportunityId === activeOpp.id) ?? null : null),
    [activeOpp, policyChecks],
  );

  const [formState, setFormState] = useState<{
    isOriginalContent: boolean;
    isSourceIdentified: boolean;
    hasCopyrightPermission: boolean;
    isImageLegallyUsable: boolean;
    isMusicLicensed: boolean;
    isNotMisleading: boolean;
    noUndisclosedSponsorship: boolean;
    affiliateLinksDisclosed: boolean;
    followsPlatformPolicies: boolean;
    aiDisclosureRequired: boolean;
    aiDisclosureAdded: boolean;
    reviewerNotes: string;
  }>(() => ({
    isOriginalContent: existingCheck?.isOriginalContent ?? true,
    isSourceIdentified: existingCheck?.isSourceIdentified ?? Boolean(activeOpp?.sourceUrl),
    hasCopyrightPermission: existingCheck?.hasCopyrightPermission ?? true,
    isImageLegallyUsable: existingCheck?.isImageLegallyUsable ?? true,
    isMusicLicensed: existingCheck?.isMusicLicensed ?? true,
    isNotMisleading: existingCheck?.isNotMisleading ?? true,
    noUndisclosedSponsorship: existingCheck?.noUndisclosedSponsorship ?? true,
    affiliateLinksDisclosed: existingCheck?.affiliateLinksDisclosed ?? true,
    followsPlatformPolicies: existingCheck?.followsPlatformPolicies ?? true,
    aiDisclosureRequired: existingCheck?.aiDisclosureRequired ?? false,
    aiDisclosureAdded: existingCheck?.aiDisclosureAdded ?? false,
    reviewerNotes: existingCheck?.reviewerNotes ?? '',
  }));

  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [editSummary, setEditSummary] = useState('');
  const [editUrl, setEditUrl] = useState('');

  const computedStatus = useMemo(
    () =>
      computePolicyStatus({
        opportunityId: activeOpp?.id ?? '',
        checkedByLabel: reviewerEmail,
        ...formState,
      }),
    [activeOpp?.id, reviewerEmail, formState],
  );

  async function saveChecklist() {
    if (!activeOpp) return;
    const now = new Date().toISOString();
    const record: PolicyCheckRecord = {
      id: existingCheck?.id ?? crypto.randomUUID(),
      opportunityId: activeOpp.id,
      ...formState,
      policyStatus: computedStatus,
      checkedByLabel: reviewerEmail,
      createdAt: existingCheck?.createdAt ?? now,
      updatedAt: now,
    };
    await onSavePolicyCheck(record);
    setSavedNotice(`Compliance check saved (${computedStatus.replace(/_/g, ' ').toUpperCase()}).`);
    setTimeout(() => setSavedNotice(null), 3000);
  }

  async function markPolicyVerifiedToday(pol: PlatformPolicyRef) {
    const today = new Date().toISOString().slice(0, 10);
    await onSavePlatformPolicy({
      ...pol,
      lastVerifiedDate: today,
      verificationStatus: 'verified_manual',
      updatedAt: new Date().toISOString(),
    });
  }

  async function savePolicyEdit(pol: PlatformPolicyRef) {
    const today = new Date().toISOString().slice(0, 10);
    await onSavePlatformPolicy({
      ...pol,
      summary: editSummary.trim() || pol.summary,
      officialUrl: editUrl.trim() || pol.officialUrl,
      lastVerifiedDate: today,
      verificationStatus: 'verified_manual',
      updatedAt: new Date().toISOString(),
    });
    setEditingPolicyId(null);
  }

  function exportCsvReport() {
    const header = ['Opportunity', 'Category', 'Status', 'Deadline', 'Versions', 'Posters', 'Policy Status'];
    const rows = opportunities.map((o) => {
      const vers = contentVersions.filter((v) => v.opportunityId === o.id).length;
      const pos = posters.filter((p) => p.opportunityId === o.id).length;
      const chk = policyChecks.find((c) => c.opportunityId === o.id);
      return [
        `"${o.title.replace(/"/g, '""')}"`,
        `"${CATEGORY_LABELS[o.category][uiLang]}"`,
        o.workflowStatus,
        o.applicationDeadline || 'N/A',
        String(vers),
        String(pos),
        chk?.policyStatus ?? 'unchecked',
      ].join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aathi-connect-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Real analytics breakdown (no fake data)
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const o of opportunities) {
      const label = CATEGORY_LABELS[o.category][uiLang];
      counts[label] = (counts[label] ?? 0) + 1;
    }
    return Object.entries(counts);
  }, [opportunities, uiLang]);

  const complianceSummary = {
    clear: policyChecks.filter((c) => c.policyStatus === 'no_obvious_issue').length,
    review: policyChecks.filter((c) => c.policyStatus === 'needs_manual_review').length,
    violation: policyChecks.filter((c) => c.policyStatus === 'potential_violation').length,
  };

  return (
    <div className="space-y-6">
      {/* Mandatory Policy Disclaimer */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-2.5">
        <Scale className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Monetisation & Platform Policy Compliance Notice</p>
          <p className="mt-0.5">
            This compliance centre helps prepare platform-compliant content and verify disclosures.{' '}
            <strong>Passing this checklist does NOT guarantee monetisation approval</strong> by YouTube, Instagram, or Facebook. Thresholds and rules change — always confirm directly with the official policy links below.
          </p>
        </div>
      </div>

      {/* Per-Post 10-Point Compliance Checker */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Per-Post Compliance Checklist
            </h2>
            <p className="text-xs text-slate-500">
              Evaluate originality, source identification, licensing, disclosures, and AI labels before publishing.
            </p>
          </div>
          {opportunities.length > 0 && (
            <select
              value={activeOpp?.id ?? ''}
              onChange={(e) => onSelectOpportunity(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white max-w-sm"
            >
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {!activeOpp ? (
          <p className="text-xs text-slate-500">Create an opportunity first to run compliance checks.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  ['isOriginalContent', '1. Content adds original value / commentary (not reused spam)'],
                  ['isSourceIdentified', '2. Official source / organisation is clearly identified'],
                  ['hasCopyrightPermission', '3. Copyright / public-notice permissions are clear (never publish copyrighted assets without permission)'],
                  ['isImageLegallyUsable', '4. Uploaded photos/logos/graphics are legally usable'],
                  ['isMusicLicensed', '5. Music/audio (if any) is properly licensed or silent'],
                  ['isNotMisleading', '6. Information is factual, verified, and non-misleading'],
                  ['noUndisclosedSponsorship', '7. No undisclosed sponsorship or paid promotion'],
                  ['affiliateLinksDisclosed', '8. Affiliate links (if any) are explicitly disclosed'],
                  ['followsPlatformPolicies', '9. Post complies with YouTube / Instagram / Facebook Community Guidelines'],
                  ['aiDisclosureRequired', '10a. Realistic AI-generated voice/visuals used (requires platform AI disclosure)'],
                  ['aiDisclosureAdded', '10b. Required AI-generated content disclosure has been added'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={formState[key]}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="mt-0.5"
                  />
                  <span className="text-slate-800">{label}</span>
                </label>
              ))}
            </div>

            <textarea
              rows={2}
              value={formState.reviewerNotes}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, reviewerNotes: e.target.value }))
              }
              placeholder="Compliance notes (e.g., licensing confirmation, sponsorship disclosure text)…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs font-bold">
                {computedStatus === 'no_obvious_issue' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-900">
                    <ShieldCheck className="w-4 h-4" /> Status: No obvious issue detected
                  </span>
                )}
                {computedStatus === 'needs_manual_review' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 text-amber-900">
                    <AlertTriangle className="w-4 h-4" /> Status: Needs manual review
                  </span>
                )}
                {computedStatus === 'potential_violation' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-100 text-rose-900">
                    <ShieldAlert className="w-4 h-4" /> Status: Potential policy violation
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={saveChecklist}
                className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
              >
                Save Compliance Evaluation
              </button>
            </div>

            {savedNotice && (
              <p className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl p-2.5">
                {savedNotice}
              </p>
            )}
          </>
        )}
      </div>

      {/* Real Studio Analytics & Exportable Report */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-teal-700" />
              Real Studio Analytics & Compliance Report (Zero Fabricated Metrics)
            </h3>
            <p className="text-xs text-slate-500">
              Computed strictly from actual stored opportunities, content versions, posters, policy checks, and publishing jobs.
            </p>
          </div>
          <button
            type="button"
            onClick={exportCsvReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV Report
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Opportunities</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{opportunities.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Language Versions</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{contentVersions.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Publishing Matrix Jobs</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{publishingJobs.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Policy Clear / Review / Risk</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">
              {complianceSummary.clear} / {complianceSummary.review} / {complianceSummary.violation}
            </p>
          </div>
        </div>

        {categoryCounts.length > 0 && (
          <div className="space-y-1.5 pt-2">
            <p className="text-xs font-bold text-slate-700">Opportunities by Category</p>
            <div className="flex flex-wrap gap-2">
              {categoryCounts.map(([cat, cnt]) => (
                <span
                  key={cat}
                  className="text-xs px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-900 font-semibold"
                >
                  {cat}: {cnt}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Official Policy Reference Cards (Editable & Dated) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Official Platform Policy References (Requires Periodic Verification)
          </h3>
          <p className="text-xs text-slate-500">
            Live policy scraping is never assumed; review each official link and update your verification date manually.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {platformPolicies.map((pol) => {
            const isEditing = editingPolicyId === pol.id;
            return (
              <div
                key={pol.id}
                className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                      {pol.platform}
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">{pol.policyTitle}</h4>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      pol.verificationStatus === 'verified_manual'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {pol.verificationStatus === 'verified_manual'
                      ? `Verified ${pol.lastVerifiedDate ?? ''}`
                      : 'Requires verification'}
                  </span>
                </div>

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    />
                    <input
                      type="url"
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => savePolicyEdit(pol)}
                        className="px-3 py-1 rounded-lg bg-teal-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Save & Mark Verified
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPolicyId(null)}
                        className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-slate-700">{pol.summary}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <a
                        href={pol.officialUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                      >
                        Official Source <ExternalLink className="w-3 h-3" />
                      </a>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPolicyId(pol.id);
                            setEditSummary(pol.summary);
                            setEditUrl(pol.officialUrl);
                          }}
                          className="text-[11px] font-semibold text-slate-700 hover:underline cursor-pointer"
                        >
                          Edit Note
                        </button>
                        <button
                          type="button"
                          onClick={() => markPolicyVerifiedToday(pol)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Verify Today
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
