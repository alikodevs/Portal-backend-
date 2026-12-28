import httpClient from './apiClient';

export interface DashboardStats {
  todayAppointments: number;
  actualTodayAppointments?: number;
  openTasks: number;
  openMatters: number;
  newLeads: number;
  pendingDocs: number;
  unpaidInvoices: number;
}

export interface KpiCardData {
  value: number | string;
  delta: string;
  footer: string;
  sparkline: string;
}

export interface TrendMonthData {
  label: string;
  matters: number;
  consultations: number;
  retained: number;
}

export interface WorkQueueData {
  totalWaiting: number;
  consultRequests: number;
  documentsToReview: number;
  tasksDueThisWeek: number;
  newLeads: number;
  onTrackRate: number;
}

export interface UpcomingConsultationItem {
  id: string;
  dayName: string;
  dayNum: string;
  color: string;
  name: string;
  service: string;
  time: string;
  mode: string;
}

export interface CaseloadData {
  total: number;
  immiCount: number;
  immiPct: number;
  injuryCount: number;
  injuryPct: number;
}

export interface UpcomingDeadlineItem {
  id: string;
  title: string;
  dateStr: string;
  urgency: string;
  barColor: string;
  badgeStyle: string;
  dotColor: string;
}

export interface DashboardOverviewData {
  success: boolean;
  timeframe: string;
  periodLabel: string;
  kpis: {
    activeMatters: KpiCardData;
    awaitingReview: KpiCardData;
    tasksDue: KpiCardData;
    collectedRevenue: KpiCardData;
  };
  trend: TrendMonthData[];
  queue: WorkQueueData;
  upcomingConsultations: UpcomingConsultationItem[];
  caseload: CaseloadData;
  upcomingDeadlines: UpcomingDeadlineItem[];
}

export const dashboardService = {
  getOverview: (timeframe = '30d', signal?: AbortSignal) =>
    httpClient.get<DashboardOverviewData>('/dashboard/overview', { timeframe }, { signal }),
  getStats: (signal?: AbortSignal) => httpClient.get<DashboardStats>('/dashboard/stats', undefined, { signal }),
  getTodaysAppointments: () => httpClient.get<any[]>('/dashboard/todays-appointments'),
  getRecentActivity: () => httpClient.get<any[]>('/dashboard/activity'),
};

export default dashboardService;
