import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/ToastProvider';
import { AuthProvider } from '@/features/auth/AuthContext';
import { clearAccessToken, setAccessToken } from '@/lib/authStorage';

interface RenderOptions {
  initialRoute?: string;
  token?: string | null;
}

export function renderWithProviders(
  ui: ReactNode,
  { initialRoute = '/', token = null }: RenderOptions = {},
) {
  if (token) {
    setAccessToken(token);
  } else {
    clearAccessToken();
  }

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <ToastProvider>
          <AuthProvider>{ui}</AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
