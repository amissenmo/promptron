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
} from 'lucide-react';
import {
  GeneratedPromptItem,
  TargetAIId,
  getPromptTextDirection,
  resolveSinglePlatformAction,
} from '../utils/promptEngine';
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
  onContinueInThread?: (item: GeneratedPromptItem) => void;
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
    try {
      await navigator.clipboard.writeText(editableText);
    } catch {
      // ignore iframe clipboard restriction
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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

  return (
    <>
      <section
        aria-label="Prompt Result Card"
        className="mt-5 bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 sm:p-6 transition-all"
      >
        {/* Minimal Card Header Bar: Subtle Inline Optimization Tag + Length Toggle + Icon-Only Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-[#F1F3F4] dark:border-gray-800">
          <div className="flex flex-wrap items-center gap-2">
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
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-[11px] font-semibold">
                <Layers className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[160px]">
                  {result.projectTitle} #{result.stepNumber || 1}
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
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-blue-950/60 border border-[#E2E8F0] dark:border-gray-700 text-[#5F6368] dark:text-gray-300 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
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
              className={`w-9 h-9 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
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
              className={`w-9 h-9 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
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

        {/* Interactive Model 2 Q&A Context Summary Banner */}
        {result.interactiveQA && result.interactiveQA.length > 0 && (
          <div className="mt-3 p-3 rounded-2xl bg-[#FEF7E0]/75 dark:bg-amber-950/35 border border-[#FDE293] dark:border-amber-800/70 text-xs">
            <div className="font-bold text-[#B06000] dark:text-amber-300 mb-1">
              {isFa
                ? 'زمینه تلفیقی مدل ۲ تعاملی (خواسته اصلی + سوالات سیستم + پاسخ‌های شما):'
                : 'Interactive Model 2 Merged Context (Request + Questions + Answers):'}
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
                ? `زبان خروجی پرامپت: ${result.outputLanguage}`
                : `Output Language: ${result.outputLanguage}`}
            </span>
            <button
              type="button"
              onClick={() => setIsEditingText((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A73E8] dark:text-blue-400 hover:underline cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>
                {isEditingText
                  ? isFa
                    ? 'پایان ویرایش'
                    : 'Done Editing'
                  : isFa
                  ? 'ویرایش متن پرامپت'
                  : 'Edit Prompt Text'}
              </span>
            </button>
          </div>

          <div
            dir={promptDir}
            className={`rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/90 border border-[#E2E8F0] dark:border-gray-700 p-4 sm:p-5 transition-colors ${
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
                className={`w-full bg-white dark:bg-gray-900 rounded-xl border border-[#1A73E8] p-3 text-sm sm:text-[15px] leading-relaxed text-[#1F1F1F] dark:text-gray-100 focus:outline-none resize-y ${
                  promptDir === 'ltr' ? 'text-left' : 'text-right'
                }`}
              />
            ) : (
              <div className="text-sm sm:text-[15px] leading-relaxed text-[#1F1F1F] dark:text-gray-100 whitespace-pre-wrap break-words select-all">
                {editableText}
              </div>
            )}
          </div>
        </div>

        {/* Clean Minimalist Bottom Action Bar: Left = Subtle Live Test, Right = Single 1-to-1 Open in [Platform] */}
        <div
          dir="ltr"
          data-testid="prompt-bottom-action-bar"
          className="flex justify-between items-center w-full mt-4 border-t border-[#F1F3F4] dark:border-gray-800 pt-4 gap-3 flex-wrap sm:flex-nowrap"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-green-600 dark:text-emerald-400 hover:bg-green-50 dark:hover:bg-emerald-950/40 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{liveBoxOpen ? t.hideLiveTestBtn : t.liveTestBtn}</span>
          </button>

          {/* Right Side: Single Dynamically Rendered "Open in [Platform]" Button */}
          <a
            href={singlePlatformAction.href}
            target="_blank"
            rel="noopener noreferrer"
            dir={isFa ? 'rtl' : 'ltr'}
            data-testid="open-in-platform-btn"
            data-platform={singlePlatformAction.id}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-gray-800 hover:bg-[#F8FAFD] dark:hover:bg-gray-700 border border-[#CBD5E1] dark:border-gray-700 hover:border-[#1A73E8] dark:hover:border-blue-500 text-xs sm:text-[13px] font-bold text-[#1F1F1F] dark:text-gray-100 shadow-2xs transition-all whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400 shrink-0" />
            <span>{singlePlatformAction.label}</span>
          </a>
        </div>

        {/* Collapsible Live API Response Box */}
        {liveBoxOpen && (
          <div className="mt-4 p-5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#CEEAD6] dark:border-emerald-800 transition-all">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-gray-700">
              <span className="text-xs sm:text-sm font-bold text-[#1E8E3E] dark:text-emerald-400">
                {t.liveTestHeader}
              </span>
              <button
                type="button"
                onClick={handleRunLiveApiTest}
                disabled={liveLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-gray-900 border border-[#CEEAD6] dark:border-emerald-800 text-xs font-semibold text-[#1E8E3E] dark:text-emerald-400 hover:bg-[#E6F4EA] cursor-pointer disabled:opacity-50"
              >
                {liveLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{t.rerunTestBtn}</span>
              </button>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-prompt-title-heading"
        >
          <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-md w-full p-6 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative">
            <button
              type="button"
              onClick={() => setSaveModalOpen(false)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 absolute top-4 end-4 cursor-pointer"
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
                  {isFa
                    ? 'عنوان پرامپت را وارد کنید'
                    : 'Enter a title for this prompt'}
                </h3>
                <p className="text-xs text-[#5F6368] dark:text-gray-400 mt-0.5">
                  {isFa
                    ? 'این پرامپت با عنوان انتخابی شما در بخش «پرامپت‌های من» ذخیره می‌شود.'
                    : 'This prompt will be saved in your Dashboard under this custom title.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleConfirmSaveTitle} className="space-y-4">
              <div>
                <label
                  htmlFor="custom-prompt-title-input"
                  className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
                >
                  {isFa ? 'عنوان دلخواه پرامپت *' : 'Prompt Title *'}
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
                      ? 'مثلاً: فرمول محاسبه سود و زیان ماهانه'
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
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  <span>{isFa ? 'ثبت و ذخیره پرامپت' : 'Save Prompt'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
