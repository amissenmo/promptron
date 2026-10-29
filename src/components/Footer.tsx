import React from 'react';
import {
  Mail,
  Sparkles,
  Gem,
  LayoutDashboard,
  MessageSquare,
  BookOpen,
  Scale,
  Lock,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';
import { ActiveViewId } from './Header';

interface FooterProps {
  uiLang: 'fa' | 'en';
  adminEmail: string;
  onNavigateView: (view: ActiveViewId, openTicketTab?: boolean) => void;
}

export const Footer: React.FC<FooterProps> = ({
  uiLang,
  adminEmail,
  onNavigateView,
}) => {
  const isFa = uiLang === 'fa';

  return (
    <footer className="bg-white dark:bg-gray-900 border-t border-[#E8EAED] dark:border-gray-800 text-[#5F6368] dark:text-gray-400 mt-auto transition-colors">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Column 1: Brand & Contact */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-gray-800 border border-[#CBD5E1] dark:border-gray-700 flex items-center justify-center p-1 overflow-hidden shadow-2xs">
                <img
                  src="/assets/aistudio/logo_6bea8b2b.jpg"
                  alt="Promptron Logo"
                  width={32}
                  height={32}
                  loading="lazy"
                  decoding="async"
                  data-testid="footer-brand-logo"
                  className="w-full h-full object-contain dark:invert"
                />
              </div>
              <span className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                Promptron
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#5F6368] dark:text-gray-400">
              {isFa
                ? 'پلتفرم تخصصی ساخت پرامت، پرامت نویسی و مهندسی پرامت برای ایجنت و مدل‌های هوش مصنوعی (ai).'
                : 'Specialized AI prompt engineering and multi-agent prompt studio for accurate, token-efficient workflows.'}
            </p>

            <div>
              <a
                href={`mailto:${adminEmail}`}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A73E8] dark:text-blue-400 hover:underline"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span dir="ltr">{adminEmail}</span>
              </a>
            </div>
          </div>

          {/* Column 2: محصول (Product) */}
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white mb-3.5">
              {isFa ? 'محصول' : 'Product'}
            </h3>
            <ul className="space-y-2.5 text-xs font-medium">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('studio')}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
                  <span>{isFa ? 'استودیو پرامپت' : 'Prompt Studio'}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('pricing')}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <Gem className="w-3.5 h-3.5 text-[#F9AB00]" />
                  <span>{isFa ? 'تعرفه‌ها و بسته‌ها' : 'Pricing & Plans'}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('blog')}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
                  <span>{isFa ? 'وبلاگ و مقالات' : 'Blog & Articles'}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('dashboard')}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-[#1E8E3E] dark:text-emerald-400" />
                  <span>{isFa ? 'داشبورد کاربری' : 'User Dashboard'}</span>
                </button>
              </li>
              <li>
                <a
                  href="https://nextron.ir"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
                  <span>{isFa ? 'تیم ما (نکسترون)' : 'Our Team (Nextron)'}</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: راهنما و پشتیبانی (Help & Support) */}
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white mb-3.5">
              {isFa ? 'راهنما و پشتیبانی' : 'Help & Support'}
            </h3>
            <ul className="space-y-2.5 text-xs font-medium">
              <li>
                <a
                  href="/guide"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateView('guide');
                  }}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
                  <span>
                    {isFa
                      ? 'راهنمای مهندسی پرامپت'
                      : 'Prompt Engineering Guide'}
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateView('faq');
                  }}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#F9AB00]" />
                  <span>{isFa ? 'سوالات متداول' : 'FAQ'}</span>
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('dashboard', true)}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#1E8E3E] dark:text-emerald-400" />
                  <span>
                    {isFa ? 'ارسال تیکت پشتیبانی' : 'Submit Support Ticket'}
                  </span>
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: قوانین (Legal) */}
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white mb-3.5">
              {isFa ? 'قوانین' : 'Legal'}
            </h3>
            <ul className="space-y-2.5 text-xs font-medium">
              <li>
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateView('terms');
                  }}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <Scale className="w-3.5 h-3.5 text-[#5F6368] dark:text-gray-400" />
                  <span>
                    {isFa ? 'قوانین و شرایط استفاده' : 'Terms of Service'}
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateView('privacy');
                  }}
                  className="inline-flex items-center gap-2 hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[#5F6368] dark:text-gray-400" />
                  <span>{isFa ? 'حریم خصوصی' : 'Privacy Policy'}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-10 pt-6 border-t border-[#F1F3F4] dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5F6368] dark:text-gray-400">
          <span>
            {isFa
              ? '© ۲۰۲۶ Promptron (پرامپترون) — کلیه حقوق محفوظ است.'
              : '© 2026 Promptron — All rights reserved.'}
          </span>
          <span className="font-mono text-[11px]" dir="ltr">
            {adminEmail}
          </span>
        </div>
      </div>
    </footer>
  );
};
