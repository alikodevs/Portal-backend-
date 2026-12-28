type Row = Record<string, any>;
type Sources = {
  matters: Row[];
  appointments: Row[];
  tasks: Row[];
  invoices: Row[];
  clients: Row[];
  leads: Row[];
  documents: Row[];
};
const day = 86400000;
const date = (value: string) => Date.parse(value);
const sum = (rows: Row[]) => rows.reduce((total, row) => total + Number(row.amount || 0), 0);
const percent = (count: number, total: number) => (total ? Math.round((count * 100) / total) : 0);

export function overview(s: Sources, timeframe: string, now = new Date()) {
  const { matters, appointments, tasks, invoices, clients, leads, documents } = s;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start =
    timeframe === 'today'
      ? today
      : timeframe === 'ytd'
        ? Date.UTC(now.getUTCFullYear(), 0, 1)
        : +now - (timeframe === '7d' ? 7 : 30) * day;
  const periodLabel =
    timeframe === 'today'
      ? 'today'
      : timeframe === 'ytd'
        ? 'this year'
        : timeframe === '7d'
          ? 'in the last 7 days'
          : 'in the last 30 days';
  const duration = Math.max(1, +now - start);
  const active = matters.filter((m) => m.stage !== 'CLOSED');
  const open = tasks.filter((t) => t.status !== 'DONE');
  const overdue = open.filter((t) => t.status === 'OVERDUE' || date(t.dueDate) < +now);
  const pending = documents.filter((d) => d.status === 'PENDING');
  const requests = appointments.filter((a) => a.status === 'REQUESTED');
  const unseen = leads.filter((l) => l.status === 'NEW');
  const unpaid = invoices.filter((i) => ['DUE', 'OVERDUE'].includes(i.status));
  const paid = invoices.filter((i) => i.status === 'PAID');
  const thisWeek = open.filter((t) => date(t.dueDate) >= today && date(t.dueDate) < today + 7 * day);
  const review = [...requests, ...pending];
  const inPeriod = (rows: Row[], field = 'createdAt') =>
    rows.filter((r) => date(r[field]) >= start && date(r[field]) <= +now);
  function card(rows: Row[], value: number, footer: string, revenue = false) {
    const key = revenue ? 'paidAt' : 'createdAt';
    const totals = Array<number>(7).fill(0);
    let current = 0,
      previous = 0;
    for (const row of rows) {
      const timestamp = date(row[key]);
      const amount = revenue ? Number(row.amount) : 1;
      if (timestamp >= start && timestamp <= +now) {
        current += amount;
        totals[Math.min(6, Math.floor(((timestamp - start) / duration) * 7))] += amount;
      } else if (timestamp >= start - duration && timestamp < start) previous += amount;
    }
    const delta = previous ? Math.round(((current - previous) * 100) / previous) : current ? 100 : 0;
    const peak = Math.max(1, ...totals);
    const sparkline = totals
      .map((n, i) => (i ? 'L' : 'M') + i * 20 + ' ' + Math.round(28 - (n * 26) / peak))
      .join(' ');
    return { value, footer, sparkline, delta: (delta > 0 ? '+' : '') + delta + '%' };
  }
  const trend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
    const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const during = (v: string) => date(v) >= +d && date(v) < end;
    const created = matters.filter((m) => during(m.createdAt));
    return {
      label: d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
      matters: created.length,
      retained: created.filter((m) => m.stage !== 'INTAKE').length,
      consultations: appointments.filter((a) => during(a.dateTime)).length,
      revenue: sum(paid.filter((i) => during(i.paidAt))),
    };
  });
  const immiCount = active.filter((m) =>
    ['GREEN_CARD', 'CITIZENSHIP', 'TPS', 'FAMILY_PETITION', 'ASYLUM', 'OTHER_IMMIGRATION'].includes(m.caseType),
  ).length;
  const injuryCount = active.filter((m) => m.caseType === 'PERSONAL_INJURY').length;
  const familyCount = active.filter((m) =>
    ['FAMILY_LAW', 'DIVORCE', 'CHILD_CUSTODY', 'CHILD_SUPPORT', 'ADOPTION'].includes(m.caseType),
  ).length;
  const total = active.length;
  const clientNames = new Map(clients.map((c) => [c.id, c.fullName]));
  const upcomingConsultations = appointments
    .filter((a) => date(a.dateTime) >= +now && ['BOOKED', 'CONFIRMED'].includes(a.status))
    .sort((a, b) => date(a.dateTime) - date(b.dateTime))
    .slice(0, 5)
    .map((a) => {
      const d = new Date(a.dateTime);
      return {
        id: a.id,
        dayName: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        dayNum: String(d.getUTCDate()),
        color: 'bg-blue-100',
        name: clientNames.get(a.clientId) || a.lead?.fullName || 'Consultation',
        service: a.applicationType,
        time: d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }),
        mode: a.consultationType,
      };
    });
  const upcomingDeadlines = open
    .filter((t) => t.dueDate)
    .sort((a, b) => date(a.dueDate) - date(b.dueDate))
    .slice(0, 5)
    .map((t) => {
      const late = date(t.dueDate) < +now;
      return {
        id: t.id,
        title: t.title,
        dateStr: t.dueDate.slice(0, 10),
        urgency: late ? 'Overdue' : t.priority,
        barColor: late ? 'bg-red-500' : 'bg-blue-500',
        badgeStyle: late ? 'text-red-700' : 'text-blue-700',
      };
    });
  const todayAppointments = appointments.filter(
    (a) => date(a.dateTime) >= today && date(a.dateTime) < today + day && a.status !== 'CANCELLED',
  ).length;
  return {
    success: true,
    timeframe,
    periodLabel,
    mattersCount: matters.length,
    appointmentsCount: appointments.length,
    tasksCount: tasks.length,
    invoicesCount: invoices.length,
    clientsCount: clients.length,
    stats: {
      todayAppointments,
      actualTodayAppointments: todayAppointments,
      openTasks: open.length,
      openMatters: total,
      newLeads: unseen.length,
      pendingDocs: pending.length,
      unpaidInvoices: unpaid.length,
    },
    kpis: {
      activeMatters: card(matters, total, inPeriod(matters).length + ' opened ' + periodLabel),
      awaitingReview: card(
        review,
        review.length,
        pending.length + ' documents, ' + requests.length + ' consultation requests',
      ),
      tasksDue: card(open, open.length, overdue.length + ' overdue'),
      collectedRevenue: card(paid, sum(inPeriod(paid, 'paidAt')), unpaid.length + ' open invoices', true),
    },
    trend,
    queue: {
      totalWaiting: review.length + thisWeek.length + unseen.length,
      consultRequests: requests.length,
      documentsToReview: pending.length,
      tasksDueThisWeek: thisWeek.length,
      newLeads: unseen.length,
      onTrackRate: open.length ? 100 - percent(overdue.length, open.length) : 100,
    },
    caseload: {
      total,
      immiCount,
      immiPct: percent(immiCount, total),
      injuryCount,
      injuryPct: percent(injuryCount, total),
      familyCount,
      familyPct: percent(familyCount, total),
    },
    upcomingConsultations,
    upcomingDeadlines,
  };
}
