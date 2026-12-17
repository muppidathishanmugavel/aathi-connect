import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, List } from 'lucide-react';
import { STATUS_LABELS } from '../data/uiStrings';
import type {
  Opportunity,
  PublishingJob,
  UILanguage,
  WorkflowStatus,
} from '../types/studio';

interface ContentCalendarViewProps {
  uiLang: UILanguage;
  opportunities: Opportunity[];
  publishingJobs: PublishingJob[];
  onOpenReview: (oppId: string) => void;
  onOpenPublishing: (oppId: string) => void;
}

const WORKFLOW_ORDER: WorkflowStatus[] = [
  'draft',
  'ai_generated',
  'translation_pending',
  'poster_ready',
  'awaiting_approval',
  'approved',
  'scheduled',
  'published',
  'failed',
  'rejected',
];

export const ContentCalendarView: React.FC<ContentCalendarViewProps> = ({
  uiLang,
  opportunities,
  publishingJobs,
  onOpenReview,
  onOpenPublishing,
}) => {
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const daysInMonth = useMemo(
    () => new Date(cursor.year, cursor.month + 1, 0).getDate(),
    [cursor],
  );
  const firstWeekday = useMemo(
    () => new Date(cursor.year, cursor.month, 1).getDay(),
    [cursor],
  );

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  function shiftMonth(delta: number) {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  function eventsForDay(day: number) {
    const mm = String(cursor.month + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const iso = `${cursor.year}-${mm}-${dd}`;

    const deadlines = opportunities.filter((o) => o.applicationDeadline === iso);
    const scheduled = publishingJobs.filter(
      (j) => j.scheduledFor && j.scheduledFor.startsWith(iso),
    );
    return { deadlines, scheduled };
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Content Calendar & Approval Workflow Pipeline
          </h2>
          <p className="text-xs text-slate-500">
            Track application deadlines, scheduled posts, and all 10 approval states. Nothing publishes automatically without approval.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-300 overflow-hidden text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`px-3.5 py-2 inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'calendar' ? 'bg-teal-700 text-white' : 'bg-white text-slate-700'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" /> Calendar View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3.5 py-2 inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'list' ? 'bg-teal-700 text-white' : 'bg-white text-slate-700'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Pipeline List
          </button>
        </div>
      </div>

      {/* Status Pipeline Summary */}
      <div className="flex flex-wrap gap-2">
        {WORKFLOW_ORDER.map((st) => {
          const count = opportunities.filter((o) => o.workflowStatus === st).length;
          const meta = STATUS_LABELS[st];
          return (
            <span
              key={st}
              className={`text-[11px] font-semibold px-3 py-1 rounded-full border ${meta.badgeClass}`}
            >
              {meta[uiLang]}: <strong>{count}</strong>
            </span>
          );
        })}
      </div>

      {viewMode === 'calendar' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="font-bold text-sm text-slate-900">{monthLabel}</h3>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[84px] rounded-xl bg-slate-50/50" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const { deadlines, scheduled } = eventsForDay(day);
              return (
                <div
                  key={day}
                  className="min-h-[84px] rounded-xl border border-slate-200 p-1.5 bg-white flex flex-col gap-1 overflow-hidden"
                >
                  <span className="text-[11px] font-bold text-slate-700">{day}</span>
                  {deadlines.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onOpenReview(o.id)}
                      className="text-left text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 truncate cursor-pointer"
                      title={`Deadline: ${o.title}`}
                    >
                      ⏰ {o.title}
                    </button>
                  ))}
                  {scheduled.map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => onOpenPublishing(j.opportunityId)}
                      className="text-left text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-100 text-teal-950 truncate cursor-pointer"
                      title={`Scheduled ${j.platform}`}
                    >
                      📤 {j.platform} ({j.languageCode})
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          {opportunities.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">No opportunities created yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {opportunities.map((opp) => {
                const st = STATUS_LABELS[opp.workflowStatus];
                return (
                  <div
                    key={opp.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{opp.title}</p>
                      <p className="text-xs text-slate-500">
                        {opp.organisationName} • Deadline: {opp.applicationDeadline || 'Not set'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.badgeClass}`}
                      >
                        {st[uiLang]}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenReview(opp.id)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                      >
                        Review
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPublishing(opp.id)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 cursor-pointer"
                      >
                        Publish Matrix
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
