import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  ShieldCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { extractApiError } from '@/api/client';
import {
  downloadEvidenceBlobApi,
  getEvidenceApi,
  getEvidenceCustodyApi,
  verifyEvidenceApi,
} from '@/api/evidence';
import { HashBadge } from '@/components/HashBadge';
import { CardSkeleton, TableSkeleton } from '@/components/Skeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { CustodyTimeline } from '@/features/custody/CustodyTimeline';
import { TransferCustodyModal } from '@/features/custody/TransferCustodyModal';
import { useToast } from '@/hooks/useToast';
import { formatBytes, formatUtcTimestamp } from '@/lib/format';
import type { EvidenceVerifyOut } from '@/types/api';

export function EvidenceDetailPage() {
  const { evidenceId = '' } = useParams();
  const { hasRole } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [verifyResult, setVerifyResult] = useState<EvidenceVerifyOut | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);

  const {
    data: evidence,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['evidence', evidenceId],
    queryFn: () => getEvidenceApi(evidenceId),
    enabled: Boolean(evidenceId),
  });

  const { data: custodyEntries = [] } = useQuery({
    queryKey: ['evidence', evidenceId, 'custody'],
    queryFn: () => getEvidenceCustodyApi(evidenceId),
    enabled: Boolean(evidenceId),
  });

  const verifyMutation = useMutation({
    mutationFn: () => verifyEvidenceApi(evidenceId),
    onSuccess: (res) => {
      setVerifyResult(res);
      queryClient.invalidateQueries({ queryKey: ['evidence', evidenceId, 'custody'] });
      if (res.verified) {
        toast.success('Integrity verified', 'Computed SHA-256 matches baseline hash.');
      } else {
        toast.error('Integrity mismatch', 'Stored artifact hash differs from baseline!');
      }
    },
    onError: (err) => toast.error('Verification failed', extractApiError(err)),
  });

  const handleDownload = async () => {
    if (!evidence) return;
    try {
      const blob = await downloadEvidenceBlobApi(evidence.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = evidence.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      queryClient.invalidateQueries({ queryKey: ['evidence', evidenceId, 'custody'] });
    } catch (err) {
      toast.error('Download failed', extractApiError(err));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <TableSkeleton rows={4} />
      </div>
    );
  }

  if (error || !evidence) {
    return (
      <div className="p-6 rounded-lg bg-danger-container border border-danger/40 text-on-danger-container">
        Failed to load evidence item: {extractApiError(error)}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to={`/cases/${evidence.case_id}`}
            aria-label="Back to case"
            className="p-2 rounded-md bg-surface-container border border-outline-variant text-on-surface-muted hover:text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-headline-lg text-on-surface">{evidence.filename}</h1>
            <p className="font-mono text-mono-sm text-on-surface-muted">
              {evidence.content_type} · {formatBytes(evidence.size_bytes)} · Ingested{' '}
              {formatUtcTimestamp(evidence.uploaded_at)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => verifyMutation.mutate()}
            disabled={verifyMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{verifyMutation.isPending ? 'Verifying...' : 'Verify Integrity'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-surface-container border border-outline text-label-lg text-on-surface hover:border-primary"
          >
            <Download className="w-4 h-4" />
            <span>Download</span>
          </button>

          {hasRole('supervisor', 'admin') && (
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-warning-container border border-warning/40 text-on-warning-container text-label-lg"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Transfer Custody</span>
            </button>
          )}
        </div>
      </div>

      {/* Verification Result Panel */}
      {verifyResult && (
        <section
          role="status"
          className={`rounded-lg p-5 border space-y-3 ${
            verifyResult.verified
              ? 'bg-success-container/30 border-success/50'
              : 'bg-danger-container/40 border-danger/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {verifyResult.verified ? (
              <CheckCircle2 className="w-5 h-5 text-success" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-danger" />
            )}
            <h2 className="text-title-md text-on-surface">
              {verifyResult.verified
                ? 'Verification Match — Stored Artifact Intact'
                : 'Verification Mismatch — TAMPERED (Artifact Modified)'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-2 font-mono text-mono-sm">
            <div>
              <span className="text-on-surface-muted block mb-1">Expected SHA-256:</span>
              <HashBadge hash={verifyResult.expected_sha256} full />
            </div>
            <div>
              <span className="text-on-surface-muted block mb-1">Computed SHA-256:</span>
              <HashBadge hash={verifyResult.computed_sha256} full />
            </div>
          </div>
        </section>
      )}

      {/* Baseline Metadata */}
      <section className="bg-surface-container border border-outline-variant rounded-lg p-5 space-y-3">
        <h2 className="text-title-md text-on-surface">Recorded Baseline SHA-256</h2>
        <HashBadge hash={evidence.sha256} full />

        {evidence.extracted_text && (
          <div className="pt-3 border-t border-outline-variant">
            <h3 className="text-label-lg text-on-surface-muted mb-2">
              Extracted Text Preview (Indexed for RAG)
            </h3>
            <pre className="p-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm text-on-surface-container-low max-h-64 overflow-auto whitespace-pre-wrap">
              {evidence.extracted_text}
            </pre>
          </div>
        )}
      </section>

      {/* Item Custody Timeline */}
      <section className="space-y-3">
        <h2 className="text-headline-md text-on-surface">Item Custody Trail</h2>
        <CustodyTimeline entries={custodyEntries} />
      </section>

      <TransferCustodyModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        evidenceId={evidence.id}
        caseId={evidence.case_id}
        filename={evidence.filename}
      />
    </div>
  );
}
