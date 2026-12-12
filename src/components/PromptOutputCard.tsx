import React, { useState, useEffect } from 'react';
import {
  Copy,
  Check,
  Zap,
  ExternalLink,
  Play,
  Loader2,
  Bookmark,
  BookmarkCheck,
  Edit3,
  X,
  AlertCircle,
  GitBranch,
  Layers,
  ShieldCheck,
  Shield,
  Sparkles,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import {
  GeneratedPromptItem,
  PromptSuggestionItem,
  TargetAIId,
  buildFollowUpPromptSuggestions,
  getPromptTextDirection,
  resolveSinglePlatformAction,
} from '../utils/promptEngine';
import {
  AgentLaunchResult,
  copyPromptToClipboardAsync,
  launchAgentSynchronously,
} from '../utils/agentLauncher';
import {
  isVpnShieldSessionBypassEnabled,
  setVpnShieldSessionBypass,
} from '../utils/vpnGuard';
import { AgentSafetyModal } from './AgentSafetyModal';
import { COPY } from '../data/translations';

interface PromptOutputCardProps {
  result: GeneratedPromptItem;
  selectedTargetAI?: TargetAIId;
  uiLang: 'fa' | 'en';
  isGenerating?: boolean;
  connectedPlatforms: string[];
  customWebhooks: Record<string, string>;
  customApiKey: string;
  onSavePromptWithTitle: (id: string, customTitle: string) => void;
  onContinueInThread?: (
    item: GeneratedPromptItem,
    prefilledPreviousOutput?: string
  ) => void;
  onSelectFollowUpSuggestion?: (
    item: GeneratedPromptItem,
    suggestion: PromptSuggestionItem,
    prefilledPreviousOutput?: string
  ) => void;
  suggestedFollowUpsOverride?: PromptSuggestionItem[];
  suggestionsLoading?: boolean;
  onNotify?: (message: string) => void;
}

export const PromptOutputCard: React.FC<PromptOutputCardProps> = ({
  result,
  selectedTargetAI,
  uiLang,
  isGenerating = false,
  customWebhooks,
  customApiKey,
  onSavePromptWithTitle,
  onContinueInThread,
  onSelectFollowUpSuggestion,
  suggestedFollowUpsOverride,
  suggestionsLoading = false,
  onNotify,
}) => {
  const t = COPY[uiLang];
  const isFa = uiLang === 'fa';

  // Length Toggle ('concise' | 'comprehensive')
  const [lengthMode, setLengthMode] = useState<'concise' | 'comprehensive'>(
    'concise'
  );
  const [editableText, setEditableText] = useState<string>(
    result.concisePrompt
  );
  const [isEditingText, setIsEditingText] = useState(false);
  const [copied, setCopied] = useState(false);

  // Custom Prompt Naming Modal State
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [customTitleInput, setCustomTitleInput] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);

  // Live API Execution State
  const [liveBoxOpen, setLiveBoxOpen] = useState(false);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveAnswer, setLiveAnswer] = useState<string | null>(null);

  // Pre-Flight Anti-Ban Shield State (sessionStorage-only bypass)
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [sessionBypassEnabled, setSessionBypassEnabled] = useState<boolean>(
    () => isVpnShieldSessionBypassEnabled()
  );

  useEffect(() => {
    setEditableText(
      lengthMode === 'concise'
        ? result.concisePrompt
        : result.comprehensivePrompt
    );
    setIsEditingText(false);
  }, [result, lengthMode]);

  // CRITICAL RTL/LTR RULE:
  // Always compute direction from the selected PROMPT OUTPUT LANGUAGE, not the website UI direction.
  const promptDir = getPromptTextDirection(result.outputLanguage);

  const handleCopy = async () => {
    await copyPromptToClipboardAsync(editableText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleChangeSessionBypass = (enabled: boolean) => {
    setVpnShieldSessionBypass(enabled);
    setSessionBypassEnabled(enabled);
  };

  const handleAgentLaunched = (launchResult: AgentLaunchResult) => {
    const msg = isFa
      ? launchResult.toastMessageFa
      : launchResult.toastMessageEn;
    onNotify?.(msg);
  };

  const handleOpenPlatformClick = () => {
    if (sessionBypassEnabled) {
      // Synchronous Zero-Referer launch directly in click gesture when user opted in for this tab session
      const launchResult = launchAgentSynchronously(
        activeTargetId,
        editableText,
        {
          customWebhookUrl: customWebhooks[activeTargetId],
        }
      );
      handleAgentLaunched(launchResult);
      return;
    }
    setSafetyModalOpen(true);
  };

  const handleOpenSaveModal = () => {
    setCustomTitleInput(result.title || '');
    setTitleError(null);
    setSaveModalOpen(true);
  };

  const handleConfirmSaveTitle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customTitleInput.trim();
    if (!trimmed) {
      setTitleError(
        isFa
          ? 'لطفاً یک عنوان دلخواه برای این پرامپت وارد کنید.'
          : 'Please enter a title for this prompt.'
      );
      return;
    }
    onSavePromptWithTitle(result.id, trimmed);
    setSaveModalOpen(false);
  };

  const handleRunLiveApiTest = async () => {
    setLiveBoxOpen(true);
    setLiveLoading(true);
    try {
      const response = await fetch('/api/test-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          promptText: editableText,
          customApiKey,
        }),
      });
      const data = await response.json();
      setLiveAnswer(data.output || data.error || '');
    } catch {
      setLiveAnswer(
        isFa
          ? 'خطا در ارتباط با سرور. لطفا چند لحظه دیگر مجددا تلاش کنید.'
          : 'Connection error with the server. Please try again in a moment.'
      );
    } finally {
      setLiveLoading(false);
    }
  };

  // Strict 1-to-1 Destination Platform Action (ONLY ONE button rendered)
  const activeTargetId: TargetAIId =
    selectedTargetAI || result.targetAI || 'chatgpt';
  const singlePlatformAction = resolveSinglePlatformAction(
    activeTargetId,
    editableText,
    uiLang,
    customWebhooks[activeTargetId]
  );

  const followUpSuggestions: PromptSuggestionItem[] =
    suggestedFollowUpsOverride && suggestedFollowUpsOverride.length > 0
      ? suggestedFollowUpsOverride
      : result.suggestedFollowUps && result.suggestedFollowUps.length > 0
      ? result.suggestedFollowUps
      : buildFollowUpPromptSuggestions({
          category: result.category,
          customDomain: result.customDomain,
          userInput: result.userInput,
          concisePrompt: editableText || result.concisePrompt,
          previousOutput: liveAnswer || result.previousOutput,
          targetAI: activeTargetId,
          uiLang,
        });

  return (
    <>
      <section
        aria-label="Prompt Result Card"
        className="mt-4 sm:mt-5 bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-3.5 sm:p-5 md:p-6 transition-all"
      >
        {/* Minimal Card Header Bar: Subtle Inline Optimization Tag + Length Toggle + Icon-Only Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F3F4] dark:border-gray-800">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            {/* Minimal Optimization Pill Tag (Bolt Icon + Percentage) */}
            <div
              data-testid="optimization-badge"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-400 text-[11px] font-bold tracking-tight"
              dir="ltr"
            >
              <Zap className="w-3 h-3 shrink-0 fill-current" />
              <span>{result.tokenSavingsPercent}% Optimized</span>
            </div>

            {result.projectTitle && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-[11px] font-semibold max-w-full">
                <Layers className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[160px]">
                  <bdi dir="auto">{result.projectTitle}</bdi> #{result.stepNumber || 1}
                </span>
              </div>
            )}

            {/* Length Toggle: Concise vs Comprehensive */}
            <div className="inline-flex items-center p-0.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800">
              <button
                type="button"
                onClick={() => setLengthMode('concise')}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  lengthMode === 'concise'
                    ? 'bg-white dark:bg-gray-900 text-[#1F1F1F] dark:text-white shadow-2xs'
                    : 'text-[#5F6368] dark:text-gray-400 hover:text-[#1F1F1F] dark:hover:text-white'
                }`}
              >
                {t.conciseLabel}
              </button>
              <button
                type="button"
                onClick={() => setLengthMode('comprehensive')}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  lengthMode === 'comprehensive'
                    ? 'bg-white dark:bg-gray-900 text-[#1F1F1F] dark:text-white shadow-2xs'
                    : 'text-[#5F6368] dark:text-gray-400 hover:text-[#1F1F1F] dark:hover:text-white'
                }`}
              >
                {t.comprehensiveLabel}
              </button>
            </div>
          </div>

          {/* Icon-Only Action Buttons: Continue in Thread, Instagram-style Bookmark/Save, Code-block Copy */}
          <div className="flex items-center gap-1.5">
            {onContinueInThread && (
              <button
                type="button"
                data-testid="continue-thread-icon-btn"
                onClick={() => onContinueInThread(result)}
                title={
                  isFa
                    ? 'ادامه در زنجیره پروژه'
                    : 'Continue in Project Thread'
                }
                aria-label={
                  isFa
                    ? 'ادامه در زنجیره پروژه'
                    : 'Continue in Project Thread'
                }
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-blue-950/60 border border-[#E2E8F0] dark:border-gray-700 text-[#5F6368] dark:text-gray-300 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                <GitBranch className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              data-testid="save-prompt-icon-btn"
              onClick={handleOpenSaveModal}
              title={
                result.saved && result.title
                  ? isFa
                    ? `ذخیره شد: ${result.title}`
                    : `Saved: ${result.title}`
                  : isFa
                  ? 'ذخیره پرامپت'
                  : 'Save Prompt'
              }
              aria-label={
                result.saved && result.title
                  ? isFa
                    ? `ذخیره شد: ${result.title}`
                    : `Saved: ${result.title}`
                  : isFa
                  ? 'ذخیره پرامپت'
                  : 'Save Prompt'
              }
              className={`min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                result.saved && result.title
                  ? 'bg-[#E8F0FE] dark:bg-blue-950/60 border-[#D2E3FC] dark:border-blue-800 text-[#1A73E8] dark:text-blue-400'
                  : 'bg-[#F8FAFD] dark:bg-gray-800 border-[#E2E8F0] dark:border-gray-700 text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white hover:bg-[#F1F3F4] dark:hover:bg-gray-700'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${
                  result.saved && result.title ? 'fill-current' : ''
                }`}
              />
            </button>

            <button
              type="button"
              data-testid="copy-prompt-icon-btn"
              onClick={handleCopy}
              title={copied ? t.copiedPromptBtn : t.copyPromptBtn}
              aria-label={copied ? t.copiedPromptBtn : t.copyPromptBtn}
              className={`min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                copied
                  ? 'bg-[#1E8E3E] border-[#1E8E3E] text-white'
                  : 'bg-[#1A73E8] hover:bg-[#1557B0] border-[#1A73E8] text-white'
              }`}
            >
              {copied ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Stateful Chain Memory Banner when step builds on prior output/refinement */}
        {(result.previousOutput || result.refinementNotes) && (
          <div
            data-testid="chain-memory-summary-badge"
            className="mt-3 py-2 px-3 rounded-2xl bg-[#E6F4EA]/75 dark:bg-emerald-950/35 border border-[#CEEAD6] dark:border-emerald-800/70 text-xs flex flex-col gap-1"
          >
            <div className="font-bold text-[#137333] dark:text-emerald-300 flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isFa
                  ? `حافظه زنجیره (گام ${result.stepNumber || 2})`
                  : `Chain Memory (Step ${result.stepNumber || 2})`}
              </span>
            </div>
            {result.refinementNotes && (
              <div className="text-[11px] text-[#1F1F1F] dark:text-gray-200 line-clamp-2">
                <strong>{isFa ? 'اصلاحیه:' : 'Refinement:'}</strong>{' '}
                <bdi dir="auto">{result.refinementNotes}</bdi>
              </div>
            )}
            {result.previousOutput && (
              <div className="text-[11px] text-[#5F6368] dark:text-gray-300 line-clamp-2">
                <strong>{isFa ? 'خروجی قبلی:' : 'Prior Output:'}</strong>{' '}
                <bdi dir="auto">{result.previousOutput}</bdi>
              </div>
            )}
          </div>
        )}

        {/* Interactive Model 2 Q&A Context Summary Banner */}
        {result.interactiveQA && result.interactiveQA.length > 0 && (
          <div className="mt-3 p-3 rounded-2xl bg-[#FEF7E0]/75 dark:bg-amber-950/35 border border-[#FDE293] dark:border-amber-800/70 text-xs">
            <div className="font-bold text-[#B06000] dark:text-amber-300 mb-1">
              {isFa ? 'پاسخ‌های تعاملی شما:' : 'Interactive Context:'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {result.interactiveQA.map((qa, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-900 border border-[#FDE293] dark:border-amber-800 text-[#1F1F1F] dark:text-gray-200 text-[11px]"
                >
                  <span className="text-[#5F6368] dark:text-gray-400">
                    {qa.question}:
                  </span>
                  <strong className="text-[#1A73E8] dark:text-blue-400">
                    {qa.answer}
                  </strong>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Unified Prompt Body Container with Strict LTR/RTL Alignment */}
        <div className="mt-4 relative">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#5F6368] dark:text-gray-400">
              {isFa
                ? `خروجی: ${result.outputLanguage}`
                : `Output: ${result.outputLanguage}`}
            </span>
            <button
              type="button"
              onClick={() => setIsEditingText((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A73E8] dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isEditingText
                  ? isFa
                    ? 'ذخیره متن'
                    : 'Done'
                  : isFa
                  ? 'ویرایش'
                  : 'Edit'}
              </span>
            </button>
          </div>

          <div
            dir={promptDir}
            className={`rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/90 border border-[#E2E8F0] dark:border-gray-700 p-3.5 sm:p-5 transition-colors ${
              promptDir === 'ltr'
                ? 'text-left font-sans'
                : 'text-right font-[Vazirmatn]'
            }`}
          >
            {isGenerating && !editableText.trim() ? (
              <div
                data-testid="prompt-generation-skeleton"
                className="space-y-3 py-2 animate-pulse"
              >
                <div className="h-3.5 bg-slate-200 dark:bg-gray-700 rounded-full w-3/4" />
                <div className="h-3.5 bg-slate-200 dark:bg-gray-700 rounded-full w-full" />
                <div className="h-3.5 bg-slate-200 dark:bg-gray-700 rounded-full w-5/6" />
                <div className="h-3.5 bg-slate-200 dark:bg-gray-700 rounded-full w-2/3" />
              </div>
            ) : isEditingText ? (
              <textarea
                dir={promptDir}
                rows={7}
                value={editableText}
                onChange={(e) => setEditableText(e.target.value)}
                aria-label="Edit generated prompt text"
                className={`w-full bg-white dark:bg-gray-900 rounded-xl border border-[#1A73E8] p-3 text-[13px] sm:text-[15px] leading-relaxed text-[#1F1F1F] dark:text-gray-100 focus:outline-none resize-y ${
                  promptDir === 'ltr' ? 'text-left' : 'text-right'
                }`}
              />
            ) : (
              <div className="text-[13px] sm:text-[15px] leading-relaxed text-[#1F1F1F] dark:text-gray-100 whitespace-pre-wrap break-words select-all">
                {editableText}
              </div>
            )}
          </div>
        </div>

        {/* Clean Minimalist Bottom Action Bar: Left = Subtle Live Test, Right = Single 1-to-1 Open in [Platform] */}
        <div
          dir="ltr"
          data-testid="prompt-bottom-action-bar"
          className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center w-full mt-4 border-t border-[#F1F3F4] dark:border-gray-800 pt-4 gap-2.5 sm:gap-3"
        >
          {/* Left Side: Live API Test (Subtle secondary button with Play icon) */}
          <button
            type="button"
            dir={isFa ? 'rtl' : 'ltr'}
            data-testid="live-test-api-btn"
            onClick={() => {
              if (liveBoxOpen) {
                setLiveBoxOpen(false);
              } else {
                handleRunLiveApiTest();
              }
            }}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-green-600 dark:text-emerald-400 hover:bg-green-50 dark:hover:bg-emerald-950/40 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer text-center"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span className="break-words">{liveBoxOpen ? t.hideLiveTestBtn : t.liveTestBtn}</span>
          </button>

          {/* Right Side: Mini Anti-Ban Shield Status Badge + Single 1-to-1 "Open in [Platform]" Button */}
          <div
            dir={isFa ? 'rtl' : 'ltr'}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <button
              type="button"
              data-testid="vpn-shield-status-badge"
              data-bypass-active={sessionBypassEnabled ? 'true' : 'false'}
              onClick={() => {
                if (sessionBypassEnabled) {
                  handleChangeSessionBypass(false);
                  onNotify?.(
                    isFa
                      ? 'سپر ضدبن مجدداً فعال شد؛ پیش از انتقال بعدی اتصال بررسی می‌شود.'
                      : 'Anti-Ban Shield re-enabled for your next AI launch.'
                  );
                } else {
                  setSafetyModalOpen(true);
                }
              }}
              title={
                sessionBypassEnabled
                  ? isFa
                    ? 'تایید موقت نشست فعال است — برای فعال‌سازی مجدد سپر ضدبن کلیک کنید'
                    : 'Session bypass is ON — click to re-enable Anti-Ban Shield prompt'
                  : isFa
                  ? 'سپر ضدبن و Zero-Referer فعال است — برای بررسی اتصال کلیک کنید'
                  : 'Anti-Ban Shield & Zero-Referer active — click to inspect connection'
              }
              className={`min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                sessionBypassEnabled
                  ? 'bg-[#FEF7E0] dark:bg-amber-950/50 border-[#FDE293] dark:border-amber-800 text-[#B06000] dark:text-amber-300 hover:bg-[#FEEFC3]'
                  : 'bg-[#E6F4EA] dark:bg-emerald-950/50 border-[#CEEAD6] dark:border-emerald-800 text-[#137333] dark:text-emerald-300 hover:bg-[#CEEAD6]/80'
              }`}
            >
              {sessionBypassEnabled ? (
                <Shield className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {sessionBypassEnabled
                  ? isFa
                    ? 'عبور موقت (فعال‌سازی سپر)'
                    : 'Bypass ON (Re-arm)'
                  : isFa
                  ? 'سپر ضدبن'
                  : 'Anti-Ban Shield'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenPlatformClick}
              data-testid="open-in-platform-btn"
              data-platform={singlePlatformAction.id}
              data-launch-mode={singlePlatformAction.mode}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-gray-800 hover:bg-[#F8FAFD] dark:hover:bg-gray-700 border border-[#CBD5E1] dark:border-gray-700 hover:border-[#1A73E8] dark:hover:border-blue-500 text-xs sm:text-[13px] font-bold text-[#1F1F1F] dark:text-gray-100 shadow-2xs transition-all text-center cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400 shrink-0" />
              <span className="break-words">{singlePlatformAction.label}</span>
            </button>
          </div>
        </div>

        {/* AI Studio-Style Suggested Follow-Up Prompts / Next Steps */}
        {!isGenerating &&
          editableText.trim().length > 0 &&
          (onSelectFollowUpSuggestion || onContinueInThread) &&
          followUpSuggestions.length > 0 && (
            <div
              data-testid="followup-suggestions-bar"
              className="mt-4 pt-3.5 border-t border-[#F1F3F4] dark:border-gray-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1F1F1F] dark:text-gray-200">
                  <Sparkles className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400 shrink-0" />
                  <span>
                    {isFa ? 'گام بعدی پیشنهادی:' : 'Suggested Next Steps:'}
                  </span>
                </div>
                {suggestionsLoading && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5F6368] dark:text-gray-400">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>
                      {isFa ? 'در حال پیشنهاد...' : 'Suggesting...'}
                    </span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {followUpSuggestions.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    data-testid={`followup-chip-${chip.id}`}
                    onClick={() => {
                      const observedOut = liveAnswer || undefined;
                      if (onSelectFollowUpSuggestion) {
                        onSelectFollowUpSuggestion(result, chip, observedOut);
                      } else if (onContinueInThread) {
                        onContinueInThread(result, observedOut);
                      }
                    }}
                    className="min-h-[38px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/90 hover:bg-[#E8F0FE] dark:hover:bg-blue-950/60 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8] dark:hover:border-blue-500 text-xs font-semibold text-[#1F1F1F] dark:text-gray-100 hover:text-[#1A73E8] dark:hover:text-blue-300 transition-all cursor-pointer text-start"
                  >
                    <span>{isFa ? chip.labelFa : chip.labelEn}</span>
                    {isFa ? (
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

        {/* Collapsible Live API Response Box */}
        {liveBoxOpen && (
          <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#CEEAD6] dark:border-emerald-800 transition-all">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-gray-700">
              <span className="text-xs sm:text-sm font-bold text-[#1E8E3E] dark:text-emerald-400">
                {t.liveTestHeader}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {!liveLoading && liveAnswer && onContinueInThread && (
                  <button
                    type="button"
                    data-testid="use-live-output-chain-btn"
                    onClick={() => onContinueInThread(result, liveAnswer)}
                    className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 border border-[#D2E3FC] dark:border-blue-800 text-xs font-bold text-[#1A73E8] dark:text-blue-300 hover:bg-[#D2E3FC]/70 cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isFa ? 'اصلاح با این خروجی' : 'Refine From Output'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRunLiveApiTest}
                  disabled={liveLoading}
                  className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-gray-900 border border-[#CEEAD6] dark:border-emerald-800 text-xs font-semibold text-[#1E8E3E] dark:text-emerald-400 hover:bg-[#E6F4EA] cursor-pointer disabled:opacity-50"
                >
                  {liveLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{t.rerunTestBtn}</span>
                </button>
              </div>
            </div>

            <div className="mt-3">
              {liveLoading ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs font-medium text-[#5F6368] dark:text-gray-300">
                  <Loader2 className="w-4 h-4 text-[#1A73E8] animate-spin" />
                  <span>{t.runningLiveTest}</span>
                </div>
              ) : (
                <div
                  dir={promptDir}
                  className={`p-4 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-gray-100 whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto ${
                    promptDir === 'ltr' ? 'text-left' : 'text-right'
                  }`}
                >
                  {liveAnswer}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* CUSTOM PROMPT NAMING MODAL ("عنوان پرامپت را وارد کنید") */}
      {saveModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-prompt-title-heading"
        >
          <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto">
            <button
              type="button"
              onClick={() => setSaveModalOpen(false)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 absolute top-3 end-3 sm:top-4 sm:end-4 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-400 flex items-center justify-center shrink-0">
                <Bookmark className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="save-prompt-title-heading"
                  className="font-display text-base font-bold text-[#1F1F1F] dark:text-white"
                >
                  {isFa ? 'ذخیره پرامپت' : 'Save Prompt'}
                </h3>
                <p className="text-xs text-[#5F6368] dark:text-gray-400 mt-0.5">
                  {isFa
                    ? 'یک عنوان برای ذخیره در «پرامپت‌های من» وارد کنید.'
                    : 'Enter a title to save in My Prompts.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleConfirmSaveTitle} className="space-y-4">
              <div>
                <label
                  htmlFor="custom-prompt-title-input"
                  className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
                >
                  {isFa ? 'عنوان پرامپت *' : 'Prompt Title *'}
                </label>
                <input
                  id="custom-prompt-title-input"
                  type="text"
                  autoFocus
                  value={customTitleInput}
                  onChange={(e) => {
                    setCustomTitleInput(e.target.value);
                    if (titleError) setTitleError(null);
                  }}
                  placeholder={
                    isFa
                      ? 'مثلاً: محاسبه سود و زیان ماهانه'
                      : 'e.g., Monthly Profit & Loss Formula'
                  }
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                />
              </div>

              {titleError && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-[#FCE8E6] dark:bg-red-950/50 text-[#D93025] dark:text-red-400 text-xs font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{titleError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSaveModalOpen(false)}
                  className="px-4 py-2 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  <span>{isFa ? 'ذخیره' : 'Save'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* PRE-FLIGHT ANTI-BAN SHIELD MODAL */}
      <AgentSafetyModal
        isOpen={safetyModalOpen}
        onClose={() => setSafetyModalOpen(false)}
        agentId={activeTargetId}
        promptText={editableText}
        customWebhookUrl={customWebhooks[activeTargetId]}
        uiLang={uiLang}
        sessionBypassEnabled={sessionBypassEnabled}
        onChangeSessionBypass={handleChangeSessionBypass}
        onLaunched={handleAgentLaunched}
        onCopiedOnly={(msg) => onNotify?.(msg)}
      />
    </>
  );
};
