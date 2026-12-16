import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Monitor,
  X,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import {
  formatClockInFeedback,
  formatClockOutFeedback,
  getLatestClockInForMemberToday,
  hasOpenDutyShiftToday,
  type ClockInFeedback,
} from '../utils/attendanceUtils.ts';
import { canViewAttendanceLog, isMarketManagerOnly } from '../utils/rolePermissions.ts';

interface DashboardWorkstationClockInBarProps {
  onOpenAttendanceLog?: () => void;
}

export const DashboardWorkstationClockInBar: React.FC<DashboardWorkstationClockInBarProps> = ({
  onOpenAttendanceLog,
}) => {
  const {
    currentUser,
    attendanceRecords,
    recordAttendanceLogin,
    recordAttendanceLogout,
  } = useCRM();
  const [clockInFeedback, setClockInFeedback] = useState<ClockInFeedback | null>(null);

  useEffect(() => {
    setClockInFeedback(null);
  }, [currentUser?.id]);

  if (!currentUser) return null;

  const canOpenAttendanceLog = canViewAttendanceLog(currentUser);
  const latestTodayRecord = getLatestClockInForMemberToday(
    attendanceRecords,
    currentUser.id
  );
  const canClockOut = hasOpenDutyShiftToday(latestTodayRecord);

  const handleClockIn = () => {
    const record = recordAttendanceLogin(currentUser, false);
    setClockInFeedback(formatClockInFeedback(record));
  };

  const handleClockOut = () => {
    const res = recordAttendanceLogout(currentUser);
    if (res.success && res.record) {
      setClockInFeedback(formatClockOutFeedback(res.record));
    } else {
      setClockInFeedback({
        tone: 'error',
        message: res.error || 'Please Clock-In on Office Desktop before recording Clock-Out.',
      });
    }
  };

  return (
    <section
      aria-label="Office Workstation Clock-In"
      data-testid="dashboard-workstation-clockin-bar"
      className="bg-white dark:bg-[#0B0B0D] border border-slate-200 dark:border-[#C59B27]/35 rounded-2xl px-4 py-3 text-slate-900 dark:text-white shadow-xs transition-colors duration-200"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Staff Identity, Shift & Workstation Status (clean unboxed metadata) */}
        <div className="flex items-center gap-3 min-w-0">
          <StaffAvatar
            name={currentUser.name}
            role={currentUser.role}
            staffColorHex={currentUser.staffColorHex}
            size="md"
            showOnlineDot
          />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-bold text-slate-900 dark:text-white truncate">
                {currentUser.name}
              </span>
              <span className="text-slate-400 dark:text-neutral-600" aria-hidden="true">·</span>
              <span className="text-[#8c6910] dark:text-[#DFB746] font-semibold">
                {currentUser.dutyShift || '08:30 - 17:30'}
              </span>
              {currentUser.assignedIpAddress && (
                <>
                  <span className="text-slate-400 dark:text-neutral-600" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-neutral-300">
                    Workstation IP {currentUser.assignedIpAddress}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5">
              <span>{currentUser.title}</span>
              <span className="text-slate-400 dark:text-neutral-600" aria-hidden="true">·</span>
              <span>Weekend: {currentUser.weekendDays?.join(' & ') || 'Friday & Saturday'}</span>
              <span className="text-slate-400 dark:text-neutral-600" aria-hidden="true">·</span>
              {latestTodayRecord ? (
                latestTodayRecord.logoutFormatted ? (
                  <span
                    data-testid="clockin-today-status"
                    className="text-sky-700 dark:text-sky-300 font-semibold"
                  >
                    Clocked in at {latestTodayRecord.loginFormatted} · Clocked out at {latestTodayRecord.logoutFormatted} (Duty Completed)
                  </span>
                ) : (
                  <span
                    data-testid="clockin-today-status"
                    className={
                      latestTodayRecord.isLate
                        ? 'text-amber-700 dark:text-amber-300 font-semibold'
                        : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    }
                  >
                    Clocked in today at {latestTodayRecord.loginFormatted}
                    {latestTodayRecord.isLate ? ' (Late Arrival)' : ' (On Time)'}
                  </span>
                )
              ) : (
                <span
                  data-testid="clockin-today-status"
                  className="text-slate-600 dark:text-neutral-300 font-medium"
                >
                  Not clocked in today
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Primary Workstation Clock-In, Clock-Out CTA & Attendance Log Trigger (Head & Supervision only) */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="clock-in-desktop-btn"
            onClick={handleClockIn}
            className="px-4 py-2 bg-[#C59B27] hover:bg-[#DFB746] text-black rounded-xl text-xs font-black shadow-xs transition flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFB746]"
          >
            <Monitor className="w-4 h-4 shrink-0" />
            <span>Clock-In on Office Desktop</span>
          </button>

          <button
            type="button"
            data-testid="clock-out-desktop-btn"
            onClick={handleClockOut}
            disabled={!canClockOut}
            title={
              canClockOut
                ? 'Record end-of-duty check-out on Office Desktop'
                : latestTodayRecord?.logoutFormatted
                ? `Already clocked out today at ${latestTodayRecord.logoutFormatted}`
                : 'Clock in on Office Desktop first to enable end-of-duty check-out'
            }
            className={`px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFB746] ${
              canClockOut
                ? 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
                : 'bg-slate-100 dark:bg-[#141418] border border-slate-200 dark:border-neutral-800 text-slate-400 dark:text-neutral-500 cursor-not-allowed'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Clock-Out on Office Desktop</span>
          </button>

          {canOpenAttendanceLog && onOpenAttendanceLog && (
            <button
              type="button"
              onClick={onOpenAttendanceLog}
              className="px-3 py-2 bg-slate-50 hover:bg-slate-100 dark:bg-[#141418] dark:hover:bg-[#1E1E24] border border-slate-200 dark:border-neutral-800 hover:border-[#C59B27]/50 text-slate-700 dark:text-neutral-200 hover:text-slate-950 dark:hover:text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFB746]"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#DFB746]" />
              <span>{isMarketManagerOnly(currentUser) ? 'My Attendance Log' : 'Attendance Log'}</span>
            </button>
          )}
        </div>
      </div>

      {clockInFeedback && (
        <div
          role="status"
          data-testid="dashboard-clockin-feedback"
          className={`mt-2.5 px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 ${
            clockInFeedback.tone === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-500/40'
              : clockInFeedback.tone === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/40'
              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-500/40'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {clockInFeedback.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate sm:whitespace-normal">{clockInFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setClockInFeedback(null)}
            aria-label="Dismiss clock-in confirmation"
            className="text-current/70 hover:text-current p-0.5 rounded cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </section>
  );
};
