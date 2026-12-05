import type { CasePriority, CaseStatus, CustodyAction, UserRole } from '@/types/api';

const BASE = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm uppercase border';

export function StatusBadge({ status }: { status: CaseStatus }) {
  const styles: Record<CaseStatus, string> = {
    open: 'bg-primary-container text-on-primary-container border-primary/30',
    in_review: 'bg-warning-container text-on-warning-container border-warning/30',
    closed: 'bg-surface-container-high text-on-surface-muted border-outline',
  };
  return <span className={`${BASE} ${styles[status]}`}>{status.replace('_', ' ')}</span>;
}

export function PriorityBadge({ priority }: { priority: CasePriority }) {
  const styles: Record<CasePriority, string> = {
    low: 'bg-surface-container-high text-on-surface-muted border-outline',
    medium: 'bg-primary-container text-on-primary-container border-primary/30',
    high: 'bg-warning-container text-on-warning-container border-warning/30',
    critical: 'bg-danger-container text-on-danger-container border-danger/40',
  };
  return <span className={`${BASE} ${styles[priority]}`}>{priority}</span>;
}

export function RoleBadge({ role }: { role: UserRole }) {
  const styles: Record<UserRole, string> = {
    investigator: 'bg-primary-container text-on-primary-container border-primary/30',
    supervisor: 'bg-warning-container text-on-warning-container border-warning/30',
    admin: 'bg-ai-container text-on-ai-container border-ai/40',
  };
  return <span className={`${BASE} ${styles[role]}`}>{role}</span>;
}

export function ActionBadge({ action }: { action: CustodyAction }) {
  const styles: Record<CustodyAction, string> = {
    upload: 'bg-primary-container text-on-primary-container border-primary/30',
    view: 'bg-surface-container-high text-on-surface-muted border-outline',
    verify: 'bg-success-container text-on-success-container border-success/30',
    transfer: 'bg-warning-container text-on-warning-container border-warning/30',
    download: 'bg-surface-container-high text-on-surface-container-low border-outline',
  };
  return <span className={`${BASE} font-mono ${styles[action]}`}>{action}</span>;
}
