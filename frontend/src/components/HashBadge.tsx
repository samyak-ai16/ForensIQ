import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { truncateHash } from '@/lib/format';

export function HashBadge({
  hash,
  full = false,
}: {
  hash: string;
  full?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be blocked on insecure origins.
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-surface-container-low border border-outline-variant font-mono text-mono-sm text-primary tabular-nums max-w-full">
      <span className={full ? 'break-all' : 'truncate'}>
        {full ? hash : truncateHash(hash)}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        title="Copy SHA-256 hash"
        aria-label="Copy SHA-256 hash"
        className="text-on-surface-muted hover:text-on-surface shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-success" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
    </span>
  );
}
