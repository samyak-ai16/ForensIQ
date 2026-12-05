import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LockOpen, ShieldCheck, Verified } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { extractApiError } from '@/api/client';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/hooks/useToast';

const loginSchema = z.object({
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/dashboard';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values);
      toast.success('Authenticated', `Signed in as ${user.name}`);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Invalid email or password'));
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-surface text-on-surface">
      <div className="w-full max-w-md flex flex-col gap-6">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-lg bg-primary-container border border-primary/40 flex items-center justify-center text-primary">
            <ShieldCheck className="w-7 h-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-headline-lg text-on-surface tracking-tight">ForensIQ</h1>
            <p className="text-body-sm text-on-surface-muted">Evidence you can prove.</p>
          </div>
        </div>

        <section className="bg-surface-container border border-outline-variant rounded-lg p-6 shadow-sm">
          <header className="mb-6">
            <h2 className="text-headline-md text-on-surface">Sign in to your workspace</h2>
            <p className="text-body-sm text-on-surface-muted mt-1">
              Authenticated sessions are recorded in the custody ledger.
            </p>
          </header>

          {serverError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-md bg-danger-container border border-danger/40 text-on-danger-container text-body-sm"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-label-lg text-on-surface">
                Work email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="investigator@forensiq.lab"
                {...register('email')}
                className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
              />
              {errors.email && (
                <p className="text-body-sm text-danger">{errors.email.message}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-label-lg text-on-surface">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  {...register('password')}
                  className="w-full pl-3 pr-10 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-md text-on-surface-muted hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-body-sm text-danger">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <LockOpen className="w-4 h-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Signing in...' : 'Sign in'}</span>
            </button>
          </form>

          <p className="text-body-sm text-on-surface-muted text-center mt-5">
            New investigator?{' '}
            <Link to="/register" className="text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </section>

        <div className="flex items-center justify-center gap-2 text-on-surface-muted">
          <Verified className="w-4 h-4 text-success" aria-hidden="true" />
          <span className="font-mono text-mono-sm">SHA-256 Custody Ledger · Tamper-Evident</span>
        </div>
      </div>
    </main>
  );
}
