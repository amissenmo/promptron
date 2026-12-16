import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import {
  FREE_TIER_TOKEN_CAP,
  formatFreeRefillCountdown,
} from '../utils/saasStore';

interface FreeTokenRefillCountdownProps {
  freeTokenRefillAt?: string | null;
  isEligible: boolean;
  tokenBalance: number;
  uiLang: 'fa' | 'en';
  onRefillDue?: () => void;
  variant?: 'compact' | 'card';
}

/**
 * Displays a concise bilingual 24h refill countdown ONLY for eligible free-tier users
 * whose current balance is below 10 tokens and who have an active persistent refill timestamp.
 * Automatically triggers a balance refresh callback when the countdown reaches zero.
 */
export const FreeTokenRefillCountdown: React.FC<FreeTokenRefillCountdownProps> = ({
  freeTokenRefillAt,
  isEligible,
  tokenBalance,
  uiLang,
  onRefillDue,
  variant = 'compact',
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const firedForTargetRef = useRef<string | null>(null);

  const shouldRender =
    isEligible &&
    tokenBalance < FREE_TIER_TOKEN_CAP &&
    typeof freeTokenRefillAt === 'string' &&
    freeTokenRefillAt.trim().length > 0;

  const countdown = shouldRender
    ? formatFreeRefillCountdown(freeTokenRefillAt, uiLang, nowMs)
    : null;

  useEffect(() => {
    if (!shouldRender || !freeTokenRefillAt) return;
    setNowMs(Date.now());

    const targetMs = Date.parse(freeTokenRefillAt);
    if (!Number.isFinite(targetMs)) return;

    const remaining = targetMs - Date.now();
    const intervalMs = remaining <= 120_000 ? 1_000 : 15_000;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [shouldRender, freeTokenRefillAt]);

  useEffect(() => {
    if (!shouldRender || !freeTokenRefillAt || !countdown) return;
    if (countdown.remainingMs <= 0) {
      if (firedForTargetRef.current !== freeTokenRefillAt) {
        firedForTargetRef.current = freeTokenRefillAt;
        onRefillDue?.();
      }
    }
  }, [shouldRender, freeTokenRefillAt, countdown, onRefillDue]);

  if (!shouldRender || !countdown) {
    return null;
  }

  if (variant === 'card') {
    return (
      <div
        data-testid="free-refill-countdown"
        className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F0F7FF] dark:bg-blue-950/50 border border-[#D2E3FC] dark:border-blue-800/70 text-[11px] sm:text-xs font-medium text-[#1557B0] dark:text-blue-300 leading-snug"
      >
        <Clock className="w-3.5 h-3.5 shrink-0 text-[#1A73E8] dark:text-blue-400" />
        <span className="tabular-nums">{countdown.text}</span>
      </div>
    );
  }

  return (
    <div
      data-testid="free-refill-countdown"
      className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1557B0] dark:text-blue-300 leading-snug"
    >
      <Clock className="w-3 h-3 shrink-0 text-[#1A73E8] dark:text-blue-400" />
      <span className="tabular-nums">{countdown.text}</span>
    </div>
  );
};
