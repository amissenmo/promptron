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
 * Localized Registration Form Schema Factory (Zod)
 * - fullName: Required, min 3 chars
 * - username: Required, alphanumeric, 3-28 chars
 * - email: Required, valid email format
 * - mobile: Required, 11 digits, numeric only (^09\d{9}$)
 * - nationalId: Required, 10 digits, numeric only (^\d{10}$)
 * - password: Required, minimum length of 8 characters
 * - confirmPassword: Required, must match password
 */
export function getRegistrationSchema(lang: 'fa' | 'en' = 'fa') {
  const isFa = lang === 'fa';
  return z
    .object({
      fullName: z
        .string()
        .trim()
        .min(
          3,
          isFa
            ? 'نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.'
            : 'Full name must be at least 3 characters.'
        ),
      username: z
        .string()
        .trim()
        .regex(
          /^[a-zA-Z0-9_.-]{3,28}$/,
          isFa
            ? 'نام کاربری باید حداقل ۳ کاراکتر انگلیسی یا عدد باشد.'
            : 'Username must be 3–28 alphanumeric characters (letters, numbers, _, ., -).'
        ),
      email: z
        .string()
        .trim()
        .email(
          isFa
            ? 'لطفاً یک آدرس ایمیل معتبر وارد کنید.'
            : 'Please enter a valid email address.'
        )
        .regex(
          STRICT_EMAIL_REGEX,
          isFa
            ? 'لطفاً یک آدرس ایمیل معتبر وارد کنید.'
            : 'Please enter a valid email address.'
        ),
      mobile: z
        .string()
        .transform(normalizeDigitsToAscii)
        .refine((val) => PHONE_REGEX.test(val), {
          message: isFa
            ? 'شماره موبایل الزامی است و باید ۱۱ رقم عددی با پیش‌شماره 09 باشد.'
            : 'Mobile number is required and must be 11 digits starting with 09.',
        }),
      nationalId: z
        .string()
        .transform(normalizeDigitsToAscii)
        .refine((val) => NATIONAL_ID_REGEX.test(val), {
          message: isFa
            ? 'کد ملی الزامی است و باید دقیقاً ۱۰ رقم عددی باشد.'
            : 'National ID is required and must be exactly 10 digits.',
        }),
      password: z
        .string()
        .min(
          8,
          isFa
            ? 'رمز عبور الزامی است و باید حداقل ۸ کاراکتر باشد.'
            : 'Password is required and must be at least 8 characters.'
        ),
      confirmPassword: z
        .string()
        .min(
          8,
          isFa
            ? 'تکرار رمز عبور الزامی است و باید حداقل ۸ کاراکتر باشد.'
            : 'Confirm password is required and must be at least 8 characters.'
        ),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: isFa
        ? 'رمز عبور و تکرار آن با یکدیگر مطابقت ندارند.'
        : 'Password and confirmation password do not match.',
      path: ['confirmPassword'],
    });
}

export const registrationSchema = getRegistrationSchema('fa');

export type RegistrationFormValues = z.infer<typeof registrationSchema>;

/**
 * Localized Support Ticket Form Schema Factory (Zod)
 * - title: Required, min 3 chars
 * - department: billing | technical | prompt_consulting | management
 * - priority: normal | important | urgent
 * - mobile: Required, 11 digits, numeric only (^09\d{9}$)
 * - nationalId: Required, 10 digits, numeric only (^\d{10}$)
 * - email: Required, valid email format
 * - messageText: Required, min 5 chars
 */
export function getSupportTicketSchema(lang: 'fa' | 'en' = 'fa') {
  const isFa = lang === 'fa';
  return z.object({
    title: z
      .string()
      .trim()
      .min(
        3,
        isFa
          ? 'عنوان تیکت الزامی است و باید حداقل ۳ کاراکتر باشد.'
          : 'Ticket subject is required and must be at least 3 characters.'
      ),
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
        message: isFa
          ? 'شماره موبایل الزامی است و باید ۱۱ رقم عددی با پیش‌شماره 09 باشد.'
          : 'Mobile number is required and must be 11 digits starting with 09.',
      }),
    nationalId: z
      .string()
      .transform(normalizeDigitsToAscii)
      .refine((val) => NATIONAL_ID_REGEX.test(val), {
        message: isFa
          ? 'کد ملی الزامی است و باید دقیقاً ۱۰ رقم عددی باشد.'
          : 'National ID is required and must be exactly 10 digits.',
      }),
    email: z
      .string()
      .trim()
      .email(
        isFa
          ? 'لطفاً یک آدرس ایمیل معتبر وارد کنید.'
          : 'Please enter a valid email address.'
      )
      .regex(
        STRICT_EMAIL_REGEX,
        isFa
          ? 'لطفاً یک آدرس ایمیل معتبر وارد کنید.'
          : 'Please enter a valid email address.'
      ),
    messageText: z
      .string()
      .trim()
      .min(
        5,
        isFa
          ? 'متن کامل پیام تیکت الزامی است و باید حداقل ۵ کاراکتر باشد.'
          : 'Ticket message is required and must be at least 5 characters.'
      ),
  });
}

export const supportTicketSchema = getSupportTicketSchema('fa');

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

  const parsedEn = getRegistrationSchema('en').safeParse(input);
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
  const firstMsgEn =
    (!parsedEn.success ? parsedEn.error.issues[0]?.message : undefined) ||
    'Validation failed: Phone must be 11 digits (^09\\d{9}$), National ID 10 digits, valid email, and password min 8 characters.';

  return {
    success: false,
    errorFa: firstMsg,
    errorEn: firstMsgEn,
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

  const parsedEn = getSupportTicketSchema('en').safeParse(input);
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
  const firstMsgEn =
    (!parsedEn.success ? parsedEn.error.issues[0]?.message : undefined) ||
    'Validation failed: Phone must be 11 digits (^09\\d{9}$), National ID 10 digits, valid email, and ticket details required.';

  return {
    success: false,
    errorFa: firstMsg,
    errorEn: firstMsgEn,
    fieldErrors,
  };
}
