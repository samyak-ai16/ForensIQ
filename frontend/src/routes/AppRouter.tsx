import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { AppLayout } from '@/layouts/AppLayout';
import { CaseDetailPage } from '@/pages/CaseDetailPage';
import { CaseFormPage } from '@/pages/CaseFormPage';
import { CasesListPage } from '@/pages/CasesListPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EvidenceDetailPage } from '@/pages/EvidenceDetailPage';
import { ForbiddenPage } from '@/pages/ForbiddenPage';
import { LedgerAuditPage } from '@/pages/LedgerAuditPage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { UsersManagementPage } from '@/pages/UsersManagementPage';

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/403" element={<ForbiddenPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/cases" element={<CasesListPage />} />
          <Route path="/cases/new" element={<CaseFormPage />} />
          <Route path="/cases/:caseId" element={<CaseDetailPage />} />
          <Route path="/evidence/:evidenceId" element={<EvidenceDetailPage />} />

          <Route element={<ProtectedRoute allowedRoles={['supervisor', 'admin']} />}>
            <Route path="/ledger" element={<LedgerAuditPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/users" element={<UsersManagementPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
