import React, { useState } from 'react';
import {
  Coins,
  CheckCircle2,
  Sparkles,
  Upload,
  Copy,
  Check,
  CreditCard,
  X,
  CalendarClock,
  FileImage,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  PackagePlan,
  PlatformSettings,
  PaymentOrder,
  SaasUser,
} from '../utils/saasStore';
import { JalaliDateTimePicker } from './JalaliDateTimePicker';

export interface WalletHistoryItem {
  id: string;
  titleFa: string;
  titleEn: string;
  delta: number;
  balanceAfter: number;
}

interface PricingWalletViewProps {
  uiLang: 'fa' | 'en';
  tokenBalance: number;
  remainingDays: number;
  packages: PackagePlan[];
  settings: PlatformSettings;
  user: SaasUser | null;
  userOrders: PaymentOrder[];
  history: WalletHistoryItem[];
  onRequireLogin: () => void;
  onSubmitReceiptOrder: (params: {
    pkg: PackagePlan;
    depositorName: string;
    cardLast4: string;
    trackingCode: string;
    paymentDateTime: string;
    receiptImageDataUrl: string;
    notes?: string;
  }) => { success: boolean; errorFa?: string; errorEn?: string };
}

export const PricingWalletView: React.FC<PricingWalletViewProps> = ({
  uiLang,
  tokenBalance,
  remainingDays,
  packages,
  settings,
  user,
  userOrders,
  history,
  onRequireLogin,
  onSubmitReceiptOrder,
}) => {
  const isFa = uiLang === 'fa';
  const formatNum = (n: number) =>
    isFa ? n.toLocaleString('fa-IR') : n.toLocaleString('en-US');

  // Selected Package for Receipt Upload Checkout Modal
  const [selectedPkg, setSelectedPkg] = useState<PackagePlan | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);

  // Receipt Upload Form State
  const [depositorName, setDepositorName] = useState(user?.fullName || '');
  const [cardLast4, setCardLast4] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [paymentDateTime, setPaymentDateTime] = useState(
    '۱۴۰۵/۰۷/۲۹ - ۱۴:۳۰'
  );
  const [receiptImageDataUrl, setReceiptImageDataUrl] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [previewOrderImage, setPreviewOrderImage] = useState<string | null>(
    null
  );

  const handleSelectPackage = (pkg: PackagePlan) => {
    if (!user) {
      onRequireLogin();
      return;
    }
    setDepositorName(user.fullName);
    setCardLast4('');
    setTrackingCode('');
    setPaymentDateTime(isFa ? '۱۴۰۵/۰۷/۲۹ - ۱۴:۳۰' : '1405/07/29 - 14:30');
    setReceiptImageDataUrl('');
    setReceiptFileName('');
    setNotes('');
    setFormError(null);
    setSelectedPkg(pkg);
  };

  const handleCopyCardNumber = async () => {
    try {
      await navigator.clipboard.writeText(settings.bankCardNumber);
    } catch {
      // ignore clipboard restriction
    }
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2000);
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptImageDataUrl(reader.result);
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg) return;
    setFormError(null);

    const res = onSubmitReceiptOrder({
      pkg: selectedPkg,
      depositorName,
      cardLast4,
      trackingCode,
      paymentDateTime,
      receiptImageDataUrl,
      notes,
    });

    if (!res.success) {
      setFormError(
        isFa ? res.errorFa || 'خطا در ثبت فیش' : res.errorEn || 'Submission error'
      );
      return;
    }

    setSelectedPkg(null);
  };

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 pt-8 pb-20">
      {/* Top Wallet Balance & Validity Card */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FEF7E0] dark:bg-amber-950/60 border border-[#FDE293] dark:border-amber-800 flex items-center justify-center shrink-0">
            <Coins className="w-7 h-7 text-[#F9AB00]" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#5F6368] dark:text-gray-400">
              {isFa
                ? 'موجودی فعلی و اعتبار اشتراک شما'
                : 'Your Current Wallet & Validity'}
            </div>
            <div className="flex flex-wrap items-baseline gap-3 mt-1">
              <span className="font-display text-2xl sm:text-3xl font-bold text-[#1F1F1F] dark:text-white tabular-nums">
                {formatNum(tokenBalance)}{' '}
                <span className="text-sm font-semibold text-[#B06000] dark:text-amber-400">
                  {isFa ? 'توکن' : 'Tokens'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-400 text-xs font-bold">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>
                  {isFa
                    ? `${formatNum(remainingDays)} روز اعتبار باقیمانده`
                    : `${remainingDays} Days Validity Remaining`}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#5F6368] dark:text-gray-300">
          {isFa
            ? 'تعرفه مصرف: سریع: ۱ توکن | تعاملی: ۳ توکن | ایجنت: ۸ توکن'
            : 'Usage rates: Fast: 1 Token | Interactive: 3 Tokens | Agentic: 8 Tokens'}
        </div>
      </div>

      {/* Section Title & Verification Notice */}
      <div className="text-center mb-6">
        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1F1F1F] dark:text-white">
          {isFa
            ? 'خرید بسته اعتباری و ثبت فیش واریزی'
            : 'Choose a Token Package & Upload Payment Receipt'}
        </h2>
        <p className="text-xs sm:text-sm text-[#5F6368] dark:text-gray-400 mt-1.5">
          {isFa
            ? 'پس از انتخاب بسته و بارگذاری تصویر فیش واریزی، سفارش شما پس از بررسی و تایید مدیریت فعال می‌گردد.'
            : 'Select a package and upload your bank transfer receipt. Tokens activate immediately upon Admin approval.'}
        </p>
      </div>

      {/* 3 Clean Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
        {packages.map((plan) => (
          <div
            key={plan.id}
            className={`bg-white dark:bg-gray-900 rounded-3xl p-6 flex flex-col justify-between transition-all ${
              plan.popular
                ? 'border-2 border-[#1A73E8] dark:border-blue-500 m3-composer-shadow relative'
                : 'border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${
                    plan.popular
                      ? 'bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-400'
                      : 'bg-[#F1F3F4] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{isFa ? plan.badgeFa : plan.badgeEn}</span>
                </span>
              </div>

              <h3 className="font-display text-lg font-bold text-[#1F1F1F] dark:text-white">
                {isFa ? plan.titleFa : plan.titleEn}
              </h3>

              <div className="mt-3 mb-5">
                <span className="font-display text-xl font-bold text-[#1A73E8] dark:text-blue-400">
                  {isFa ? plan.priceFormattedFa : plan.priceFormattedEn}
                </span>
                <div className="text-xs text-[#5F6368] dark:text-gray-400 mt-1">
                  {isFa
                    ? `${formatNum(plan.tokens)} توکن + ${formatNum(plan.durationDays)} روز اعتبار`
                    : `${plan.tokens} Tokens + ${plan.durationDays} Days Validity`}
                </div>
              </div>

              <ul className="space-y-2.5 mb-6">
                {(isFa ? plan.featuresFa : plan.featuresEn).map((feat, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-xs text-[#5F6368] dark:text-gray-300"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#1E8E3E] dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handleSelectPackage(plan)}
              className={`w-full py-3 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                plan.popular
                  ? 'bg-[#1A73E8] hover:bg-[#1557B0] text-white'
                  : 'bg-[#E8F0FE] dark:bg-blue-950/60 hover:bg-[#D2E3FC] dark:hover:bg-blue-900/60 text-[#1A73E8] dark:text-blue-400'
              }`}
            >
              {isFa
                ? 'خرید بسته و ثبت فیش واریزی'
                : 'Buy Package & Upload Receipt'}
            </button>
          </div>
        ))}
      </div>

      {/* User Orders & Uploaded Receipts Status Table */}
      {userOrders.length > 0 && (
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 mb-8">
          <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white mb-4">
            {isFa
              ? 'وضعیت سفارش‌ها و فیش‌های واریزی شما'
              : 'Your Package Orders & Uploaded Receipts'}
          </h3>
          <div className="space-y-3">
            {userOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#1F1F1F] dark:text-white">
                      {isFa ? ord.packageTitleFa : ord.packageTitleEn}
                    </span>
                    <span className="text-[11px] font-mono text-[#5F6368] dark:text-gray-400">
                      #{ord.id}
                    </span>
                    {ord.status === 'pending' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FEF7E0] dark:bg-amber-950/60 text-[#B06000] dark:text-amber-400 border border-[#FDE293] dark:border-amber-800 text-[11px] font-bold">
                        {isFa
                          ? 'در انتظار بررسی ادمین'
                          : 'Pending Admin Approval'}
                      </span>
                    )}
                    {ord.status === 'approved' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-400 border border-[#CEEAD6] dark:border-emerald-800 text-[11px] font-bold">
                        {isFa
                          ? 'تایید شده و فعال‌شده'
                          : 'Approved & Activated'}
                      </span>
                    )}
                    {ord.status === 'rejected' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-400 border border-[#FAD2CF] dark:border-red-800 text-[11px] font-bold">
                        {isFa ? 'رد شده' : 'Rejected'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#5F6368] dark:text-gray-400 mt-1">
                    {isFa
                      ? `کد پیگیری: ${ord.trackingCode} | تاریخ: ${ord.paymentDateTime}`
                      : `Tracking Ref: ${ord.trackingCode} | Date: ${ord.paymentDateTime}`}
                  </div>
                  {ord.status === 'rejected' && ord.rejectionReason && (
                    <div className="text-xs text-[#D93025] dark:text-red-400 font-semibold mt-1">
                      {isFa
                        ? `علت رد شدن: ${ord.rejectionReason}`
                        : `Rejection Reason: ${ord.rejectionReason}`}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewOrderImage(ord.receiptImageDataUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8] text-xs font-semibold text-[#1A73E8] dark:text-blue-400 cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5" />
                  <span>{isFa ? 'مشاهده تصویر فیش' : 'View Receipt'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Token Usage History */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
        <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white mb-4">
          {isFa
            ? 'تاریخچه مصرف و تراکنش‌های توکن'
            : 'Token Usage & Credit History'}
        </h3>
        <div className="space-y-2.5">
          {history.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#F1F3F4] dark:border-gray-700"
            >
              <span className="text-xs sm:text-sm font-medium text-[#1F1F1F] dark:text-gray-200">
                {isFa ? item.titleFa : item.titleEn}
              </span>
              <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                <span
                  className={
                    item.delta >= 0
                      ? 'text-[#1E8E3E] dark:text-emerald-400'
                      : 'text-[#5F6368] dark:text-gray-400'
                  }
                >
                  {item.delta >= 0
                    ? `+${formatNum(item.delta)}`
                    : formatNum(item.delta)}{' '}
                  {isFa ? 'توکن' : 'Tokens'}
                </span>
                <span className="text-[#5F6368] dark:text-gray-400 font-normal">
                  ({isFa ? 'مانده:' : 'Bal:'} {formatNum(item.balanceAfter)})
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CHECKOUT & RECEIPT UPLOAD MODAL */}
      {selectedPkg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={
            isFa
              ? 'ثبت واریز و بارگذاری فیش پرداخت'
              : 'Payment Receipt Upload Checkout'
          }
        >
          <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-xl w-full p-6 sm:p-7 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedPkg(null)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 absolute top-4 end-4 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-400 flex items-center justify-center">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                  {isFa
                    ? 'ثبت واریز و بارگذاری فیش پرداخت'
                    : 'Bank Transfer & Receipt Upload'}
                </h3>
                <p className="text-xs text-[#5F6368] dark:text-gray-400">
                  {isFa
                    ? `${selectedPkg.titleFa} — ${formatNum(selectedPkg.tokens)} توکن (${formatNum(selectedPkg.durationDays)} روز اعتبار)`
                    : `${selectedPkg.titleEn} — ${selectedPkg.tokens} Tokens (${selectedPkg.durationDays} Days)`}
                </p>
              </div>
            </div>

            {/* Step A: Saman Bank Destination Card (6219861973074643 / امیرحسین مرادی / بانک سامان — No IBAN) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#1A73E8] to-[#1557B0] text-white mb-5">
              <div className="flex items-center justify-between text-xs opacity-95 mb-2">
                <span className="font-bold">
                  {isFa ? 'بانک:' : 'Bank:'} {settings.bankNameFa}
                </span>
                <span className="font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                  {isFa
                    ? `مبلغ قابل پرداخت: ${selectedPkg.priceFormattedFa}`
                    : `Payable: ${selectedPkg.priceFormattedEn}`}
                </span>
              </div>

              <div className="my-3 flex flex-wrap items-center justify-between gap-2 bg-white/15 rounded-xl px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] opacity-85 mb-0.5">
                    {isFa ? 'شماره کارت مقصد:' : 'Card Number:'}
                  </div>
                  <span
                    dir="ltr"
                    className="font-mono text-sm sm:text-lg font-bold tracking-wider"
                  >
                    {settings.bankCardNumber}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCardNumber}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[#1A73E8] text-xs font-bold cursor-pointer shrink-0"
                >
                  {copiedCard ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{isFa ? 'کپی شد' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isFa ? 'کپی شماره کارت' : 'Copy Card'}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs opacity-95">
                <span>
                  {isFa ? 'صاحب حساب:' : 'Account Holder:'}{' '}
                  <strong>{settings.bankAccountHolderFa}</strong>
                </span>
                <span className="font-semibold">{settings.bankNameFa}</span>
              </div>
            </div>

            {/* Step B: Payment Receipt Submission Form with Jalali Date & Time Picker */}
            <form onSubmit={handleCheckoutSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa
                      ? 'نام و نام خانوادگی واریزکننده *'
                      : 'Depositor Full Name *'}
                  </label>
                  <input
                    type="text"
                    value={depositorName}
                    onChange={(e) => setDepositorName(e.target.value)}
                    placeholder={isFa ? 'نام صاحب حساب مبدا' : 'Full name'}
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa
                      ? '۴ رقم آخر کارت مبدا *'
                      : 'Last 4 Digits of Origin Card *'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    placeholder="1234"
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left font-mono focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa
                      ? 'شماره پیگیری / ارجاع بانکی *'
                      : 'Bank Reference / Tracking Code *'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={trackingCode}
                    onChange={(e) => setTrackingCode(e.target.value)}
                    placeholder="884920174921"
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left font-mono focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa
                      ? 'تاریخ و ساعت واریز (تقویم شمسی) *'
                      : 'Payment Date & Time (Jalali) *'}
                  </label>
                  <JalaliDateTimePicker
                    value={paymentDateTime}
                    onChange={setPaymentDateTime}
                    uiLang={uiLang}
                  />
                </div>
              </div>

              {/* Real Image File Upload for Receipt */}
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
                  {isFa
                    ? 'بارگذاری تصویر فیش واریزی / اسکرین‌شات پرداخت *'
                    : 'Upload Payment Receipt Image / Screenshot *'}
                </label>
                <label className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-[#1A73E8]/40 dark:border-blue-500/40 bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E8F0FE]/40 dark:hover:bg-gray-700 transition-colors cursor-pointer">
                  <Upload className="w-6 h-6 text-[#1A73E8] dark:text-blue-400 mb-1.5" />
                  <span className="text-xs font-bold text-[#1A73E8] dark:text-blue-400">
                    {receiptFileName
                      ? receiptFileName
                      : isFa
                      ? 'انتخاب فایل تصویر فیش واریزی (JPG, PNG)'
                      : 'Choose Receipt Image File (JPG, PNG)'}
                  </span>
                  <span className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-0.5">
                    {isFa
                      ? 'تصویر فیش مستقیماً برای تایید مدیریت ارسال می‌شود'
                      : 'Receipt image will be attached to your order for Admin review'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptFileChange}
                    className="hidden"
                  />
                </label>

                {receiptImageDataUrl && (
                  <div className="mt-2.5 p-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={receiptImageDataUrl}
                        alt="Receipt preview"
                        className="w-16 h-12 object-cover rounded-xl border border-[#E2E8F0] dark:border-gray-700"
                      />
                      <span className="text-xs font-semibold text-[#1E8E3E] dark:text-emerald-400">
                        {isFa
                          ? 'تصویر فیش با موفقیت بارگذاری شد'
                          : 'Receipt image attached'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptImageDataUrl('');
                        setReceiptFileName('');
                      }}
                      className="text-xs text-[#D93025] dark:text-red-400 font-semibold hover:underline cursor-pointer"
                    >
                      {isFa ? 'حذف تصویر' : 'Remove'}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa
                    ? 'توضیحات تکمیلی (اختیاری)'
                    : 'Additional Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isFa
                      ? 'توضیح درباره واریز یا شماره حساب...'
                      : 'Optional note for admin...'
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-2xl bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="p-3 rounded-2xl bg-[#FEF7E0] dark:bg-amber-950/50 border border-[#FDE293] dark:border-amber-800 text-[11px] text-[#B06000] dark:text-amber-300 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  {isFa
                    ? `توجه: پس از ثبت فیش، سفارش شما در وضعیت «در انتظار تایید ادمین» قرار می‌گیرد و به محض تایید مدیریت (${settings.adminNotificationEmail})، توکن‌ها و اعتبار به حساب شما اضافه خواهد شد.`
                    : `Note: Your order will be placed in Pending status and tokens will be added once approved by Admin (${settings.adminNotificationEmail}).`}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedPkg(null)}
                  className="px-4 py-2.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  {isFa
                    ? 'ثبت فیش و ارسال برای تایید مدیریت'
                    : 'Submit Receipt for Admin Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Image Lightbox Modal */}
      {previewOrderImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setPreviewOrderImage(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full p-5 relative border border-[#E2E8F0] dark:border-gray-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-[#1F1F1F] dark:text-white">
                {isFa
                  ? 'تصویر فیش واریزی ثبت‌شده'
                  : 'Uploaded Payment Receipt'}
              </span>
              <button
                type="button"
                onClick={() => setPreviewOrderImage(null)}
                className="p-1.5 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewOrderImage}
              alt="Receipt"
              className="w-full rounded-2xl border border-[#E2E8F0] dark:border-gray-700"
            />
          </div>
        </div>
      )}
    </div>
  );
};
