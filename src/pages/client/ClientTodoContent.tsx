import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { CheckSquare } from 'lucide-react';
import { useState } from 'react';

export default function ClientTodoContent() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const { toast } = useToast();
  const [done, setDone] = useState(false);
  const query = useQuery({ queryKey: ['client-actions', user?.id], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('client_tasks').select('*').order('due_date', { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data;
    }, refetchInterval: 15000 });
  const submit = useMutation({ mutationFn: async (id: string) => {
    const { error } = await supabase.from('client_tasks').update({ status: 'submitted' }).eq('id', id);
    if (error) throw error;
    const { error: auditError } = await supabase.rpc('log_audit', { _action: 'client_task.submitted', _entity_type: 'client_task', _entity_id: id });
    if (auditError) throw auditError;
  }, onSuccess: () => { cache.invalidateQueries({ queryKey: ['client-actions'] }); toast({ title: 'Sent to your legal team' }); },
    onError: () => { cache.invalidateQueries({ queryKey: ['client-actions'] }); toast({ title: 'Could not complete this update', variant: 'destructive' }); } });
  const paths: Record<string, string> = { upload: '/client/documents', pay: '/client/payments', form: '/client/intake', question: '/client/messages', review: '/client/documents', sign: '/client/messages', confirm: '/client/appointments' };
  return <section className="space-y-6">
    <h2 className="text-2xl font-bold text-foreground">To-Do</h2>
    <div className="flex gap-2"><Button variant={!done ? 'default' : 'outline'} onClick={() => setDone(false)}>Open</Button><Button variant={done ? 'default' : 'outline'} onClick={() => setDone(true)}>Done</Button></div>
    {query.isLoading && <Skeleton className="h-32 w-full" />}
    {query.isError && <div role="alert"><p>We couldn’t load your actions.</p><Button onClick={() => query.refetch()}>Try again</Button></div>}
    {!query.isLoading && !query.isError && !query.data?.filter(t => done ? t.status === 'done' : t.status !== 'done').length && <div className="space-y-3 border-t py-8"><CheckSquare className="h-8 w-8 text-accent"/><p>{done ? 'No completed actions yet.' : 'You have no open actions.'}</p><Button asChild variant="outline"><Link to="/client/messages">Message your legal team</Link></Button></div>}
    <ul className="divide-y">{query.data?.filter(t => done ? t.status === 'done' : t.status !== 'done').map(task => <li key={task.id} className="py-5 flex flex-col gap-3 md:flex-row md:justify-between">
      <div className="min-w-0"><h3 className="font-semibold break-words">{task.title}</h3><p className="text-muted-foreground">{task.why}</p><p className="text-sm">{task.status === 'needs_changes' ? 'Needs changes' : task.status === 'submitted' ? 'Waiting on firm' : task.status === 'done' ? 'Done' : 'Waiting on you'}{task.due_date ? ` · Due ${new Date(task.due_date).toLocaleDateString()}` : ''}</p>{task.reason && <p className="text-destructive">{task.reason}</p>}</div>
      {['open','needs_changes'].includes(task.status) && <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to={paths[task.type] || '/client/messages'}>Open</Link></Button>{task.type === 'review' && <Button disabled={submit.isPending} onClick={() => submit.mutate(task.id)}>Send for review</Button>}</div>}
    </li>)}</ul>
  </section>;
}