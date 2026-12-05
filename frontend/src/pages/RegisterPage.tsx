import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { extractApiError } from '@/api/client';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/hooks/useToast';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await registerAccount(values);
      toast.success('Account created', 'Sign in with your new investigator credentials.');
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Registration failed'));
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-surface text-on-surface">
      <div className="w-full max-w-md flex flex-col gap-6">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-lg bg-primary-container border border-primary/40 flex items-center justify-center text-primary">
            <ShieldCheck className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-headline-lg text-on-surface tracking-tight">ForensIQ</h1>
        </div>

        <section className="bg-surface-container border border-outline-variant rounded-lg p-6">
          <header className="mb-5">
            <h2 className="text-headline-md text-on-surface">Register Investigator Account</h2>
            <p className="text-body-sm text-on-surface-muted mt-1">
              Self-registered accounts start with the investigator role.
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
            <div>
              <label htmlFor="reg-name" className="block text-label-lg text-on-surface mb-1">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                {...register('name')}
                className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.name && <p className="text-body-sm text-danger mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-label-lg text-on-surface mb-1">
                Work email
              </label>
              <input
                id="reg-email"
                type="email"
                {...register('email')}
                className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.email && <p className="text-body-sm text-danger mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-label-lg text-on-surface mb-1">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                {...register('password')}
                className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.password && (
                <p className="text-body-sm text-danger mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90 disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isSubmitting ? 'Creating account...' : 'Create account'}</span>
            </button>
          </form>

          <p className="text-body-sm text-on-surface-muted text-center mt-5">
            Already have access?{' '}
            <Link to="/login" className="text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
