import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Info,
  XCircle,
} from 'lucide-react';
import type {
  AutomationLog,
  NotificationLog,
  PublishingJob,
} from '../types/studio';

interface ErrorLogsViewProps {
  automationLogs: AutomationLog[];
  publishingJobs: PublishingJob[];
  notifications: NotificationLog[];
  onMarkAllRead: () => Promise<void>;
  onNavigateTab: (tab: string, oppId?: string) => void;
}

export const ErrorLogsView: React.FC<ErrorLogsViewProps> = ({
  automationLogs,
  publishingJobs,
  notifications,
  onMarkAllRead,
  onNavigateTab,
}) => {
  const [filterLevel, setFilterLevel] = useState<'all' | 'error' | 'warning' | 'info'>('all');

  const failedPubJobs = publishingJobs.filter((j) => j.status === 'failed');
  const filteredLogs =
    filterLevel === 'all'
      ? automationLogs
      : automationLogs.filter((l) => l.level === filterLevel);

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="rounded-2xl bg-slate-900 p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
            Observability & Notification Centre
          </p>
          <h2 className="text-2xl font-bold mt-1">Error Logs, AI Alerts & Notifications</h2>
          <p className="text-sm text-slate-300 mt-1">
            Inspect daily research events, AI quota fallback notices, publishing API responses, and unread alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onMarkAllRead()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold hover:bg-white/25"
        >
          <CheckCheck className="w-4 h-4" /> Mark Notifications Read
        </button>
      </div>

      {/* In-App Notification Centre */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <Bell className="w-4 h-4 text-teal-700" /> In-App Notification Centre ({notifications.length})
        </h3>
        {notifications.length === 0 ? (
          <p className="text-xs text-slate-500">No notifications recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  n.isRead ? 'border-slate-200 bg-white' : 'border-teal-300 bg-teal-50/70'
                }`}
              >
                <div>
                  <p className="font-bold text-slate-900">{n.title}</p>
                  <p className="text-slate-600 mt-0.5">{n.body}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
                  {n.actionTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(n.actionTab!, n.relatedOpportunityId ?? undefined)}
                      className="rounded-lg bg-teal-700 text-white px-2.5 py-1 font-semibold"
                    >
                      Open
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Failed Publishing Jobs */}
      {failedPubJobs.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6 space-y-3">
          <h3 className="font-bold text-rose-900 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-600" /> Failed Publishing Jobs ({failedPubJobs.length})
          </h3>
          <div className="space-y-2 text-xs">
            {failedPubJobs.map((j) => (
              <div
                key={j.id}
                className="rounded-xl bg-white border border-rose-200 p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold uppercase text-rose-800">{j.platform}</span> • {j.locationLabel} •{' '}
                  {j.languageCode.toUpperCase()}
                  <p className="text-rose-700 mt-0.5">{j.errorMessage || 'API returned an error.'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('publishing', j.opportunityId)}
                  className="rounded-lg bg-rose-700 text-white px-3 py-1.5 font-semibold"
                >
                  Inspect & Retry Safely
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Automation & AI Execution Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900">Automation & AI Provider Execution Logs</h3>
          <div className="flex gap-1.5 text-xs">
            {(['all', 'error', 'warning', 'info'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilterLevel(lvl)}
                className={`rounded-lg px-3 py-1 font-semibold capitalize ${
                  filterLevel === lvl
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No logs matching filter.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
            {filteredLogs.map((l) => (
              <div
                key={l.id}
                className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2">
                  {l.level === 'error' ? (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  ) : l.level === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span className="font-bold uppercase text-[10px] tracking-wide text-slate-500">
                      {l.workflowName}
                    </span>
                    <p className="text-slate-800 font-medium">{l.message}</p>
                  </div>
                </div>
                <span className="text-slate-400 shrink-0">{new Date(l.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
