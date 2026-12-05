import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  FolderOpen,
  Link2,
  Package,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { extractApiError } from '@/api/client';
import { getDashboardStatsApi } from '@/api/dashboard';
import { verifyLedgerApi } from '@/api/ledger';
import { CardSkeleton, TableSkeleton } from '@/components/Skeleton';
import { PriorityBadge, StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/hooks/useToast';
import { formatUtcTimestamp } from '@/lib/format';

const STATUS_COLORS: Record<string, string> = {
  open: '#14B8A6',
  in_review: '#F59E0B',
  closed: '#64748B',
};

const PRIORITY_COLORS: Record<string, string> = {
  low: '#64748B',
  medium: '#14B8A6',
  high: '#F59E0B',
  critical: '#EF4444',
};

export function DashboardPage() {
  const { hasRole } = useAuth();
  const toast = useToast();

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: getDashboardStatsApi,
  });

  const verifyMutation = useMutation({
    mutationFn: verifyLedgerApi,
    onSuccess: (res) => {
      if (res.valid) {
        toast.success('Ledger intact', `Verified ${res.checked_entries} custody entries.`);
      } else {
        toast.error('Ledger tampering detected', `First broken entry: ${res.first_broken_entry_id}`);
      }
    },
    onError: (err) => toast.error('Verification failed', extractApiError(err)),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <TableSkeleton rows={5} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-lg bg-danger-container border border-danger/40 text-on-danger-container">
        Failed to load dashboard telemetry: {extractApiError(error)}
      </div>
    );
  }

  const ledgerHealthy = verifyMutation.data ? verifyMutation.data.valid : data.ledger_valid;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-headline-lg text-on-surface">Security Operations Dashboard</h1>
          <p className="text-body-sm text-on-surface-muted mt-0.5">
            Real-time custody telemetry and active forensic caseload.
          </p>
        </div>
        <Link
          to="/cases/new"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Plus className="w-4 h-4" />
          <span>New Case</span>
        </Link>
      </div>

      {/* Ledger Integrity Panel */}
      <section
        className={`bg-surface-container rounded-lg p-5 border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          ledgerHealthy ? 'border-success/40' : 'border-danger/60'
        }`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
              ledgerHealthy
                ? 'bg-success-container border-success/40 text-success'
                : 'bg-danger-container border-danger/40 text-danger'
            }`}
          >
            {ledgerHealthy ? (
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-title-md text-on-surface">
                Integrity Status: {ledgerHealthy ? 'Ledger Verified' : 'Chain Break Detected'}
              </h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm border ${
                  ledgerHealthy
                    ? 'bg-success-container text-on-success-container border-success/30'
                    : 'bg-danger-container text-on-danger-container border-danger/40'
                }`}
              >
                {data.total_custody_entries} Custody Entries
              </span>
            </div>
            <p className="text-body-sm text-on-surface-muted mt-1">
              {verifyMutation.data?.head_hash
                ? `Latest head hash: ${verifyMutation.data.head_hash.slice(0, 24)}...`
                : 'Append-only SHA-256 hash chain across all evidence operations.'}
            </p>
          </div>
        </div>

        {hasRole('supervisor', 'admin') && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => verifyMutation.mutate()}
              disabled={verifyMutation.isPending}
              className="px-3.5 py-2 rounded-md bg-surface-container-high text-on-surface border border-outline text-label-lg hover:border-primary disabled:opacity-50"
            >
              {verifyMutation.isPending ? 'Verifying...' : 'Run Chain Verification'}
            </button>
            <Link
              to="/ledger"
              className="px-3.5 py-2 rounded-md bg-surface-container-low text-on-surface-muted border border-outline text-label-lg hover:text-on-surface"
            >
              Audit Ledger
            </Link>
          </div>
        )}
      </section>

      {/* KPI Cards */}
      <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-label-lg text-on-surface-muted">Open Cases</h3>
            <FolderOpen className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-display-lg text-on-surface tabular-nums">{data.open_cases}</p>
            <p className="text-body-sm text-on-surface-muted mt-1">
              {data.total_cases} total visible cases
            </p>
          </div>
        </article>

        <article className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-label-lg text-on-surface-muted">Critical Priority</h3>
            <ShieldAlert className="w-5 h-5 text-danger" />
          </div>
          <div>
            <p className="text-display-lg text-on-surface tabular-nums">{data.critical_cases}</p>
            <p className="text-body-sm text-on-surface-muted mt-1">Immediate triage queue</p>
          </div>
        </article>

        <article className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-label-lg text-on-surface-muted">Evidence Items</h3>
            <Package className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-display-lg text-on-surface tabular-nums">{data.total_evidence}</p>
            <p className="text-body-sm text-on-surface-muted mt-1">SHA-256 baseline recorded</p>
          </div>
        </article>

        <article className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-label-lg text-on-surface-muted">Ledger Entries</h3>
            <Link2 className="w-5 h-5 text-success" />
          </div>
          <div>
            <p className="text-display-lg text-on-surface tabular-nums">
              {data.total_custody_entries}
            </p>
            <p className="text-body-sm text-on-surface-muted mt-1">Append-only audit trail</p>
          </div>
        </article>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface-container border border-outline-variant rounded-lg p-5">
          <h3 className="text-title-md text-on-surface mb-4">Cases by Status</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.cases_by_status}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="status" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111A2E',
                    borderColor: '#334155',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {data.cases_by_status.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_COLORS[entry.status] || '#14B8A6'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-surface-container border border-outline-variant rounded-lg p-5">
          <h3 className="text-title-md text-on-surface mb-4">Cases by Priority</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.cases_by_priority}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="priority" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111A2E',
                    borderColor: '#334155',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {data.cases_by_priority.map((entry) => (
                    <Cell
                      key={entry.priority}
                      fill={PRIORITY_COLORS[entry.priority] || '#14B8A6'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Recent Cases */}
      <section className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
          <h3 className="text-title-md text-on-surface">Recent Cases</h3>
          <Link to="/cases" className="text-label-lg text-primary hover:underline">
            View all cases
          </Link>
        </div>
        {data.recent_cases.length === 0 ? (
          <p className="p-6 text-body-sm text-on-surface-muted">No cases recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-high border-b border-outline-variant text-label-sm uppercase text-on-surface-muted">
                  <th className="py-3 px-4">Case #</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Updated (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {data.recent_cases.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-container-low">
                    <td className="py-3 px-4 font-mono text-mono-sm text-primary">
                      <Link to={`/cases/${c.id}`} className="hover:underline">
                        {c.case_number}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-body-md text-on-surface">{c.title}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3 px-4">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="py-3 px-4 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {formatUtcTimestamp(c.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
