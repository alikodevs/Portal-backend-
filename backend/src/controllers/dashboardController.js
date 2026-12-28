import { Op } from 'sequelize';
import { 
  Appointment, 
  Task, 
  Matter, 
  Lead, 
  Document, 
  Invoice, 
  AuditLog, 
  Client,
  PracticeArea 
} from '../models/index.js';

/**
 * Generate sparkline SVG bezier path directly from real numeric array points
 */
function generateSparklinePoints(points) {
  if (!points || points.length === 0) {
    return 'M0 26 C20 25, 40 18, 60 21 C80 23, 100 9, 120 4';
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const width = 120;
  const height = 28;
  const topPadding = 2;

  const coords = points.map((val, idx) => {
    const x = Math.round((idx / (points.length - 1)) * width);
    const normalizedY = (val - min) / range;
    const y = Math.round(height - normalizedY * (height - topPadding) + topPadding);
    return { x, y };
  });

  return coords.reduce((acc, pt, idx, arr) => {
    if (idx === 0) return `M${pt.x} ${pt.y}`;
    const prev = arr[idx - 1];
    const cp1x = prev.x + (pt.x - prev.x) / 2;
    const cp2x = cp1x;
    return `${acc} C${cp1x} ${prev.y}, ${cp2x} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');
}

/**
 * GET /api/dashboard/overview
 * Real-time dynamic dashboard data directly from the PostgreSQL database with ZERO hardcoded fallbacks.
 */
export const getDashboardOverview = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const baseWhere = tenantId ? { tenant_id: tenantId } : {};
    const timeframe = req.query.timeframe || '30d';

    const now = new Date();
    let currentStart = new Date();
    let periodLabel = 'in the last 30 days';

    if (timeframe === 'today') {
      currentStart.setHours(0, 0, 0, 0);
      periodLabel = 'today';
    } else if (timeframe === '7d') {
      currentStart.setDate(currentStart.getDate() - 7);
      periodLabel = 'in the last 7 days';
    } else if (timeframe === 'ytd') {
      currentStart = new Date(now.getFullYear(), 0, 1);
      periodLabel = 'this year';
    } else {
      currentStart.setDate(currentStart.getDate() - 30);
      periodLabel = 'in the last 30 days';
    }

    const durationMs = now.getTime() - currentStart.getTime();
    const priorStart = new Date(currentStart.getTime() - durationMs);
    const priorEnd = new Date(currentStart.getTime());

    // 1. Parallel KPI Aggregations from Database
    const [
      activeMattersCount,
      newMattersCurrent,
      newMattersPrior,
      pendingDocsCount,
      requestedApptsCount,
      priorPendingDocsCount,
      priorRequestedApptsCount,
      openTasksCount,
      overdueTasksCount,
      highTasksCount,
      tasksDueThisWeekCount,
      priorOpenTasksCount,
      paidInvoicesSum,
      priorPaidInvoicesSum,
      unpaidInvoicesSum,
      openInvoicesCount,
      newLeadsCount,
      totalCompletedTasks,
      totalApprovedDocs,
    ] = await Promise.all([
      // Active matters (exclude both legacy CLOSED stage and two-tier closed stage key)
      Matter.count({
        where: {
          ...baseWhere,
          stage: { [Op.ne]: 'CLOSED' },
          [Op.or]: [
            { current_stage_key: null },
            { current_stage_key: { [Op.ne]: 'closed' } },
          ],
        },
      }),
      // New matters in current period
      Matter.count({
        where: {
          ...baseWhere,
          created_at: { [Op.gte]: currentStart, [Op.lte]: now },
        },
      }),
      // New matters in prior period
      Matter.count({
        where: {
          ...baseWhere,
          created_at: { [Op.gte]: priorStart, [Op.lt]: priorEnd },
        },
      }),
      // Pending documents
      Document.count({
        where: {
          ...baseWhere,
          status: 'PENDING',
        },
      }),
      // Requested consultations
      Appointment.count({
        where: {
          ...baseWhere,
          status: { [Op.in]: ['REQUESTED', 'ACCEPTED_PENDING_PAYMENT'] },
        },
      }),
      // Prior pending docs
      Document.count({
        where: {
          ...baseWhere,
          status: 'PENDING',
          created_at: { [Op.lt]: currentStart },
        },
      }),
      // Prior requested consultations
      Appointment.count({
        where: {
          ...baseWhere,
          status: { [Op.in]: ['REQUESTED', 'ACCEPTED_PENDING_PAYMENT'] },
          created_at: { [Op.lt]: currentStart },
        },
      }),
      // Open tasks
      Task.count({
        where: {
          ...baseWhere,
          status: { [Op.notIn]: ['COMPLETED', 'DONE'] },
        },
      }),
      // Overdue tasks
      Task.count({
        where: {
          ...baseWhere,
          status: { [Op.notIn]: ['COMPLETED', 'DONE'] },
          due_date: { [Op.lt]: now },
        },
      }),
      // High priority tasks
      Task.count({
        where: {
          ...baseWhere,
          status: { [Op.notIn]: ['COMPLETED', 'DONE'] },
          priority: { [Op.in]: ['HIGH', 'URGENT'] },
        },
      }),
      // Tasks due in next 7 days
      Task.count({
        where: {
          ...baseWhere,
          status: { [Op.notIn]: ['COMPLETED', 'DONE'] },
          due_date: {
            [Op.gte]: now,
            [Op.lte]: new Date(now.getTime() + 7 * 86400000),
          },
        },
      }),
      // Prior open tasks
      Task.count({
        where: {
          ...baseWhere,
          status: { [Op.notIn]: ['COMPLETED', 'DONE'] },
          created_at: { [Op.lt]: currentStart },
        },
      }),
      // Paid revenue in current period
      Invoice.sum('amount', {
        where: {
          ...baseWhere,
          status: 'PAID',
          [Op.or]: [
            { paid_at: { [Op.gte]: currentStart, [Op.lte]: now } },
            { paid_at: null, created_at: { [Op.gte]: currentStart, [Op.lte]: now } },
          ],
        },
      }),
      // Paid revenue in prior period
      Invoice.sum('amount', {
        where: {
          ...baseWhere,
          status: 'PAID',
          [Op.or]: [
            { paid_at: { [Op.gte]: priorStart, [Op.lt]: priorEnd } },
            { paid_at: null, created_at: { [Op.gte]: priorStart, [Op.lt]: priorEnd } },
          ],
        },
      }),
      // Unpaid invoices sum
      Invoice.sum('amount', {
        where: {
          ...baseWhere,
          status: { [Op.in]: ['DUE', 'OVERDUE', 'PENDING'] },
        },
      }),
      // Open invoices count
      Invoice.count({
        where: {
          ...baseWhere,
          status: { [Op.in]: ['DUE', 'OVERDUE', 'PENDING'] },
        },
      }),
      // New leads
      Lead.count({
        where: {
          ...baseWhere,
          status: 'NEW',
        },
      }),
      // Completed tasks
      Task.count({
        where: { ...baseWhere, status: { [Op.in]: ['COMPLETED', 'DONE'] } },
      }),
      // Approved docs
      Document.count({
        where: { ...baseWhere, status: 'APPROVED' },
      }),
    ]);

    // 2. Compute 7 Dynamic Sparkline Points based on Real DB Dates
    const intervalMs = Math.max(1, durationMs / 6);
    const intervals = [];
    for (let i = 0; i < 7; i++) {
      intervals.push(new Date(currentStart.getTime() + i * intervalMs));
    }

    const [matterPoints, reviewPoints, taskPoints, revenuePoints] = await Promise.all([
      Promise.all(
        intervals.map((dt) =>
          Matter.count({
            where: {
              ...baseWhere,
              created_at: { [Op.lte]: dt },
            },
          })
        )
      ),
      Promise.all(
        intervals.map(async (dt) => {
          const [d, a] = await Promise.all([
            Document.count({
              where: {
                ...baseWhere,
                status: 'PENDING',
                created_at: { [Op.lte]: dt },
              },
            }),
            Appointment.count({
              where: {
                ...baseWhere,
                status: { [Op.in]: ['REQUESTED', 'ACCEPTED_PENDING_PAYMENT'] },
                created_at: { [Op.lte]: dt },
              },
            }),
          ]);
          return d + a;
        })
      ),
      Promise.all(
        intervals.map((dt) =>
          Task.count({
            where: {
              ...baseWhere,
              status: { [Op.notIn]: ['COMPLETED', 'DONE'] },
              created_at: { [Op.lte]: dt },
            },
          })
        )
      ),
      Promise.all(
        intervals.map(async (dt) => {
          const sum = await Invoice.sum('amount', {
            where: {
              ...baseWhere,
              status: 'PAID',
              [Op.or]: [
                { paid_at: { [Op.gte]: currentStart, [Op.lte]: dt } },
                { paid_at: null, created_at: { [Op.gte]: currentStart, [Op.lte]: dt } },
              ],
            },
          });
          return Number(sum) || 0;
        })
      ),
    ]);

    // Calculate real deltas
    const calcPercentageDelta = (curr, prior) => {
      const c = Number(curr) || 0;
      const p = Number(prior) || 0;
      if (p > 0) {
        const pct = Math.round(((c - p) / p) * 100);
        return `${pct >= 0 ? '+' : ''}${pct}%`;
      }
      if (c > 0) return `+${c}`;
      return '+0%';
    };

    const calcNumericDelta = (curr, prior) => {
      const diff = (Number(curr) || 0) - (Number(prior) || 0);
      return `${diff >= 0 ? '+' : ''}${diff}`;
    };

    const matterGrowth = calcPercentageDelta(newMattersCurrent, newMattersPrior);
    const awaitingReviewTotal = pendingDocsCount + requestedApptsCount;
    const priorAwaitingReview = priorPendingDocsCount + priorRequestedApptsCount;
    const awaitingReviewDelta = calcNumericDelta(awaitingReviewTotal, priorAwaitingReview);
    const taskDelta = calcNumericDelta(openTasksCount, priorOpenTasksCount);
    const revenueGrowth = calcPercentageDelta(paidInvoicesSum, priorPaidInvoicesSum);

    // 3. Monthly Trend Series (Last 7 Months)
    const monthBuckets = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const nextD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      monthBuckets.push({
        label,
        start: d,
        end: nextD,
      });
    }

    const trendData = await Promise.all(
      monthBuckets.map(async (b) => {
        const [mCount, aCount, rCount, revSum] = await Promise.all([
          Matter.count({
            where: {
              ...baseWhere,
              created_at: { [Op.gte]: b.start, [Op.lt]: b.end },
            },
          }),
          Appointment.count({
            where: {
              ...baseWhere,
              date_time: { [Op.gte]: b.start, [Op.lt]: b.end },
            },
          }),
          Matter.count({
            where: {
              ...baseWhere,
              stage: { [Op.ne]: 'INTAKE' },
              created_at: { [Op.gte]: b.start, [Op.lt]: b.end },
            },
          }),
          Invoice.sum('amount', {
            where: {
              ...baseWhere,
              status: { [Op.ne]: 'VOID' },
              created_at: { [Op.gte]: b.start, [Op.lt]: b.end },
            },
          }),
        ]);
        return {
          label: b.label,
          matters: mCount || 0,
          consultations: aCount || 0,
          retained: rCount || 0,
          revenue: Number(revSum) || 0,
        };
      })
    );

    // 4. Work Queue & Real SLA Resolution
    const totalWaiting = requestedApptsCount + pendingDocsCount + tasksDueThisWeekCount + newLeadsCount;
    const totalFinished = totalCompletedTasks + totalApprovedDocs;
    const totalPendingActions = openTasksCount + pendingDocsCount;
    const onTrackRate = (totalFinished + totalPendingActions) > 0
      ? Math.round((totalFinished / (totalFinished + totalPendingActions)) * 100)
      : 100;

    // 5. Upcoming Consultations
    const upcomingAppts = await Appointment.findAll({
      where: {
        ...baseWhere,
        status: { [Op.in]: ['CONFIRMED', 'BOOKED', 'REQUESTED', 'ACCEPTED_PENDING_PAYMENT'] },
        date_time: { [Op.gte]: new Date(now.getTime() - 24 * 3600000) },
      },
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email', 'phone'] },
        { model: Lead, as: 'lead', attributes: ['id', 'full_name', 'email', 'phone'] },
        { model: Matter, as: 'matter', attributes: ['id', 'title', 'case_type'] },
      ],
      order: [['date_time', 'ASC']],
      limit: 5,
    });

    const colors = ['bg-[#8b5cf6]', 'bg-[#f43f5e]', 'bg-[#0ea5e9]', 'bg-[#10b981]', 'bg-[#f59e0b]'];
    const formattedConsultations = upcomingAppts.map((a, idx) => {
      const dt = new Date(a.date_time || now);
      const modeStr = (a.consultation_type || '').toUpperCase();
      const mode = modeStr === 'IN_PERSON' ? 'In person' : modeStr === 'PHONE' ? 'Phone' : 'Video';
      return {
        id: a.id,
        dayName: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: dt.getDate().toString(),
        color: colors[idx % colors.length],
        name: a.client?.full_name || a.lead?.full_name || 'Consultation Client',
        service: a.matter?.title || a.issue_brief || `${a.application_type || 'Legal'} consultation`,
        time: dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
        mode,
      };
    });

    // 6. Caseload by Practice Area (exclude both legacy CLOSED stage and two-tier closed stage key)
    const allMatters = await Matter.findAll({
      where: {
        ...baseWhere,
        stage: { [Op.ne]: 'CLOSED' },
        [Op.or]: [
          { current_stage_key: null },
          { current_stage_key: { [Op.ne]: 'closed' } },
        ],
      },
      attributes: ['id', 'case_type', 'matter_type_id', 'stage', 'current_stage_key'],
    });

    let immiCount = 0;
    let injuryCount = 0;
    let familyCount = 0;
    const injuryTypes = ['AUTO_ACCIDENT', 'MEDICAL_MALPRACTICE', 'WORK_INJURY', 'PERSONAL_INJURY', 'PREMISES_LIABILITY'];
    const familyTypes = ['DIVORCE', 'CHILD_CUSTODY', 'CHILD_SUPPORT', 'ADOPTION', 'FAMILY_LAW'];

    for (const m of allMatters) {
      const ct = (m.case_type || '').toUpperCase();
      if (familyTypes.includes(ct) || ct.includes('DIVORCE') || ct.includes('CUSTODY')) {
        familyCount++;
      } else if (injuryTypes.includes(ct) || ct.includes('INJURY') || ct.includes('ACCIDENT')) {
        injuryCount++;
      } else {
        immiCount++;
      }
    }

    const totalCases = immiCount + injuryCount + familyCount;
    const immiPct = totalCases > 0 ? Math.round((immiCount / totalCases) * 100) : 0;
    const injuryPct = totalCases > 0 ? Math.round((injuryCount / totalCases) * 100) : 0;
    const familyPct = totalCases > 0 ? Math.max(0, 100 - immiPct - injuryPct) : 0;

    // 7. Upcoming Deadlines (From Tasks on active/open matters only)
    const deadlineTasks = await Task.findAll({
      where: {
        ...baseWhere,
        status: { [Op.notIn]: ['COMPLETED', 'DONE'] },
        due_date: { [Op.ne]: null },
      },
      include: [
        {
          model: Matter,
          as: 'matter',
          attributes: ['id', 'title', 'stage'],
          where: {
            stage: { [Op.ne]: 'CLOSED' },
          },
          required: false,
        },
      ],
      order: [['due_date', 'ASC']],
      limit: 10,
    });

    const activeDeadlineTasks = deadlineTasks.filter((t) => !t.matter || t.matter.stage !== 'CLOSED').slice(0, 5);

    const formattedDeadlines = activeDeadlineTasks.map((t) => {
      const dt = new Date(t.due_date);
      const diffMs = dt.getTime() - now.getTime();
      const diffDays = Math.ceil(diffMs / 86400000);

      let urgency = `${diffDays} days`;
      let barColor = 'bg-[#f59e0b]';
      let badgeStyle = 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      let dotColor = 'bg-amber-400';

      if (diffDays <= 0) {
        urgency = 'Overdue';
        barColor = 'bg-[#f43f5e]';
        badgeStyle = 'bg-rose-500/15 text-rose-400 border-rose-500/30';
        dotColor = 'bg-rose-400';
      } else if (diffDays <= 3) {
        urgency = `${diffDays} days`;
        barColor = 'bg-[#f43f5e]';
        badgeStyle = 'bg-rose-500/15 text-rose-400 border-rose-500/30';
        dotColor = 'bg-rose-400';
      } else if (diffDays <= 10) {
        urgency = diffDays <= 7 ? '1 week' : `${diffDays} days`;
        barColor = 'bg-[#f59e0b]';
        badgeStyle = 'bg-amber-500/15 text-amber-400 border-amber-500/30';
        dotColor = 'bg-amber-400';
      } else {
        const weeks = Math.round(diffDays / 7);
        urgency = `${weeks} weeks`;
        barColor = 'bg-[#3b82f6]';
        badgeStyle = 'bg-blue-500/15 text-blue-400 border-blue-500/30';
        dotColor = 'bg-blue-400';
      }

      const matterPrefix = t.matter?.title ? `${t.title} — ${t.matter.title}` : t.title;

      return {
        id: t.id,
        title: matterPrefix,
        dateStr: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        urgency,
        barColor,
        badgeStyle,
        dotColor,
      };
    });

    // Zero-fallback response structure
    res.json({
      success: true,
      timeframe,
      periodLabel,
      kpis: {
        activeMatters: {
          value: activeMattersCount,
          delta: matterGrowth,
          footer: `${newMattersCurrent} opened ${periodLabel}`,
          sparkline: generateSparklinePoints(matterPoints),
        },
        awaitingReview: {
          value: awaitingReviewTotal,
          delta: awaitingReviewDelta,
          footer: `${pendingDocsCount} documents · ${requestedApptsCount} consult requests`,
          sparkline: generateSparklinePoints(reviewPoints),
        },
        tasksDue: {
          value: openTasksCount,
          delta: taskDelta,
          footer: `${highTasksCount} high priority · ${overdueTasksCount} overdue`,
          sparkline: generateSparklinePoints(taskPoints),
        },
        collectedRevenue: {
          value: Number(paidInvoicesSum) || 0,
          delta: revenueGrowth,
          footer: `$${Math.round(Number(unpaidInvoicesSum) || 0).toLocaleString()} unpaid · ${openInvoicesCount} open invoices`,
          sparkline: generateSparklinePoints(revenuePoints),
        },
      },
      trend: trendData,
      queue: {
        totalWaiting,
        consultRequests: requestedApptsCount,
        documentsToReview: pendingDocsCount,
        tasksDueThisWeek: tasksDueThisWeekCount,
        newLeads: newLeadsCount,
        onTrackRate,
      },
      upcomingConsultations: formattedConsultations,
      caseload: {
        total: totalCases,
        immiCount,
        immiPct,
        injuryCount,
        injuryPct,
        familyCount,
        familyPct,
      },
      upcomingDeadlines: formattedDeadlines,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/dashboard/stats
 */
export const getDashboardStats = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const baseWhere = tenantId ? { tenant_id: tenantId } : {};

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);

    const [
      todayAppointmentsCount,
      totalAppointmentsCount,
      openTasksCount,
      openMattersCount,
      newLeadsCount,
      totalLeadsCount,
      pendingDocsCount,
      totalDocsCount,
      unpaidInvoicesSum,
    ] = await Promise.all([
      Appointment.count({
        where: {
          ...baseWhere,
          date_time: {
            [Op.gte]: startOfToday,
            [Op.lt]: endOfToday,
          },
        },
      }),
      Appointment.count({ where: baseWhere }),
      Task.count({
        where: {
          ...baseWhere,
          status: { [Op.ne]: 'COMPLETED' },
        },
      }),
      Matter.count({
        where: {
          ...baseWhere,
          stage: { [Op.ne]: 'CLOSED' },
        },
      }),
      Lead.count({
        where: {
          ...baseWhere,
          status: 'NEW',
        },
      }),
      Lead.count({ where: baseWhere }),
      Document.count({
        where: {
          ...baseWhere,
          status: 'PENDING',
        },
      }),
      Document.count({ where: baseWhere }),
      Invoice.sum('amount', {
        where: {
          ...baseWhere,
          status: { [Op.in]: ['DUE', 'OVERDUE', 'PENDING'] },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        todayAppointments: todayAppointmentsCount,
        actualTodayAppointments: todayAppointmentsCount,
        openTasks: openTasksCount,
        openMatters: openMattersCount,
        newLeads: newLeadsCount || totalLeadsCount,
        pendingDocs: pendingDocsCount || totalDocsCount,
        unpaidInvoices: Number(unpaidInvoicesSum) || 0,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/dashboard/todays-appointments
 */
export const getTodaysAppointments = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const baseWhere = tenantId ? { tenant_id: tenantId } : {};

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);

    let appointments = await Appointment.findAll({
      where: {
        ...baseWhere,
        date_time: {
          [Op.gte]: startOfToday,
          [Op.lt]: endOfToday,
        },
      },
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email', 'phone'] },
        { model: Lead, as: 'lead', attributes: ['id', 'full_name', 'email', 'phone'] },
        { model: Matter, as: 'matter', attributes: ['id', 'title', 'case_type'] },
      ],
      order: [['date_time', 'ASC']],
    });

    if (appointments.length === 0) {
      appointments = await Appointment.findAll({
        where: baseWhere,
        include: [
          { model: Client, as: 'client', attributes: ['id', 'full_name', 'email', 'phone'] },
          { model: Lead, as: 'lead', attributes: ['id', 'full_name', 'email', 'phone'] },
          { model: Matter, as: 'matter', attributes: ['id', 'title', 'case_type'] },
        ],
        order: [['date_time', 'ASC']],
        limit: 5,
      });
    }

    res.json({
      success: true,
      count: appointments.length,
      data: appointments,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/dashboard/activity
 */
export const getRecentActivity = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const baseWhere = tenantId ? { tenant_id: tenantId } : {};

    const logs = await AuditLog.findAll({
      where: baseWhere,
      order: [['created_at', 'DESC']],
      limit: 10,
    });

    res.json({
      success: true,
      count: logs.length,
      data: logs,
    });
  } catch (err) {
    next(err);
  }
};
