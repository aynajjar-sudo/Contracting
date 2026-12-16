import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  X,
  Check,
  Users,
  ShieldCheck,
  ChevronDown,
  Zap,
  Activity,
  Layers,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { computePlatformMetrics } from '../utils/crmLogic.ts';
import { getAllSourcingStaffSLAGauges } from '../utils/slaGaugeLogic.ts';
import { SLAGaugeOverviewSection } from './SLAGaugeChart.tsx';

export const AnalyticsView: React.FC = () => {
  const { contracts, hotels, stopSells, teamMembers, qcMistakeAlarms } = useCRM();
  const metrics = useMemo(() => computePlatformMetrics(contracts, stopSells), [contracts, stopSells]);

  // Sourcing Staff SLA Progression Gauges (30m - 9h Scale)
  const staffGaugesData = useMemo(
    () => getAllSourcingStaffSLAGauges(teamMembers, contracts),
    [teamMembers, contracts]
  );

  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [downloadSuccessMessage, setDownloadSuccessMessage] = useState<string | null>(null);

  const pendingQcAlarmsCount = useMemo(
    () => qcMistakeAlarms.filter((a) => a.status === 'pending_review').length,
    [qcMistakeAlarms]
  );

  const slaSummary = useMemo(() => {
    const withTurnaround = contracts.filter(
      (c) => typeof c.actualTurnaroundHours === 'number' && c.actualTurnaroundHours > 0
    );
    const totalEvaluated = withTurnaround.length;
    const fastTrackCount = withTurnaround.filter((c) => (c.actualTurnaroundHours || 0) <= 0.5).length;
    const standardCount = withTurnaround.filter(
      (c) => (c.actualTurnaroundHours || 0) > 0.5 && (c.actualTurnaroundHours || 0) <= 2
    ).length;
    const extendedCount = withTurnaround.filter(
      (c) => (c.actualTurnaroundHours || 0) > 2 && (c.actualTurnaroundHours || 0) <= 4
    ).length;
    const breachedOrOver4hCount = withTurnaround.filter((c) => (c.actualTurnaroundHours || 0) > 4).length;

    const pct = (count: number) =>
      totalEvaluated > 0 ? Math.round((count / totalEvaluated) * 1000) / 10 : 0;

    const ticketSlaAdherencePct =
      totalEvaluated > 0
        ? Math.round(((totalEvaluated - breachedOrOver4hCount) / totalEvaluated) * 1000) / 10
        : 100;

    const liveDeals = contracts.filter((c) => c.stage === 'live_on_platform');
    const dualChecked = liveDeals.filter(
      (c) => Boolean(c.sourcingDataEntryAgent) && Boolean(c.sourcingQcAgent)
    );
    const twoPersonValidationPct =
      liveDeals.length > 0 ? Math.round((dualChecked.length / liveDeals.length) * 1000) / 10 : 100;

    const executedStopSells = stopSells.filter((s) => s.status === 'executed_in_extranet');
    const stopSellImmediateSlaPct =
      stopSells.length > 0 ? Math.round((executedStopSells.length / stopSells.length) * 1000) / 10 : 100;

    return {
      totalEvaluated,
      fastTrackCount,
      standardCount,
      extendedCount,
      breachedOrOver4hCount,
      fastTrackPct: pct(fastTrackCount),
      standardPct: pct(standardCount),
      extendedPct: pct(extendedCount),
      breachedOrOver4hPct: pct(breachedOrOver4hCount),
      ticketSlaAdherencePct,
      twoPersonValidationPct,
      stopSellImmediateSlaPct,
    };
  }, [contracts, stopSells]);

  const shiftCoverageSummary = useMemo(() => {
    const sourcingStaff = teamMembers.filter(
      (m) => m.role === 'sourcing_data_entry' || m.role === 'sourcing_qc' || m.role === 'stop_sell_duty'
    );
    const morningStaff = sourcingStaff.filter(
      (m) => (m.dutyShift || '').startsWith('08:30') || (m.dutyShift || '').startsWith('09:00')
    );
    const eveningStaff = sourcingStaff.filter((m) => !morningStaff.includes(m));
    const onLeaveMorning = morningStaff.filter((m) => m.leaveStatus !== 'active_duty').length;
    const onLeaveEvening = eveningStaff.filter((m) => m.leaveStatus !== 'active_duty').length;
    return {
      morningTotal: morningStaff.length,
      morningActive: morningStaff.length - onLeaveMorning,
      eveningTotal: eveningStaff.length,
      eveningActive: eveningStaff.length - onLeaveEvening,
    };
  }, [teamMembers]);

  // Group contracts by region
  const regionTotals = useMemo(() => {
    const map: Record<string, { count: number; contracts: number; promos: number }> = {
      EMEA: { count: 0, contracts: 0, promos: 0 },
      APAC: { count: 0, contracts: 0, promos: 0 },
      Americas: { count: 0, contracts: 0, promos: 0 },
      LATAM: { count: 0, contracts: 0, promos: 0 },
    };

    contracts.forEach((c) => {
      let reg = 'EMEA';
      if (['Japan', 'Indonesia', 'Thailand', 'Malaysia', 'Sri Lanka', 'Maldives'].includes(c.destinationCountry))
        reg = 'APAC';
      else if (['Mexico', 'Brazil', 'Colombia'].includes(c.destinationCountry)) reg = 'LATAM';
      else if (['United States', 'Canada'].includes(c.destinationCountry)) reg = 'Americas';

      if (!map[reg]) map[reg] = { count: 0, contracts: 0, promos: 0 };
      map[reg].count++;
      if (
        c.title === 'Contract' ||
        c.contractType === 'annual_contract' ||
        c.contractType === 'seasonal_renewal'
      ) {
        map[reg].contracts++;
      } else {
        map[reg].promos++;
      }
    });
    return map;
  }, [contracts]);

  const handleExportCSV = () => {
    const timestamp = new Date().toISOString().split('T')[0];
    const lines: string[] = [];

    lines.push('NIRVANA OVER THE WORLD (NOW) - LIVE SLA & TURNAROUND ANALYTICS REPORT');
    lines.push(`Generated Date,${new Date().toISOString()}`);
    lines.push('Corporate Division,Contracting & Sourcing Directorate');
    lines.push('');

    lines.push('SECTION 1: LIVE PLATFORM & SLA METRICS');
    lines.push('Metric,Live Value,Target');
    lines.push(`Total Deals Approached,${contracts.length},Active Pipeline`);
    lines.push(`Avg Data Entry Turnaround,${metrics.avgLoadingTurnaroundHours} hrs,<= 4 hrs`);
    lines.push(`Live Ticket SLA Adherence,${slaSummary.ticketSlaAdherencePct}%,>= 95%`);
    lines.push(`Two-Person Validation (L1+L2),${slaSummary.twoPersonValidationPct}%,100%`);
    lines.push(`First-Pass QC Rate,${metrics.qcFirstTimePassRate}%,>= 90%`);
    lines.push(`Stop-Sell Immediate SLA,${slaSummary.stopSellImmediateSlaPct}%,100% Immediate`);
    lines.push('');

    lines.push('SECTION 2: LIVE TICKET SLA TURNAROUND DISTRIBUTION');
    lines.push('Bracket,Count,Percentage');
    lines.push(`Fast Track (<= 30 mins),${slaSummary.fastTrackCount},${slaSummary.fastTrackPct}%`);
    lines.push(`Standard (31m - 2h),${slaSummary.standardCount},${slaSummary.standardPct}%`);
    lines.push(`Extended (2h - 4h),${slaSummary.extendedCount},${slaSummary.extendedPct}%`);
    lines.push(`Breached / > 4h,${slaSummary.breachedOrOver4hCount},${slaSummary.breachedOrOver4hPct}%`);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + lines.join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `NOW_SLA_Turnaround_Report_${timestamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setShowExportMenu(false);
    setDownloadSuccessMessage(`SLA & Turnaround CSV downloaded: NOW_SLA_Turnaround_Report_${timestamp}.csv`);
    setTimeout(() => setDownloadSuccessMessage(null), 4500);
  };

  const handlePrintPDF = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-black bg-gradient-to-r from-[#c59b27] to-[#dfb746] px-2 py-0.5 rounded-md">
              N.O.W SLA Intelligence
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400 font-semibold">
              Static Rates, Contracting &amp; Sourcing Operations
            </span>
          </div>
          <h2 className="text-lg font-black text-neutral-900 dark:text-white mt-1">
            Performance Analytics &amp; Turnaround SLA Control
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Live turnaround adherence, two-person L1/L2 validation rates, stop-sell execution, and shift coverage.
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black font-black text-xs shadow-md transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export SLA Report</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${showExportMenu ? 'rotate-180' : ''}`}
              />
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#151518] border border-neutral-200 dark:border-[#c59b27]/40 shadow-xl z-30 p-2 space-y-1">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-black transition group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-300 dark:border-emerald-800">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-extrabold group-hover:text-[#c59b27] transition">
                      Export as CSV
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-normal">
                      Live turnaround &amp; SLA metrics
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    setShowPdfModal(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-black transition group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-[#c59b27]/20 text-[#dfb746] flex items-center justify-center shrink-0 border border-[#c59b27]/40">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-extrabold group-hover:text-[#c59b27] transition">
                      Export as PDF / Print
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-normal">
                      Formatted executive report
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {downloadSuccessMessage && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs font-bold">
          <Check className="w-4 h-4 text-emerald-500" />
          <span>{downloadSuccessMessage}</span>
        </div>
      )}

      {/* SECTION 1: LIVE PLATFORM & SLA KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4.5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Contracts &amp; Promos Active
              </span>
              <BarChart3 className="w-4 h-4 text-[#dfb746]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-2xl font-black text-neutral-900 dark:text-white tabular-nums">
                {contracts.length} Deals
              </span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {metrics.liveContractsThisMonth} Live
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-[11px]">
            <span className="text-neutral-500 dark:text-neutral-400">
              Portfolio: {hotels.length.toLocaleString()} hotels
            </span>
            <span className="font-bold text-neutral-800 dark:text-neutral-200 tabular-nums">
              {metrics.inDataEntryLoading + metrics.inQcReview} active
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4.5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Live Ticket SLA Adherence
              </span>
              <ShieldAlert className="w-4 h-4 text-[#dfb746]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-2xl font-black text-[#c59b27] dark:text-[#dfb746] tabular-nums">
                {slaSummary.ticketSlaAdherencePct}%
              </span>
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums">
                Avg {metrics.avgLoadingTurnaroundHours} hrs
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-[11px]">
            <span className="text-neutral-500 dark:text-neutral-400">
              Evaluated: {slaSummary.totalEvaluated} tickets
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
              {slaSummary.breachedOrOver4hCount} breached
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4.5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Two-Person Validation &amp; QC
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {slaSummary.twoPersonValidationPct}%
              </span>
              <span className="text-xs font-bold text-neutral-600 dark:text-neutral-300 tabular-nums">
                {metrics.qcFirstTimePassRate}% First-Pass QC
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-[11px]">
            <span className="text-neutral-500 dark:text-neutral-400">
              Pending QC Alarms: {pendingQcAlarmsCount}
            </span>
            <span className="text-neutral-800 dark:text-neutral-200 font-bold">
              L1 + L2 Dual Check
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4.5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Stop-Sell Immediate SLA
              </span>
              <Zap className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {slaSummary.stopSellImmediateSlaPct}%
              </span>
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums">
                {stopSells.length} notices
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-[11px]">
            <span className="text-neutral-500 dark:text-neutral-400">Target: Immediate execution</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">On Mail Duty Active</span>
          </div>
        </div>
      </div>

      {/* SECTION 2: LIVE TICKET SLA TURNAROUND DISTRIBUTION & SHIFT COVERAGE */}
      <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-5 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#dfb746]" />
              <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white uppercase tracking-wider">
                Live Ticket SLA Turnaround &amp; Shift Coverage
              </h3>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Real-time ticket processing velocity across Data Entry &amp; QC plus live Morning/Evening shift staffing.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* LEFT: Live SLA Turnaround Distribution */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#dfb746]" />
                <h4 className="font-extrabold text-xs text-neutral-900 dark:text-white uppercase tracking-wider">
                  Ticket Turnaround Distribution ({slaSummary.totalEvaluated} Tickets)
                </h4>
              </div>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                {slaSummary.ticketSlaAdherencePct}% SLA Compliant
              </span>
            </div>

            {/* Segmented Progress Bar */}
            <div className="w-full h-3 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 flex">
              <div
                className="h-full bg-emerald-500"
                style={{ width: `${slaSummary.fastTrackPct}%` }}
                title={`Fast Track (<=30m): ${slaSummary.fastTrackPct}%`}
              />
              <div
                className="h-full bg-[#c59b27]"
                style={{ width: `${slaSummary.standardPct}%` }}
                title={`Standard (31m-2h): ${slaSummary.standardPct}%`}
              />
              <div
                className="h-full bg-blue-500"
                style={{ width: `${slaSummary.extendedPct}%` }}
                title={`Extended (2h-4h): ${slaSummary.extendedPct}%`}
              />
              <div
                className="h-full bg-rose-500"
                style={{ width: `${slaSummary.breachedOrOver4hPct}%` }}
                title={`Breached / >4h: ${slaSummary.breachedOrOver4hPct}%`}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200 block">
                    &le; 30 mins (Fast Track)
                  </span>
                  <span className="text-[10px] text-neutral-500 tabular-nums">
                    {slaSummary.fastTrackCount} tickets
                  </span>
                </div>
                <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                  {slaSummary.fastTrackPct}%
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200 block">
                    31m &ndash; 2h (Standard)
                  </span>
                  <span className="text-[10px] text-neutral-500 tabular-nums">
                    {slaSummary.standardCount} tickets
                  </span>
                </div>
                <span className="font-black text-[#c59b27] dark:text-[#dfb746] font-mono tabular-nums">
                  {slaSummary.standardPct}%
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200 block">
                    2h &ndash; 4h (Extended)
                  </span>
                  <span className="text-[10px] text-neutral-500 tabular-nums">
                    {slaSummary.extendedCount} tickets
                  </span>
                </div>
                <span className="font-black text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                  {slaSummary.extendedPct}%
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200 block">
                    &gt; 4h / Breached
                  </span>
                  <span className="text-[10px] text-neutral-500 tabular-nums">
                    {slaSummary.breachedOrOver4hCount} tickets
                  </span>
                </div>
                <span className="font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                  {slaSummary.breachedOrOver4hPct}%
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT: Live Sourcing Shift Coverage */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#dfb746]" />
                <h4 className="font-extrabold text-xs text-neutral-900 dark:text-white uppercase tracking-wider">
                  Live Sourcing Shift Coverage
                </h4>
              </div>
              <span className="text-[10px] font-bold text-neutral-500">Active vs Assigned</span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="font-bold text-neutral-900 dark:text-white">
                    Shift 1: Morning (08:30 &ndash; 17:30)
                  </div>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block tabular-nums">
                    {shiftCoverageSummary.morningActive} active of {shiftCoverageSummary.morningTotal} assigned specialists
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                    {shiftCoverageSummary.morningTotal > 0
                      ? Math.round((shiftCoverageSummary.morningActive / shiftCoverageSummary.morningTotal) * 100)
                      : 100}
                    %
                  </span>
                  <span className="text-[10px] text-neutral-500 block">Coverage</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="font-bold text-neutral-900 dark:text-white">
                    Shift 2: Evening (13:00 &ndash; 22:00)
                  </div>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block tabular-nums">
                    {shiftCoverageSummary.eveningActive} active of {shiftCoverageSummary.eveningTotal} assigned specialists
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                    {shiftCoverageSummary.eveningTotal > 0
                      ? Math.round((shiftCoverageSummary.eveningActive / shiftCoverageSummary.eveningTotal) * 100)
                      : 100}
                    %
                  </span>
                  <span className="text-[10px] text-neutral-500 block">Coverage</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2.5: INTERACTIVE SLA PROGRESSION GAUGES */}
      <SLAGaugeOverviewSection gaugesData={staffGaugesData} />

      {/* SECTION 3: SOURCING 4-STEP OPERATIONAL FUNNEL */}
      <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-5 shadow-xs space-y-4">
        <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#c59b27]" />
          Operational Funnel: Contracting &rarr; Sourcing L1 &rarr; QC L2 &rarr; Go-Live
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2">
          <div className="p-3.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 rounded-xl">
            <span className="text-xs font-black text-[#c59b27] block">Step 1: Contracting</span>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
              Approaches contracts &amp; promotions worldwide (including UAE).
            </p>
            <div className="mt-3 text-lg font-black text-neutral-900 dark:text-white tabular-nums">
              {metrics.totalApproachedThisMonth} Deals
            </div>
          </div>

          <div className="p-3.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 rounded-xl">
            <span className="text-xs font-black text-amber-500 block">Step 2: Level 1 Data Entry</span>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
              Loads rates, categories, allotments &amp; policies into back office.
            </p>
            <div className="mt-3 text-lg font-black text-amber-500 tabular-nums">
              {metrics.inDataEntryLoading} In Loading
            </div>
          </div>

          <div className="p-3.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 rounded-xl">
            <span className="text-xs font-black text-blue-500 block">Step 3: Level 2 QC Filter</span>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
              Two-person verification before go-live activation.
            </p>
            <div className="mt-3 text-lg font-black text-blue-500 tabular-nums">
              {metrics.inQcReview} In Review
            </div>
          </div>

          <div className="p-3.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 rounded-xl">
            <span className="text-xs font-black text-emerald-500 block">Step 4: Set LIVE</span>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
              Activated and bookable by travelers worldwide.
            </p>
            <div className="mt-3 text-lg font-black text-emerald-500 tabular-nums">
              {metrics.liveContractsThisMonth} Active Live
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 4: REGIONAL CONTRACT DISTRIBUTION */}
      <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">
            Regional Contract Distribution (Worldwide &amp; UAE)
          </h3>
          <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
            Active Deals &amp; Lifecycle Distribution
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Object.entries(regionTotals).map(([reg, data]) => (
            <div
              key={reg}
              className="p-4 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl"
            >
              <span className="text-xs font-extrabold text-[#dfb746] block">{reg}</span>
              <div className="text-lg font-black text-neutral-900 dark:text-white mt-1 tabular-nums">
                {data.count} Deals
              </div>
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mt-0.5 font-medium tabular-nums">
                {data.contracts} Contracts &bull; {data.promos} Promos
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* PRINTABLE EXECUTIVE MANAGEMENT REPORT MODAL */}
      {showPdfModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 print:p-0 print:bg-white print:static">
          <div className="bg-white dark:bg-[#0c0c0e] border border-neutral-200 dark:border-[#c59b27]/40 rounded-3xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col print:border-none print:shadow-none print:max-w-none print:max-h-none print:w-full">
            <div className="px-6 py-3.5 bg-neutral-100 dark:bg-black border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0 print:hidden">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#c59b27]" />
                <span className="text-xs font-black uppercase text-neutral-800 dark:text-neutral-200">
                  Executive SLA &amp; Turnaround Report Preview
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintPDF}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black font-extrabold text-xs shadow-xs hover:brightness-110 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfModal(false)}
                  className="p-1.5 rounded-xl text-neutral-400 hover:text-neutral-600 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6 text-neutral-900 dark:text-neutral-100 print:text-black print:bg-white">
              <div className="flex items-center justify-between border-b-2 border-[#c59b27] pb-4">
                <div className="flex items-center gap-4">
                  <div className="bg-white p-2 rounded-xl shadow-xs border border-neutral-200 shrink-0">
                    <img
                      src="/assets/aistudio/Logo_ab96a892.png"
                      alt="NOW - Nirvana Over The World"
                      className="h-12 w-auto object-contain"
                    />
                  </div>
                  <div>
                    <h1 className="text-xl font-black text-black dark:text-white print:text-black uppercase tracking-tight">
                      Nirvana Over The World
                    </h1>
                    <p className="text-xs text-neutral-500 font-bold uppercase tracking-wider">
                      Executive Directorate of Contracting &amp; Sourcing &bull; SLA &amp; Turnaround Audit
                    </p>
                  </div>
                </div>

                <div className="text-right text-xs">
                  <div className="font-extrabold text-black dark:text-white print:text-black">
                    EXECUTIVE SLA &amp; TURNAROUND REPORT
                  </div>
                  <div className="text-neutral-500 font-mono mt-0.5">
                    {new Date().toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#c59b27] mb-2">
                  Live SLA &amp; Operations Summary
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="border border-neutral-200 dark:border-neutral-800 p-3 rounded-xl">
                    <span className="text-[10px] font-bold text-neutral-500 uppercase block">
                      Ticket SLA Adherence
                    </span>
                    <span className="text-xl font-black text-[#c59b27] tabular-nums">
                      {slaSummary.ticketSlaAdherencePct}%
                    </span>
                  </div>
                  <div className="border border-neutral-200 dark:border-neutral-800 p-3 rounded-xl">
                    <span className="text-[10px] font-bold text-neutral-500 uppercase block">
                      Two-Person Validation
                    </span>
                    <span className="text-xl font-black text-emerald-600 tabular-nums">
                      {slaSummary.twoPersonValidationPct}%
                    </span>
                  </div>
                  <div className="border border-neutral-200 dark:border-neutral-800 p-3 rounded-xl">
                    <span className="text-[10px] font-bold text-neutral-500 uppercase block">
                      First-Pass QC Rate
                    </span>
                    <span className="text-xl font-black text-black dark:text-white print:text-black tabular-nums">
                      {metrics.qcFirstTimePassRate}%
                    </span>
                  </div>
                  <div className="border border-neutral-200 dark:border-neutral-800 p-3 rounded-xl">
                    <span className="text-[10px] font-bold text-neutral-500 uppercase block">
                      Stop-Sell Immediate SLA
                    </span>
                    <span className="text-xl font-black text-emerald-600 tabular-nums">
                      {slaSummary.stopSellImmediateSlaPct}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[10px] text-neutral-500">
                <div>
                  <strong>Approved by:</strong> Amer Alnajjar &bull; Head of Contracting
                </div>
                <div>Supervision: Yousef Ahmed &amp; Karim Khamis</div>
                <div className="font-mono">CONFIDENTIAL &bull; NIRVANA OVER THE WORLD</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
