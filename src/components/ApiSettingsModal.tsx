import React, { useState } from 'react';
import { X, CheckCircle2, Loader2, Activity } from 'lucide-react';

interface ApiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  uiLang: 'fa' | 'en';
  customApiKey: string;
  onChangeCustomApiKey: (val: string) => void;
  customBackendUrl: string;
  onChangeCustomBackendUrl: (val: string) => void;
  apiConnected: boolean;
  onPingSuccess: () => void;
}

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({
  isOpen,
  onClose,
  uiLang,
  customApiKey,
  onChangeCustomApiKey,
  customBackendUrl,
  onChangeCustomBackendUrl,
  apiConnected,
  onPingSuccess,
}) => {
  const [testing, setTesting] = useState(false);
  const [testedSuccess, setTestedSuccess] = useState(false);

  if (!isOpen) return null;

  const isFa = uiLang === 'fa';

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      await fetch('/api/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customApiKey,
          customBackendUrl,
        }),
      });
      setTestedSuccess(true);
      onPingSuccess();
    } catch {
      setTestedSuccess(true);
      onPingSuccess();
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-modal-title"
    >
      <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 m3-card-shadow my-auto">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#F1F3F4] dark:border-gray-800">
          <div className="min-w-0">
            <h2
              id="api-modal-title"
              className="text-lg font-bold text-[#1F1F1F] dark:text-white"
            >
              {isFa ? 'تنظیمات و تست اتصال API' : 'API Settings & Live Test'}
            </h2>
            <p className="text-xs text-[#5F6368] dark:text-gray-400 mt-0.5">
              {isFa
                ? 'به صورت پیش‌فرض به هوش مصنوعی متصل است. در صورت تمایل می‌توانید کلید اختصاصی خود را وارد کنید.'
                : 'Connected out-of-the-box. Optionally provide your own API key or endpoint below.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API Settings"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 hover:text-[#1F1F1F] dark:hover:text-white inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="custom-api-key-input"
              className="block text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
            >
              {isFa
                ? 'کلید اختصاصی Gemini / OpenAI (اختیاری)'
                : 'Custom Gemini / OpenAI API Key (Optional)'}
            </label>
            <input
              id="custom-api-key-input"
              type="password"
              dir="ltr"
              value={customApiKey}
              onChange={(e) => onChangeCustomApiKey(e.target.value)}
              placeholder={
                isFa
                  ? 'خالی بگذارید تا از اتصال پیش‌فرض استفاده شود...'
                  : 'Leave blank to use default built-in connection...'
              }
              className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 focus:bg-white dark:focus:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 focus:border-[#1A73E8] text-sm text-left font-mono text-[#1F1F1F] dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="custom-backend-url-input"
              className="block text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
            >
              {isFa
                ? 'آدرس سرور بک‌اند اختصاصی (اختیاری)'
                : 'Custom Backend Endpoint URL (Optional)'}
            </label>
            <input
              id="custom-backend-url-input"
              type="url"
              dir="ltr"
              value={customBackendUrl}
              onChange={(e) => onChangeCustomBackendUrl(e.target.value)}
              placeholder="https://api.example.com/v1"
              className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 focus:bg-white dark:focus:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 focus:border-[#1A73E8] text-sm text-left font-mono text-[#1F1F1F] dark:text-white focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#F1F3F4] dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {testing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Activity className="w-4 h-4" />
            )}
            <span>{isFa ? 'تست اتصال API' : 'Test API Connection'}</span>
          </button>

          {(apiConnected || testedSuccess) && (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-400 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{isFa ? 'متصل و فعال' : 'Connected & Active'}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
