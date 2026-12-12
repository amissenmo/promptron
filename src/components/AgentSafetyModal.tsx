import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  X,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Lock,
  ClipboardPaste,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  AgentLaunchResult,
  AgentPlatformId,
  copyPromptToClipboardAsync,
  launchAgentSynchronously,
  resolveAgentLaunchPlan,
} from '../utils/agentLauncher';
import {
  classifyVpnGateState,
  fetchNetworkRegionStatus,
  NetworkRegionStatus,
  VpnGateState,
} from '../utils/vpnGuard';

export interface AgentSafetyModalProps {
  isOpen: boolean;
  onClose: () => void;
  agentId: AgentPlatformId;
  promptText: string;
  customWebhookUrl?: string;
  uiLang: 'fa' | 'en';
  sessionBypassEnabled: boolean;
  onChangeSessionBypass: (enabled: boolean) => void;
  onLaunched?: (result: AgentLaunchResult) => void;
  onCopiedOnly?: (message: string) => void;
}

export const AgentSafetyModal: React.FC<AgentSafetyModalProps> = ({
  isOpen,
  onClose,
  agentId,
  promptText,
  customWebhookUrl,
  uiLang,
  sessionBypassEnabled,
  onChangeSessionBypass,
  onLaunched,
  onCopiedOnly,
}) => {
  const isFa = uiLang === 'fa';
  const [regionStatus, setRegionStatus] = useState<NetworkRegionStatus | null>(
    null
  );
  const [checking, setChecking] = useState<boolean>(false);
  const [splitTunnelAccepted, setSplitTunnelAccepted] =
    useState<boolean>(false);
  const [sessionOptInChecked, setSessionOptInChecked] =
    useState<boolean>(sessionBypassEnabled);
  const [copiedOnly, setCopiedOnly] = useState<boolean>(false);

  const plan = resolveAgentLaunchPlan(agentId, promptText, customWebhookUrl);
  const agent = plan.agent;
  const gateState: VpnGateState = classifyVpnGateState(regionStatus);

  const runRegionCheck = useCallback(async () => {
    setChecking(true);
    setSplitTunnelAccepted(false);
    try {
      const status = await fetchNetworkRegionStatus({ timeoutMs: 2000 });
      setRegionStatus(status);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setCopiedOnly(false);
    setSplitTunnelAccepted(false);
    setSessionOptInChecked(sessionBypassEnabled);
    runRegionCheck();
  }, [isOpen, agentId, runRegionCheck, sessionBypassEnabled]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isStrictTier = agent.banRiskTier === 'strict';
  const canLaunch =
    !checking && (gateState !== 'restricted' || splitTunnelAccepted);

  const handleCopyOnly = async () => {
    await copyPromptToClipboardAsync(promptText);
    setCopiedOnly(true);
    const msg = isFa
      ? 'پرامپت با موفقیت کپی شد (بدون انتقال به سایت خارجی).'
      : 'Prompt copied to clipboard (no external redirect).';
    onCopiedOnly?.(msg);
    setTimeout(() => setCopiedOnly(false), 2200);
  };

  /**
   * CRITICAL: Runs 100% synchronously inside the direct user click handler
   * (zero `await` before synthetic `<a>.click()`) so browsers never suppress
   * Gemini or external agent tabs via popup-blocker user-gesture expiration.
   */
  const handleConfirmLaunch = () => {
    if (!canLaunch) return;

    if (gateState !== 'restricted') {
      onChangeSessionBypass(sessionOptInChecked);
    }

    const result = launchAgentSynchronously(agentId, promptText, {
      customWebhookUrl,
    });
    onLaunched?.(result);
    onClose();
  };

  const launchButtonLabel = (() => {
    if (checking) {
      return isFa ? 'در حال بررسی...' : 'Checking...';
    }
    const isClipboardFirstGemini =
      agentId === 'gemini' || plan.mode === 'clipboard-first';
    if (gateState === 'restricted') {
      return isClipboardFirstGemini && agentId === 'gemini'
        ? isFa
          ? `کپی و باز کردن ${agent.name}`
          : `Copy & Open ${agent.name} Anyway`
        : isFa
        ? `ادامه به ${agent.name}`
        : `Proceed to ${agent.name} Anyway`;
    }
    if (isClipboardFirstGemini && agentId === 'gemini') {
      return isFa
        ? 'کپی و باز کردن Gemini'
        : 'Copy & Open Gemini';
    }
    if (gateState === 'safe') {
      return isFa
        ? `باز کردن امن در ${agent.name}`
        : `Open Safely in ${agent.name}`;
    }
    return isFa
      ? `تایید VPN و باز کردن ${agent.name}`
      : `Confirm VPN & Open ${agent.name}`;
  })();

  const modalContent = (
    <div
      data-testid="agent-safety-modal"
      data-vpn-state={gateState}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-safety-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir={isFa ? 'rtl' : 'ltr'}
        className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full max-h-[88dvh] flex flex-col overflow-hidden border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative"
      >
        {/* Top Modal Header */}
        <div className="shrink-0 p-4 sm:p-6 pb-3.5 sm:pb-4 border-b border-[#F1F3F4] dark:border-gray-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                gateState === 'restricted'
                  ? 'bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-400'
                  : gateState === 'safe'
                  ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-400'
                  : 'bg-[#FEF7E0] dark:bg-amber-950/60 text-[#B06000] dark:text-amber-400'
              }`}
            >
              {gateState === 'restricted' ? (
                <ShieldAlert className="w-5 h-5" />
              ) : gateState === 'safe' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <ShieldQuestion className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="agent-safety-modal-title"
                  className="font-display text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white"
                >
                  {isFa ? 'سپر ضدبن پیش از انتقال' : 'Anti-Ban Shield'}
                </h2>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#5F6368] dark:text-gray-400">
                <span className="font-bold text-[#1A73E8] dark:text-blue-400">
                  {agent.name}
                </span>
                <span>·</span>
                <span dir="ltr" className="font-mono text-[11px] truncate">
                  {agent.domain}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isStrictTier
                      ? 'bg-[#FCE8E6] dark:bg-red-950/50 text-[#C5221F] dark:text-red-300'
                      : 'bg-[#E8F0FE] dark:bg-blue-950/50 text-[#1A73E8] dark:text-blue-300'
                  }`}
                >
                  {isStrictTier
                    ? isFa
                      ? 'سیاست سخت‌گیرانه IP'
                      : 'Strict Region Policy'
                    : isFa
                    ? 'حساسیت متوسط'
                    : 'Moderate Policy'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن پنجره' : 'Close dialog'}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 sm:space-y-4">
          {/* Live Region Status Row + Re-check Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/80 border border-[#E2E8F0] dark:border-gray-700">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 min-w-0">
              {checking ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-[#1A73E8] animate-spin shrink-0" />
                  <span>
                    {isFa
                      ? 'در حال بررسی وضعیت شبکه و کشور اتصال...'
                      : 'Inspecting live connection region...'}
                  </span>
                </>
              ) : (
                <>
                  <Shield className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400 shrink-0" />
                  <span>
                    {isFa ? 'وضعیت اتصال فعلی:' : 'Detected Connection:'}
                  </span>
                  <span
                    data-testid="vpn-detected-region-badge"
                    dir="ltr"
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      gateState === 'restricted'
                        ? 'bg-[#FCE8E6] dark:bg-red-950/70 text-[#C5221F] dark:text-red-300'
                        : gateState === 'safe'
                        ? 'bg-[#E6F4EA] dark:bg-emerald-950/70 text-[#137333] dark:text-emerald-300'
                        : 'bg-[#FEF7E0] dark:bg-amber-950/70 text-[#B06000] dark:text-amber-300'
                    }`}
                  >
                    {regionStatus?.countryCode
                      ? `${regionStatus.countryCode} (${regionStatus.detectionSource})`
                      : isFa
                      ? 'تایید دستی'
                      : 'Unverified / Local'}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              data-testid="vpn-recheck-btn"
              onClick={runRegionCheck}
              disabled={checking}
              className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#CBD5E1] dark:border-gray-700 hover:border-[#1A73E8] text-xs font-bold text-[#1A73E8] dark:text-blue-400 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`}
              />
              <span>{isFa ? 'بررسی مجدد اتصال' : 'Re-check Connection'}</span>
            </button>
          </div>

          {/* CASE 1: Restricted Region Detected */}
          {!checking && gateState === 'restricted' && (
            <div
              data-testid="vpn-gate-restricted"
              role="alert"
              className="p-4 rounded-2xl bg-[#FCE8E6]/90 dark:bg-red-950/45 border border-[#F5B7B1] dark:border-red-800/80 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#D93025] dark:text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed">
                  <h3 className="font-bold text-[#A50E0E] dark:text-red-300">
                    {isFa
                      ? `هشدار ضدبن: منطقه محدودشده (${regionStatus?.countryCode})`
                      : `Anti-Ban Warning: Restricted Region (${regionStatus?.countryCode})`}
                  </h3>
                  <p className="text-[#5F2120] dark:text-red-200/90">
                    {isStrictTier
                      ? isFa
                        ? `باز کردن ${agent.name} بدون VPN می‌تواند باعث مسدودی دائم حساب شما شود. VPN همیشگی خود را روشن کرده و «بررسی مجدد» را بزنید.`
                        : `Opening ${agent.name} without VPN risks permanent account suspension. Enable your usual VPN, then click "Re-check".`
                      : isFa
                      ? `اتصال شما از منطقه محدودشده است. برای جلوگیری از محدودیت حساب در ${agent.name}، VPN خود را روشن کرده و مجدداً بررسی کنید.`
                      : `Restricted region detected. Enable your usual VPN for ${agent.name} and click "Re-check".`}
                  </p>
                </div>
              </div>

              {/* Explicit Split-Tunnel Override Checkbox */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white/85 dark:bg-gray-900/75 border border-[#F5B7B1]/80 dark:border-red-900/70 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="vpn-split-tunnel-checkbox"
                  checked={splitTunnelAccepted}
                  onChange={(e) => setSplitTunnelAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#D93025] shrink-0 cursor-pointer"
                />
                <span className="text-xs font-medium text-[#1F1F1F] dark:text-gray-200 leading-relaxed">
                  {isFa
                    ? 'VPN من از قابلیت Split-Tunneling برای سایت‌های .ir استفاده می‌کند و برای هوش مصنوعی مقصد روشن است — مسئولیت انتقال را می‌پذیرم.'
                    : 'My VPN uses split-tunneling for .ir sites and is active for the target AI — I accept responsibility.'}
                </span>
              </label>
            </div>
          )}

          {/* CASE 2: Safe Region Verified */}
          {!checking && gateState === 'safe' && (
            <div
              data-testid="vpn-gate-safe"
              className="p-4 rounded-2xl bg-[#E6F4EA]/90 dark:bg-emerald-950/40 border border-[#CEEAD6] dark:border-emerald-800/80 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#1E8E3E] dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-[13px] leading-relaxed">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-[#137333] dark:text-emerald-300">
                      {isFa
                        ? 'اتصال محافظت‌شده تایید شد'
                        : 'Protected Connection Verified'}
                    </h3>
                    {regionStatus?.countryCode && (
                      <span
                        dir="ltr"
                        className="px-2 py-0.5 rounded-full bg-white dark:bg-emerald-900/60 border border-[#A8DAB5] dark:border-emerald-700 text-[11px] font-bold text-[#137333] dark:text-emerald-200"
                      >
                        {regionStatus.countryCode}
                      </span>
                    )}
                  </div>
                  <p className="text-[#1E4620] dark:text-emerald-100/90">
                    {isFa
                      ? `اتصال از منطقه مجاز (${regionStatus?.countryCode}) است. برای امنیت حساب ${agent.name} از VPN ثابت همیشگی خود استفاده کنید.`
                      : `Non-restricted region (${regionStatus?.countryCode}) verified. Keep using your consistent VPN location for ${agent.name}.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* CASE 3: Unverified / Local / Preview Mode */}
          {!checking && gateState === 'unverified' && (
            <div
              data-testid="vpn-gate-unverified"
              className="p-4 rounded-2xl bg-[#FEF7E0]/90 dark:bg-amber-950/35 border border-[#FDE293] dark:border-amber-800/80 space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <ShieldQuestion className="w-5 h-5 text-[#B06000] dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-[13px] leading-relaxed">
                  <h3 className="font-bold text-[#9C5700] dark:text-amber-300">
                    {isFa ? 'بررسی VPN پیش از انتقال' : 'Quick VPN Check'}
                  </h3>
                  <ul className="space-y-1 text-xs text-[#5F4B15] dark:text-amber-100/90 list-disc ps-4">
                    <li>
                      {isFa
                        ? `VPN همیشگی شما برای ${agent.name} روشن است.`
                        : `Your usual VPN for ${agent.name} is active.`}
                    </li>
                    <li>
                      {isFa
                        ? 'لوکیشن VPN با کشور معمول این حساب یکسان است.'
                        : 'VPN location matches your normal country for this account.'}
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Clipboard-First Notice (Gemini & Prompts > 1500 chars) */}
          {plan.mode === 'clipboard-first' && (
            <div
              data-testid="clipboard-first-notice"
              className="p-3.5 rounded-2xl bg-[#E8F0FE]/90 dark:bg-blue-950/50 border border-[#AECBFA] dark:border-blue-800/80 flex items-start gap-2.5 text-xs leading-relaxed text-[#174EA6] dark:text-blue-200"
            >
              <ClipboardPaste className="w-4 h-4 text-[#1A73E8] dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-[#174EA6] dark:text-blue-100">
                  {agentId === 'gemini'
                    ? isFa
                      ? 'کپی خودکار برای Gemini (Paste با Ctrl+V)'
                      : 'Gemini Clipboard-First Launch'
                    : isFa
                    ? 'کپی خودکار برای پرامپت طولانی'
                    : 'Auto-Copy for Long Prompt'}
                </div>
                <p>
                  {plan.usedLongPromptFallback
                    ? isFa
                      ? `پرامپت خودکار کپی و ${agent.name} باز می‌شود — کافی است داخل چت Ctrl+V بزنید.`
                      : `Prompt copies automatically as ${agent.name} opens — press Ctrl+V in the chat.`
                    : isFa
                    ? `پرامپت خودکار کپی و ${agent.domain} باز می‌شود؛ کافی است با Ctrl+V جای‌گذاری کنید.`
                    : `Prompt copies automatically and opens ${agent.domain} — press Ctrl+V to paste.`}
                </p>
              </div>
            </div>
          )}

          {/* Zero-Leak Security Indicator */}
          <div
            data-testid="zero-referer-indicator"
            className="p-3 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/70 border border-[#E2E8F0] dark:border-gray-700/80 flex items-start gap-2.5 text-[11px] sm:text-xs text-[#5F6368] dark:text-gray-300"
          >
            <Lock className="w-4 h-4 text-[#1E8E3E] dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              {isFa
                ? 'حفاظت Zero-Referer فعال: هیچ نشانی از promptron.ir به سایت مقصد ارسال نمی‌شود.'
                : 'Zero-Referer active: Tabs launch with no-referrer so promptron.ir is never exposed.'}
            </span>
          </div>

          {/* Session Convenience Option (sessionStorage only; NEVER shown in Case 1 restricted) */}
          {!checking && gateState !== 'restricted' && (
            <label className="flex items-start gap-2.5 px-3 py-2 rounded-2xl hover:bg-[#F8FAFD] dark:hover:bg-gray-800/60 transition-colors cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="vpn-session-bypass-checkbox"
                checked={sessionOptInChecked}
                onChange={(e) => setSessionOptInChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#1A73E8] shrink-0 cursor-pointer"
              />
              <span className="text-xs text-[#5F6368] dark:text-gray-300 leading-relaxed">
                {isFa
                  ? 'در این نشست دیگر نپرس (تا وقتی VPN روشن است)'
                  : "Don't ask again this session while VPN is on"}
              </span>
            </label>
          )}
        </div>

        {/* Always-Visible Footer Action Buttons */}
        <div className="shrink-0 p-4 sm:p-6 pt-3.5 sm:pt-4 border-t border-[#F1F3F4] dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {/* Always-Available Safe Fallback: Copy Prompt Only (No Redirect) */}
          <button
            type="button"
            data-testid="vpn-copy-only-btn"
            onClick={handleCopyOnly}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F1F3F4] dark:bg-gray-800 hover:bg-[#E8EAED] dark:hover:bg-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-100 transition-colors cursor-pointer"
          >
            {copiedOnly ? (
              <>
                <Check className="w-4 h-4 text-[#1E8E3E] dark:text-emerald-400 shrink-0" />
                <span>{isFa ? 'کپی شد' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>{isFa ? 'فقط کپی پرامپت' : 'Copy Only'}</span>
              </>
            )}
          </button>

          {/* Primary Launch Button (Synchronously triggers Zero-Referer synthetic anchor) */}
          <button
            type="button"
            data-testid="vpn-confirm-launch-btn"
            onClick={handleConfirmLaunch}
            disabled={!canLaunch}
            className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold transition-all ${
              !canLaunch
                ? 'bg-[#E2E8F0] dark:bg-gray-800 text-[#94A3B8] dark:text-gray-500 cursor-not-allowed'
                : gateState === 'safe'
                ? 'bg-[#1E8E3E] hover:bg-[#137333] text-white cursor-pointer shadow-xs'
                : gateState === 'restricted'
                ? 'bg-[#D93025] hover:bg-[#B31412] text-white cursor-pointer shadow-xs'
                : 'bg-[#1A73E8] hover:bg-[#1557B0] text-white cursor-pointer shadow-xs'
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>{launchButtonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
