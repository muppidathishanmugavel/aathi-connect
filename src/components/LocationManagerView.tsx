import React, { useMemo, useState } from 'react';
import { Check, Info, MapPin, Megaphone, Search } from 'lucide-react';
import { INDIAN_STATES, getSmartLocationRecommendations } from '../data/indianStates';
import type { LanguageCode, Opportunity, UILanguage } from '../types/studio';

interface LocationManagerViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  selectedOpportunityId?: string;
  onSelectOpportunity: (id: string) => void;
  onSaveOpportunity: (opp: Opportunity) => Promise<void>;
  onGoToTranslationCentre: (oppId: string) => void;
}

export const LocationManagerView: React.FC<LocationManagerViewProps> = ({
  uiLang,
  opportunities,
  selectedOpportunityId,
  onSelectOpportunity,
  onSaveOpportunity,
  onGoToTranslationCentre,
}) => {
  const activeOpp = useMemo(
    () =>
      opportunities.find((o) => o.id === selectedOpportunityId) ?? opportunities[0] ?? null,
    [opportunities, selectedOpportunityId],
  );

  const [stateSearch, setStateSearch] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  if (!activeOpp) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        Create an opportunity first to configure multi-state & district targeting.
      </div>
    );
  }

  const selectedStates = activeOpp.selectedStateCodes?.length
    ? activeOpp.selectedStateCodes
    : [activeOpp.selectedStateCode || 'ALL'];
  const selectedDistricts = activeOpp.selectedDistricts ?? [];

  const availableDistricts = INDIAN_STATES.filter((s) => selectedStates.includes(s.code)).flatMap(
    (s) => s.sampleDistricts.map((d) => ({ stateCode: s.code, stateName: s.nameEn, district: d })),
  );

  const filteredStates = INDIAN_STATES.filter((s) => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return true;
    return s.nameEn.toLowerCase().includes(q) || s.nameTa.toLowerCase().includes(q);
  });

  const advice = getSmartLocationRecommendations(selectedStates, selectedDistricts);

  async function updateOpp(patch: Partial<Opportunity>) {
    if (!activeOpp) return;
    const next: Opportunity = {
      ...activeOpp,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await onSaveOpportunity(next);
  }

  async function toggleState(code: string) {
    if (code === 'ALL') {
      await updateOpp({
        locationScope: 'all_india',
        selectedStateCode: 'ALL',
        selectedStateCodes: ['ALL'],
        selectedDistricts: [],
      });
      return;
    }
    const base = selectedStates.filter((c) => c !== 'ALL');
    const exists = base.includes(code);
    const nextCodes = exists ? base.filter((c) => c !== code) : [...base, code];
    const finalCodes = nextCodes.length > 0 ? nextCodes : ['ALL'];
    await updateOpp({
      locationScope: finalCodes.includes('ALL') ? 'all_india' : 'state',
      selectedStateCode: finalCodes[0],
      selectedStateCodes: finalCodes,
    });
  }

  async function toggleDistrict(district: string) {
    const exists = selectedDistricts.includes(district);
    const next = exists
      ? selectedDistricts.filter((d) => d !== district)
      : [...selectedDistricts, district];
    await updateOpp({
      locationScope: next.length > 0 ? 'district' : activeOpp.locationScope,
      selectedDistricts: next,
      locationDetails: next.join(', '),
    });
  }

  async function addCustomDistrict() {
    const val = customDistrict.trim();
    if (!val) return;
    if (!selectedDistricts.includes(val)) {
      const next = [...selectedDistricts, val];
      await updateOpp({
        locationScope: 'district',
        selectedDistricts: next,
        locationDetails: next.join(', '),
      });
    }
    setCustomDistrict('');
  }

  async function applyRecommendedLanguages() {
    await updateOpp({ targetLanguages: advice.recommendedLanguages as LanguageCode[] });
    setSavedNotice(
      `Applied recommended languages (${advice.recommendedLanguages.map((l) => l.toUpperCase()).join(', ')}) to this opportunity.`,
    );
    setTimeout(() => setSavedNotice(null), 3000);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          India Location & Audience Targeting (India → State/UT → District → City → Local Area)
        </label>
        <select
          value={activeOpp.id}
          onChange={(e) => onSelectOpportunity(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold bg-white"
        >
          {opportunities.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
      </div>

      {/* Honest Platform Reach Notice */}
      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 text-xs text-sky-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Smart Location-Language Recommendation</p>
          <p className="mt-0.5">{uiLang === 'ta' ? advice.noteTa : advice.noteEn}</p>
          <div className="flex flex-wrap gap-2 mt-2.5">
            <button
              type="button"
              onClick={applyRecommendedLanguages}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Apply Recommended Languages ({advice.recommendedLanguages.map((l) => l.toUpperCase()).join(', ')})
            </button>
            <button
              type="button"
              onClick={() => onGoToTranslationCentre(activeOpp.id)}
              className="px-3 py-1.5 rounded-lg bg-white border border-sky-300 hover:bg-sky-100 font-semibold text-sky-900 cursor-pointer"
            >
              Open Translation Centre →
            </button>
          </div>
        </div>
      </div>

      {savedNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold rounded-xl px-4 py-2.5">
          {savedNotice}
        </div>
      )}

      {/* Multi-State Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-teal-700" />
            1. Select All India, Single State, or Multiple States / UTs
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={stateSearch}
              onChange={(e) => setStateSearch(e.target.value)}
              placeholder="Search Tamil Nadu, Kerala…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
          {filteredStates.map((st) => {
            const active = selectedStates.includes(st.code);
            return (
              <button
                key={st.code}
                type="button"
                onClick={() => toggleState(st.code)}
                className={`text-left p-2.5 rounded-xl border text-xs transition cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700 font-semibold'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <p className="truncate">{uiLang === 'ta' ? st.nameTa : st.nameEn}</p>
                <p className={`text-[10px] truncate ${active ? 'text-teal-100' : 'text-slate-500'}`}>
                  {st.recommendedLangs.map((l) => l.toUpperCase()).join(', ')}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-District & City / Local Area */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">
          2. Districts, Cities / Towns & Local Areas
        </h3>

        {availableDistricts.length > 0 && (
          <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-1">
            {availableDistricts.map(({ stateCode, district }) => {
              const active = selectedDistricts.includes(district);
              return (
                <button
                  key={`${stateCode}-${district}`}
                  type="button"
                  onClick={() => toggleDistrict(district)}
                  className={`text-xs px-2.5 py-1 rounded-full border cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700 font-semibold'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {district}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          <div className="flex gap-2">
            <input
              type="text"
              value={customDistrict}
              onChange={(e) => setCustomDistrict(e.target.value)}
              placeholder="Add custom district / city / town…"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={addCustomDistrict}
              className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </div>
          <input
            type="text"
            value={activeOpp.localArea ?? ''}
            onChange={(e) => updateOpp({ localArea: e.target.value })}
            placeholder="Specific local area / block / campus (optional)…"
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Optional Paid Geographic Campaign Planning (No Auto Spend) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <Megaphone className="w-4 h-4 text-amber-600" />
          3. Optional Paid Geographic Campaign Planning (Planning Notes Only)
        </h3>
        <p className="text-xs text-slate-500">
          Never spends advertising money or creates paid campaigns automatically. Use this solely to record manual ad-boost plans.
        </p>
        <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(activeOpp.paidCampaignPlanned)}
            onChange={(e) => updateOpp({ paidCampaignPlanned: e.target.checked })}
          />
          <span>Mark for optional manual paid geographic boost review (requires explicit approval)</span>
        </label>
        {activeOpp.paidCampaignPlanned && (
          <textarea
            rows={2}
            value={activeOpp.paidCampaignNotes ?? ''}
            onChange={(e) => updateOpp({ paidCampaignNotes: e.target.value })}
            placeholder="Record intended target radius, age group, or budget cap for manual Meta Ads Manager setup…"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        )}
      </div>
    </div>
  );
};
