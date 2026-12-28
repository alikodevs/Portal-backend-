import { Link,useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useClientMatters } from '@/hooks/useClientData';
import { useSuiteConfiguration } from '@/hooks/useSuiteData';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
export default function ClientCaseContent(){
 const {id}=useParams(); const {data:matters=[],isLoading,error,refetch}=useClientMatters();const {data:config}=useSuiteConfiguration();
 const matter=matters.find(m=>m.id===id);
 const {data:events=[]}=useQuery({queryKey:['case-timeline',id],enabled:!!id,queryFn:async()=>{const r=await supabase.from('case_events').select('*').eq('matter_id',id??'').order('event_date',{ascending:false});if(r.error)throw r.error;return r.data;}});
 if(isLoading)return <Skeleton className="h-64"/>; if(error)return <div role="alert"><p>We couldn’t load your cases.</p><Button onClick={()=>refetch()}>Try again</Button></div>;
 if(!id)return <section className="space-y-4"><h1 className="text-2xl">My Case</h1>{matters.map(m=><Link className="block border-b py-5 font-medium hover:text-accent" key={m.id} to={`/client/case/${m.id}`}>{m.title}</Link>)}{!matters.length&&<Button asChild><Link to="/client/get-started">Get started</Link></Button>}</section>;
 if(!matter)return <section><h1>Case not available</h1><Button asChild variant="outline"><Link to="/client/cases">Your cases</Link></Button></section>;
 const stages=config?.stages.filter(s=>s.matter_type_id===matter.matter_type_id)??[]; const active=stages.findIndex(s=>s.key===matter.current_stage_key);
 return <section className="space-y-6 max-w-5xl"><header><p className="text-sm text-muted-foreground">{matter.matter_number??'My Case'}</p><h1 className="text-2xl">{matter.title}</h1><p className="text-sm text-muted-foreground">Opened {new Date(matter.created_at??'').toLocaleDateString()}</p></header><nav className="flex flex-wrap gap-2">{[['Documents','documents'],['Billing','billing'],['Messages','messages'],['To-Do','todo']].map(([label,path])=><Button asChild variant="outline" key={path}><Link to={`/client/${path}?matter=${matter.id}`}>{label}</Link></Button>)}</nav><ol className="grid gap-3 md:grid-cols-4">{stages.map((s,i)=><li key={s.id} className={`border-l-2 p-3 ${i<=Math.max(0,active)?'border-accent':'border-border'}`}><p className="font-medium">{s.client_name}</p><p className="text-xs text-muted-foreground">{s.client_explainer}</p><p className="text-xs mt-2">{i<active?'Done':i===Math.max(0,active)?'In progress':'Not started'}</p></li>)}</ol><section className="border-y py-6"><h2 className="text-xl mb-2">Right now</h2><p>{matter.right_now_text??'Your legal team is reviewing your case.'}</p>{matter.right_now_updated_at&&<p className="text-xs text-muted-foreground mt-2">Updated {new Date(matter.right_now_updated_at).toLocaleString()}</p>}</section><section><h2 className="text-xl mb-4">Timeline</h2>{events.map(e=><div key={e.id} className="border-b py-4"><p className="font-medium">{e.title}</p><p className="text-muted-foreground">{e.description}</p><time className="text-xs">{new Date(e.event_date).toLocaleString()} · {e.actor==='firm'?'Your legal team':e.actor}</time></div>)}</section></section>;
}
