import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useMatters } from '@/hooks/useStaffData';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';

export default function ClientActionManager() {
  const { data: matters } = useMatters();
  const { toast } = useToast();
  const cache = useQueryClient();
  const [matterId, setMatterId] = useState('');
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [type, setType] = useState('upload');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const actions = useQuery({ queryKey: ['staff-client-actions'], queryFn: async () => {
    const { data, error } = await supabase.from('client_tasks').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }, refetchInterval: 15000 });
  async function create() {
    const matter = matters?.find(m => m.id === matterId);
    if (!matter?.client_id || !title.trim()) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.from('client_tasks').insert({ tenant_id: matter.tenant_id, client_id: matter.client_id, matter_id: matter.id, title: title.trim(), why: why.trim(), type }).select('id').single();
      if (error) throw error;
      const audit = await supabase.rpc('log_audit', { _action: 'client_task.created', _entity_type: 'client_task', _entity_id: data.id });
      if (audit.error) throw audit.error;
      setTitle(''); setWhy(''); cache.invalidateQueries({ queryKey: ['staff-client-actions'] });
      toast({ title: 'Action sent to the client portal' });
    } catch { toast({ title: 'Could not complete this request', variant: 'destructive' }); cache.invalidateQueries({ queryKey: ['staff-client-actions'] }); }
    finally { setBusy(false); }
  }
  async function review(id: string, status: 'done' | 'needs_changes') {
    if (status === 'needs_changes' && !reason.trim()) { toast({ title: 'Enter a reason for the client', variant: 'destructive' }); return; }
    setBusy(true);
    const { error } = await supabase.from('client_tasks').update({ status, reason: status === 'needs_changes' ? reason.trim() : null, completed_at: status === 'done' ? new Date().toISOString() : null }).eq('id', id);
    if (!error) await supabase.rpc('log_audit', { _action: `client_task.${status}`, _entity_type: 'client_task', _entity_id: id });
    setBusy(false); cache.invalidateQueries({ queryKey: ['staff-client-actions'] });
    toast({ title: error ? 'Could not update action' : 'Client action updated', variant: error ? 'destructive' : 'default' });
  }
  return <section className="space-y-4 border-t pt-6">
    <h3 className="text-xl font-semibold">Client actions</h3>
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="action-case">Case</Label><Select value={matterId} onValueChange={setMatterId}><SelectTrigger id="action-case"><SelectValue placeholder="Choose a client case" /></SelectTrigger><SelectContent>{matters?.filter(m => m.client_id).map(m => <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="action-type">Action</Label><Select value={type} onValueChange={setType}><SelectTrigger id="action-type"><SelectValue /></SelectTrigger><SelectContent>{['upload','review','form','question','confirm'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="action-title">Title</Label><Input id="action-title" value={title} maxLength={200} onChange={e => setTitle(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="action-why">Why it is needed</Label><Input id="action-why" value={why} maxLength={1000} onChange={e => setWhy(e.target.value)} /></div>
    </div>
    <Button disabled={busy || !matterId || !title.trim()} onClick={create}>Send client action</Button>
    {actions.isError && <p role="alert">Client actions could not be loaded.</p>}
    <ul className="divide-y">{actions.data?.map(action => <li key={action.id} className="py-3 flex flex-wrap items-center gap-3"><span className="flex-1 min-w-0 break-words">{action.title} · {action.status}</span>{action.status === 'submitted' && <><Button disabled={busy} onClick={() => review(action.id, 'done')}>Approve</Button><Button variant="outline" disabled={busy} onClick={() => review(action.id, 'needs_changes')}>Needs changes</Button></>}</li>)}</ul>
    <Label htmlFor="action-reason">Reason for requested changes</Label><Textarea id="action-reason" value={reason} onChange={e => setReason(e.target.value)} />
  </section>;
}