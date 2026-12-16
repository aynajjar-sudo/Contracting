import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { buildCalendarMonthGrid } from '../utils/rolePermissions.ts';

interface DropdownYearCalendarProps {
  id?: string;
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (nextIsoDate: string) => void;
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

function parseIsoDate(iso: string): { year: number; month0: number; day: number } {
  const parts = iso.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return {
      year: parts[0],
      month0: Math.max(0, Math.min(11, parts[1] - 1)),
      day: parts[2],
    };
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month0: now.getMonth(),
    day: now.getDate(),
  };
}

export const DropdownYearCalendar: React.FC<DropdownYearCalendarProps> = ({
  id,
  label,
  value,
  onChange,
  minYear = 2024,
  maxYear = 2032,
  align = 'left',
}) => {
  const parsed = useMemo(() => parseIsoDate(value), [value]);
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
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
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

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-label={label ? `${label}: ${value}` : `Select date: ${value}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] hover:border-[#C59B27]/70 rounded-lg px-2.5 py-2 text-neutral-900 dark:text-white font-mono text-xs flex items-center justify-between gap-2 focus:border-[#C59B27] focus:outline-none cursor-pointer transition"
      >
        <span>{value || 'Select Date'}</span>
        <CalendarIcon className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#DFB746] shrink-0" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label ? `${label} Calendar` : 'Calendar Date Picker'}
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} mt-1.5 w-72 bg-white dark:bg-[#111114] border border-[#C59B27]/60 rounded-xl shadow-2xl p-3 z-[80] space-y-2.5`}
        >
          {/* Year & Month Dropdown Selectors */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-[#18181B] dark:hover:bg-[#27272A] text-neutral-700 hover:text-neutral-900 dark:text-slate-300 dark:hover:text-white border border-neutral-200 dark:border-[#27272A] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1.5 flex-1">
              <select
                value={viewMonth0}
                onChange={(e) => setViewMonth0(Number(e.target.value))}
                aria-label={`${label || 'Date'} Month`}
                className="flex-1 bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg px-2 py-1 text-[11px] font-bold text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none cursor-pointer"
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
                aria-label={`${label || 'Date'} Year`}
                className="w-20 bg-neutral-50 dark:bg-black border border-[#C59B27]/50 dark:border-[#C59B27]/40 rounded-lg px-2 py-1 text-[11px] font-extrabold text-[#8c6910] dark:text-[#DFB746] focus:border-[#C59B27] focus:outline-none cursor-pointer"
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
              className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-[#18181B] dark:hover:bg-[#27272A] text-neutral-700 hover:text-neutral-900 dark:text-slate-300 dark:hover:text-white border border-neutral-200 dark:border-[#27272A] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-neutral-500 dark:text-slate-400">
            {WEEKDAY_LABELS.map((wd) => (
              <div key={wd} className="py-0.5">
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.isoDate === value;
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => {
                    onChange(cell.isoDate);
                    setOpen(false);
                  }}
                  className={`py-1.5 rounded-lg text-[11px] font-mono transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#C59B27] text-black font-black shadow-xs'
                      : cell.inCurrentMonth
                      ? 'text-neutral-900 hover:bg-neutral-100 dark:text-slate-100 dark:hover:bg-[#27272A] font-semibold'
                      : 'text-neutral-400 hover:bg-neutral-50 dark:text-slate-600 dark:hover:bg-[#18181B]'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
