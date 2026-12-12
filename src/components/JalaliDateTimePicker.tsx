import React, { useState, useRef, useEffect } from 'react';
import {
  Calendar,
  Clock,
  ChevronRight,
  ChevronLeft,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  JALALI_MONTH_NAMES_FA,
  GREGORIAN_MONTH_NAMES_EN,
  WEEKDAY_NAMES_FA,
  WEEKDAY_NAMES_EN,
  gregorianToJalali,
  jalaliToGregorian,
  getExactJalaliMonthLength,
  getExactGregorianMonthLength,
  getJalaliMonthStartOffset,
  getGregorianMonthStartOffset,
  formatDateTimeDisplay,
  parseAnyDateToTimestamp,
  toPersianDigits,
} from '../utils/reportExporter';

interface JalaliDateTimePickerProps {
  value: string;
  valueIso?: string;
  onChange: (formattedValue: string, isoString?: string) => void;
  uiLang: 'fa' | 'en';
  includeWeekday?: boolean;
  showInlineNowButton?: boolean;
  ariaLabel?: string;
  testId?: string;
}

const WEEKDAY_SHORT_FA = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const WEEKDAY_SHORT_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const JalaliDateTimePicker: React.FC<JalaliDateTimePickerProps> = ({
  value,
  valueIso,
  onChange,
  uiLang,
  includeWeekday = true,
  showInlineNowButton = false,
  ariaLabel,
  testId,
}) => {
  const isFa = uiLang === 'fa';
  const [open, setOpen] = useState(false);

  const resolveInitialDate = (): Date => {
    const ts =
      parseAnyDateToTimestamp(valueIso) ?? parseAnyDateToTimestamp(value);
    return ts !== null ? new Date(ts) : new Date();
  };

  const [selectedDate, setSelectedDate] = useState<Date>(resolveInitialDate);

  // Sync internal calendar state whenever valueIso or value changes externally (e.g., presets or "Now")
  useEffect(() => {
    const ts =
      parseAnyDateToTimestamp(valueIso) ?? parseAnyDateToTimestamp(value);
    if (ts !== null && !Number.isNaN(ts)) {
      setSelectedDate(new Date(ts));
    }
  }, [valueIso, value]);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const toLocalNum = (n: number | string) =>
    isFa ? toPersianDigits(n) : String(n);

  const gy = selectedDate.getFullYear();
  const gm = selectedDate.getMonth() + 1;
  const gd = selectedDate.getDate();
  const hour = selectedDate.getHours();
  const minute = selectedDate.getMinutes();
  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);

  const activeYear = isFa ? jy : gy;
  const activeMonth = isFa ? jm : gm;
  const activeDay = isFa ? jd : gd;

  const currentNow = new Date();
  const currentActiveYear = isFa
    ? gregorianToJalali(
        currentNow.getFullYear(),
        currentNow.getMonth() + 1,
        currentNow.getDate()
      ).jy
    : currentNow.getFullYear();
  const yearOptions = Array.from(
    { length: 7 },
    (_, i) => currentActiveYear - 3 + i
  );
  if (!yearOptions.includes(activeYear)) {
    yearOptions.push(activeYear);
    yearOptions.sort((a, b) => a - b);
  }

  const commitDate = (nextDate: Date) => {
    setSelectedDate(nextDate);
    const formatted = formatDateTimeDisplay(nextDate, uiLang, includeWeekday);
    onChange(formatted, nextDate.toISOString());
  };

  const applyCalendarParts = (
    nextY: number,
    nextM: number,
    nextD: number,
    nextH: number,
    nextMin: number
  ) => {
    if (isFa) {
      const maxD = getExactJalaliMonthLength(nextY, nextM);
      const safeD = Math.min(Math.max(1, nextD), maxD);
      const g = jalaliToGregorian(nextY, nextM, safeD);
      commitDate(new Date(g.gy, g.gm - 1, g.gd, nextH, nextMin, 0, 0));
    } else {
      const maxD = getExactGregorianMonthLength(nextY, nextM);
      const safeD = Math.min(Math.max(1, nextD), maxD);
      commitDate(new Date(nextY, nextM - 1, safeD, nextH, nextMin, 0, 0));
    }
  };

  const handleSetNow = () => {
    const now = new Date();
    commitDate(now);
  };

  const handlePrevMonth = () => {
    if (activeMonth === 1) {
      applyCalendarParts(activeYear - 1, 12, activeDay, hour, minute);
    } else {
      applyCalendarParts(activeYear, activeMonth - 1, activeDay, hour, minute);
    }
  };

  const handleNextMonth = () => {
    if (activeMonth === 12) {
      applyCalendarParts(activeYear + 1, 1, activeDay, hour, minute);
    } else {
      applyCalendarParts(activeYear, activeMonth + 1, activeDay, hour, minute);
    }
  };

  const daysInMonth = isFa
    ? getExactJalaliMonthLength(jy, jm)
    : getExactGregorianMonthLength(gy, gm);
  const startOffset = isFa
    ? getJalaliMonthStartOffset(jy, jm)
    : getGregorianMonthStartOffset(gy, gm);
  const monthNames = isFa ? JALALI_MONTH_NAMES_FA : GREGORIAN_MONTH_NAMES_EN;
  const weekdayHeaders = isFa ? WEEKDAY_SHORT_FA : WEEKDAY_SHORT_EN;
  const activeWeekdayFull = isFa
    ? WEEKDAY_NAMES_FA[selectedDate.getDay()]
    : WEEKDAY_NAMES_EN[selectedDate.getDay()];

  const displayValue =
    value || formatDateTimeDisplay(selectedDate, uiLang, includeWeekday);

  return (
    <div className="relative flex items-center gap-1.5" ref={containerRef}>
      <button
        type="button"
        data-testid={testId}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          ariaLabel ||
          (isFa
            ? 'انتخاب تاریخ، روز و ساعت از تقویم شمسی'
            : 'Select Date, Day & Time from Calendar')
        }
        className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8] dark:hover:border-blue-400 text-xs text-[#1F1F1F] dark:text-white flex items-center justify-between gap-2 cursor-pointer transition-colors"
      >
        <span className="font-mono tabular-nums truncate">{displayValue}</span>
        <Calendar className="w-4 h-4 text-[#1A73E8] dark:text-blue-400 shrink-0" />
      </button>

      {showInlineNowButton && (
        <button
          type="button"
          onClick={handleSetNow}
          title={
            isFa
              ? 'تنظیم روی تاریخ، روز و ساعت دقیق هم‌اکنون'
              : 'Set to exact current date, day & time'
          }
          className="min-h-[42px] px-2.5 py-2 rounded-2xl bg-[#E8F0FE] dark:bg-blue-950/60 hover:bg-[#D2E3FC] dark:hover:bg-blue-900/60 border border-[#1A73E8]/30 text-[#1A73E8] dark:text-blue-300 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0"
        >
          {isFa ? 'هم‌اکنون' : 'Now'}
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label={
            isFa ? 'تقویم و ساعت دقیق (شمسی)' : 'Date & Time Picker (Gregorian)'
          }
          className="absolute z-[65] top-full mt-2 end-0 w-76 sm:w-80 max-w-[calc(100vw-2rem)] rounded-3xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 m3-composer-shadow p-3.5 text-[#1F1F1F] dark:text-white"
        >
          {/* Current Day-of-Week Indicator */}
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#F1F3F4] dark:border-gray-800">
            <span className="text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {activeWeekdayFull} ·{' '}
                {toLocalNum(String(hour).padStart(2, '0'))}:
                {toLocalNum(String(minute).padStart(2, '0'))}
              </span>
            </span>
            <button
              type="button"
              onClick={handleSetNow}
              className="px-2.5 py-1 rounded-xl bg-[#E8F0FE] dark:bg-blue-950/70 hover:bg-[#D2E3FC] text-[11px] font-bold text-[#1A73E8] dark:text-blue-300 cursor-pointer"
            >
              {isFa ? 'هم‌اکنون (Now)' : 'Set Now'}
            </button>
          </div>

          {/* Calendar Header: Month & Year Navigation */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1F3F4] dark:border-gray-800">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label={isFa ? 'ماه قبل' : 'Previous Month'}
              className="p-1.5 rounded-xl hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-300 cursor-pointer"
            >
              {isFa ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label={isFa ? 'انتخاب ماه' : 'Select Month'}
                value={activeMonth}
                onChange={(e) =>
                  applyCalendarParts(
                    activeYear,
                    Number(e.target.value),
                    activeDay,
                    hour,
                    minute
                  )
                }
                className="px-2 py-1 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white focus:outline-none cursor-pointer"
              >
                {monthNames.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>

              <select
                aria-label={isFa ? 'انتخاب سال' : 'Select Year'}
                value={activeYear}
                onChange={(e) =>
                  applyCalendarParts(
                    Number(e.target.value),
                    activeMonth,
                    activeDay,
                    hour,
                    minute
                  )
                }
                className="px-2 py-1 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white focus:outline-none cursor-pointer"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {toLocalNum(yr)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label={isFa ? 'ماه بعد' : 'Next Month'}
              className="p-1.5 rounded-xl hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-300 cursor-pointer"
            >
              {isFa ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center mt-2 mb-1">
            {weekdayHeaders.map((w) => (
              <span
                key={w}
                className="text-[11px] font-bold text-[#5F6368] dark:text-gray-400 py-0.5"
              >
                {w}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: startOffset }).map((_, idx) => (
              <span key={`empty-${idx}`} className="h-7" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const isSelected = dayNum === activeDay;
              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() =>
                    applyCalendarParts(
                      activeYear,
                      activeMonth,
                      dayNum,
                      hour,
                      minute
                    )
                  }
                  className={`h-7 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center tabular-nums ${
                    isSelected
                      ? 'bg-[#1A73E8] text-white shadow-2xs'
                      : 'text-[#1F1F1F] dark:text-gray-200 hover:bg-[#E8F0FE] dark:hover:bg-gray-800'
                  }`}
                >
                  {toLocalNum(dayNum)}
                </button>
              );
            })}
          </div>

          {/* Exact Hour & Minute Picker (00-23 : 00-59) */}
          <div className="mt-3 pt-3 border-t border-[#F1F3F4] dark:border-gray-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5F6368] dark:text-gray-300">
              <Clock className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
              <span>{isFa ? 'ساعت و دقیقه:' : 'Time (HH:mm):'}</span>
            </span>

            <div className="flex items-center gap-1.5" dir="ltr">
              <select
                aria-label={isFa ? 'ساعت' : 'Hour'}
                value={hour}
                onChange={(e) =>
                  applyCalendarParts(
                    activeYear,
                    activeMonth,
                    activeDay,
                    Number(e.target.value),
                    minute
                  )
                }
                className="px-2 py-1 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono font-bold text-[#1F1F1F] dark:text-white focus:outline-none cursor-pointer"
              >
                {Array.from({ length: 24 }).map((_, h) => (
                  <option key={h} value={h}>
                    {toLocalNum(String(h).padStart(2, '0'))}
                  </option>
                ))}
              </select>
              <span className="font-bold text-xs text-[#5F6368] dark:text-gray-400">
                :
              </span>
              <select
                aria-label={isFa ? 'دقیقه' : 'Minute'}
                value={minute}
                onChange={(e) =>
                  applyCalendarParts(
                    activeYear,
                    activeMonth,
                    activeDay,
                    hour,
                    Number(e.target.value)
                  )
                }
                className="px-2 py-1 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono font-bold text-[#1F1F1F] dark:text-white focus:outline-none cursor-pointer"
              >
                {Array.from({ length: 60 }).map((_, m) => (
                  <option key={m} value={m}>
                    {toLocalNum(String(m).padStart(2, '0'))}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Footer Action Row */}
          <div className="mt-3 pt-2.5 border-t border-[#F1F3F4] dark:border-gray-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleSetNow}
              className="px-3 py-1.5 rounded-xl bg-[#F1F3F4] dark:bg-gray-800 text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 hover:bg-[#E8F0FE] dark:hover:bg-gray-700 cursor-pointer"
            >
              {isFa ? 'امروز (هم‌اکنون)' : 'Today / Now'}
            </button>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isFa ? 'تایید' : 'Confirm'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
