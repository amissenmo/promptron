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
  Loader2,
} from 'lucide-react';
import {
  PackagePlan,
  PlatformSettings,
  PaymentOrder,
  SaasUser,
  MAX_RECEIPT_IMAGE_BYTES,
} from '../utils/saasStore';
import { JalaliDateTimePicker } from './JalaliDateTimePicker';
import { getCurrentDateTimeSnapshot } from '../utils/reportExporter';
import { FreeTokenRefillCountdown } from './FreeTokenRefillCountdown';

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
  isFreeRefillEligible?: boolean;
  onFreeRefillDue?: () => void;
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
    paidAmountToman?: number;
    notes?: string;
  }) => Promise<{ success: boolean; errorFa?: string; errorEn?: string }>;
}

const ALLOWED_RECEIPT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const PricingWalletView: React.FC<PricingWalletViewProps> = ({
  uiLang,
  tokenBalance,
  remainingDays,
  packages,
  settings,
  user,
  isFreeRefillEligible = false,
  onFreeRefillDue,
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
  const [paidAmountToman, setPaidAmountToman] = useState<string>('');
  const [paymentDateTime, setPaymentDateTime] = useState<string>(
    () => getCurrentDateTimeSnapshot(uiLang).formattedWithWeekday
  );
  const [paymentDateTimeIso, setPaymentDateTimeIso] = useState<string>(
    () => new Date().toISOString()
  );
  const [receiptImageDataUrl, setReceiptImageDataUrl] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [previewOrderImage, setPreviewOrderImage] = useState<string | null>(
    null
  );

  const handleSelectPackage = (pkg: PackagePlan) => {
    if (!user) {
      onRequireLogin();
      return;
    }
    const snap = getCurrentDateTimeSnapshot(uiLang);
    setDepositorName(user.fullName);
    setCardLast4('');
    setTrackingCode('');
    setPaidAmountToman(String(pkg.priceToman));
    setPaymentDateTime(snap.formattedWithWeekday);
    setPaymentDateTimeIso(snap.iso);
    setReceiptImageDataUrl('');
    setReceiptFileName('');
    setNotes('');
    setFormError(null);
    setSubmitting(false);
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

    if (!ALLOWED_RECEIPT_MIME_TYPES.has(file.type.toLowerCase())) {
      setReceiptImageDataUrl('');
      setReceiptFileName('');
      setFormError(
        isFa
          ? 'فرمت فایل مجاز نیست. لطفاً تصویر با فرمت PNG، JPG یا WEBP انتخاب کنید.'
          : 'Unsupported file type. Please upload a PNG, JPG, or WEBP image.'
      );
      return;
    }

    if (file.size > MAX_RECEIPT_IMAGE_BYTES) {
      setReceiptImageDataUrl('');
      setReceiptFileName('');
      setFormError(
        isFa
          ? 'حجم فایل تصویر نباید بیش از ۴ مگابایت باشد.'
          : 'Receipt image must be 4 MB or smaller.'
      );
      return;
    }

    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptImageDataUrl(reader.result);
        setFormError(null);
      }
    };
    reader.onerror = () => {
      setFormError(
        isFa
          ? 'خطا در خواندن فایل تصویر فیش. لطفاً مجدداً تلاش کنید.'
          : 'Failed to read receipt image file. Please try again.'
      );
    };
    reader.readAsDataURL(file);
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg || submitting) return;
    setFormError(null);

    if (!receiptImageDataUrl) {
      setFormError(
        isFa
          ? 'لطفاً تصویر فیش واریزی (PNG، JPG یا WEBP) را بارگذاری نمایید.'
          : 'Please upload a valid receipt image (PNG, JPG, or WEBP).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const parsedAmount = Number(paidAmountToman.replace(/[^\d]/g, ''));
      const res = await onSubmitReceiptOrder({
        pkg: selectedPkg,
        depositorName,
        cardLast4,
        trackingCode,
        paymentDateTime,
        receiptImageDataUrl,
        paidAmountToman:
          parsedAmount > 0 ? parsedAmount : selectedPkg.priceToman,
        notes,
      });

      if (!res.success) {
        setFormError(
          isFa
            ? res.errorFa || 'خطا در ثبت فیش واریزی'
            : res.errorEn || 'Failed to submit receipt'
        );
        return;
      }

      setSelectedPkg(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto px-3 sm:px-6 pt-5 sm:pt-8 pb-16 sm:pb-20">
      {/* Top Wallet Balance & Validity Card */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 sm:p-6 md:p-7 flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-6 sm:mb-8">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-[#FEF7E0] dark:bg-amber-950/60 border border-[#FDE293] dark:border-amber-800 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5 sm:w-7 sm:h-7 text-[#F9AB00]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-semibold text-[#5F6368] dark:text-gray-400">
              {isFa ? 'موجودی و اعتبار' : 'Wallet & Validity'}
            </div>
            <div className="flex flex-wrap items-baseline gap-2 sm:gap-3 mt-1">
              <span className="font-display text-xl sm:text-3xl font-bold text-[#1F1F1F] dark:text-white tabular-nums">
                {formatNum(tokenBalance)}{' '}
                <span className="text-xs sm:text-sm font-semibold text-[#B06000] dark:text-amber-400">
                  {isFa ? 'توکن' : 'Tokens'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded-full bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-400 text-[11px] sm:text-xs font-bold whitespace-nowrap">
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isFa
                    ? `${formatNum(remainingDays)} روز اعتبار`
                    : `${remainingDays}d Left`}
                </span>
              </span>
            </div>
            {user && (
              <FreeTokenRefillCountdown
                freeTokenRefillAt={user.freeTokenRefillAt}
                isEligible={isFreeRefillEligible}
                tokenBalance={tokenBalance}
                uiLang={uiLang}
                onRefillDue={onFreeRefillDue}
                variant="compact"
              />
            )}
          </div>
        </div>

        <div className="w-full sm:w-auto px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-[11px] sm:text-xs text-[#5F6368] dark:text-gray-300 leading-relaxed">
          {isFa
            ? 'تعرفه: سریع ۱ · تعاملی ۳ · ایجنت ۸ توکن'
            : 'Rates: Fast 1 · Interactive 3 · Agentic 8'}
        </div>
      </div>

      {/* Section Title & Verification Notice */}
      <div className="text-center mb-5 sm:mb-6">
        <h2 className="font-display text-lg sm:text-2xl font-bold text-[#1F1F1F] dark:text-white">
          {isFa ? 'بسته‌های توکن' : 'Token Packages'}
        </h2>
        <p className="text-xs sm:text-sm text-[#5F6368] dark:text-gray-400 mt-1.5">
          {isFa
            ? 'بسته را انتخاب کنید و فیش واریزی را بارگذاری نمایید؛ پس از تایید فعال می‌شود.'
            : 'Choose a plan and upload your receipt. Credits activate upon approval.'}
        </p>
      </div>

      {/* 3 Clean Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 mb-8 sm:mb-10">
        {packages.map((plan) => (
          <div
            key={plan.id}
            className={`bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col justify-between transition-all ${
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
              className={`w-full py-3 rounded-full text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                plan.popular
                  ? 'bg-[#1A73E8] hover:bg-[#1557B0] text-white'
                  : 'bg-[#E8F0FE] dark:bg-blue-950/60 hover:bg-[#D2E3FC] dark:hover:bg-blue-900/60 text-[#1A73E8] dark:text-blue-400'
              }`}
            >
              {isFa ? 'خرید و ثبت فیش' : 'Buy & Upload Receipt'}
            </button>
          </div>
        ))}
      </div>

      {/* User Orders & Uploaded Receipts Status Table */}
      {userOrders.length > 0 && (
        <div className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 sm:p-6 mb-6 sm:mb-8">
          <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white mb-3.5 sm:mb-4">
            {isFa ? 'سفارش‌ها و فیش‌ها' : 'Orders & Receipts'}
          </h3>
          <div className="space-y-2.5 sm:space-y-3">
            {userOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-3.5 sm:p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className="text-xs font-bold text-[#1F1F1F] dark:text-white">
                      {isFa ? ord.packageTitleFa : ord.packageTitleEn}
                    </span>
                    <span className="text-[11px] font-mono text-[#5F6368] dark:text-gray-400">
                      #{ord.id}
                    </span>
                    {ord.status === 'pending' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FEF7E0] dark:bg-amber-950/60 text-[#B06000] dark:text-amber-400 border border-[#FDE293] dark:border-amber-800 text-[11px] font-bold whitespace-nowrap">
                        {isFa ? 'در انتظار تایید' : 'Pending'}
                      </span>
                    )}
                    {ord.status === 'approved' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-400 border border-[#CEEAD6] dark:border-emerald-800 text-[11px] font-bold whitespace-nowrap">
                        {isFa ? 'تایید شده' : 'Approved'}
                      </span>
                    )}
                    {ord.status === 'rejected' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-400 border border-[#FAD2CF] dark:border-red-800 text-[11px] font-bold whitespace-nowrap">
                        {isFa ? 'رد شده' : 'Rejected'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#5F6368] dark:text-gray-400 mt-1 break-words">
                    {isFa
                      ? `کد پیگیری: ${ord.trackingCode} | ${ord.paymentDateTime}`
                      : `Ref: ${ord.trackingCode} | ${ord.paymentDateTime}`}
                  </div>
                  {ord.status === 'rejected' && ord.rejectionReason && (
                    <div className="text-xs text-[#D93025] dark:text-red-400 font-semibold mt-1">
                      {isFa
                        ? `علت: ${ord.rejectionReason}`
                        : `Reason: ${ord.rejectionReason}`}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewOrderImage(ord.receiptImageDataUrl)}
                  className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8] text-xs font-semibold text-[#1A73E8] dark:text-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFa ? 'مشاهده فیش' : 'View Receipt'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Token Usage History */}
      <div
        data-testid="token-history-card"
        className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 sm:p-6"
      >
        <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white mb-3.5 sm:mb-4">
          {isFa ? 'تاریخچه توکن' : 'Token History'}
        </h3>
        <div className="space-y-2.5">
          {history.map((item) => (
            <div
              key={item.id}
              data-testid="token-history-row"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#F1F3F4] dark:border-gray-700"
            >
              {/* Row 1 on mobile: Full transaction description */}
              <span
                dir="auto"
                className="text-xs sm:text-sm font-medium text-[#1F1F1F] dark:text-gray-200 leading-snug break-words min-w-0"
              >
                {isFa ? item.titleFa : item.titleEn}
              </span>

              {/* Row 2 on mobile (inline right-aligned on sm+): Single-line delta badge & balance */}
              <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-3 pt-2 sm:pt-0 border-t border-[#E8EAED]/80 dark:border-gray-700/80 sm:border-t-0 text-xs tabular-nums shrink-0">
                <span
                  data-testid="token-history-delta"
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 ${
                    item.delta >= 0
                      ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-400'
                      : 'bg-[#F1F3F4] dark:bg-gray-700/80 text-[#5F6368] dark:text-gray-300'
                  }`}
                >
                  {item.delta >= 0
                    ? `+${formatNum(item.delta)}`
                    : formatNum(item.delta)}{' '}
                  {isFa ? 'توکن' : 'Tokens'}
                </span>
                <span
                  data-testid="token-history-balance"
                  className="text-[#5F6368] dark:text-gray-400 font-medium whitespace-nowrap shrink-0"
                >
                  {isFa
                    ? `مانده: ${formatNum(item.balanceAfter)}`
                    : `Balance: ${formatNum(item.balanceAfter)}`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CHECKOUT & RECEIPT UPLOAD MODAL */}
      {selectedPkg && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={
            isFa
              ? 'ثبت واریز و بارگذاری فیش پرداخت'
              : 'Payment Receipt Upload Checkout'
          }
        >
          <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-xl w-full p-5 sm:p-7 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto max-h-[90dvh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedPkg(null)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 absolute top-3 end-3 sm:top-4 sm:end-4 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-400 flex items-center justify-center">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                  {isFa ? 'ثبت فیش پرداختی' : 'Upload Payment Receipt'}
                </h3>
                <p className="text-xs text-[#5F6368] dark:text-gray-400">
                  {isFa
                    ? `${selectedPkg.titleFa} · ${formatNum(selectedPkg.tokens)} توکن (${formatNum(selectedPkg.durationDays)} روز)`
                    : `${selectedPkg.titleEn} · ${selectedPkg.tokens} Tokens (${selectedPkg.durationDays}d)`}
                </p>
              </div>
            </div>

            {/* Step A: Saman Bank Destination Card (6219861973074643 / امیرحسین مرادی / بانک سامان — No IBAN) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#1A73E8] to-[#1557B0] text-white mb-5">
              <div className="flex items-center justify-between text-xs opacity-95 mb-2">
                <span className="font-bold">{settings.bankNameFa}</span>
                <span className="font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                  {isFa
                    ? selectedPkg.priceFormattedFa
                    : selectedPkg.priceFormattedEn}
                </span>
              </div>

              <div className="my-3 flex flex-wrap items-center justify-between gap-2 bg-white/15 rounded-xl px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] opacity-85 mb-0.5">
                    {isFa ? 'شماره کارت مقصد' : 'Card Number'}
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
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[#1A73E8] text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                >
                  {copiedCard ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{isFa ? 'کپی شد' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isFa ? 'کپی کارت' : 'Copy Card'}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs opacity-95">
                <span>
                  {isFa ? 'به نام:' : 'Holder:'}{' '}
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
                    {isFa ? 'نام واریزکننده *' : 'Depositor Name *'}
                  </label>
                  <input
                    type="text"
                    value={depositorName}
                    onChange={(e) => setDepositorName(e.target.value)}
                    placeholder={isFa ? 'نام و نام خانوادگی' : 'Full name'}
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa ? '۴ رقم آخر کارت *' : 'Card Last 4 *'}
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
                    {isFa ? 'شماره پیگیری *' : 'Tracking Code *'}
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
                    {isFa ? 'مبلغ (تومان) *' : 'Amount (Toman) *'}
                  </label>
                  <input
                    type="number"
                    min={1000}
                    dir="ltr"
                    value={paidAmountToman}
                    onChange={(e) => setPaidAmountToman(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left font-mono tabular-nums focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              </div>

              {/* Full-Width Real-Time Payment Date & Time Picker */}
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'تاریخ و ساعت واریز *' : 'Payment Date & Time *'}
                </label>
                <JalaliDateTimePicker
                  value={paymentDateTime}
                  valueIso={paymentDateTimeIso}
                  showInlineNowButton
                  testId="receipt-payment-datetime"
                  onChange={(formatted, iso) => {
                    setPaymentDateTime(formatted);
                    if (iso) setPaymentDateTimeIso(iso);
                  }}
                  uiLang={uiLang}
                />
              </div>

              {/* Real Image File Upload for Receipt */}
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
                  {isFa ? 'تصویر فیش واریزی *' : 'Receipt Image *'}
                </label>
                <label className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-[#1A73E8]/40 dark:border-blue-500/40 bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E8F0FE]/40 dark:hover:bg-gray-700 transition-colors cursor-pointer text-center">
                  <Upload className="w-6 h-6 text-[#1A73E8] dark:text-blue-400 mb-1.5" />
                  <span className="text-xs font-bold text-[#1A73E8] dark:text-blue-400">
                    {receiptFileName
                      ? receiptFileName
                      : isFa
                      ? 'انتخاب تصویر فیش (PNG/JPG/WEBP، حداکثر ۴MB)'
                      : 'Upload Receipt (PNG/JPG/WEBP, max 4 MB)'}
                  </span>
                  <span className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-0.5">
                    {isFa
                      ? 'برای بررسی و تایید مدیر ارسال می‌شود'
                      : 'Stored securely for admin approval'}
                  </span>
                  <input
                    type="file"
                    data-testid="receipt-file-input"
                    accept="image/png,image/jpeg,image/webp"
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
                        {isFa ? 'تصویر پیوست شد' : 'Receipt attached'}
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
                      {isFa ? 'حذف' : 'Remove'}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'توضیحات (اختیاری)' : 'Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isFa ? 'یادداشت برای مدیر...' : 'Optional note...'}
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
                    ? `سفارش پس از بررسی و تایید مدیریت (${settings.adminNotificationEmail}) فعال می‌شود.`
                    : `Order activates once approved by Admin (${settings.adminNotificationEmail}).`}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setSelectedPkg(null)}
                  className="px-4 py-2.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="submit-receipt-btn"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {submitting
                      ? isFa
                        ? 'در حال ثبت...'
                        : 'Submitting...'
                      : isFa
                      ? 'ثبت فیش پرداختی'
                      : 'Submit Receipt'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Image Lightbox Modal */}
      {previewOrderImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto"
          onClick={() => setPreviewOrderImage(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 relative my-auto border border-[#E2E8F0] dark:border-gray-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-[#1F1F1F] dark:text-white">
                {isFa ? 'تصویر فیش' : 'Payment Receipt'}
              </span>
              <button
                type="button"
                onClick={() => setPreviewOrderImage(null)}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 inline-flex items-center justify-center cursor-pointer"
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
