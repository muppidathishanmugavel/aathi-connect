import React, { useMemo, useState } from 'react';
import { Calendar, Edit3, Eye, Image as ImageIcon, Search, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS, STATUS_LABELS } from '../data/uiStrings';
import type {
  ContentVersion,
  Opportunity,
  PosterProject,
  UILanguage,
  WorkflowStatus,
} from '../types/studio';

interface ContentLibraryViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  contentVersions: ContentVersion[];
  posters: PosterProject[];
  onEditOpportunity: (opp: Opportunity) => void;
  onReviewOpportunity: (id: string) => void;
  onOpenPoster: (id: string) => void;
  onDeleteOpportunity: (id: string) => Promise<void>;
}

export const ContentLibraryView: React.FC<ContentLibraryViewProps> = ({
  uiLang,
  opportunities,
  contentVersions,
  posters,
  onEditOpportunity,
  onReviewOpportunity,
  onOpenPoster,
  onDeleteOpportunity,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkflowStatus>('all');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return opportunities.filter((opp) => {
      if (statusFilter !== 'all' && opp.workflowStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        opp.title.toLowerCase().includes(q) ||
        opp.organisationName.toLowerCase().includes(q) ||
        opp.locationDetails.toLowerCase().includes(q)
      );
    });
  }, [opportunities, query, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, organisation, or district…"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkflowStatus)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
          >
            <option value="all">All Statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, s]) => (
              <option key={k} value={k}>
                {s[uiLang]}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-300 overflow-hidden text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-2 cursor-pointer ${
                viewMode === 'list' ? 'bg-teal-700 text-white' : 'bg-white text-slate-700'
              }`}
            >
              List View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-2 inline-flex items-center gap-1 cursor-pointer ${
                viewMode === 'calendar' ? 'bg-teal-700 text-white' : 'bg-white text-slate-700'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" /> Deadlines
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No matching opportunities found.
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-sm text-slate-900">Upcoming Application Deadlines</h3>
          <div className="space-y-2">
            {[...filtered]
              .sort((a, b) =>
                (a.applicationDeadline || '9999-12-31').localeCompare(
                  b.applicationDeadline || '9999-12-31',
                ),
              )
              .map((opp) => (
                <div
                  key={opp.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div>
                    <span className="text-xs font-bold text-teal-800">
                      {opp.applicationDeadline || 'No date set'}
                    </span>
                    <p className="text-sm font-semibold text-slate-900">{opp.title}</p>
                    <p className="text-xs text-slate-500">{opp.organisationName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onReviewOpportunity(opp.id)}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer self-start sm:self-center"
                  >
                    Open Review
                  </button>
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((opp) => {
            const st = STATUS_LABELS[opp.workflowStatus];
            const vers = contentVersions.filter((v) => v.opportunityId === opp.id);
            const oppPosters = posters.filter((p) => p.opportunityId === opp.id);
            return (
              <div
                key={opp.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold text-teal-700">
                      {CATEGORY_LABELS[opp.category][uiLang]}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${st.badgeClass}`}
                    >
                      {st[uiLang]}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">{opp.title}</h3>
                  <p className="text-xs text-slate-600">{opp.organisationName}</p>
                  <p className="text-[11px] text-slate-500">
                    Versions: {vers.map((v) => v.languageCode.toUpperCase()).join(', ') || 'None'} •
                    Posters: {oppPosters.length} • Deadline: {opp.applicationDeadline || 'N/A'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onEditOpportunity(opp)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onReviewOpportunity(opp.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview & Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPoster(opp.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> Poster
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteOpportunity(opp.id)}
                    className="ml-auto p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    title="Delete opportunity"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
