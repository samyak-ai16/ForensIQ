import { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  FileText,
  FolderOpen,
  Link2,
  MessageSquarePlus,
  Package,
  StickyNote,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  createCaseNoteApi,
  getCaseApi,
  listCaseNotesApi,
  updateCaseApi,
} from '@/api/cases';
import { extractApiError } from '@/api/client';
import { getEvidenceCustodyApi, listCaseEvidenceApi } from '@/api/evidence';
import { EmptyState } from '@/components/EmptyState';
import { CardSkeleton, TableSkeleton } from '@/components/Skeleton';
import { PriorityBadge, StatusBadge } from '@/components/StatusBadge';
import { AiAssistantTab } from '@/features/ai/AiAssistantTab';
import { ReportTab } from '@/features/ai/ReportTab';
import { CustodyTimeline } from '@/features/custody/CustodyTimeline';
import { EvidenceTab } from '@/features/evidence/EvidenceTab';
import { useToast } from '@/hooks/useToast';
import { formatUtcTimestamp } from '@/lib/format';
import type { CaseStatus, CustodyLogOut } from '@/types/api';

type TabKey = 'overview' | 'evidence' | 'custody' | 'notes' | 'ai' | 'report';

export function CaseDetailPage() {
  const { caseId = '' } = useParams();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [noteContent, setNoteContent] = useState('');

  const {
    data: caseData,
    isLoading: caseLoading,
    error: caseError,
  } = useQuery({
    queryKey: ['cases', caseId],
    queryFn: () => getCaseApi(caseId),
    enabled: Boolean(caseId),
  });

  const { data: evidenceItems = [] } = useQuery({
    queryKey: ['cases', caseId, 'evidence'],
    queryFn: () => listCaseEvidenceApi(caseId),
    enabled: Boolean(caseId),
  });

  const { data: notes = [] } = useQuery({
    queryKey: ['cases', caseId, 'notes'],
    queryFn: () => listCaseNotesApi(caseId),
    enabled: Boolean(caseId),
  });

  const custodyQueries = useQueries({
    queries: evidenceItems.map((ev) => ({
      queryKey: ['evidence', ev.id, 'custody'],
      queryFn: () => getEvidenceCustodyApi(ev.id),
      enabled: activeTab === 'custody' || activeTab === 'overview',
    })),
  });

  const allCustodyEntries: CustodyLogOut[] = custodyQueries
    .flatMap((q) => q.data || [])
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const statusMutation = useMutation({
    mutationFn: (status: CaseStatus) => updateCaseApi(caseId, { status }),
    onSuccess: (updated) => {
      toast.success('Case status updated', `Status set to ${updated.status}`);
      queryClient.invalidateQueries({ queryKey: ['cases', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error('Update failed', extractApiError(err)),
  });

  const noteMutation = useMutation({
    mutationFn: (content: string) => createCaseNoteApi(caseId, { content }),
    onSuccess: () => {
      setNoteContent('');
      toast.success('Note added', 'Note saved and queued for case RAG indexing.');
      queryClient.invalidateQueries({ queryKey: ['cases', caseId, 'notes'] });
    },
    onError: (err) => toast.error('Failed to add note', extractApiError(err)),
  });

  if (caseLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <TableSkeleton rows={4} />
      </div>
    );
  }

  if (caseError || !caseData) {
    return (
      <div className="p-6 rounded-lg bg-danger-container border border-danger/40 text-on-danger-container">
        Failed to load case: {extractApiError(caseError)}
      </div>
    );
  }

  const tabs: { key: TabKey; label: string; icon: typeof FolderOpen; aiAccent?: boolean }[] = [
    { key: 'overview', label: 'Overview', icon: FolderOpen },
    { key: 'evidence', label: `Evidence (${evidenceItems.length})`, icon: Package },
    { key: 'custody', label: 'Custody Timeline', icon: Link2 },
    { key: 'notes', label: `Notes (${notes.length})`, icon: StickyNote },
    { key: 'ai', label: 'AI Assistant', icon: Bot, aiAccent: true },
    { key: 'report', label: 'Report', icon: FileText, aiAccent: true },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            to="/cases"
            aria-label="Back to cases"
            className="mt-1 p-2 rounded-md bg-surface-container border border-outline-variant text-on-surface-muted hover:text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-mono-md text-primary">{caseData.case_number}</span>
              <StatusBadge status={caseData.status} />
              <PriorityBadge priority={caseData.priority} />
            </div>
            <h1 className="text-headline-lg text-on-surface mt-1">{caseData.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="case-status-select" className="text-label-lg text-on-surface-muted">
            Status:
          </label>
          <select
            id="case-status-select"
            value={caseData.status}
            onChange={(e) => statusMutation.mutate(e.target.value as CaseStatus)}
            disabled={statusMutation.isPending}
            className="px-3 py-1.5 rounded-md bg-surface-container border border-outline text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="open">Open</option>
            <option value="in_review">In Review</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Case detail sections"
        className="flex items-center gap-1 border-b border-outline-variant overflow-x-auto"
      >
        {tabs.map(({ key, label, icon: Icon, aiAccent }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-label-lg border-b-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive
                  ? aiAccent
                    ? 'border-ai text-on-ai-container'
                    : 'border-primary text-primary'
                  : 'border-transparent text-on-surface-muted hover:text-on-surface'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 bg-surface-container border border-outline-variant rounded-lg p-6 space-y-4">
            <h2 className="text-title-md text-on-surface">Case Description</h2>
            <p className="text-body-md text-on-surface-container-low whitespace-pre-wrap">
              {caseData.description || 'No description recorded for this case.'}
            </p>
          </section>

          <aside className="bg-surface-container border border-outline-variant rounded-lg p-6 space-y-3 text-body-sm">
            <h2 className="text-title-md text-on-surface">Case Metadata</h2>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-muted">Case ID</span>
              <span className="font-mono text-on-surface">{caseData.id.slice(0, 12)}...</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-muted">Evidence Items</span>
              <span className="font-mono text-on-surface tabular-nums">
                {evidenceItems.length}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-muted">Custody Events</span>
              <span className="font-mono text-on-surface tabular-nums">
                {allCustodyEntries.length}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-muted">Created</span>
              <span className="font-mono text-on-surface tabular-nums">
                {formatUtcTimestamp(caseData.created_at)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-muted">Updated</span>
              <span className="font-mono text-on-surface tabular-nums">
                {formatUtcTimestamp(caseData.updated_at)}
              </span>
            </div>
          </aside>
        </div>
      )}

      {activeTab === 'evidence' && <EvidenceTab caseId={caseId} items={evidenceItems} />}

      {activeTab === 'custody' && <CustodyTimeline entries={allCustodyEntries} />}

      {activeTab === 'notes' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!noteContent.trim()) return;
              noteMutation.mutate(noteContent.trim());
            }}
            className="bg-surface-container border border-outline-variant rounded-lg p-5 space-y-3"
          >
            <label htmlFor="case-note-input" className="block text-label-lg text-on-surface">
              Add Investigator Note
            </label>
            <textarea
              id="case-note-input"
              rows={3}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Document investigative findings, timeline observations, or host indicators..."
              className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={noteMutation.isPending || !noteContent.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium disabled:opacity-50"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>{noteMutation.isPending ? 'Saving...' : 'Add Note'}</span>
              </button>
            </div>
          </form>

          {notes.length === 0 ? (
            <EmptyState
              icon={StickyNote}
              title="No investigator notes yet"
              description="Notes recorded here are automatically indexed into pgvector for case RAG queries."
            />
          ) : (
            <div className="space-y-3">
              {notes.map((note) => (
                <article
                  key={note.id}
                  className="bg-surface-container border border-outline-variant rounded-lg p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-mono-sm font-mono text-on-surface-muted">
                    <span>Author: {note.author_id.slice(0, 8)}...</span>
                    <span className="tabular-nums">{formatUtcTimestamp(note.created_at)}</span>
                  </div>
                  <p className="text-body-md text-on-surface whitespace-pre-wrap">{note.content}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'ai' && (
        <AiAssistantTab caseId={caseId} onJumpToNotes={() => setActiveTab('notes')} />
      )}

      {activeTab === 'report' && (
        <ReportTab caseId={caseId} caseNumber={caseData.case_number} />
      )}
    </div>
  );
}
