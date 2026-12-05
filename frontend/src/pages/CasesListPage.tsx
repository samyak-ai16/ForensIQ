import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FolderKanban, Plus, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { listCasesApi } from '@/api/cases';
import { extractApiError } from '@/api/client';
import { EmptyState } from '@/components/EmptyState';
import { TableSkeleton } from '@/components/Skeleton';
import { PriorityBadge, StatusBadge } from '@/components/StatusBadge';
import { formatUtcTimestamp } from '@/lib/format';
import type { CasePriority, CaseStatus } from '@/types/api';

export function CasesListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<CaseStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<CasePriority | ''>('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    const q = searchParams.get('search') || '';
    setSearch(q);
  }, [searchParams]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['cases', { search, statusFilter, priorityFilter, page, pageSize }],
    queryFn: () =>
      listCasesApi({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        page,
        page_size: pageSize,
      }),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-headline-lg text-on-surface">Forensic Cases</h1>
          <p className="text-body-sm text-on-surface-muted mt-0.5">
            Active and archived investigations scoped by your RBAC permissions.
          </p>
        </div>
        <Link
          to="/cases/new"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90"
        >
          <Plus className="w-4 h-4" />
          <span>New Case</span>
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-surface-container border border-outline-variant rounded-lg p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              setPage(1);
              setSearchParams(val ? { search: val } : {});
            }}
            placeholder="Filter by case number, title, or description..."
            className="w-full pl-9 pr-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as CaseStatus | '');
            setPage(1);
          }}
          className="px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_review">In Review</option>
          <option value="closed">Closed</option>
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value as CasePriority | '');
            setPage(1);
          }}
          className="px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All Priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <div className="p-4 rounded-lg bg-danger-container border border-danger/40 text-on-danger-container">
          Failed to load cases: {extractApiError(error)}
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No matching cases found"
          description="Create a new forensic case or adjust your search and status filters."
          action={
            <Link
              to="/cases/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>Create Case</span>
            </Link>
          }
        />
      ) : (
        <div className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-high border-b border-outline-variant text-label-sm uppercase text-on-surface-muted">
                  <th className="py-3 px-4">Case Number</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Updated (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-container-low">
                    <td className="py-3.5 px-4 font-mono text-mono-sm text-primary">
                      <Link to={`/cases/${c.id}`} className="hover:underline">
                        {c.case_number}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">
                      <Link
                        to={`/cases/${c.id}`}
                        className="text-body-md text-on-surface hover:text-primary font-medium"
                      >
                        {c.title}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3.5 px-4">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {formatUtcTimestamp(c.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-outline-variant flex items-center justify-between text-body-sm text-on-surface-muted">
            <span>
              Showing page {page} of {totalPages} ({data.total} total)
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
