import { Badge } from '@/components/ui/badge';
export default function StatusChip({status}:{status:string}) {
 const label = ({open:'Waiting on you',submitted:'Waiting on firm',done:'Done',needs_changes:'Needs changes',PENDING:'Waiting on firm',APPROVED:'Done',NEEDS_REVISION:'Needs changes'} as Record<string,string>)[status] ?? status;
 return <Badge variant={label==='Done'?'success':label==='Needs changes'?'destructive':'outline'}>{label}</Badge>;
}