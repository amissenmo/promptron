import React, { useState } from 'react';
import {
  Search,
  Copy,
  Check,
  Trash2,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Link2,
  GitBranchPlus,
} from 'lucide-react';
import {
  GeneratedPromptItem,
  CategoryId,
  getPromptTextDirection,
} from '../utils/promptEngine';
import { CATEGORIES } from '../data/translations';

interface LibraryViewProps {
  uiLang: 'fa' | 'en';
  items: GeneratedPromptItem[];
  onLoadIntoStudio: (item: GeneratedPromptItem) => void;
  onContinueInThread?: (item: GeneratedPromptItem) => void;
  onDeleteItem: (id: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  uiLang,
  items,
  onLoadIntoStudio,
  onContinueInThread,
  onDeleteItem,
}) => {
  const isFa = uiLang === 'fa';
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<CategoryId | 'all'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredItems = items.filter((item) => {
    const matchesCat =
      filterCategory === 'all' || item.category === filterCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      (item.title || '').toLowerCase().includes(q) ||
      (item.projectTitle || '').toLowerCase().includes(q) ||
      item.userInput.toLowerCase().includes(q) ||
      item.concisePrompt.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const handleCopyItem = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore iframe clipboard restriction
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1F1F1F] dark:text-white flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-[#1A73E8] dark:text-blue-400" />
            <span>{isFa ? 'کتابخانه پرامپت‌های من' : 'My Saved Prompts Library'}</span>
          </h1>
          <p className="text-sm text-[#5F6368] dark:text-gray-300 mt-1">
            {isFa
              ? 'پرامپت‌های ساخته‌شده قبلی خود را جستجو، کپی یا در قالب زنجیره پروژه ادامه دهید.'
              : 'Search, copy, or continue your previously created prompts in project threads.'}
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#5F6368] dark:text-gray-400 absolute top-3 start-3.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isFa ? 'جستجو در پرامپت‌ها...' : 'Search prompts...'
            }
            aria-label={isFa ? 'جستجو در پرامپت‌ها' : 'Search prompts'}
            className="w-full ps-10 pe-4 py-2 rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 focus:border-[#1A73E8] text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-5">
        <button
          type="button"
          onClick={() => setFilterCategory('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
            filterCategory === 'all'
              ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 border-[#1A73E8]/30'
              : 'bg-white dark:bg-gray-900 text-[#5F6368] dark:text-gray-300 border-[#E2E8F0] dark:border-gray-700 hover:bg-[#F1F3F4] dark:hover:bg-gray-800'
          }`}
        >
          {isFa ? 'همه دسته‌ها' : 'All Categories'}
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setFilterCategory(cat.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
              filterCategory === cat.id
                ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 border-[#1A73E8]/30'
                : 'bg-white dark:bg-gray-900 text-[#5F6368] dark:text-gray-300 border-[#E2E8F0] dark:border-gray-700 hover:bg-[#F1F3F4] dark:hover:bg-gray-800'
            }`}
          >
            {isFa ? cat.labelFa : cat.labelEn}
          </button>
        ))}
      </div>

      {/* Prompts Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 p-12 text-center">
          <p className="text-sm text-[#5F6368] dark:text-gray-300">
            {isFa
              ? 'هیچ پرامپتی با این مشخصات پیدا نشد.'
              : 'No prompts match your search filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const promptDir = getPromptTextDirection(item.outputLanguage);
            const catMeta =
              CATEGORIES.find((c) => c.id === item.category) || CATEGORIES[0];
            const isCopied = copiedId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F6368] dark:text-gray-400 mb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#1A73E8] dark:text-blue-400">
                        {isFa ? catMeta.labelFa : catMeta.labelEn} ·{' '}
                        {item.outputLanguage}
                      </span>
                      {item.projectTitle && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300 text-[10px] font-bold">
                          {item.projectTitle} •{' '}
                          {isFa
                            ? `گام ${item.stepNumber || 1}`
                            : `Step ${item.stepNumber || 1}`}
                        </span>
                      )}
                    </div>
                    <span>{item.targetAI.toUpperCase()}</span>
                  </div>

                  <h3 className="text-sm font-bold text-[#1F1F1F] dark:text-white line-clamp-1">
                    {item.title || item.userInput}
                  </h3>

                  <div
                    dir={promptDir}
                    className={`mt-3 p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#5F6368] dark:text-gray-300 line-clamp-4 whitespace-pre-wrap leading-relaxed ${
                      promptDir === 'ltr' ? 'text-left font-sans' : 'text-right'
                    }`}
                  >
                    {item.concisePrompt}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F3F4] dark:border-gray-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyItem(item.id, item.concisePrompt)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{isFa ? 'کپی شد' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{isFa ? 'کپی' : 'Copy'}</span>
                        </>
                      )}
                    </button>

                    {onContinueInThread && (
                      <button
                        type="button"
                        onClick={() => onContinueInThread(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/60 hover:bg-[#CEEAD6] border border-[#CEEAD6] dark:border-emerald-800 text-xs font-bold text-[#1E8E3E] dark:text-emerald-300 transition-colors cursor-pointer"
                      >
                        <GitBranchPlus className="w-3.5 h-3.5" />
                        <span>
                          {isFa ? 'ادامه در زنجیره' : 'Continue Thread'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onLoadIntoStudio(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1A73E8] dark:text-blue-400 transition-colors cursor-pointer"
                    >
                      <span>
                        {isFa ? 'باز کردن' : 'Open'}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label="Delete prompt"
                    className="p-1.5 rounded-full text-[#5F6368] dark:text-gray-400 hover:text-[#D93025] hover:bg-[#FCE8E6]/50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ConnectedAccountsViewProps {
  uiLang: 'fa' | 'en';
  connectedPlatforms: string[];
  onTogglePlatform: (platformId: string) => void;
  customWebhooks: Record<string, string>;
  onChangeWebhook: (platformId: string, url: string) => void;
}

export const ConnectedAccountsView: React.FC<ConnectedAccountsViewProps> = ({
  uiLang,
  connectedPlatforms,
  onTogglePlatform,
  customWebhooks,
  onChangeWebhook,
}) => {
  const isFa = uiLang === 'fa';
  const [showAdvanced, setShowAdvanced] = useState(false);

  const services = [
    {
      id: 'chatgpt',
      name: 'ChatGPT (OpenAI)',
      descFa: 'نمایش دکمه «باز کردن در ChatGPT» در پایین پرامپت‌های ساخته‌شده',
      descEn: 'Show "Open in ChatGPT" quick launch button below generated prompts',
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      descFa: 'ارسال مستقیم پرامپت با یک کلیک به محیط Google Gemini',
      descEn: '1-click prompt launch directly into Google Gemini',
    },
    {
      id: 'claude',
      name: 'Anthropic Claude',
      descFa: 'باز کردن مستقیم پرامپت در محیط گفتگوی جدید Claude',
      descEn: 'Launch engineered prompts directly in a new Claude chat',
    },
    {
      id: 'perplexity',
      name: 'Perplexity AI',
      descFa: 'اجرای مستقیم پرامپت‌های پژوهشی و جستجوی عمیق در Perplexity',
      descEn: 'Run research and synthesis prompts directly in Perplexity',
    },
    {
      id: 'midjourney',
      name: 'Midjourney',
      descFa: 'مخصوص پرامپت‌های تصویرسازی و طراحی گرافیک',
      descEn: 'Quick launch for visual and graphic design prompts',
    },
  ];

  return (
    <div className="max-w-[780px] mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#1F1F1F] dark:text-white flex items-center gap-2.5">
          <Link2 className="w-6 h-6 text-[#1A73E8] dark:text-blue-400" />
          <span>
            {isFa
              ? 'اتصال اکانت‌های هوش مصنوعی'
              : 'Connected AI Accounts'}
          </span>
        </h1>
        <p className="text-sm text-[#5F6368] dark:text-gray-300 mt-1">
          {isFa
            ? 'سرویس‌هایی که روزانه استفاده می‌کنید را فعال کنید تا دکمه ارسال سریع آن‌ها زیر هر پرامپت نمایش داده شود.'
            : 'Toggle the AI services you use daily so their 1-click launch buttons appear below your prompts.'}
        </p>
      </div>

      <div className="space-y-3">
        {services.map((srv) => {
          const isEnabled = connectedPlatforms.includes(srv.id);
          return (
            <div
              key={srv.id}
              className={`bg-white dark:bg-gray-900 rounded-3xl border p-5 transition-all m3-card-shadow ${
                isEnabled
                  ? 'border-[#1A73E8]/50 dark:border-blue-500/50'
                  : 'border-[#E2E8F0] dark:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#1F1F1F] dark:text-white">
                      {srv.name}
                    </h3>
                    {isEnabled && (
                      <CheckCircle2 className="w-4 h-4 text-[#1E8E3E]" />
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-[#5F6368] dark:text-gray-300 mt-1">
                    {isFa ? srv.descFa : srv.descEn}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isEnabled}
                  onClick={() => onTogglePlatform(srv.id)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    isEnabled
                      ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300 border border-[#CEEAD6] dark:border-emerald-800'
                      : 'bg-[#F1F3F4] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300 hover:bg-[#E8EAED] dark:hover:bg-gray-700'
                  }`}
                >
                  {isEnabled
                    ? isFa
                      ? 'فعال'
                      : 'Active'
                    : isFa
                    ? 'فعال‌سازی'
                    : 'Enable'}
                </button>
              </div>

              {showAdvanced && isEnabled && (
                <div className="mt-3 pt-3 border-t border-[#F1F3F4] dark:border-gray-800">
                  <label className="block text-xs font-medium text-[#5F6368] dark:text-gray-300 mb-1">
                    {isFa
                      ? `آدرس وب‌هوک اختصاصی برای ${srv.name} (اختیاری):`
                      : `Custom Webhook URL for ${srv.name} (Optional):`}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={customWebhooks[srv.id] || ''}
                    onChange={(e) => onChangeWebhook(srv.id, e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Optional Advanced Webhook Toggle */}
      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5F6368] dark:text-gray-400 hover:text-[#1A73E8] dark:hover:text-blue-400 cursor-pointer"
        >
          <span>
            {isFa
              ? 'تنظیمات پیشرفته وب‌هوک (ویژه توسعه‌دهندگان)'
              : 'Advanced Webhook Settings'}
          </span>
          {showAdvanced ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </div>
  );
};
