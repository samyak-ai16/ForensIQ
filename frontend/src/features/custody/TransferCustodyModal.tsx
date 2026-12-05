import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { extractApiError } from '@/api/client';
import { transferCustodyApi } from '@/api/evidence';
import { Modal } from '@/components/Modal';
import { useToast } from '@/hooks/useToast';

const transferSchema = z.object({
  to_user_id: z.string().uuid('Enter a valid target custodian UUID'),
  reason: z.string().min(3, 'Reason must be at least 3 characters').max(500),
});

type TransferFormValues = z.infer<typeof transferSchema>;

interface TransferCustodyModalProps {
  open: boolean;
  onClose: () => void;
  evidenceId: string;
  caseId?: string;
  filename: string;
}

export function TransferCustodyModal({
  open,
  onClose,
  evidenceId,
  caseId,
  filename,
}: TransferCustodyModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TransferFormValues>({
    resolver: zodResolver(transferSchema),
  });

  const mutation = useMutation({
    mutationFn: (values: TransferFormValues) => transferCustodyApi(evidenceId, values),
    onSuccess: () => {
      toast.success('Custody transferred', `Recorded transfer for ${filename}`);
      queryClient.invalidateQueries({ queryKey: ['evidence', evidenceId, 'custody'] });
      if (caseId) {
        queryClient.invalidateQueries({ queryKey: ['cases', caseId] });
      }
      reset();
      onClose();
    },
    onError: (err) => {
      toast.error('Transfer failed', extractApiError(err));
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transfer Custody"
      description={`Approve and record an immutable custody handoff for ${filename}.`}
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div>
          <label htmlFor="to_user_id" className="block text-label-lg text-on-surface mb-1">
            Target Custodian User ID (UUID)
          </label>
          <input
            id="to_user_id"
            type="text"
            placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
            {...register('to_user_id')}
            className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline font-mono text-mono-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {errors.to_user_id && (
            <p className="text-body-sm text-danger mt-1">{errors.to_user_id.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="reason" className="block text-label-lg text-on-surface mb-1">
            Transfer Reason
          </label>
          <textarea
            id="reason"
            rows={3}
            placeholder="e.g. Escalated to Lab Supervisor for memory image verification"
            {...register('reason')}
            className="w-full px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {errors.reason && (
            <p className="text-body-sm text-danger mt-1">{errors.reason.message}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-surface-container-high border border-outline text-label-lg text-on-surface hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="px-4 py-2 rounded-md bg-primary text-on-primary text-label-lg font-medium hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {mutation.isPending ? 'Recording...' : 'Confirm Transfer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
