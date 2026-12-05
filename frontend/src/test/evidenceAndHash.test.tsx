import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HashBadge } from '@/components/HashBadge';
import { EvidenceTab } from '@/features/evidence/EvidenceTab';
import { EvidenceDetailPage } from '@/pages/EvidenceDetailPage';
import { API_BASE, DEMO_CASE, DEMO_EVIDENCE, DEMO_HASH, server } from '@/test/handlers';
import { renderWithProviders } from '@/test/testUtils';

describe('HashBadge, Evidence Upload Validation, and Integrity Verification', () => {
  it('displays truncated hash and copies full SHA-256 to clipboard', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderWithProviders(<HashBadge hash={DEMO_HASH} />);

    expect(screen.getByText(`${DEMO_HASH.slice(0, 10)}...${DEMO_HASH.slice(-8)}`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /copy sha-256 hash/i }));
    expect(writeText).toHaveBeenCalledWith(DEMO_HASH);
  });

  it('rejects unsupported file types and oversized files on client side', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { container } = renderWithProviders(
      <EvidenceTab caseId={DEMO_CASE.id} items={[DEMO_EVIDENCE]} />,
      { token: 'token-investigator' },
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const badTypeFile = new File(['MZ'], 'payload.exe', { type: 'application/x-msdownload' });
    await user.upload(fileInput, badTypeFile);

    expect(await screen.findByRole('alert')).toHaveTextContent(/unsupported file type/i);

    const oversizedFile = new File(['x'], 'huge.log', { type: 'text/plain' });
    Object.defineProperty(oversizedFile, 'size', { value: 26 * 1024 * 1024 });
    await user.upload(fileInput, oversizedFile);

    expect(await screen.findByRole('alert')).toHaveTextContent(/exceeds the 25 mb upload limit/i);
  });

  it('uploads a valid evidence file and displays toast confirmation', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(
      <EvidenceTab caseId={DEMO_CASE.id} items={[DEMO_EVIDENCE]} />,
      { token: 'token-investigator' },
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const validFile = new File(['sshd accepted key'], 'captured_logs.txt', { type: 'text/plain' });
    await user.upload(fileInput, validFile);

    expect(await screen.findByText(/evidence ingested/i)).toBeInTheDocument();
  });

  it('hides Transfer Custody button for investigator and shows it for supervisor', async () => {
    const invView = renderWithProviders(
      <EvidenceTab caseId={DEMO_CASE.id} items={[DEMO_EVIDENCE]} />,
      { token: 'token-investigator' },
    );
    await waitFor(() => {
      expect(screen.getByText('auth_gateway.log')).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /transfer custody of auth_gateway\.log/i }),
    ).not.toBeInTheDocument();
    invView.unmount();

    renderWithProviders(<EvidenceTab caseId={DEMO_CASE.id} items={[DEMO_EVIDENCE]} />, {
      token: 'token-supervisor',
    });
    expect(
      await screen.findByRole('button', { name: /transfer custody of auth_gateway\.log/i }),
    ).toBeInTheDocument();
  });

  it('renders Verification Match with expected and computed hashes', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/evidence/:evidenceId" element={<EvidenceDetailPage />} />
      </Routes>,
      { initialRoute: `/evidence/${DEMO_EVIDENCE.id}`, token: 'token-investigator' },
    );

    const verifyBtn = await screen.findByRole('button', { name: /verify integrity/i });
    await user.click(verifyBtn);

    expect(
      await screen.findByText(/verification match — stored artifact intact/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(DEMO_HASH).length).toBeGreaterThanOrEqual(2);
  });

  it('renders Verification Mismatch when computed hash differs from expected hash', async () => {
    const tamperedHash = 'f'.repeat(64);
    server.use(
      http.post(`${API_BASE}/evidence/:evidenceId/verify`, () =>
        HttpResponse.json({
          evidence_id: DEMO_EVIDENCE.id,
          filename: DEMO_EVIDENCE.filename,
          verified: false,
          expected_sha256: DEMO_HASH,
          computed_sha256: tamperedHash,
          verified_at: '2026-12-05T10:05:00Z',
        }),
      ),
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/evidence/:evidenceId" element={<EvidenceDetailPage />} />
      </Routes>,
      { initialRoute: `/evidence/${DEMO_EVIDENCE.id}`, token: 'token-investigator' },
    );

    await user.click(await screen.findByRole('button', { name: /verify integrity/i }));

    expect(
      await screen.findByText(/verification mismatch — tampered/i),
    ).toBeInTheDocument();
    expect(screen.getByText(tamperedHash)).toBeInTheDocument();
  });
});
