import { Link2 } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { HashBadge } from '@/components/HashBadge';
import { ActionBadge } from '@/components/StatusBadge';
import { formatUtcTimestamp } from '@/lib/format';
import type { CustodyLogOut } from '@/types/api';

export function CustodyTimeline({ entries }: { entries: CustodyLogOut[] }) {
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={Link2}
        title="No custody entries recorded"
        description="Custody ledger entries appear automatically on upload, view, download, verification, and transfer."
      />
    );
  }

  return (
    <ol className="relative border-l border-outline ml-3 space-y-6 py-2">
      {entries.map((entry) => (
        <li key={entry.id} className="ml-6">
          <span
            className="absolute -left-2 flex items-center justify-center w-4 h-4 rounded-full bg-surface-container border-2 border-primary"
            aria-hidden="true"
          />
          <div className="bg-surface-container border border-outline-variant rounded-lg p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ActionBadge action={entry.action} />
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {formatUtcTimestamp(entry.timestamp)}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-subtle">
                Actor: {entry.performed_by.slice(0, 8)}...
              </span>
            </div>

            {entry.details && Object.keys(entry.details).length > 0 && (
              <pre className="p-2.5 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm text-on-surface-container-low overflow-x-auto">
                {JSON.stringify(entry.details, null, 2)}
              </pre>
            )}

            <div className="flex flex-wrap items-center gap-3 text-mono-sm font-mono text-on-surface-muted pt-1">
              <span className="inline-flex items-center gap-1.5">
                prev: <HashBadge hash={entry.prev_hash} />
              </span>
              <span className="inline-flex items-center gap-1.5">
                entry: <HashBadge hash={entry.entry_hash} />
              </span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
