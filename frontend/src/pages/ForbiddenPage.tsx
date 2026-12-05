import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

export function ForbiddenPage() {
  return (
    <main className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface-container border border-danger/40 rounded-lg p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-lg bg-danger-container border border-danger/40 flex items-center justify-center text-danger mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-headline-lg text-on-surface">403 — Access Denied</h1>
        <p className="text-body-sm text-on-surface-muted">
          Your role does not permit access to this forensic resource or operation.
        </p>
        <Link
          to="/dashboard"
          className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium"
        >
          Return to Dashboard
        </Link>
      </div>
    </main>
  );
}
