import React, { useState } from 'react';
import { 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Zap, 
  ArrowUpRight, 
  ArrowDownRight, 
  Info, 
  Sparkles, 
  User, 
  ShieldCheck,
  ChevronRight,
  Filter
} from 'lucide-react';
import { StaffAvatar } from './StaffAvatar.tsx';
import type { StaffSLAGaugeData } from '../utils/slaGaugeLogic.ts';
import { SLA_SCALE_MIN_HOURS, SLA_SCALE_MAX_HOURS } from '../utils/slaGaugeLogic.ts';

interface SLAGaugeChartProps {
  data: StaffSLAGaugeData;
  onSelect?: () => void;
}

export const SLAGaugeChart: React.FC<SLAGaugeChartProps> = ({ data, onSelect }) => {
  const [showTooltip, setShowTooltip] = useState(false);

  // SVG Gauge dimensions
  const width = 180;
  const height = 100;
  const cx = 90;
  const cy = 90;
  const radius = 70;
  const strokeWidth = 12;

  // Calculate coordinates on semi-circle arc (angles from -180 deg to 0 deg)
  const polarToCartesian = (centerX: number, centerY: number, r: number, angleInDegrees: number) => {
    const angleInRadians = (angleInDegrees * Math.PI) / 180.0;
    return {
      x: centerX + r * Math.cos(angleInRadians),
      y: centerY + r * Math.sin(angleInRadians),
    };
  };

  // Describe arc SVG path
  const describeArc = (x: number, y: number, r: number, startAngle: number, endAngle: number) => {
    const start = polarToCartesian(x, y, r, endAngle);
    const end = polarToCartesian(x, y, r, startAngle);
    const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
    return [
      'M', start.x, start.y,
      'A', r, r, 0, largeArcFlag, 0, end.x, end.y
    ].join(' ');
  };

  // Angles across the 180 degree semi-circle: -180 deg (left, 0.5h) to 0 deg (right, 9.0h)
  const startAngle = -180;
  const endAngle = 0;

  // Target expected angle
  const targetAngle = startAngle + (data.targetGaugePercentage / 100) * 180;

  // Actual angle
  const actualAngle = startAngle + (data.gaugePercentage / 100) * 180;

  // Needle tip coordinate
  const needleTip = polarToCartesian(cx, cy, radius - 6, actualAngle);
  const targetTip = polarToCartesian(cx, cy, radius + 8, targetAngle);
  const targetBase = polarToCartesian(cx, cy, radius - 16, targetAngle);

  // Format turnaround hours to readable text
  const formatHoursText = (hrs: number) => {
    if (hrs < 1.0) {
      return `${Math.round(hrs * 60)} min`;
    }
    const h = Math.floor(hrs);
    const m = Math.round((hrs - h) * 60);
    return m > 0 ? `${h}h ${m}m` : `${h}.0h`;
  };

  return (
    <div 
      className={`p-4 rounded-2xl bg-white dark:bg-[#111114] border transition-all duration-200 flex flex-col justify-between relative overflow-hidden group hover:shadow-md ${
        data.slaIndicator.status === 'delayed'
          ? 'border-rose-200 dark:border-rose-900/50 hover:border-rose-400'
          : data.slaIndicator.status === 'faster'
          ? 'border-emerald-200 dark:border-emerald-900/50 hover:border-emerald-400'
          : 'border-slate-200 dark:border-neutral-800 hover:border-[#c59b27]/60'
      }`}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
      onClick={onSelect}
    >
      {/* Top Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <StaffAvatar 
            name={data.name} 
            role={data.role} 
            staffColorHex={data.staffColorHex} 
            size="sm" 
          />
          <div className="min-w-0">
            <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">
              {data.name}
            </h4>
            <span className="text-[10px] text-slate-400 capitalize block truncate">
              {data.role === 'sourcing_data_entry' ? 'Data Entry (L1)' : 'QC Auditor (L2)'}
            </span>
          </div>
        </div>

        {/* SLA Status Badge */}
        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${data.slaIndicator.badgeClass}`}>
          {data.slaIndicator.status === 'faster' ? '⚡ ' : data.slaIndicator.status === 'on_time' ? '● ' : '▲ '}
          {data.slaIndicator.formattedDiff}
        </span>
      </div>

      {/* Interactive SVG Gauge Chart */}
      <div className="flex flex-col items-center justify-center my-1 relative">
        <svg width={width} height={height} className="overflow-visible">
          <defs>
            {/* Linear Gradient for SLA Progression Scale */}
            <linearGradient id={`sla-grad-${data.staffId}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" />   {/* Emerald: 30m - 1h */}
              <stop offset="25%" stopColor="#06B6D4" />  {/* Cyan: 1h - 3h */}
              <stop offset="60%" stopColor="#F59E0B" />  {/* Amber: 3h - 6h */}
              <stop offset="100%" stopColor="#EF4444" /> {/* Rose: 6h - 9h */}
            </linearGradient>

            {/* Filter for needle glow */}
            <filter id={`needle-glow-${data.staffId}`} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#000" floodOpacity="0.4" />
            </filter>
          </defs>

          {/* Background Track Arc */}
          <path
            d={describeArc(cx, cy, radius, startAngle, endAngle)}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            className="text-slate-100 dark:text-neutral-800"
          />

          {/* SLA Progression Scale Gradient Arc */}
          <path
            d={describeArc(cx, cy, radius, startAngle, endAngle)}
            fill="none"
            stroke={`url(#sla-grad-${data.staffId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            opacity={0.88}
          />

          {/* Target SLA Marker (Expected SLA based on difficulty rating) */}
          <line
            x1={targetBase.x}
            y1={targetBase.y}
            x2={targetTip.x}
            y2={targetTip.y}
            stroke="#DFB746"
            strokeWidth="3.5"
            strokeLinecap="round"
          >
            <title>{`Expected Target SLA: ${data.expectedSlaHours}h`}</title>
          </line>

          {/* Actual Turnaround Needle */}
          <line
            x1={cx}
            y1={cy}
            x2={needleTip.x}
            y2={needleTip.y}
            stroke={data.slaIndicator.status === 'delayed' ? '#EF4444' : '#10B981'}
            strokeWidth="3"
            strokeLinecap="round"
            filter={`url(#needle-glow-${data.staffId})`}
            className="transition-all duration-500 ease-out"
          />

          {/* Needle Center Pivot Pin */}
          <circle cx={cx} cy={cy} r="6" fill="#18181B" stroke="#C59B27" strokeWidth="2" />
          <circle cx={cx} cy={cy} r="2.5" fill="#DFB746" />

          {/* Min & Max Labels */}
          <text x={cx - radius - 5} y={cy + 13} fontSize="9" fontWeight="bold" fill="#64748B" textAnchor="middle">
            0.5h
          </text>
          <text x={cx} y={cy - radius - 6} fontSize="9" fontWeight="bold" fill="#64748B" textAnchor="middle">
            4.0h
          </text>
          <text x={cx + radius + 5} y={cy + 13} fontSize="9" fontWeight="bold" fill="#64748B" textAnchor="middle">
            9.0h
          </text>
        </svg>

        {/* Center Current Speed Display */}
        <div className="text-center -mt-2">
          <div className="flex items-baseline justify-center gap-1">
            <span className={`text-xl font-black font-mono tracking-tight ${
              data.slaIndicator.status === 'delayed' 
                ? 'text-rose-600 dark:text-rose-400' 
                : 'text-emerald-600 dark:text-emerald-400'
            }`}>
              {formatHoursText(data.actualTurnaroundHours)}
            </span>
            <span className="text-[10px] text-slate-400 font-bold">Avg</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
            Target SLA: <strong>{data.expectedSlaHours}h</strong> (Diff Mark: {data.avgDifficulty})
          </span>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-neutral-800/80 grid grid-cols-2 gap-2 text-xs">
        <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200/60 dark:border-neutral-800">
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Completed</span>
          <span className="font-extrabold text-slate-800 dark:text-white text-xs font-mono">
            {data.completedTicketsCount} Tickets
          </span>
        </div>
        <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200/60 dark:border-neutral-800 text-right">
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Fastest Ticket</span>
          <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-xs font-mono">
            {formatHoursText(data.fastestTicketHours)}
          </span>
        </div>
      </div>

      {/* Interactive Tooltip Callout on Hover */}
      {showTooltip && (
        <div className="absolute inset-x-3 bottom-3 p-3 bg-slate-900/95 dark:bg-black/95 text-white border border-[#c59b27]/60 rounded-xl shadow-xl text-[11px] space-y-1.5 z-20 animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between font-bold border-b border-neutral-700 pb-1">
            <span className="text-[#dfb746]">{data.name} Turnaround Audit</span>
            <span className="font-mono text-[10px]">{data.slaIndicator.status.toUpperCase()}</span>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[10px]">
            <div>• Current Avg: <strong className="text-white font-mono">{data.actualTurnaroundHours}h</strong></div>
            <div>• Expected SLA: <strong className="text-[#dfb746] font-mono">{data.expectedSlaHours}h</strong></div>
            <div>• Average Diff Mark: <strong className="text-white">{data.avgDifficulty} / 10</strong></div>
            <div>• Variance: <strong className={data.slaIndicator.colorClass}>{data.slaIndicator.formattedDiff}</strong></div>
          </div>
          <div className="text-[9px] text-slate-400 pt-0.5">
            SLA scale: 1 pt &le; 30m up to 10 pts &le; 9.0h.
          </div>
        </div>
      )}
    </div>
  );
};

interface SLAGaugeOverviewSectionProps {
  gaugesData: StaffSLAGaugeData[];
}

export const SLAGaugeOverviewSection: React.FC<SLAGaugeOverviewSectionProps> = ({ gaugesData }) => {
  const [roleFilter, setRoleFilter] = useState<'all' | 'data_entry' | 'qc'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filtered = gaugesData.filter((g) => {
    if (roleFilter === 'data_entry' && g.role !== 'sourcing_data_entry') return false;
    if (roleFilter === 'qc' && g.role !== 'sourcing_qc') return false;
    if (searchQuery.trim() && !g.name.toLowerCase().includes(searchQuery.toLowerCase().trim())) {
      return false;
    }
    return true;
  });

  const fasterCount = gaugesData.filter(g => g.slaIndicator.status === 'faster').length;
  const onTargetCount = gaugesData.filter(g => g.slaIndicator.status === 'on_time').length;
  const delayedCount = gaugesData.filter(g => g.slaIndicator.status === 'delayed').length;

  return (
    <div className="bg-white dark:bg-[#0c0c0e] border border-slate-200 dark:border-[#c59b27]/40 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-neutral-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#c59b27]/15 text-[#dfb746] border border-[#c59b27]/40 flex items-center justify-center font-bold shadow-xs">
            <Clock className="w-5 h-5 text-[#dfb746]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Staff SLA Progression Gauges (30-Minute to 9-Hour Scale)
              </h3>
              <span className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                1-10 Difficulty Scale Mapped
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live interactive speed gauges mapping each specialist's average ticket turnaround time against the official 0.5h &ndash; 9.0h SLA milestones
            </p>
          </div>
        </div>

        {/* Quick Tally Badges */}
        <div className="flex items-center gap-2 text-xs">
          <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-xl font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>{fasterCount} Faster</span>
          </span>
          <span className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-xl font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            <span>{onTargetCount} On Target</span>
          </span>
          {delayedCount > 0 && (
            <span className="bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2.5 py-1 rounded-xl font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>{delayedCount} Delayed</span>
            </span>
          )}
        </div>
      </div>

      {/* SLA Progression Scale Reference Tape */}
      <div className="p-3.5 bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-neutral-800 rounded-2xl space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-800 dark:text-white">
            <Zap className="w-3.5 h-3.5 text-[#dfb746]" />
            <span>Official SLA Scale Progression Rules:</span>
          </span>
          <span className="text-[11px] text-slate-500 font-mono">
            Scale: 1 pt (&le; 30m) &bull; 2 pts (&le; 1h) &bull; 3 pts (&le; 2h) &bull; ... &bull; 10 pts (&le; 9h)
          </span>
        </div>

        {/* 10 Step Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-1.5 text-center text-[10px]">
          {[
            { pt: 1, max: '30m (0.5h)', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' },
            { pt: 2, max: '1.0h', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' },
            { pt: 3, max: '2.0h', color: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30' },
            { pt: 4, max: '3.0h', color: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30' },
            { pt: 5, max: '4.0h', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30' },
            { pt: 6, max: '5.0h', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30' },
            { pt: 7, max: '6.0h', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30' },
            { pt: 8, max: '7.0h', color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30' },
            { pt: 9, max: '8.0h', color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30' },
            { pt: 10, max: '9.0h', color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30' },
          ].map(step => (
            <div key={step.pt} className={`p-1.5 rounded-lg border font-mono font-bold ${step.color}`}>
              <div>{step.pt} pt</div>
              <div className="text-[9px] opacity-80">&le; {step.max}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-black/60 p-1 rounded-xl border border-slate-200 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              roleFilter === 'all'
                ? 'bg-white dark:bg-[#18181b] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            All Sourcing Staff ({gaugesData.length})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('data_entry')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              roleFilter === 'data_entry'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Data Entry Specialists ({gaugesData.filter(g => g.role === 'sourcing_data_entry').length})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('qc')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              roleFilter === 'qc'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Quality Control Auditors ({gaugesData.filter(g => g.role === 'sourcing_qc').length})
          </button>
        </div>

        {/* Specialist Search Input */}
        <div className="relative min-w-[200px]">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter specialist by name..."
            className="w-full bg-slate-50 dark:bg-black border border-slate-200 dark:border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-[#c59b27]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Grid of Interactive SLA Gauges */}
      {filtered.length === 0 ? (
        <div className="text-center py-10 text-slate-400 text-xs">
          No specialists match your search criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((gauge) => (
            <SLAGaugeChart key={gauge.staffId} data={gauge} />
          ))}
        </div>
      )}
    </div>
  );
};
