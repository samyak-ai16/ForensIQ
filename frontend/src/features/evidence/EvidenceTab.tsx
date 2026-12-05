import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileUp,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { extractApiError } from '@/api/client';
import {
  downloadEvidenceBlobApi,
  uploadEvidenceApi,
  verifyEvidenceApi,
} from '@/api/evidence';
import { EmptyState } from '@/components/EmptyState';
import { HashBadge } from '@/components/HashBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { TransferCustodyModal } from '@/features/custody/TransferCustodyModal';
import { useToast } from '@/hooks/useToast';
import { formatBytes, formatUtcTimestamp } from '@/lib/format';
import { validateEvidenceFile } from '@/lib/validation';
import type { EvidenceOut, EvidenceVerifyOut } from '@/types/api';

interface EvidenceTabProps {
  caseId: string;
  items: EvidenceOut[];
}

export function EvidenceTab({ caseId, items }: EvidenceTabProps) {
  const { hasRole } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [verifyResults, setVerifyResults] = useState<Record<string, EvidenceVerifyOut>>({});
  const [transferTarget, setTransferTarget] = useState<EvidenceOut | null>(null);

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      uploadEvidenceApi(caseId, file, (pct) => setUploadProgress(pct)),
    onSuccess: (created) => {
      toast.success('Evidence ingested', `${created.filename} hashed and recorded.`);
      setUploadProgress(null);
      setUploadError(null);
      queryClient.invalidateQueries({ queryKey: ['cases', caseId, 'evidence'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      const msg = extractApiError(err, 'Failed to upload evidence');
      setUploadError(msg);
      setUploadProgress(null);
      toast.error('Upload rejected', msg);
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (evidenceId: string) => verifyEvidenceApi(evidenceId),
    onSuccess: (result) => {
      setVerifyResults((prev) => ({ ...prev, [result.evidence_id]: result }));
      if (result.verified) {
        toast.success('Integrity verified', `${result.filename} matches SHA-256 baseline.`);
      } else {
        toast.error('Hash mismatch detected', `${result.filename} failed verification!`);
      }
      queryClient.invalidateQueries({ queryKey: ['evidence', result.evidence_id, 'custody'] });
    },
    onError: (err) => {
      toast.error('Verification error', extractApiError(err));
    },
  });

  const handleFiles = (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    const validationErr = validateEvidenceFile(file);
    if (validationErr) {
      setUploadError(validationErr);
      return;
    }
    setUploadError(null);
    setUploadProgress(0);
    uploadMutation.mutate(file);
  };

  const handleDownload = async (item: EvidenceOut) => {
    try {
      const blob = await downloadEvidenceBlobApi(item.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.info('Download started', item.filename);
    } catch (err) {
      toast.error('Download failed', extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Drag-and-drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
          dragActive
            ? 'border-primary bg-primary-container/20'
            : 'border-outline bg-surface-container'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="flex flex-col items-center gap-2">
          <div className="w-10 h-10 rounded-lg bg-primary-container border border-primary/40 flex items-center justify-center text-primary">
            <FileUp className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-title-md text-on-surface">
            Drag and drop an evidence item, or{' '}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
            >
              browse files
            </button>
          </p>
          <p className="text-body-sm text-on-surface-muted">
            Allowed: txt, log, csv, json, pdf, png, jpg, bin · Max size 25 MB · Streamed with SHA-256
          </p>
        </div>

        {uploadProgress !== null && (
          <div className="mt-4 max-w-md mx-auto space-y-1">
            <div className="h-2 w-full rounded-full bg-surface-container-high overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              Uploading & computing SHA-256... {uploadProgress}%
            </p>
          </div>
        )}

        {uploadError && (
          <div
            role="alert"
            className="mt-4 max-w-lg mx-auto p-3 rounded-md bg-danger-container border border-danger/40 text-on-danger-container text-body-sm flex items-center gap-2 text-left"
          >
            <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}
      </div>

      {/* Evidence Table */}
      {items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No evidence items ingested"
          description="Upload digital artifacts above to compute SHA-256 digests and initialize the custody ledger."
        />
      ) : (
        <div className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-high border-b border-outline-variant text-label-sm uppercase text-on-surface-muted">
                  <th className="py-3 px-4">Evidence Item</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">SHA-256 Digest</th>
                  <th className="py-3 px-4">Ingested (UTC)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {items.map((item) => {
                  const verifyRes = verifyResults[item.id];
                  return (
                    <tr key={item.id} className="hover:bg-surface-container-low">
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/evidence/${item.id}`}
                          className="text-label-lg text-on-surface hover:text-primary font-medium inline-flex items-center gap-1.5"
                        >
                          <span>{item.filename}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-on-surface-muted" />
                        </Link>
                        <div className="text-body-sm text-on-surface-muted font-mono">
                          {item.content_type}
                        </div>
                        {verifyRes && (
                          <div
                            className={`mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-label-sm border ${
                              verifyRes.verified
                                ? 'bg-success-container text-on-success-container border-success/30'
                                : 'bg-danger-container text-on-danger-container border-danger/40'
                            }`}
                          >
                            {verifyRes.verified ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-danger" />
                            )}
                            <span>{verifyRes.verified ? 'VERIFIED' : 'TAMPERED (MISMATCH)'}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {formatBytes(item.size_bytes)}
                      </td>
                      <td className="py-3.5 px-4">
                        <HashBadge hash={item.sha256} />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {formatUtcTimestamp(item.uploaded_at)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => verifyMutation.mutate(item.id)}
                            disabled={verifyMutation.isPending}
                            className="px-2.5 py-1.5 rounded-md bg-surface-container-high border border-outline text-label-sm text-on-surface hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            Verify Integrity
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(item)}
                            title="Download evidence"
                            aria-label={`Download ${item.filename}`}
                            className="p-1.5 rounded-md bg-surface-container-high border border-outline text-on-surface-muted hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {hasRole('supervisor', 'admin') && (
                            <button
                              type="button"
                              onClick={() => setTransferTarget(item)}
                              title="Transfer Custody"
                              aria-label={`Transfer custody of ${item.filename}`}
                              className="p-1.5 rounded-md bg-surface-container-high border border-outline text-warning hover:border-warning focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <ArrowRightLeft className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {transferTarget && (
        <TransferCustodyModal
          open={Boolean(transferTarget)}
          onClose={() => setTransferTarget(null)}
          evidenceId={transferTarget.id}
          caseId={caseId}
          filename={transferTarget.filename}
        />
      )}
    </div>
  );
}
