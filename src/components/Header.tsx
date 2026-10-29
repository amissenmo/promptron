import React, { useState, useRef, useEffect } from 'react';
import {
  Settings,
  LogOut,
  ChevronDown,
  User,
  Shield,
  BookOpen,
  CreditCard,
  LayoutDashboard,
  Moon,
  Sun,
  LogIn,
  ExternalLink,
  Bell,
  CheckCheck,
  MessageSquare,
  UserPlus,
  Menu,
  X,
} from 'lucide-react';
import { SaasUser, AdminNotificationItem } from '../utils/saasStore';
import { DashboardSubTab } from './UserDashboardView';
import { DedicatedPageId } from './DedicatedContentPage';

export type ActiveViewId =
  | 'studio'
  | 'blog'
  | 'library'
  | 'accounts'
  | 'pricing'
  | 'dashboard'
  | 'admin'
  | DedicatedPageId;

interface HeaderProps {
  uiLang: 'fa' | 'en';
  onToggleLang: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  activeView: ActiveViewId;
  onSelectView: (view: ActiveViewId, subTab?: DashboardSubTab) => void;
  tokenBalance: number;
  remainingDays: number;
  apiConnected: boolean;
  user: SaasUser | null;
  pendingOrdersCount: number;
  openTicketsCount: number;
  notifications?: AdminNotificationItem[];
  onClickAdminNotification?: (notif: AdminNotificationItem) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenApiSettings: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  uiLang,
  onToggleLang,
  darkMode,
  onToggleDarkMode,
  activeView,
  onSelectView,
  tokenBalance,
  user,
  pendingOrdersCount,
  openTicketsCount,
  notifications = [],
  onClickAdminNotification,
  onMarkAllNotificationsRead,
  onOpenApiSettings,
  onOpenAuthModal,
  onLogout,
}) => {
  const isFa = uiLang === 'fa';
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const formatNum = (n: number) =>
    isFa ? n.toLocaleString('fa-IR') : n.toString();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setUserMenuOpen(false);
      }
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node)
      ) {
        setNotifMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Center public links ONLY (NO emojis, minimal & professional)
  const publicNavItems: {
    id: 'studio' | 'pricing' | 'blog';
    labelFa: string;
    labelEn: string;
  }[] = [
    {
      id: 'studio',
      labelFa: 'استودیو پرامپت',
      labelEn: 'Prompt Studio',
    },
    {
      id: 'pricing',
      labelFa: 'تعرفه‌ها',
      labelEn: 'Pricing',
    },
    {
      id: 'blog',
      labelFa: 'وبلاگ',
      labelEn: 'Blog',
    },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-gray-900/95 backdrop-blur-xs border-b border-[#E8EAED] dark:border-gray-800 w-full transition-colors">
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1 (Right Side in RTL): Hamburger Button (< md) + Brand Logo & Promptron Name */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Mobile Hamburger Menu Toggle (< 768px) */}
          <button
            type="button"
            data-testid="mobile-menu-toggle"
            onClick={() => setMobileDrawerOpen((prev) => !prev)}
            aria-expanded={mobileDrawerOpen}
            aria-label={
              mobileDrawerOpen
                ? isFa
                  ? 'بستن منوی موبایل'
                  : 'Close Mobile Menu'
                : isFa
                ? 'باز کردن منوی موبایل'
                : 'Open Mobile Menu'
            }
            className="md:hidden p-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-[#1F1F1F] dark:text-white transition-colors cursor-pointer"
          >
            {mobileDrawerOpen ? (
              <X className="w-4 h-4" />
            ) : (
              <Menu className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              onSelectView('studio');
            }}
            className="flex items-center gap-2 group focus:outline-none cursor-pointer shrink-0"
          >
            <div
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex items-center justify-center p-1.5 group-hover:border-[#1A73E8] transition-colors"
              aria-hidden="true"
            >
              <div className="grid grid-cols-2 gap-1">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#4285F4]" />
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#EA4335]" />
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#FBBC04]" />
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#34A853]" />
              </div>
            </div>
            <span className="font-display text-sm sm:text-lg font-bold tracking-tight text-[#1F1F1F] dark:text-white whitespace-nowrap shrink-0">
              Promptron
            </span>
          </button>
        </div>

        {/* Zone 2 (Center, Desktop >= md): Primary Public Links + "تیم ما" external link */}
        <nav
          aria-label={isFa ? 'ناوبری اصلی' : 'Primary Navigation'}
          className="hidden md:flex items-center gap-2 lg:gap-4"
        >
          {publicNavItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-1.5 px-3.5 rounded-xl text-xs lg:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#1A73E8] dark:text-blue-400 bg-[#E8F0FE]/70 dark:bg-blue-950/60'
                    : 'text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white hover:bg-[#F8FAFD] dark:hover:bg-gray-800'
                }`}
              >
                <span>{isFa ? item.labelFa : item.labelEn}</span>
              </button>
            );
          })}

          <a
            href="https://nextron.ir"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 py-1.5 px-3.5 rounded-xl text-xs lg:text-sm font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white hover:bg-[#F8FAFD] dark:hover:bg-gray-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{isFa ? 'تیم ما' : 'Our Team'}</span>
            <ExternalLink className="w-3 h-3 opacity-60" />
          </a>
        </nav>

        {/* Zone 3 (Left Side in RTL): Admin Notification Bell + Dark Mode / Language Toggle + User Profile Pill */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Admin-Only Notification Center Bell Icon (🔔) */}
          {user?.role === 'admin' && (
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifMenuOpen((prev) => !prev)}
                aria-label={
                  isFa
                    ? `مرکز اعلان‌های مدیریت (${formatNum(unreadCount)} پیام خوانده‌نشده)`
                    : `Admin Notifications (${unreadCount} unread)`
                }
                aria-expanded={notifMenuOpen}
                className="relative p-1.5 sm:p-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-[#1F1F1F] dark:text-gray-100 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#1A73E8] dark:text-blue-400" />
                {unreadCount > 0 && (
                  <span
                    data-testid="admin-notif-badge"
                    className="absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D93025] text-white text-[10px] font-bold flex items-center justify-center tabular-nums"
                  >
                    {formatNum(unreadCount)}
                  </span>
                )}
              </button>

              {notifMenuOpen && (
                <div
                  role="dialog"
                  aria-label={
                    isFa ? 'مرکز اعلان‌های زنده ادمین' : 'Admin Notification Center'
                  }
                  className="absolute end-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-24px)] rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 m3-composer-shadow z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#F1F3F4] dark:border-gray-800 flex items-center justify-between gap-2 bg-[#F8FAFD] dark:bg-gray-800/70">
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
                        <span>
                          {isFa
                            ? 'مرکز اعلان‌های مدیریت'
                            : 'Admin Notification Center'}
                        </span>
                      </h3>
                      <p className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-0.5">
                        {isFa
                          ? 'با کلیک روی هر اعلان، مستقیماً به همان بخش منتقل می‌شوید'
                          : 'Click any event to deep-link directly to that record'}
                      </p>
                    </div>
                    {unreadCount > 0 && onMarkAllNotificationsRead && (
                      <button
                        type="button"
                        onClick={() => onMarkAllNotificationsRead()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        <CheckCheck className="w-3 h-3" />
                        <span>{isFa ? 'خواندن همه' : 'Mark All Read'}</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F3F4] dark:divide-gray-800">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#5F6368] dark:text-gray-400">
                        {isFa
                          ? 'هیچ اعلانی وجود ندارد.'
                          : 'No notifications available.'}
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const isUnread = !n.read;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifMenuOpen(false);
                              if (onClickAdminNotification) {
                                onClickAdminNotification(n);
                              }
                            }}
                            className={`w-full text-start p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                              isUnread
                                ? 'bg-[#E8F0FE]/45 dark:bg-blue-950/30 hover:bg-[#E8F0FE]/80 dark:hover:bg-blue-950/50'
                                : 'bg-white dark:bg-gray-900 hover:bg-[#F8FAFD] dark:hover:bg-gray-800'
                            }`}
                          >
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                                n.type === 'payment_receipt'
                                  ? 'bg-[#FEF7E0] text-[#B06000] dark:bg-amber-950/60 dark:text-amber-300'
                                  : n.type === 'support_ticket'
                                  ? 'bg-[#FCE8E6] text-[#D93025] dark:bg-red-950/60 dark:text-red-300'
                                  : 'bg-[#E8F0FE] text-[#1A73E8] dark:bg-blue-950/60 dark:text-blue-300'
                              }`}
                            >
                              {n.type === 'payment_receipt' ? (
                                <CreditCard className="w-4 h-4" />
                              ) : n.type === 'support_ticket' ? (
                                <MessageSquare className="w-4 h-4" />
                              ) : (
                                <UserPlus className="w-4 h-4" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#1F1F1F] dark:text-white line-clamp-1">
                                  {isFa ? n.titleFa : n.titleEn}
                                </span>
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-[#1A73E8] shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#5F6368] dark:text-gray-300 mt-0.5 line-clamp-2">
                                {isFa ? n.detailFa : n.detailEn}
                              </p>
                              <div className="text-[10px] text-[#1A73E8] dark:text-blue-400 font-semibold mt-1 flex items-center justify-between">
                                <span>{n.createdAt}</span>
                                <span>
                                  {isFa ? 'مشاهده مستقیم ←' : 'Open item →'}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dark Mode / Surface Toggle */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={
              darkMode
                ? isFa
                  ? 'حالت روز'
                  : 'Light Mode'
                : isFa
                ? 'حالت شب'
                : 'Dark Mode'
            }
            title={
              darkMode
                ? isFa
                  ? 'حالت روز'
                  : 'Light Mode'
                : isFa
                ? 'حالت شب'
                : 'Dark Mode'
            }
            className="p-1.5 sm:p-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-[#5F6368] dark:text-gray-200 hover:text-[#1F1F1F] dark:hover:text-white transition-colors cursor-pointer"
          >
            {darkMode ? (
              <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F9AB00]" />
            ) : (
              <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={isFa ? 'Switch to English' : 'تغییر زبان به فارسی'}
            className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-[10px] sm:text-xs font-bold text-[#5F6368] dark:text-gray-200 hover:text-[#1F1F1F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFa ? 'FA | EN' : 'EN | FA'}
          </button>

          {/* User Profile Pill / Avatar Dropdown Menu */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              aria-label={
                user
                  ? `${user.fullName} — منوی کاربری`
                  : isFa
                  ? 'منوی حساب کاربری'
                  : 'Account Menu'
              }
              className={`inline-flex items-center gap-1.5 ps-1 pe-2 sm:ps-1.5 sm:pe-2.5 py-1 rounded-full border text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                user?.role === 'admin'
                  ? 'bg-[#0F172A] border-[#334155] text-white'
                  : 'bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] dark:hover:bg-gray-700 border-[#E2E8F0] dark:border-gray-700 text-[#1F1F1F] dark:text-white'
              }`}
            >
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#1A73E8] text-white flex items-center justify-center text-xs font-bold uppercase shrink-0">
                {user ? (
                  user.fullName.charAt(0)
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
              </span>
              <span className="hidden md:inline max-w-[120px] truncate">
                {user
                  ? user.fullName
                  : isFa
                  ? 'ورود / حساب'
                  : 'Sign In'}
              </span>
              <ChevronDown
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-75 transition-transform ${
                  userMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                className="absolute end-0 mt-2 w-64 max-w-[calc(100vw-24px)] rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow py-2 z-50"
              >
                {/* User Summary Header inside Dropdown */}
                <div className="px-4 py-2.5 border-b border-[#F1F3F4] dark:border-gray-800">
                  {user ? (
                    <>
                      <div className="text-xs font-bold text-[#1F1F1F] dark:text-white truncate">
                        {user.fullName}
                      </div>
                      <div className="text-[11px] text-[#5F6368] dark:text-gray-400 truncate mt-0.5">
                        {user.email}
                      </div>
                      <div className="mt-1.5 text-[11px] font-semibold text-[#1A73E8] dark:text-blue-400 tabular-nums">
                        {isFa
                          ? `موجودی: ${formatNum(tokenBalance)} توکن`
                          : `Balance: ${tokenBalance} Tokens`}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-xs font-bold text-[#1F1F1F] dark:text-white">
                        {isFa ? 'کاربر مهمان' : 'Guest User'}
                      </div>
                      <div className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-0.5 tabular-nums">
                        {isFa
                          ? `اعتبار آزمایشی: ${formatNum(tokenBalance)} توکن`
                          : `Trial Balance: ${tokenBalance} Tokens`}
                      </div>
                      <div className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-1">
                        {isFa
                          ? 'برای دسترسی به پرامپت‌های ذخیره‌شده و تنظیمات API وارد شوید.'
                          : 'Sign in to access My Prompts & API Settings.'}
                      </div>
                    </>
                  )}
                </div>

                {/* Auth-Guarded Navigation Items (ONLY rendered when user is actively logged in) */}
                {user && (
                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onSelectView('dashboard', 'overview');
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-bold text-[#1F1F1F] dark:text-gray-100 hover:bg-[#F8FAFD] dark:hover:bg-gray-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LayoutDashboard className="w-4 h-4 text-[#1A73E8] dark:text-blue-400" />
                      <span>{isFa ? 'داشبورد کاربری' : 'User Dashboard'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onSelectView('dashboard', 'prompts');
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-bold text-[#1F1F1F] dark:text-gray-100 hover:bg-[#F8FAFD] dark:hover:bg-gray-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-[#1E8E3E] dark:text-emerald-400" />
                      <span>{isFa ? 'پرامپت‌های من' : 'My Prompts'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onSelectView('dashboard', 'orders');
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-bold text-[#1F1F1F] dark:text-gray-100 hover:bg-[#F8FAFD] dark:hover:bg-gray-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4 text-[#F9AB00]" />
                      <span>{isFa ? 'خریدها' : 'Purchases & Orders'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onOpenApiSettings();
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-bold text-[#1F1F1F] dark:text-gray-100 hover:bg-[#F8FAFD] dark:hover:bg-gray-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-[#5F6368] dark:text-gray-400" />
                      <span>
                        {isFa
                          ? 'تنظیمات اتصال API'
                          : 'API Connection Settings'}
                      </span>
                    </button>

                    {user.role === 'admin' && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onSelectView('admin');
                        }}
                        className="w-full px-4 py-2.5 text-start text-xs font-bold text-[#0F172A] dark:text-white bg-[#F1F5F9] dark:bg-gray-800 hover:bg-[#E2E8F0] dark:hover:bg-gray-700 flex items-center justify-between gap-2 cursor-pointer mt-1"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Shield className="w-4 h-4 text-[#1A73E8] dark:text-blue-400" />
                          <span>
                            {isFa ? 'پنل مدیریت سیستم' : 'Admin Console'}
                          </span>
                        </span>
                        {pendingOrdersCount + openTicketsCount > 0 && (
                          <span className="text-[11px] font-mono font-bold text-[#D93025] dark:text-red-400">
                            {formatNum(pendingOrdersCount + openTicketsCount)}
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {/* Auth Action Footer inside Dropdown */}
                <div className="border-t border-[#F1F3F4] dark:border-gray-800 pt-1 mt-1">
                  {user ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-bold text-[#D93025] dark:text-red-400 hover:bg-[#FCE8E6]/50 dark:hover:bg-red-950/30 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{isFa ? 'خروج' : 'Sign Out'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onOpenAuthModal();
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-bold text-[#1A73E8] dark:text-blue-400 hover:bg-[#E8F0FE]/60 dark:hover:bg-blue-950/40 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>
                        {isFa
                          ? 'ورود / ثبت‌نام حساب کاربری'
                          : 'Sign In / Create Account'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer (< md / 768px) */}
      {mobileDrawerOpen && (
        <div
          data-testid="mobile-navigation-drawer"
          className="md:hidden border-t border-[#E8EAED] dark:border-gray-800 bg-white dark:bg-gray-900 px-4 py-3 space-y-2 m3-card-shadow"
        >
          <div className="grid grid-cols-1 gap-1.5">
            {publicNavItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onSelectView(item.id);
                  }}
                  className={`w-full text-start px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#1A73E8] dark:text-blue-400 bg-[#E8F0FE]/70 dark:bg-blue-950/60'
                      : 'text-[#1F1F1F] dark:text-gray-200 hover:bg-[#F8FAFD] dark:hover:bg-gray-800'
                  }`}
                >
                  {isFa ? item.labelFa : item.labelEn}
                </button>
              );
            })}

            <a
              href="https://nextron.ir"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileDrawerOpen(false)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#5F6368] dark:text-gray-300 hover:bg-[#F8FAFD] dark:hover:bg-gray-800 transition-colors"
            >
              <span>{isFa ? 'تیم ما' : 'Our Team'}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-60" />
            </a>
          </div>

          <div className="pt-2 border-t border-[#F1F3F4] dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 tabular-nums">
              {isFa
                ? `موجودی توکن: ${formatNum(tokenBalance)}`
                : `Token Balance: ${tokenBalance}`}
            </span>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onSelectView('dashboard', 'overview');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>{isFa ? 'داشبورد کاربری' : 'Dashboard'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onOpenAuthModal();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A73E8] text-white text-xs font-bold cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{isFa ? 'ورود / ثبت‌نام' : 'Sign In'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
