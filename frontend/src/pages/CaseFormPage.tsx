import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FolderPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { createCaseApi } from '@/api/cases';
import { extractApiError } from '@/api/client';
import { listUsersApi } from '@/api/users';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/hooks/useToast';

const caseSchema = z.object({
  case_number: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || v.length >= 3, 'Case number must be at least 3 characters'),
  title: z.string().min(3, 'Title must be at least 3 characters').max(255),
  description: z.string().max(5000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  assigned_to: z.string().optional(),
});

type CaseFormValues = z.infer<typeof caseSchema>;

export function CaseFormPage() {
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  const isAdmin = hasRole('admin');
  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: listUsersApi,
    enabled: isAdmin,
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CaseFormValues>({
    resolver: zodResolver(caseSchema),
    defaultValues: {
      priority: 'medium',
    },
  });

  const mutation = useMutation({
    mutationFn: (values: CaseFormValues) =>
      createCaseApi({
        case_number: values.case_number?.trim() || undefined,
        title: values.title.trim(),
        description: values.description?.trim() || '',
        priority: values.priority,
        assigned_to: values.assigned_to?.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success('Case created', `${created.case_number} is now open.`);
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/cases/${created.id}`);
    },
    onError: (err) => {
      toast.error('Failed to create case', extractApiError(err));
    },
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/cases"
          className="p-2 rounded-md bg-surface-container border border-outline-variant text-on-surface-muted hover:text-on-surface"
          aria-label="Back to cases"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-headline-lg text-on-surface">Create Forensic Case</h1>
          <p className="text-body-sm text-on-surface-muted">
            Critical cases automatically trigger n8n security incident alerts.
          </p>
        </div>
      </div>

      <section className="bg-surface-container border border-outline-variant rounded-lg p-6">
        <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="case_number" className="block text-label-lg text-on-surface mb-1">
                Case Number (optional)
              </label>
              <input
                id="case_number"
                type="text"
                placeholder="Auto-generated if blank (e.g. FIQ-2026-020)"
                {...register('case_number')}
                className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline font-mono text-mono-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.case_number && (
                <p className="text-body-sm text-danger mt-1">{errors.case_number.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="priority" className="block text-label-lg text-on-surface mb-1">
                Priority
              </label>
              <select
                id="priority"
                {...register('priority')}
                className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="title" className="block text-label-lg text-on-surface mb-1">
              Case Title
            </label>
            <input
              id="title"
              type="text"
              placeholder="e.g. Compromised Bastion SSH Key Exfiltration"
              {...register('title')}
              className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {errors.title && (
              <p className="text-body-sm text-danger mt-1">{errors.title.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="description" className="block text-label-lg text-on-surface mb-1">
              Incident Description
            </label>
            <textarea
              id="description"
              rows={4}
              placeholder="Summarize initial scope, affected hosts, and preservation notes..."
              {...register('description')}
              className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {isAdmin && users && (
            <div>
              <label htmlFor="assigned_to" className="block text-label-lg text-on-surface mb-1">
                Assign Investigator (optional)
              </label>
              <select
                id="assigned_to"
                {...register('assigned_to')}
                className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Assign to myself</option>
                {users
                  .filter((u) => u.is_active)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Link
              to="/cases"
              className="px-4 py-2 rounded-md bg-surface-container-high border border-outline text-label-lg text-on-surface"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90 disabled:opacity-50"
            >
              <FolderPlus className="w-4 h-4" />
              <span>{mutation.isPending ? 'Creating...' : 'Create Case'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
