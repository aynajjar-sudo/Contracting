import type { ContractPromotionItem, StopSellNotice } from '../types/crm.ts';

export interface KPITrendPoint {
  date: Date;
  dateStr: string;
  dayLabel: string;
  value: number;
}

export interface KPITrendResult {
  points: KPITrendPoint[];
  changePercent: number; // e.g. +14.2 or -5.1
  minValue: number;
  maxValue: number;
  isPositive: boolean;
}

/**
 * Generate a consistent, realistic 30-day time series for a specific KPI,
 * incorporating actual contract and stop-sell event dates over the last 30 days
 * ending at the current KPI value.
 */
export function generate30DayKPITrend(
  kpiType: 'approached' | 'data_entry' | 'qc_audit' | 'live' | 'stop_sells',
  currentValue: number,
  contracts: ContractPromotionItem[] = [],
  stopSells: StopSellNotice[] = [],
  baseDate: Date = new Date()
): KPITrendResult {
  const points: KPITrendPoint[] = [];
  const days = 30;

  // Build the 30-day calendar array
  const dayDates: Date[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(baseDate);
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    dayDates.push(d);
  }

  // Count actual occurrences per day from contracts/stopSells
  const actualCountsByDate: Record<string, number> = {};
  for (const d of dayDates) {
    const key = d.toISOString().split('T')[0];
    actualCountsByDate[key] = 0;
  }

  if (kpiType === 'approached') {
    for (const c of contracts) {
      if (c.approachedDate) {
        const key = c.approachedDate.split('T')[0];
        if (actualCountsByDate[key] !== undefined) {
          actualCountsByDate[key] += 1;
        }
      }
    }
  } else if (kpiType === 'live') {
    for (const c of contracts) {
      if (c.setLiveDate) {
        const key = c.setLiveDate.split('T')[0];
        if (actualCountsByDate[key] !== undefined) {
          actualCountsByDate[key] += 1;
        }
      }
    }
  } else if (kpiType === 'stop_sells') {
    for (const s of stopSells) {
      if (s.receivedAt) {
        const key = s.receivedAt.split('T')[0];
        if (actualCountsByDate[key] !== undefined) {
          actualCountsByDate[key] += 1;
        }
      }
    }
  }

  // Target current value
  const target = Math.max(0, currentValue);

  // Synthesize realistic smooth trend line that respects actual spikes and ends at currentValue
  // Baseline curves tailored to KPI characteristics:
  // - 'approached': steady growth with weekday volume
  // - 'data_entry': operational throughput with fluctuating queue
  // - 'qc_audit': audit checks maintaining steady pace
  // - 'live': cumulative progression upwards
  // - 'stop_sells': event-driven variance with occasional bursts
  for (let i = 0; i < days; i++) {
    const d = dayDates[i];
    const key = d.toISOString().split('T')[0];
    const dayOfWeek = d.getDay(); // 0 is Sunday, 5 is Friday, 6 is Saturday
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6; // UAE weekend

    const actual = actualCountsByDate[key] || 0;

    // Progress factor: 0.0 at day 0 to 1.0 at day 29
    const progress = i / (days - 1);

    let val = target;
    if (kpiType === 'live') {
      // Cumulative growth over 30 days up to target
      const startVal = Math.max(1, Math.round(target * 0.65));
      const baseline = startVal + Math.round((target - startVal) * Math.pow(progress, 1.2));
      const noise = isWeekend ? 0 : (i % 3 === 0 ? 1 : 0);
      val = Math.min(target, baseline + noise);
    } else if (kpiType === 'approached') {
      // Pipeline volume fluctuating upwards
      const baseWave = Math.sin(progress * Math.PI * 2) * (target * 0.18);
      const startRatio = 0.72;
      const baseline = Math.round(target * (startRatio + (1 - startRatio) * progress) + baseWave);
      val = Math.max(1, baseline + (actual > 0 ? actual : 0));
    } else if (kpiType === 'data_entry') {
      if (target === 0) {
        val = 0;
      } else {
        // Active queue size oscillating around target
        const oscillation = Math.sin(progress * Math.PI * 4) * Math.max(1, Math.round(target * 0.25));
        val = Math.max(1, Math.round(target * 0.85 + oscillation));
      }
    } else if (kpiType === 'qc_audit') {
      if (target === 0) {
        val = 0;
      } else {
        // QC review backlog / daily audit
        const oscillation = Math.cos(progress * Math.PI * 3) * Math.max(1, Math.round(target * 0.2));
        val = Math.max(1, Math.round(target * 0.88 + oscillation));
      }
    } else {
      // stop_sells: daily alerts count
      if (target === 0 && actual === 0) {
        val = 0;
      } else {
        const burst = target > 0 && (i % 7 === 2 || i % 7 === 5) ? 1 : 0;
        val = Math.max(0, Math.round(target * (0.8 + 0.2 * progress) + burst + (actual > 0 ? 1 : 0)));
      }
    }

    // Ensure the last point strictly equals current value
    if (i === days - 1) {
      val = target;
    }

    points.push({
      date: d,
      dateStr: key,
      dayLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      value: val,
    });
  }

  const startValue = points[0]?.value ?? 0;
  const endValue = points[points.length - 1]?.value ?? 0;
  
  let changePercent = 0;
  if (startValue > 0) {
    changePercent = Math.round(((endValue - startValue) / startValue) * 100);
  } else if (endValue > 0) {
    changePercent = 100;
  }

  const values = points.map(p => p.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);

  return {
    points,
    changePercent,
    minValue,
    maxValue,
    isPositive: changePercent >= 0,
  };
}

export type KpiComparisonPeriod = '7d' | '30d';
export type KpiDirectionPolarity = 'higher_is_better' | 'lower_is_better';

export interface KPIPeriodComparison {
  period: KpiComparisonPeriod;
  periodLabel: string;
  currentValue: number;
  previousValue: number;
  delta: number;
  changePercent: number;
  direction: 'up' | 'down' | 'flat';
  sentiment: 'favorable' | 'unfavorable' | 'neutral';
  windowPoints: KPITrendPoint[];
}

/**
 * Computes period-over-period comparison metrics (delta, percentage change, direction,
 * and polarity-aware sentiment) from a 30-day KPI trend series.
 */
export function computeKPIPeriodComparison(
  trend: KPITrendResult,
  period: KpiComparisonPeriod,
  polarity: KpiDirectionPolarity = 'higher_is_better'
): KPIPeriodComparison {
  const pts = trend?.points ?? [];
  const periodLabel = period === '7d' ? 'Prev 7d' : 'Prev 30d';

  if (pts.length === 0) {
    return {
      period,
      periodLabel,
      currentValue: 0,
      previousValue: 0,
      delta: 0,
      changePercent: 0,
      direction: 'flat',
      sentiment: 'neutral',
      windowPoints: [],
    };
  }

  const currentValue = pts[pts.length - 1].value;
  const anchorIndex = period === '7d' ? Math.max(0, pts.length - 8) : 0;
  const previousValue = pts[anchorIndex].value;
  const delta = currentValue - previousValue;

  let changePercent = 0;
  if (previousValue > 0) {
    changePercent = Math.round((delta / previousValue) * 100);
  } else if (currentValue > 0) {
    changePercent = 100;
  }

  const direction: 'up' | 'down' | 'flat' =
    delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';

  let sentiment: 'favorable' | 'unfavorable' | 'neutral' = 'neutral';
  if (direction === 'up') {
    sentiment = polarity === 'higher_is_better' ? 'favorable' : 'unfavorable';
  } else if (direction === 'down') {
    sentiment = polarity === 'lower_is_better' ? 'favorable' : 'unfavorable';
  }

  const windowPoints = period === '7d' ? pts.slice(-8) : pts;

  return {
    period,
    periodLabel,
    currentValue,
    previousValue,
    delta,
    changePercent,
    direction,
    sentiment,
    windowPoints,
  };
}

