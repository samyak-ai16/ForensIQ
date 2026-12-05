import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="bg-surface-container border border-outline-variant rounded-lg p-10 text-center flex flex-col items-center gap-3">
      <div className="w-11 h-11 rounded-lg bg-surface-container-high border border-outline flex items-center justify-center text-primary">
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="text-title-md text-on-surface">{title}</h3>
        <p className="text-body-sm text-on-surface-muted">{description}</p>
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
