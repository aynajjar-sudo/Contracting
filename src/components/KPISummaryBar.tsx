import React, { useMemo, useState } from 'react';
import {
  FileSignature,
  Database,
  CheckCheck,
  Radio,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { computePlatformMetrics } from '../utils/crmLogic.ts';
import {
  generate30DayKPITrend,
  computeKPIPeriodComparison,
  type KpiComparisonPeriod,
  type KPIPeriodComparison,
} from '../utils/kpiTrendData.ts';
import { D3Sparkline } from './D3Sparkline.tsx';
import { getMMOwnContracts, computeMMDashboardStats } from '../utils/mmDashboardUtils.ts';
import { canViewPipelinePulseMetrics } from '../utils/rolePermissions.ts';

interface KpiCardConfig {
  id: string;
  label: string;
  value: number;
  targetMet: boolean;
  targetText: string;
  icon: React.ReactNode;
  comparison: KPIPeriodComparison;
  valueSuffix: string;
}

export const KPISummaryBar: React.FC = () => {
  const { contracts, stopSells, currentUser } = useCRM();
  const [comparisonPeriod, setComparisonPeriod] = useState<KpiComparisonPeriod>('7d');
  const isMM = currentUser?.role === 'contracting';

  const scopedContracts = useMemo(
    () => (isMM ? getMMOwnContracts(contracts, currentUser) : contracts),
    [isMM, contracts, currentUser]
  );

  const metrics = computePlatformMetrics(scopedContracts, isMM ? [] : stopSells);
  const mmStats = useMemo(
    () => (isMM ? computeMMDashboardStats(scopedContracts, currentUser) : null),
    [isMM, scopedContracts, currentUser]
  );

  const mmTarget = currentUser?.monthlyTarget || 6;
  const approachedDisplayCount = isMM
    ? (mmStats?.totalOwnDeals ?? scopedContracts.length)
    : metrics.totalApproachedThisMonth;
  const fifthCardCount = isMM ? (mmStats?.actionRequiredCount || 0) : metrics.activeStopSellAlerts;

  const approachedTrend = useMemo(
    () => generate30DayKPITrend('approached', approachedDisplayCount, scopedContracts, isMM ? [] : stopSells),
    [approachedDisplayCount, scopedContracts, isMM, stopSells]
  );

  const dataEntryTrend = useMemo(
    () => generate30DayKPITrend('data_entry', metrics.inDataEntryLoading, scopedContracts, isMM ? [] : stopSells),
    [metrics.inDataEntryLoading, scopedContracts, isMM, stopSells]
  );

  const qcAuditTrend = useMemo(
    () => generate30DayKPITrend('qc_audit', metrics.inQcReview, scopedContracts, isMM ? [] : stopSells),
    [metrics.inQcReview, scopedContracts, isMM, stopSells]
  );

  const liveTrend = useMemo(
    () => generate30DayKPITrend('live', metrics.liveContractsThisMonth, scopedContracts, isMM ? [] : stopSells),
    [metrics.liveContractsThisMonth, scopedContracts, isMM, stopSells]
  );

  const stopSellsTrend = useMemo(
    () => generate30DayKPITrend('stop_sells', fifthCardCount, scopedContracts, isMM ? [] : stopSells),
    [fifthCardCount, scopedContracts, isMM, stopSells]
  );

  const isApproachedTargetMet = isMM
    ? approachedDisplayCount >= mmTarget
    : metrics.totalApproachedThisMonth >= 15;
  const isDataEntryOptimal = metrics.inDataEntryLoading <= 3;
  const isQcAuditOptimal = metrics.inQcReview <= 2;
  const isLiveTargetMet = isMM
    ? metrics.liveContractsThisMonth >= Math.max(1, Math.round(mmTarget * 0.5))
    : metrics.liveContractsThisMonth >= 8;
  const isStopSellsOptimal = isMM ? fifthCardCount === 0 : metrics.activeStopSellAlerts <= 2;

  const cards = useMemo<KpiCardConfig[]>(() => {
    const baseCards: KpiCardConfig[] = [
      {
        id: 'approached',
        label: isMM ? '1. My Deals' : '1. Approached',
        value: approachedDisplayCount,
        targetMet: isApproachedTargetMet,
        targetText: isMM
          ? (isApproachedTargetMet ? `Target met · Quota ${mmTarget}` : `Target quota · ${mmTarget}`)
          : (isApproachedTargetMet ? 'Above Target · 15' : 'Below Target · 15'),
        icon: <FileSignature className="w-4 h-4" />,
        comparison: computeKPIPeriodComparison(approachedTrend, comparisonPeriod, 'higher_is_better'),
        valueSuffix: ' deals',
      },
      {
        id: 'data_entry',
        label: '2. L1: Data Entry',
        value: metrics.inDataEntryLoading,
        targetMet: isDataEntryOptimal,
        targetText: isDataEntryOptimal ? 'On Target · ≤3 queue' : 'Over Target · ≤3 queue',
        icon: <Database className="w-4 h-4" />,
        comparison: computeKPIPeriodComparison(dataEntryTrend, comparisonPeriod, 'lower_is_better'),
        valueSuffix: ' loading',
      },
      {
        id: 'qc_audit',
        label: '3. L2: QC Audit',
        value: metrics.inQcReview,
        targetMet: isQcAuditOptimal,
        targetText: isQcAuditOptimal ? 'On Target · ≤2 queue' : 'Over Target · ≤2 queue',
        icon: <CheckCheck className="w-4 h-4" />,
        comparison: computeKPIPeriodComparison(qcAuditTrend, comparisonPeriod, 'lower_is_better'),
        valueSuffix: ' in audit',
      },
      {
        id: 'live',
        label: '4. Set LIVE',
        value: metrics.liveContractsThisMonth,
        targetMet: isLiveTargetMet,
        targetText: isMM
          ? (isLiveTargetMet ? 'Live target reached' : 'Active in pipeline')
          : (isLiveTargetMet ? 'Target reached · 8' : 'Below target · 8'),
        icon: <Radio className="w-4 h-4" />,
        comparison: computeKPIPeriodComparison(liveTrend, comparisonPeriod, 'higher_is_better'),
        valueSuffix: ' live',
      },
    ];

    if (isMM) {
      baseCards.push({
        id: 'clarifications',
        label: '5. Clarifications',
        value: fifthCardCount,
        targetMet: isStopSellsOptimal,
        targetText: isStopSellsOptimal ? 'Clear queue' : 'Reply required',
        icon: <ShieldAlert className="w-4 h-4" />,
        comparison: computeKPIPeriodComparison(stopSellsTrend, comparisonPeriod, 'lower_is_better'),
        valueSuffix: ' returns',
      });
    }

    return baseCards;
  }, [
    isMM,
    approachedDisplayCount,
    isApproachedTargetMet,
    mmTarget,
    approachedTrend,
    comparisonPeriod,
    metrics.inDataEntryLoading,
    isDataEntryOptimal,
    dataEntryTrend,
    metrics.inQcReview,
    isQcAuditOptimal,
    qcAuditTrend,
    metrics.liveContractsThisMonth,
    isLiveTargetMet,
    liveTrend,
    fifthCardCount,
    isStopSellsOptimal,
    stopSellsTrend,
  ]);

  const renderTrendDelta = (comp: KPIPeriodComparison) => {
    const toneClass =
      comp.sentiment === 'favorable'
        ? 'text-emerald-600 dark:text-emerald-400'
        : comp.sentiment === 'unfavorable'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-neutral-500 dark:text-neutral-400';

    const signedPct =
      comp.changePercent > 0 ? `+${comp.changePercent}%` : `${comp.changePercent}%`;
    const signedDelta = comp.delta > 0 ? `+${comp.delta}` : `${comp.delta}`;

    if (comp.direction === 'flat') {
      return (
        <span
          data-testid={`kpi-trend-delta`}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums whitespace-nowrap ${toneClass}`}
          title={`No change vs ${comp.periodLabel.toLowerCase()} (${comp.previousValue})`}
        >
          <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>0%</span>
        </span>
      );
    }

    const Icon = comp.direction === 'up' ? ArrowUpRight : ArrowDownRight;
    return (
      <span
        data-testid={`kpi-trend-delta`}
        className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${toneClass}`}
        title={`${signedDelta} (${signedPct}) vs ${comp.periodLabel.toLowerCase()} (${comp.previousValue})`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{signedPct}</span>
        <span className="font-medium opacity-80">({signedDelta})</span>
      </span>
    );
  };

  if (!canViewPipelinePulseMetrics(currentUser)) {
    return null;
  }

  return (
    <section aria-label="Pipeline KPI Summary" className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
          <span className="font-semibold text-neutral-800 dark:text-neutral-200">
            Pipeline Pulse
          </span>
          <span aria-hidden="true">/</span>
          <span>
            Current metrics vs {comparisonPeriod === '7d' ? 'previous 7 days' : 'previous 30 days'}
          </span>
        </div>

        <div
          role="group"
          aria-label="KPI comparison period"
          className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => setComparisonPeriod('7d')}
            aria-pressed={comparisonPeriod === '7d'}
            className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 transition cursor-pointer ${
              comparisonPeriod === '7d'
                ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-2xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            vs Prev 7d
          </button>
          <button
            type="button"
            onClick={() => setComparisonPeriod('30d')}
            aria-pressed={comparisonPeriod === '30d'}
            className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 transition cursor-pointer ${
              comparisonPeriod === '30d'
                ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-2xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            vs Prev 30d
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-2 ${isMM ? 'md:grid-cols-5' : 'md:grid-cols-4'} gap-3`}>
        {cards.map((card, index) => {
          const sparkColor = card.targetMet ? '#10b981' : '#f43f5e';
          const isLastClarification = isMM && index === cards.length - 1;
          return (
            <div
              key={card.id}
              data-testid={`kpi-card-${card.id}`}
              className={`${
                isLastClarification ? 'col-span-2 md:col-span-1' : ''
              } bg-white dark:bg-[#111113] border rounded-2xl p-4 transition flex flex-col justify-between ${
                card.targetMet
                  ? 'border-emerald-500/50 dark:border-emerald-500/35'
                  : 'border-rose-500/50 dark:border-rose-500/35'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-neutral-500 dark:text-neutral-400">
                  <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 truncate">
                    {card.label}
                  </span>
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      card.targetMet
                        ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {card.icon}
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline justify-between gap-2">
                  <span
                    className={`text-2xl font-black tabular-nums ${
                      card.targetMet
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {card.value}
                  </span>
                  {renderTrendDelta(card.comparison)}
                </div>

                <div className="mt-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400 truncate">
                  {card.targetText}
                </div>
              </div>

              {/* Micro-chart comparing current trajectory against previous period baseline */}
              <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80">
                <div className="flex items-center justify-between gap-2 mb-1 text-[10px] tabular-nums">
                  <span className="text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {card.comparison.periodLabel}:{' '}
                    <strong className="text-neutral-700 dark:text-neutral-200 font-semibold">
                      {card.comparison.previousValue}
                    </strong>
                  </span>
                  <span className="text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
                    {comparisonPeriod === '7d' ? '7d trend' : '30d trend'}
                  </span>
                </div>
                <D3Sparkline
                  data={card.comparison.windowPoints}
                  baselineValue={card.comparison.previousValue}
                  color={sparkColor}
                  height={34}
                  valueSuffix={card.valueSuffix}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
