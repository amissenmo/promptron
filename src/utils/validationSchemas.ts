import { z } from 'zod';

/**
 * Strict Iranian Mobile Number: 11 digits, numeric only, starting with 09
 */
export const PHONE_REGEX = /^09\d{9}$/;

/**
 * Strict National ID (کد ملی): 10 digits, numeric only
 */
export const NATIONAL_ID_REGEX = /^\d{10}$/;

/**
 * Strict Valid Email Format
 */
export const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/**
 * Normalize Persian/Arabic digits to standard ASCII digits (0-9) so users typing
 * Persian numerals (۰۹۱۲...) are seamlessly validated against numeric regexes.
 */
export function normalizeDigitsToAscii(raw: string): string {
  if (!raw) return '';
  const digitMap: Record<string, string> = {
    '۰': '0',
    '۱': '1',
    '۲': '2',
    '۳': '3',
    '۴': '4',
    '۵': '5',
    '۶': '6',
    '۷': '7',
    '۸': '8',
    '۹': '9',
    '٠': '0',
    '١': '1',
    '٢': '2',
    '٣': '3',
    '٤': '4',
    '٥': '5',
    '٦': '6',
    '٧': '7',
    '٨': '8',
    '٩': '9',
  };
  return String(raw)
    .trim()
    .replace(/[۰-۹٠-٩]/g, (ch) => digitMap[ch] ?? ch);
}

/**
 * Registration Form Schema (Zod)
 * - fullName: Required, min 3 chars
 * - username: Required, alphanumeric, 3-28 chars
 * - email: Required, valid email format
 * - mobile: Required, 11 digits, numeric only (^09\d{9}$)
 * - nationalId: Required, 10 digits, numeric only (^\d{10}$)
 * - password: Required, minimum length of 8 characters
 * - confirmPassword: Required, must match password
 */
export const registrationSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(3, 'نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.'),
    username: z
      .string()
      .trim()
      .regex(
        /^[a-zA-Z0-9_.-]{3,28}$/,
        'نام کاربری باید حداقل ۳ کاراکتر انگلیسی یا عدد باشد.'
      ),
    email: z
      .string()
      .trim()
      .email('لطفاً یک آدرس ایمیل معتبر وارد کنید.')
      .regex(STRICT_EMAIL_REGEX, 'لطفاً یک آدرس ایمیل معتبر وارد کنید.'),
    mobile: z
      .string()
      .transform(normalizeDigitsToAscii)
      .refine((val) => PHONE_REGEX.test(val), {
        message: 'شماره موبایل الزامی است و باید ۱۱ رقم عددی با پیش‌شماره 09 باشد.',
      }),
    nationalId: z
      .string()
      .transform(normalizeDigitsToAscii)
      .refine((val) => NATIONAL_ID_REGEX.test(val), {
        message: 'کد ملی الزامی است و باید دقیقاً ۱۰ رقم عددی باشد.',
      }),
    password: z
      .string()
      .min(8, 'رمز عبور الزامی است و باید حداقل ۸ کاراکتر باشد.'),
    confirmPassword: z
      .string()
      .min(8, 'تکرار رمز عبور الزامی است و باید حداقل ۸ کاراکتر باشد.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'رمز عبور و تکرار آن با یکدیگر مطابقت ندارند.',
    path: ['confirmPassword'],
  });

export type RegistrationFormValues = z.infer<typeof registrationSchema>;

/**
 * Support Ticket Form Schema (Zod)
 * - title: Required, min 3 chars
 * - department: billing | technical | prompt_consulting | management
 * - priority: normal | important | urgent
 * - mobile: Required, 11 digits, numeric only (^09\d{9}$)
 * - nationalId: Required, 10 digits, numeric only (^\d{10}$)
 * - email: Required, valid email format
 * - messageText: Required, min 5 chars
 */
export const supportTicketSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'عنوان تیکت الزامی است و باید حداقل ۳ کاراکتر باشد.'),
  department: z.enum([
    'billing',
    'technical',
    'prompt_consulting',
    'management',
  ]),
  priority: z.enum(['normal', 'important', 'urgent']),
  mobile: z
    .string()
    .transform(normalizeDigitsToAscii)
    .refine((val) => PHONE_REGEX.test(val), {
      message: 'شماره موبایل الزامی است و باید ۱۱ رقم عددی با پیش‌شماره 09 باشد.',
    }),
  nationalId: z
    .string()
    .transform(normalizeDigitsToAscii)
    .refine((val) => NATIONAL_ID_REGEX.test(val), {
      message: 'کد ملی الزامی است و باید دقیقاً ۱۰ رقم عددی باشد.',
    }),
  email: z
    .string()
    .trim()
    .email('لطفاً یک آدرس ایمیل معتبر وارد کنید.')
    .regex(STRICT_EMAIL_REGEX, 'لطفاً یک آدرس ایمیل معتبر وارد کنید.'),
  messageText: z
    .string()
    .trim()
    .min(5, 'متن کامل پیام تیکت الزامی است و باید حداقل ۵ کاراکتر باشد.'),
});

export type SupportTicketFormValues = z.infer<typeof supportTicketSchema>;

export function validateRegistrationPayload(input: unknown): {
  success: boolean;
  data?: RegistrationFormValues;
  errorFa?: string;
  errorEn?: string;
  fieldErrors?: Record<string, string>;
} {
  const parsed = registrationSchema.safeParse(input);
  if (parsed.success) {
    return {
      success: true,
      data: parsed.data,
    };
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] || 'form');
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  const firstMsg =
    parsed.error.issues[0]?.message ||
    'اطلاعات واردشده در فرم ثبت‌نام معتبر نیست.';

  return {
    success: false,
    errorFa: firstMsg,
    errorEn:
      'Validation failed: Phone must be 11 digits (^09\\d{9}$), National ID 10 digits, valid email, and password min 8 characters.',
    fieldErrors,
  };
}

export function validateSupportTicketPayload(input: unknown): {
  success: boolean;
  data?: SupportTicketFormValues;
  errorFa?: string;
  errorEn?: string;
  fieldErrors?: Record<string, string>;
} {
  const parsed = supportTicketSchema.safeParse(input);
  if (parsed.success) {
    return {
      success: true,
      data: parsed.data,
    };
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] || 'form');
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  const firstMsg =
    parsed.error.issues[0]?.message ||
    'اطلاعات واردشده در فرم تیکت پشتیبانی معتبر نیست.';

  return {
    success: false,
    errorFa: firstMsg,
    errorEn:
      'Validation failed: Phone must be 11 digits (^09\\d{9}$), National ID 10 digits, valid email, and ticket details required.',
    fieldErrors,
  };
}
