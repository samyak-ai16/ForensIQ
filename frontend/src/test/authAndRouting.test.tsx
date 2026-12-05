import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppRouter } from '@/routes/AppRouter';
import { renderWithProviders } from '@/test/testUtils';

describe('Authentication, Protected Routes, and Role-Based UI', () => {
  it('validates email and password before submitting login form', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { initialRoute: '/login' });

    await user.type(screen.getByLabelText(/work email/i), 'not-an-email');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/enter a valid work email/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
  });

  it('shows server error alert when login fails with invalid credentials', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { initialRoute: '/login' });

    await user.type(screen.getByLabelText(/work email/i), 'investigator@forensiq.lab');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPassword');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid email or password/i);
  });

  it('redirects unauthenticated users from protected dashboard route to /login', async () => {
    renderWithProviders(<AppRouter />, { initialRoute: '/dashboard', token: null });

    expect(await screen.findByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument();
  });

  it('blocks investigator from /ledger route and renders 403 Access Denied', async () => {
    renderWithProviders(<AppRouter />, {
      initialRoute: '/ledger',
      token: 'token-investigator',
    });

    expect(await screen.findByRole('heading', { name: /403 — access denied/i })).toBeInTheDocument();
  });

  it('hides Ledger Audit and User Management for investigators and reveals them by role', async () => {
    const invRender = renderWithProviders(<AppRouter />, {
      initialRoute: '/dashboard',
      token: 'token-investigator',
    });

    expect(await screen.findByText(/security operations dashboard/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /ledger audit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /user management/i })).not.toBeInTheDocument();
    invRender.unmount();

    const supRender = renderWithProviders(<AppRouter />, {
      initialRoute: '/dashboard',
      token: 'token-supervisor',
    });
    expect(await screen.findByRole('link', { name: /ledger audit/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /user management/i })).not.toBeInTheDocument();
    supRender.unmount();

    renderWithProviders(<AppRouter />, {
      initialRoute: '/dashboard',
      token: 'token-admin',
    });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /ledger audit/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /user management/i })).toBeInTheDocument();
    });
  });
});
