import { useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { readCheckoutStatus, startCheckout, type CheckoutKind } from './checkout';

export function useCheckout(kind: CheckoutKind) {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const handled = useRef(false);
  const { mutate: check, isPending: checking } = useMutation({
    mutationFn: (id: string) => readCheckoutStatus(kind, id),
    onSuccess: (paid) => toast({
      title: paid ? 'Payment confirmed' : 'Payment pending',
      description: paid ? 'Your account has been updated.' : 'Please check again before making another payment.',
    }),
    onError: () => toast({ title: 'Could not confirm payment', description: 'Check your account before retrying.', variant: 'destructive' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [kind === 'invoice' ? 'client-invoices' : 'client-appointments'] }),
  });

  useEffect(() => {
    if (!params.has('paid') && !params.has('canceled')) {
      handled.current = false;
      return;
    }
    if (handled.current) return;
    handled.current = true;
    if (params.get('canceled') === '1') toast({ title: 'Payment canceled' });
    else if (params.get('paid') === '1') check(params.get(kind) ?? '');
    const next = new URLSearchParams(params);
    for (const key of ['paid', 'canceled', 'session_id', kind]) next.delete(key);
    setParams(next, { replace: true });
  }, [check, kind, params, setParams, toast]);

  const checkout = useMutation({
    mutationFn: (id: string) => startCheckout(kind, id),
    retry: false,
    onError: (error) => toast({ title: 'Could not start checkout', description: error.message, variant: 'destructive' }),
  });
  return {
    start: (id: string) => checkout.mutate(id, { onSuccess: (url) => window.location.assign(url) }),
    payingId: checkout.isPending ? checkout.variables : null,
    busy: checking || checkout.isPending,
  };
}
