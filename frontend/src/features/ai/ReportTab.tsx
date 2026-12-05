import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Download, FileText, Sparkles } from 'lucide-react';
import { downloadReportPdfApi, generateReportApi } from '@/api/ai';
import { extractApiError } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { formatUtcTimestamp } from '@/lib/format';
import type { AIReportOut } from '@/types/api';

export function ReportTab({
  caseId,
  caseNumber,
}: {
  caseId: string;
  caseNumber: string;
}) {
  const toast = useToast();
  const [latestReport, setLatestReport] = useState<AIReportOut | null>(null);
  const [downloading, setDownloading] = useState(false);

  const generateMutation = useMutation({
    mutationFn: () => generateReportApi(caseId),
    onSuccess: (report) => {
      setLatestReport(report);
      toast.success('Forensic report generated', `Report stored at ${formatUtcTimestamp(report.generated_at)}`);
    },
    onError: (err) => {
      toast.error('Report generation failed', extractApiError(err));
    },
  });

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const blob = await downloadReportPdfApi(caseId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `forensiq_${caseNumber}_report.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('PDF report downloaded');
    } catch (err) {
      toast.error('PDF download failed', extractApiError(err));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-surface-container border border-outline-variant rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-ai-container border border-ai/40 flex items-center justify-center text-ai shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-title-md text-on-surface">Forensic Case Report (PDF)</h2>
            <p className="text-body-sm text-on-surface-muted mt-0.5">
              Compiles case metadata, evidence SHA-256 inventory, custody timeline, and an AI executive summary.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-ai-button text-on-ai-button text-label-lg hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai"
          >
            <Sparkles className="w-4 h-4" />
            <span>{generateMutation.isPending ? 'Generating...' : 'Generate Report'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? 'Preparing PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </section>

      {latestReport ? (
        <section className="bg-surface-container border border-ai/30 rounded-lg p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
            <span className="text-label-lg text-on-ai-container">
              Report Ready · ID <span className="font-mono">{latestReport.id.slice(0, 8)}</span>
            </span>
            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              Generated {formatUtcTimestamp(latestReport.generated_at)}
            </span>
          </div>
          <p className="text-body-md text-on-surface whitespace-pre-wrap">{latestReport.content}</p>
          <p className="text-body-sm text-on-surface-muted italic pt-2">
            AI assists; hashes decide authenticity.
          </p>
        </section>
      ) : (
        <div className="bg-surface-container border border-outline-variant rounded-lg p-6 text-body-sm text-on-surface-muted">
          Click <strong>Generate Report</strong> to synthesize and persist the latest forensic summary, or <strong>Download PDF</strong> if a report has already been generated for this case.
        </div>
      )}
    </div>
  );
}
