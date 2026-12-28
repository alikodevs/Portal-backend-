type Task = { id: string; title: string; why?: string | null; due_date?: string | null; status: string };
type Invoice = { id: string; due_date?: string | null; status: string | null };
type Appointment = { id: string; date_time: string; status: string | null };
export function clientNextAction(tasks: Task[], invoices: Invoice[], appointments: Appointment[], hasMatter: boolean, now = Date.now()) {
  const open = tasks.filter(t => ['open', 'needs_changes'].includes(t.status)).sort((a,b) => (a.due_date ? Date.parse(a.due_date) : Infinity) - (b.due_date ? Date.parse(b.due_date) : Infinity));
  const overdue = open.find(t => t.due_date && Date.parse(t.due_date) < now);
  if (overdue) return { title: overdue.title, why: overdue.why, href: '/client/todo' };
  const invoice = invoices.find(i => ['DUE','OVERDUE'].includes(i.status ?? '') && i.due_date && Date.parse(i.due_date) <= now + 3*86400000);
  if (invoice) return { title: 'Your next payment is due', why: 'Review your invoice and pay securely.', href: '/client/billing' };
  const appointment = appointments.find(a => a.status === 'BOOKED' && Date.parse(a.date_time) >= now && Date.parse(a.date_time) <= now + 48*3600000);
  if (appointment) return { title: 'Get ready for your appointment', why: 'Review the date and your appointment details.', href: '/client/appointments' };
  if (open[0]) return { title: open[0].title, why: open[0].why, href: '/client/todo' };
  return hasMatter ? { title: 'Your legal team is working on your case', why: 'Check your case for the latest update.', href: '/client/cases' } : { title: 'Tell us what you need help with', why: 'Share a few details with your legal team.', href: '/client/get-started' };
}