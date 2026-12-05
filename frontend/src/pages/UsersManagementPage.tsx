import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { extractApiError } from '@/api/client';
import { createUserApi, listUsersApi, updateUserApi } from '@/api/users';
import { Modal } from '@/components/Modal';
import { TableSkeleton } from '@/components/Skeleton';
import { RoleBadge } from '@/components/StatusBadge';
import { useToast } from '@/hooks/useToast';
import { formatUtcTimestamp } from '@/lib/format';
import type { UserRole } from '@/types/api';

const createUserSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  role: z.enum(['investigator', 'supervisor', 'admin']),
});

type CreateUserForm = z.infer<typeof createUserSchema>;

export function UsersManagementPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);

  const { data: users = [], isLoading, error } = useQuery({
    queryKey: ['users'],
    queryFn: listUsersApi,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateUserForm>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { role: 'investigator' },
  });

  const createMutation = useMutation({
    mutationFn: createUserApi,
    onSuccess: (created) => {
      toast.success('User created', `${created.email} (${created.role})`);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      reset();
      setModalOpen(false);
    },
    onError: (err) => toast.error('Failed to create user', extractApiError(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      role,
      is_active,
    }: {
      id: string;
      role?: UserRole;
      is_active?: boolean;
    }) => updateUserApi(id, { role, is_active }),
    onSuccess: () => {
      toast.success('User updated');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error('Update failed', extractApiError(err)),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-headline-lg text-on-surface">User Management</h1>
          <p className="text-body-sm text-on-surface-muted mt-0.5">
            Administer investigator, supervisor, and administrator accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add User</span>
        </button>
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <div className="p-4 rounded-lg bg-danger-container border border-danger/40 text-on-danger-container">
          Failed to load users: {extractApiError(error)}
        </div>
      ) : (
        <div className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-high border-b border-outline-variant text-label-sm uppercase text-on-surface-muted">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created (UTC)</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-container-low">
                    <td className="py-3 px-4 text-body-md text-on-surface font-medium">
                      {u.name}
                    </td>
                    <td className="py-3 px-4 font-mono text-mono-sm text-on-surface-muted">
                      {u.email}
                    </td>
                    <td className="py-3 px-4">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-label-sm border ${
                          u.is_active
                            ? 'bg-success-container text-on-success-container border-success/30'
                            : 'bg-danger-container text-on-danger-container border-danger/40'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {formatUtcTimestamp(u.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <select
                          aria-label={`Change role for ${u.name}`}
                          value={u.role}
                          onChange={(e) =>
                            updateMutation.mutate({
                              id: u.id,
                              role: e.target.value as UserRole,
                            })
                          }
                          className="px-2 py-1 rounded-md bg-surface-container-low border border-outline text-label-sm text-on-surface"
                        >
                          <option value="investigator">investigator</option>
                          <option value="supervisor">supervisor</option>
                          <option value="admin">admin</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            updateMutation.mutate({ id: u.id, is_active: !u.is_active })
                          }
                          className="px-2.5 py-1 rounded-md bg-surface-container-high border border-outline text-label-sm text-on-surface hover:border-primary"
                        >
                          {u.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Platform User"
        description="Assign role privileges for a new forensic team member."
      >
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div>
            <label htmlFor="u-name" className="block text-label-lg text-on-surface mb-1">
              Full Name
            </label>
            <input
              id="u-name"
              type="text"
              {...register('name')}
              className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface"
            />
            {errors.name && <p className="text-body-sm text-danger mt-1">{errors.name.message}</p>}
          </div>

          <div>
            <label htmlFor="u-email" className="block text-label-lg text-on-surface mb-1">
              Email
            </label>
            <input
              id="u-email"
              type="email"
              {...register('email')}
              className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface"
            />
            {errors.email && (
              <p className="text-body-sm text-danger mt-1">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="u-password" className="block text-label-lg text-on-surface mb-1">
              Password
            </label>
            <input
              id="u-password"
              type="password"
              {...register('password')}
              className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface"
            />
            {errors.password && (
              <p className="text-body-sm text-danger mt-1">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="u-role" className="block text-label-lg text-on-surface mb-1">
              Role
            </label>
            <select
              id="u-role"
              {...register('role')}
              className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface"
            >
              <option value="investigator">investigator</option>
              <option value="supervisor">supervisor</option>
              <option value="admin">admin</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-md bg-surface-container-high border border-outline text-label-lg text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium"
            >
              {createMutation.isPending ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
