import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { buildCalendarMonthGrid } from '../utils/rolePermissions.ts';
import {
  HOUR_OPTIONS,
  MINUTE_OPTIONS,
  buildSharedDateTimeIso,
  formatSharedDateTimeDisplay,
  getCurrentLocalSharedDateTime,
  parseSharedDateTime,
} from '../utils/contractShareUtils.ts';

interface DropdownDateTimeCalendarProps {
  id?: string;
  label?: string;
  value: string; // YYYY-MM-DDTHH:mm
  onChange: (nextDateTimeIso: string) => void;
  minYear?: number;
  maxYear?: number;
  align?: 'left' | 'right';
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const DropdownDateTimeCalendar: React.FC<DropdownDateTimeCalendarProps> = ({
  id,
  label = 'Shared Date & Time',
  value,
  onChange,
  minYear = 2024,
  maxYear = 2032,
  align = 'left',
}) => {
  const parsed = useMemo(() => parseSharedDateTime(value), [value]);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(parsed.year);
  const [viewMonth0, setViewMonth0] = useState<number>(parsed.month0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setViewYear(parsed.year);
    setViewMonth0(parsed.month0);
  }, [parsed.year, parsed.month0]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const years = useMemo(() => {
    const start = Math.min(minYear, parsed.year);
    const end = Math.max(maxYear, parsed.year);
    const list: number[] = [];
    for (let y = start; y <= end; y++) {
      list.push(y);
    }
    return list;
  }, [minYear, maxYear, parsed.year]);

  const cells = useMemo(() => buildCalendarMonthGrid(viewYear, viewMonth0), [viewYear, viewMonth0]);

  const handlePrevMonth = () => {
    if (viewMonth0 === 0) {
      setViewYear((y) => Math.max(years[0], y - 1));
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth0 === 11) {
      setViewYear((y) => Math.min(years[years.length - 1], y + 1));
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const handleSelectDay = (isoDate: string) => {
    onChange(buildSharedDateTimeIso(isoDate, parsed.hour, parsed.minute));
  };

  const handleSelectHour = (nextHour: string) => {
    onChange(buildSharedDateTimeIso(parsed.date, nextHour, parsed.minute));
  };

  const handleSelectMinute = (nextMinute: string) => {
    onChange(buildSharedDateTimeIso(parsed.date, parsed.hour, nextMinute));
  };

  const handleSetNow = () => {
    const nowIso = getCurrentLocalSharedDateTime();
    onChange(nowIso);
  };

  const displayValue = formatSharedDateTimeDisplay(value);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        data-testid="shared-datetime-trigger"
        aria-label={`${label}: ${displayValue}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full bg-indigo-50/60 dark:bg-indigo-950/30 border-2 border-indigo-200 dark:border-indigo-800 hover:border-indigo-400 dark:hover:border-indigo-600 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between gap-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer transition shadow-xs"
      >
        <span className="inline-flex items-center gap-2 font-mono tabular-nums truncate">
          <CalendarIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>{displayValue}</span>
        </span>
        <span className="inline-flex items-center gap-1 shrink-0 text-slate-500 dark:text-slate-400">
          <Clock className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`${label} Calendar`}
          data-testid="shared-datetime-popover"
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl shadow-2xl p-3.5 z-[90] space-y-3`}
        >
          {/* Month & Year Dropdown Selectors */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1.5 flex-1">
              <select
                value={viewMonth0}
                onChange={(e) => setViewMonth0(Number(e.target.value))}
                aria-label={`${label} Month`}
                className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                aria-label={`${label} Year`}
                className="w-20 bg-slate-50 dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 rounded-lg px-2 py-1 text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
              >
                {years.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
            {WEEKDAY_LABELS.map((wd) => (
              <div key={wd} className="py-0.5">
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.isoDate === parsed.date;
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  aria-label={`Select date ${cell.isoDate}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectDay(cell.isoDate)}
                  className={`py-1.5 rounded-lg text-[11px] font-mono transition cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white font-black shadow-xs'
                      : cell.inCurrentMonth
                      ? 'text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-slate-800 font-semibold'
                      : 'text-slate-400 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Time Drop-down Selectors (Hour & Minute) */}
          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-indigo-500" />
                <span>Shared Time (24h)</span>
              </span>
              <span className="font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">
                {parsed.hour}:{parsed.minute}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor={`${id || 'shared-datetime'}-hour`}
                  className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5"
                >
                  Hour
                </label>
                <select
                  id={`${id || 'shared-datetime'}-hour`}
                  aria-label="Shared Hour"
                  value={parsed.hour}
                  onChange={(e) => handleSelectHour(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  {HOUR_OPTIONS.map((hh) => (
                    <option key={hh} value={hh}>
                      {hh}:00
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${id || 'shared-datetime'}-minute`}
                  className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5"
                >
                  Minute
                </label>
                <select
                  id={`${id || 'shared-datetime'}-minute`}
                  aria-label="Shared Minute"
                  value={parsed.minute}
                  onChange={(e) => handleSelectMinute(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  {MINUTE_OPTIONS.map((mm) => (
                    <option key={mm} value={mm}>
                      :{mm}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Actions Footer */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleSetNow}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              Current Date & Time
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[11px] font-bold text-white transition cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
