import { FileQuestion } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface-container border border-outline-variant rounded-lg p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-lg bg-surface-container-high border border-outline flex items-center justify-center text-primary mx-auto">
          <FileQuestion className="w-6 h-6" />
        </div>
        <h1 className="text-headline-lg text-on-surface">404 — Page Not Found</h1>
        <p className="text-body-sm text-on-surface-muted">
          The requested ForensIQ route does not exist or has been moved.
        </p>
        <Link
          to="/dashboard"
          className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium"
        >
          Go to Dashboard
        </Link>
      </div>
    </main>
  );
}
