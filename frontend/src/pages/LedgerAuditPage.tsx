import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Link2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { extractApiError } from '@/api/client';
import { listLedgerApi, verifyLedgerApi } from '@/api/ledger';
import { EmptyState } from '@/components/EmptyState';
import { HashBadge } from '@/components/HashBadge';
import { TableSkeleton } from '@/components/Skeleton';
import { ActionBadge } from '@/components/StatusBadge';
import { useToast } from '@/hooks/useToast';
import { formatUtcTimestamp } from '@/lib/format';
import type { LedgerVerifyOut } from '@/types/api';

export function LedgerAuditPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [verifyReport, setVerifyReport] = useState<LedgerVerifyOut | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['ledger', { page, pageSize }],
    queryFn: () => listLedgerApi(page, pageSize),
  });

  const verifyMutation = useMutation({
    mutationFn: verifyLedgerApi,
    onSuccess: (res) => {
      setVerifyReport(res);
      if (res.valid) {
        toast.success('Chain intact', `Verified all ${res.checked_entries} custody entries.`);
      } else {
        toast.error('Ledger broken', `Tampering detected at entry ${res.first_broken_entry_id}`);
      }
    },
    onError: (err) => toast.error('Chain verification failed', extractApiError(err)),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-headline-lg text-on-surface">Custody Ledger Audit</h1>
          <p className="text-body-sm text-on-surface-muted mt-0.5">
            Append-only SHA-256 hash chain across every evidence operation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => verifyMutation.mutate()}
          disabled={verifyMutation.isPending}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90 disabled:opacity-50"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{verifyMutation.isPending ? 'Walking Chain...' : 'Verify Entire Chain'}</span>
        </button>
      </div>

      {verifyReport && (
        <section
          role="status"
          className={`rounded-lg p-5 border flex flex-col gap-2 ${
            verifyReport.valid
              ? 'bg-success-container/30 border-success/50'
              : 'bg-danger-container/40 border-danger/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {verifyReport.valid ? (
              <CheckCircle2 className="w-5 h-5 text-success" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-danger" />
            )}
            <h2 className="text-title-md text-on-surface">
              {verifyReport.valid
                ? `Entire Chain Verified (${verifyReport.checked_entries} entries intact)`
                : `Tampered Ledger Entry Detected at #${verifyReport.checked_entries}`}
            </h2>
          </div>
          {!verifyReport.valid && (
            <p className="font-mono text-mono-sm text-on-danger-container">
              First broken entry ID: {verifyReport.first_broken_entry_id} — {verifyReport.reason}
            </p>
          )}
          {verifyReport.head_hash && (
            <div className="flex items-center gap-2 text-body-sm text-on-surface-muted">
              <span>Head hash:</span>
              <HashBadge hash={verifyReport.head_hash} />
            </div>
          )}
        </section>
      )}

      {isLoading ? (
        <TableSkeleton rows={8} />
      ) : error ? (
        <div className="p-4 rounded-lg bg-danger-container border border-danger/40 text-on-danger-container">
          Failed to load ledger: {extractApiError(error)}
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="Custody ledger is empty"
          description="Entries will appear as evidence items are uploaded, viewed, verified, or transferred."
        />
      ) : (
        <div className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-high border-b border-outline-variant text-label-sm uppercase text-on-surface-muted">
                  <th className="py-3 px-4">Timestamp (UTC)</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Evidence</th>
                  <th className="py-3 px-4">Prev Hash</th>
                  <th className="py-3 px-4">Entry Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {data.items.map((entry) => {
                  const isBroken = verifyReport?.first_broken_entry_id === entry.id;
                  return (
                    <tr
                      key={entry.id}
                      className={
                        isBroken ? 'bg-danger-container/30' : 'hover:bg-surface-container-low'
                      }
                    >
                      <td className="py-3 px-4 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {formatUtcTimestamp(entry.timestamp)}
                      </td>
                      <td className="py-3 px-4">
                        <ActionBadge action={entry.action} />
                      </td>
                      <td className="py-3 px-4 font-mono text-mono-sm">
                        <Link
                          to={`/evidence/${entry.evidence_id}`}
                          className="text-primary hover:underline"
                        >
                          {entry.evidence_id.slice(0, 8)}...
                        </Link>
                      </td>
                      <td className="py-3 px-4">
                        <HashBadge hash={entry.prev_hash} />
                      </td>
                      <td className="py-3 px-4">
                        <HashBadge hash={entry.entry_hash} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-outline-variant flex items-center justify-between text-body-sm text-on-surface-muted">
            <span>
              Page {page} of {totalPages} ({data.total} entries)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-md bg-surface-container-high border border-outline text-on-surface disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-md bg-surface-container-high border border-outline text-on-surface disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
