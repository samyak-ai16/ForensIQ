import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { AiAssistantTab } from '@/features/ai/AiAssistantTab';
import { LedgerAuditPage } from '@/pages/LedgerAuditPage';
import { API_BASE, DEMO_CASE, DEMO_EVIDENCE, server } from '@/test/handlers';
import { renderWithProviders } from '@/test/testUtils';

describe('AI Assistant RAG Chat and Ledger Verification', () => {
  it('renders AI answer, clickable source chips, and authenticity disclaimer', async () => {
    const user = userEvent.setup();
    const onJumpToNotes = vi.fn();

    renderWithProviders(
      <AiAssistantTab caseId={DEMO_CASE.id} onJumpToNotes={onJumpToNotes} />,
      { token: 'token-investigator' },
    );

    expect(screen.getByText(/ai assists; hashes decide authenticity\./i)).toBeInTheDocument();

    const input = screen.getByLabelText(/ask ai about this case/i);
    await user.type(input, 'Which IP accessed deploy?');
    await user.click(screen.getByRole('button', { name: /^ask$/i }));

    expect(
      await screen.findByText(/ssh publickey access came from 198\.51\.100\.44\./i),
    ).toBeInTheDocument();

    const evidenceChip = screen.getByRole('link', {
      name: new RegExp(`evidence:${DEMO_EVIDENCE.id.slice(0, 8)}`, 'i'),
    });
    expect(evidenceChip).toHaveAttribute('href', `/evidence/${DEMO_EVIDENCE.id}`);

    const noteChip = screen.getByRole('button', { name: /note:99999999/i });
    await user.click(noteChip);
    expect(onJumpToNotes).toHaveBeenCalledTimes(1);
  });

  it('displays error banner and allows retrying a failed AI query', async () => {
    let callCount = 0;
    server.use(
      http.post(`${API_BASE}/cases/:caseId/ask`, () => {
        callCount += 1;
        if (callCount === 1) {
          return HttpResponse.json(
            { error: { code: 'http_502', message: 'LLM provider unavailable' } },
            { status: 502 },
          );
        }
        return HttpResponse.json({
          answer: 'Recovered answer after retry.',
          sources: [],
          disclaimer: 'AI assists; hashes decide authenticity.',
        });
      }),
    );

    const user = userEvent.setup();
    renderWithProviders(
      <AiAssistantTab caseId={DEMO_CASE.id} onJumpToNotes={vi.fn()} />,
      { token: 'token-investigator' },
    );

    await user.type(screen.getByLabelText(/ask ai about this case/i), 'Retry test');
    await user.click(screen.getByRole('button', { name: /^ask$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/llm provider unavailable/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText(/recovered answer after retry\./i)).toBeInTheDocument();
  });

  it('verifies entire custody ledger chain and highlights broken entry when tampered', async () => {
    server.use(
      http.get(`${API_BASE}/ledger/verify`, () =>
        HttpResponse.json({
          valid: false,
          checked_entries: 1,
          first_broken_entry_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
          reason: 'entry_hash mismatch (entry fields or details modified)',
          head_hash: 'b'.repeat(64),
        }),
      ),
    );

    const user = userEvent.setup();
    renderWithProviders(<LedgerAuditPage />, { token: 'token-supervisor' });

    const verifyBtn = await screen.findByRole('button', { name: /verify entire chain/i });
    await user.click(verifyBtn);

    expect(
      await screen.findByText(/tampered ledger entry detected at #1/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/first broken entry id: cccccccc-cccc-cccc-cccc-cccccccccccc/i),
    ).toBeInTheDocument();
  });
});
