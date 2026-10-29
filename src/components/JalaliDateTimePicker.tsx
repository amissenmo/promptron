import React, { useState, useRef, useEffect } from 'react';
import { Calendar, Clock, ChevronRight, ChevronLeft, Check } from 'lucide-react';
import {
  JALALI_MONTHS_FA,
  JALALI_MONTHS_EN,
  getJalaliMonthLength,
  formatJalaliDateTime,
} from '../utils/promptEngine';

interface JalaliDateTimePickerProps {
  value: string;
  onChange: (formattedValue: string) => void;
  uiLang: 'fa' | 'en';
}

const WEEKDAYS_FA = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const WEEKDAYS_EN = ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'];

export const JalaliDateTimePicker: React.FC<JalaliDateTimePickerProps> = ({
  value,
  onChange,
  uiLang,
}) => {
  const isFa = uiLang === 'fa';
  const [open, setOpen] = useState(false);

  // Default to current Jalali year 1405, month 7 (Mehr), day 29
  const [jy, setJy] = useState<number>(1405);
  const [jm, setJm] = useState<number>(7);
  const [jd, setJd] = useState<number>(29);
  const [hour, setHour] = useState<number>(14);
  const [minute, setMinute] = useState<number>(30);

  const containerRef = useRef<HTMLDivElement>(null);

  const toFaNum = (n: number | string) => {
    const str = String(n);
    if (!isFa) return str;
    const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return str.replace(/\d/g, (d) => faDigits[Number(d)]);
  };

  const applySelection = (
    nextY: number,
    nextM: number,
    nextD: number,
    nextH: number,
    nextMin: number
  ) => {
    const maxDay = getJalaliMonthLength(nextY, nextM);
    const safeDay = Math.min(nextD, maxDay);
    setJy(nextY);
    setJm(nextM);
    setJd(safeDay);
    setHour(nextH);
    setMinute(nextMin);
    const formatted = formatJalaliDateTime({
      jy: nextY,
      jm: nextM,
      jd: safeDay,
      hour: nextH,
      minute: nextMin,
      usePersianDigits: isFa,
    });
    onChange(formatted);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const daysInMonth = getJalaliMonthLength(jy, jm);
  // Deterministic weekday offset for clean visual calendar grid
  const startOffset = (jy + jm * 2) % 7;

  const handlePrevMonth = () => {
    if (jm === 1) {
      applySelection(jy - 1, 12, jd, hour, minute);
    } else {
      applySelection(jy, jm - 1, jd, hour, minute);
    }
  };

  const handleNextMonth = () => {
    if (jm === 12) {
      applySelection(jy + 1, 1, jd, hour, minute);
    } else {
      applySelection(jy, jm + 1, jd, hour, minute);
    }
  };

  const monthNames = isFa ? JALALI_MONTHS_FA : JALALI_MONTHS_EN;
  const weekdayNames = isFa ? WEEKDAYS_FA : WEEKDAYS_EN;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          isFa
            ? 'انتخاب تاریخ و ساعت واریز از تقویم شمسی'
            : 'Select Payment Date & Time from Jalali Calendar'
        }
        className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8] dark:hover:border-blue-400 text-xs sm:text-sm text-[#1F1F1F] dark:text-white flex items-center justify-between gap-2 cursor-pointer transition-colors"
      >
        <span className="font-mono tabular-nums truncate">
          {value ||
            formatJalaliDateTime({
              jy,
              jm,
              jd,
              hour,
              minute,
              usePersianDigits: isFa,
            })}
        </span>
        <Calendar className="w-4 h-4 text-[#1A73E8] dark:text-blue-400 shrink-0" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={isFa ? 'تقویم شمسی (جلالی)' : 'Persian Jalali Calendar'}
          className="absolute z-50 bottom-full mb-2 end-0 w-72 sm:w-80 rounded-3xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 m3-composer-shadow p-3.5 text-[#1F1F1F] dark:text-white"
        >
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
                aria-label={isFa ? 'انتخاب ماه شمسی' : 'Select Jalali Month'}
                value={jm}
                onChange={(e) =>
                  applySelection(jy, Number(e.target.value), jd, hour, minute)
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
                aria-label={isFa ? 'انتخاب سال شمسی' : 'Select Jalali Year'}
                value={jy}
                onChange={(e) =>
                  applySelection(Number(e.target.value), jm, jd, hour, minute)
                }
                className="px-2 py-1 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white focus:outline-none cursor-pointer"
              >
                {[1404, 1405, 1406].map((yr) => (
                  <option key={yr} value={yr}>
                    {toFaNum(yr)}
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
            {weekdayNames.map((w) => (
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
              const isSelected = dayNum === jd;
              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => applySelection(jy, jm, dayNum, hour, minute)}
                  className={`h-7 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center ${
                    isSelected
                      ? 'bg-[#1A73E8] text-white shadow-2xs'
                      : 'text-[#1F1F1F] dark:text-gray-200 hover:bg-[#E8F0FE] dark:hover:bg-gray-800'
                  }`}
                >
                  {toFaNum(dayNum)}
                </button>
              );
            })}
          </div>

          {/* Time Picker Row (Hour & Minute) */}
          <div className="mt-3 pt-3 border-t border-[#F1F3F4] dark:border-gray-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5F6368] dark:text-gray-300">
              <Clock className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
              <span>{isFa ? 'ساعت واریز:' : 'Time:'}</span>
            </span>

            <div className="flex items-center gap-1.5" dir="ltr">
              <select
                aria-label={isFa ? 'ساعت واریز' : 'Payment Hour'}
                value={hour}
                onChange={(e) =>
                  applySelection(jy, jm, jd, Number(e.target.value), minute)
                }
                className="px-2 py-1 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono font-bold text-[#1F1F1F] dark:text-white focus:outline-none cursor-pointer"
              >
                {Array.from({ length: 24 }).map((_, h) => (
                  <option key={h} value={h}>
                    {toFaNum(String(h).padStart(2, '0'))}
                  </option>
                ))}
              </select>
              <span className="font-bold text-xs text-[#5F6368] dark:text-gray-400">
                :
              </span>
              <select
                aria-label={isFa ? 'دقیقه واریز' : 'Payment Minute'}
                value={minute}
                onChange={(e) =>
                  applySelection(jy, jm, jd, hour, Number(e.target.value))
                }
                className="px-2 py-1 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono font-bold text-[#1F1F1F] dark:text-white focus:outline-none cursor-pointer"
              >
                {Array.from({ length: 12 }).map((_, idx) => {
                  const m = idx * 5;
                  return (
                    <option key={m} value={m}>
                      {toFaNum(String(m).padStart(2, '0'))}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Confirm Button */}
          <div className="mt-3 pt-2.5 border-t border-[#F1F3F4] dark:border-gray-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => applySelection(1405, 7, 29, 14, 30)}
              className="px-3 py-1.5 rounded-xl bg-[#F1F3F4] dark:bg-gray-800 text-[11px] font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
            >
              {isFa ? 'امروز (هم‌اکنون)' : 'Today / Now'}
            </button>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isFa ? 'تایید تاریخ و ساعت' : 'Confirm Date & Time'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
