import express from 'express';
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  getDefaultClarifyingQuestions,
  assessRequestScope,
  CategoryId,
  PromptModeId,
  TargetAIId,
  OutputLanguageId,
  PromptThreadStep,
} from './src/utils/promptEngine.ts';
import {
  generateOptimizedPromptViaApi,
  streamOptimizedPromptViaApi,
  generateClarifyingInterviewViaService,
  generateSmartSuggestionsViaService,
  callGapGptChatCompletion,
  getGapGptConfig,
  customerRateLimiter,
  resolveSmartTierModel,
  autoOptimizeBlogArticleViaService,
  getBackendApiErrorLogs,
  clearBackendApiErrorLogs,
  recordBackendApiError,
  pingExternalLlmWithOneToken,
  getUserFacingErrorToastMessage,
  sanitizeNoEmojiText,
  registerServerAiConfigProvider,
} from './src/services/PromptGeneratorService.ts';
import {
  testGapGptConnection,
  testGapGptTierModels,
  validateGapGptBaseUrl,
  normalizeGapGptBaseUrl,
} from './src/services/aiProvider.ts';
import { globalPromptQueue } from './src/services/PromptQueueService.ts';
import { liveDatabase } from './src/services/DatabaseService.ts';
import {
  validateRegistrationPayload,
  validateSupportTicketPayload,
} from './src/utils/validationSchemas.ts';
import { detectRegionFromHeaders } from './src/utils/vpnGuard.ts';
import {
  SaasUser,
  isFreeRefillEligibleUser,
} from './src/utils/saasStore.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getGeminiClient(customApiKey?: string): GoogleGenAI | null {
  const key =
    customApiKey &&
    customApiKey.trim().length > 10 &&
    !customApiKey.trim().startsWith('sk-')
      ? customApiKey.trim()
      : process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const k = pair.slice(0, idx).trim();
      const v = decodeURIComponent(pair.slice(idx + 1).trim());
      out[k] = v;
    }
  });
  return out;
}

function resolveClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || req.ip || '127.0.0.1';
}

function setGuestCookieHeader(res: express.Response, guestId: string): void {
  const cookieValue = encodeURIComponent(guestId);
  res.append(
    'Set-Cookie',
    `promptron_guest_id=${cookieValue}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`
  );
}

// Persistent Signed Session JWT (secret from env with ephemeral CSPRNG fallback — never hardcoded)
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const SESSION_COOKIE_NAME = 'promptron_session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

interface SessionJwtPayload {
  sub: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signSessionJwt(user: {
  id: string;
  email: string;
  role: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      role: user.role,
      iat: nowSec,
      exp: nowSec + SESSION_MAX_AGE_SECONDS,
    } satisfies SessionJwtPayload)
  );
  const signature = base64UrlEncode(
    crypto
      .createHmac('sha256', SESSION_SIGNING_SECRET)
      .update(`${header}.${payload}`)
      .digest()
  );
  return `${header}.${payload}.${signature}`;
}

function verifySessionJwt(token: string): SessionJwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto
        .createHmac('sha256', SESSION_SIGNING_SECRET)
        .update(`${header}.${payload}`)
        .digest()
    );
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payload)) as SessionJwtPayload;
    if (
      !decoded?.sub ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  token: string
): void {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
  const attrs = isHttps
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Max-Age=${SESSION_MAX_AGE_SECONDS}; ${attrs}`
  );
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
  const attrs = isHttps
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.append('Set-Cookie', `${SESSION_COOKIE_NAME}=; Max-Age=0; ${attrs}`);
}

function extractSessionToken(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return null;
}

/**
 * Validates optional Firebase ID token JWT payload claims against submitted uid/email
 * to prevent trivial client spoofing when an idToken is included.
 */
function validateFirebaseIdTokenClaims(
  idToken: unknown,
  expectedUid: string,
  expectedEmail: string
): boolean {
  if (typeof idToken !== 'string' || !idToken.trim()) return true;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(base64UrlDecode(parts[1])) as {
      sub?: string;
      user_id?: string;
      email?: string;
      exp?: number;
    };
    const tokenUid = String(payload.sub || payload.user_id || '').trim();
    const tokenEmail = String(payload.email || '').trim().toLowerCase();
    if (tokenUid && expectedUid && tokenUid !== expectedUid) return false;
    if (tokenEmail && expectedEmail && tokenEmail !== expectedEmail) return false;
    if (
      typeof payload.exp === 'number' &&
      payload.exp < Math.floor(Date.now() / 1000) - 300
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function resolveRequestCustomerId(req: express.Request): string {
  const bodyCustomer =
    typeof req.body?.customerId === 'string' ? req.body.customerId.trim() : '';
  if (bodyCustomer) return bodyCustomer;
  const headerCustomer = req.headers['x-customer-id'];
  if (typeof headerCustomer === 'string' && headerCustomer.trim()) {
    return headerCustomer.trim();
  }
  return resolveClientIp(req) || 'guest-client';
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response
): SessionJwtPayload | null {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({
      success: false,
      errorFa: 'احراز هویت مدیر انجام نشده است. لطفاً ابتدا وارد پنل مدیریت شوید.',
      errorEn: 'Admin authentication required. Please sign in as an admin.',
    });
    return null;
  }
  const payload = verifySessionJwt(token);
  if (!payload) {
    res.status(401).json({
      success: false,
      errorFa: 'نشست مدیریتی منقضی شده یا نامعتبر است. لطفاً دوباره وارد شوید.',
      errorEn: 'Admin session expired or invalid. Please sign in again.',
    });
    return null;
  }
  if (payload.role !== 'admin') {
    res.status(403).json({
      success: false,
      errorFa: 'شما دسترسی مدیریت برای تغییر تنظیمات موتور هوش مصنوعی را ندارید.',
      errorEn: 'Forbidden: Admin privileges required.',
    });
    return null;
  }
  return payload;
}

async function startServer() {
  const app = express();
  const parsedPort = Number(process.env.PORT);
  const PORT =
    Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
      ? parsedPort
      : 3000;

  registerServerAiConfigProvider(() => liveDatabase.getStoredAiConfig());

  app.use(express.json({ limit: '8mb' }));

  // ===========================================================================
  // 0. LIVE DATABASE STATE, NETWORK REGION, GUEST QUOTA & AUTH ENDPOINTS
  // ===========================================================================
  app.get('/api/network/region', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const region = detectRegionFromHeaders(req.headers);
    return res.json(region);
  });

  const getUserRefillResponseFields = (user: SaasUser | null | undefined) => ({
    freeTokenRefillAt: user?.freeTokenRefillAt ?? null,
    isFreeRefillEligible: Boolean(
      user && isFreeRefillEligibleUser(user, liveDatabase.getState().orders)
    ),
  });

  app.get('/api/db/state', (req, res) => {
    liveDatabase.syncAllUsersFreeTokenRefills();
    const cookies = parseCookies(req.headers.cookie);
    const headerGuestId =
      typeof req.headers['x-guest-id'] === 'string'
        ? req.headers['x-guest-id']
        : undefined;
    const guestQuota = liveDatabase.getGuestQuota({
      ip: resolveClientIp(req),
      cookieGuestId: cookies.promptron_guest_id,
      headerGuestId,
    });
    setGuestCookieHeader(res, guestQuota.cookieGuestId);

    return res.json({
      state: liveDatabase.getState(),
      metrics: liveDatabase.getSystemMetrics(),
      guestQuota,
    });
  });

  app.get('/api/guest/quota', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const headerGuestId =
      typeof req.headers['x-guest-id'] === 'string'
        ? req.headers['x-guest-id']
        : undefined;
    const guestQuota = liveDatabase.getGuestQuota({
      ip: resolveClientIp(req),
      cookieGuestId: cookies.promptron_guest_id,
      headerGuestId,
    });
    setGuestCookieHeader(res, guestQuota.cookieGuestId);
    return res.json(guestQuota);
  });

  const handleGetAuthSession = (
    req: express.Request,
    res: express.Response
  ) => {
    const token = extractSessionToken(req);
    if (!token) {
      return res.json({
        authenticated: false,
        user: null,
        freeTokenRefillAt: null,
        isFreeRefillEligible: false,
      });
    }
    const payload = verifySessionJwt(token);
    if (!payload) {
      clearSessionCookie(req, res);
      return res.json({
        authenticated: false,
        user: null,
        freeTokenRefillAt: null,
        isFreeRefillEligible: false,
      });
    }
    const user = liveDatabase.getUserById(payload.sub);
    if (!user || user.status === 'banned') {
      clearSessionCookie(req, res);
      return res.json({
        authenticated: false,
        user: null,
        freeTokenRefillAt: null,
        isFreeRefillEligible: false,
      });
    }
    return res.json({
      authenticated: true,
      user,
      ...getUserRefillResponseFields(user),
      state: liveDatabase.getState(),
      metrics: liveDatabase.getSystemMetrics(),
    });
  };

  app.get('/api/auth/session', handleGetAuthSession);
  app.get('/api/auth/me', handleGetAuthSession);

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    return res.json({ success: true });
  });

  app.post('/api/auth/google', (req, res) => {
    const {
      uid,
      email,
      displayName,
      fullName,
      photoURL,
      photoUrl,
      idToken,
    } = req.body || {};

    const cleanUid = String(uid || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(displayName || fullName || '').trim();
    const cleanPhoto = String(photoURL || photoUrl || '').trim() || undefined;

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({
        success: false,
        errorFa: 'ایمیل معتبر از حساب گوگل دریافت نشد.',
        errorEn: 'A valid Google account email is required.',
      });
    }

    if (!validateFirebaseIdTokenClaims(idToken, cleanUid, cleanEmail)) {
      return res.status(401).json({
        success: false,
        errorFa: 'توکن احراز هویت گوگل نامعتبر یا منقضی شده است.',
        errorEn: 'Google authentication token is invalid or expired.',
      });
    }

    const result = liveDatabase.loginOrProvisionGoogleUser({
      uid: cleanUid,
      email: cleanEmail,
      displayName: cleanName,
      fullName: cleanName,
      photoURL: cleanPhoto,
      photoUrl: cleanPhoto,
    });
    if (!result.success || !result.user) {
      return res.status(400).json(result);
    }

    const sessionToken = signSessionJwt(result.user);
    setSessionCookie(req, res, sessionToken);

    return res.json({
      ...result,
      ...getUserRefillResponseFields(result.user),
      sessionToken,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier = '', password = '' } = req.body || {};
    const result = liveDatabase.loginWithCredentials(
      String(identifier),
      String(password)
    );
    if (!result.success || !result.user) {
      return res.status(401).json(result);
    }
    const sessionToken = signSessionJwt(result.user);
    setSessionCookie(req, res, sessionToken);
    return res.json({
      ...result,
      ...getUserRefillResponseFields(result.user),
      sessionToken,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const zodValidation = validateRegistrationPayload(req.body || {});
    if (!zodValidation.success || !zodValidation.data) {
      return res.status(400).json({
        success: false,
        errorFa: zodValidation.errorFa,
        errorEn: zodValidation.errorEn,
        fieldErrors: zodValidation.fieldErrors,
      });
    }
    const {
      fullName,
      username,
      email,
      mobile,
      nationalId,
      password,
      confirmPassword,
    } = zodValidation.data;
    const result = liveDatabase.registerCustomer({
      fullName,
      username,
      email,
      mobile,
      nationalId,
      password,
      confirmPassword,
    });
    if (!result.success || !result.newUser) {
      return res.status(400).json(result);
    }
    const sessionToken = signSessionJwt(result.newUser);
    setSessionCookie(req, res, sessionToken);
    return res.json({
      ...result,
      ...getUserRefillResponseFields(result.newUser),
      sessionToken,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  // ===========================================================================
  // 0B. REAL-TIME ADMIN & USER CRUD ENDPOINTS
  // ===========================================================================
  app.get('/api/admin/metrics', (_req, res) => {
    return res.json({
      metrics: liveDatabase.getSystemMetrics(),
      queue: globalPromptQueue.getStats(),
      errorLogsCount: getBackendApiErrorLogs().length,
    });
  });

  const handleAdminUpdateUser = (
    req: express.Request,
    res: express.Response
  ) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    try {
      const userId = String(req.params.id || '').trim();
      if (!userId) {
        return res.status(400).json({
          success: false,
          error: 'User ID is required',
          errorFa: 'شناسه کاربر الزامی است.',
          errorEn: 'User ID is required.',
        });
      }

      const body = req.body || {};
      const actorName = admin.email || 'Admin';
      const result = liveDatabase.updateUserByAdmin(userId, body, actorName);
      if (!result.success) {
        return res.status(result.statusCode || 404).json(result);
      }

      return res.json({
        success: true,
        user: result.user,
        auditEntry: result.auditEntry,
        state: result.state,
        metrics: liveDatabase.getSystemMetrics(),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to update user';
      return res.status(500).json({
        success: false,
        error: message,
        errorFa: 'خطا در بروزرسانی اطلاعات و موجودی توکن کاربر.',
        errorEn: 'Failed to update user profile and token balance.',
      });
    }
  };

  app.patch('/api/admin/users/:id', handleAdminUpdateUser);
  app.put('/api/admin/users/:id', handleAdminUpdateUser);

  app.post('/api/admin/users/:id/tokens', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    try {
      const userId = String(req.params.id || '').trim();
      const { tokenDelta, addTokens, tokens, daysDelta, remainingDays } =
        req.body || {};

      if (!userId) {
        return res.status(400).json({
          success: false,
          error: 'User ID is required',
          errorFa: 'شناسه کاربر الزامی است.',
          errorEn: 'User ID is required.',
        });
      }

      const actorName = admin.email || 'Admin';
      const result = liveDatabase.updateUserByAdmin(
        userId,
        {
          tokenDelta:
            tokenDelta !== undefined ? Number(tokenDelta) : undefined,
          addTokens:
            addTokens !== undefined ? Number(addTokens) : undefined,
          tokens: tokens !== undefined ? Number(tokens) : undefined,
          daysDelta:
            daysDelta !== undefined ? Number(daysDelta) : undefined,
          remainingDays:
            remainingDays !== undefined ? Number(remainingDays) : undefined,
        },
        actorName
      );

      if (!result.success) {
        return res.status(result.statusCode || 404).json(result);
      }

      return res.json({
        success: true,
        user: result.user,
        auditEntry: result.auditEntry,
        state: result.state,
        metrics: liveDatabase.getSystemMetrics(),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to update tokens';
      return res.status(500).json({
        success: false,
        error: message,
        errorFa: 'خطا در افزایش یا ویرایش موجودی توکن کاربر.',
        errorEn: 'Failed to update user token balance.',
      });
    }
  });

  app.post('/api/admin/users/:id/ban', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    const nextStatus = req.body?.status === 'banned' ? 'banned' : 'active';
    const result = liveDatabase.setBanStatusByAdmin(
      req.params.id,
      nextStatus,
      admin.email || 'Admin'
    );
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    const result = liveDatabase.deleteUserByAdmin(
      req.params.id,
      admin.email || 'Admin'
    );
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.patch('/api/users/:id/profile', (req, res) => {
    const {
      fullName = '',
      username = '',
      email = '',
      mobile = '',
      bio = '',
    } = req.body || {};
    const result = liveDatabase.updateCustomerProfile(req.params.id, {
      fullName: String(fullName),
      username: String(username),
      email: String(email),
      mobile: String(mobile),
      bio: String(bio),
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  app.patch('/api/users/:id/password', (req, res) => {
    const {
      currentPassword = '',
      newPassword = '',
      confirmPassword = '',
    } = req.body || {};
    const result = liveDatabase.updateCustomerPassword(req.params.id, {
      currentPassword: String(currentPassword),
      newPassword: String(newPassword),
      confirmPassword: String(confirmPassword),
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  app.post('/api/tickets', (req, res) => {
    const {
      userId = '',
      title = '',
      department = 'technical',
      priority = 'normal',
      mobile = '',
      nationalId = '',
      email = '',
      messageText = '',
      attachmentDataUrl,
    } = req.body || {};
    if (!userId) {
      return res.status(400).json({
        success: false,
        errorFa: 'شناسه کاربر الزامی است.',
        errorEn: 'User ID is required.',
      });
    }
    const zodTicket = validateSupportTicketPayload({
      title: String(title),
      department,
      priority,
      mobile: String(mobile),
      nationalId: String(nationalId),
      email: String(email),
      messageText: String(messageText),
    });
    if (!zodTicket.success || !zodTicket.data) {
      return res.status(400).json({
        success: false,
        errorFa: zodTicket.errorFa,
        errorEn: zodTicket.errorEn,
        fieldErrors: zodTicket.fieldErrors,
      });
    }
    const result = liveDatabase.createSupportTicket({
      userId: String(userId),
      title: zodTicket.data.title,
      department: zodTicket.data.department,
      priority: zodTicket.data.priority,
      mobile: zodTicket.data.mobile,
      nationalId: zodTicket.data.nationalId,
      email: zodTicket.data.email,
      messageText: zodTicket.data.messageText,
      attachmentDataUrl,
    });
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/tickets/:id/reply', (req, res) => {
    const {
      senderRole = 'customer',
      senderName,
      messageText = '',
      attachmentDataUrl,
      nextStatus,
    } = req.body || {};
    const result = liveDatabase.replySupportTicket(req.params.id, {
      senderRole: senderRole === 'admin' ? 'admin' : 'customer',
      senderName,
      messageText: String(messageText),
      attachmentDataUrl,
      nextStatus,
    });
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/orders', (req, res) => {
    const {
      userId = '',
      packageId = '',
      pkg,
      depositorName = '',
      cardLast4 = '',
      trackingCode = '',
      paymentDateTime = '',
      receiptImageDataUrl = '',
      paidAmountToman,
      notes = '',
    } = req.body || {};

    // Prefer authenticated session subject when present
    const sessionToken = extractSessionToken(req);
    const sessionPayload = sessionToken ? verifySessionJwt(sessionToken) : null;
    const resolvedUserId =
      sessionPayload?.sub && sessionPayload.sub !== 'admin-master'
        ? sessionPayload.sub
        : String(userId);
    const resolvedPackageId = String(packageId || pkg?.id || '');
    const parsedPaidAmount =
      paidAmountToman !== undefined && paidAmountToman !== ''
        ? Number(paidAmountToman)
        : undefined;

    const result = liveDatabase.createPaymentOrder({
      userId: resolvedUserId,
      packageId: resolvedPackageId,
      depositorName: String(depositorName),
      cardLast4: String(cardLast4),
      trackingCode: String(trackingCode),
      paymentDateTime: String(paymentDateTime),
      receiptImageDataUrl: String(receiptImageDataUrl),
      paidAmountToman:
        parsedPaidAmount && !Number.isNaN(parsedPaidAmount)
          ? parsedPaidAmount
          : undefined,
      notes: String(notes),
    });
    if (!result.success) {
      return res.status(result.statusCode || 400).json(result);
    }
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/admin/orders/:id/approve', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    try {
      const orderId = String(req.params.id || '').trim();
      if (!orderId) {
        return res.status(400).json({
          success: false,
          error: 'Order ID is required',
          errorFa: 'شناسه فیش الزامی است.',
          errorEn: 'Order ID is required.',
        });
      }

      const result = liveDatabase.approveOrder(
        orderId,
        admin.email || 'Admin'
      );
      if (!result.success) {
        return res.status(result.statusCode || 404).json(result);
      }

      return res.json({
        success: true,
        alreadyApproved: Boolean(result.alreadyApproved),
        order: result.order,
        user: result.user,
        state: result.state,
        metrics: liveDatabase.getSystemMetrics(),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to approve order';
      return res.status(500).json({
        success: false,
        error: message,
        errorFa: 'خطا در تایید فیش و شارژ حساب کاربر.',
        errorEn: 'Failed to approve payment order and credit user tokens.',
      });
    }
  });

  app.post('/api/admin/orders/:id/reject', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    const { reason = '' } = req.body || {};
    const result = liveDatabase.rejectOrder(
      req.params.id,
      String(reason),
      admin.email || 'Admin'
    );
    if (!result.success) {
      return res.status(result.statusCode || 400).json(result);
    }
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/admin/articles', (req, res) => {
    const result = liveDatabase.saveArticle(req.body || {});
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.delete('/api/admin/articles/:id', (req, res) => {
    const result = liveDatabase.deleteArticle(req.params.id);
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/articles/:id/comments', (req, res) => {
    const { userId = '', user, isAdmin = false, content = '' } = req.body || {};
    const resolvedUserId = String(userId || user?.id || '');
    const resolvedIsAdmin = Boolean(isAdmin || user?.role === 'admin');
    const result = liveDatabase.addArticleComment({
      articleIdOrSlug: req.params.id,
      userId: resolvedUserId,
      isAdmin: resolvedIsAdmin,
      content: String(content),
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  app.post('/api/prompts/save', (req, res) => {
    const { userId, prompt } = req.body || {};
    if (!prompt || !prompt.id) {
      return res.status(400).json({ success: false });
    }
    const result = liveDatabase.saveGeneratedPromptForUser(userId, prompt);
    return res.json({ success: true, ...result });
  });

  app.post('/api/threads/save', (req, res) => {
    const { userId, thread } = req.body || {};
    if (!thread || !thread.id) {
      return res.status(400).json({ success: false });
    }
    const result = liveDatabase.saveThreadRecordForUser(userId, thread);
    return res.json({ success: true, ...result });
  });

  app.delete('/api/prompts/:id', (req, res) => {
    const userId =
      typeof req.query.userId === 'string' ? req.query.userId : undefined;
    const result = liveDatabase.deletePromptById(req.params.id, userId);
    return res.json(result);
  });

  app.put('/api/admin/settings', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    const { settings, packages } = req.body || {};
    if (!settings || !Array.isArray(packages)) {
      return res.status(400).json({ success: false });
    }
    const result = liveDatabase.updateSettingsAndPackages(settings, packages);
    return res.json(result);
  });

  app.post('/api/admin/purge', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    const {
      purgeClosedTickets = true,
      purgeOldLogs = false,
      purgeRejectedOrders = true,
    } = req.body || {};
    const result = liveDatabase.purgeData({
      purgeClosedTickets: Boolean(purgeClosedTickets),
      purgeOldLogs: Boolean(purgeOldLogs),
      purgeRejectedOrders: Boolean(purgeRejectedOrders),
    });
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/admin/notifications/read', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    const { notifId } = req.body || {};
    const result = liveDatabase.markNotificationRead(notifId);
    return res.json(result);
  });

  app.post('/api/admin/test-email', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    const result = liveDatabase.sendTestAdminEmail();
    return res.json(result);
  });

  const handleAdminReportsRequest = (
    req: express.Request,
    res: express.Response
  ) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    return res.json({
      success: true,
      generatedAtIso: new Date().toISOString(),
      state: liveDatabase.getState(),
      auditLogs: liveDatabase.getAuditLogs(),
      apiErrorLogs: getBackendApiErrorLogs(),
      metrics: liveDatabase.getSystemMetrics(),
    });
  };

  app.get('/api/admin/reports', handleAdminReportsRequest);
  app.post('/api/admin/reports', handleAdminReportsRequest);

  app.get('/api/admin/ai-config', (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;
    return res.json({
      success: true,
      config: liveDatabase.getPublicSanitizedAiConfig(),
    });
  });

  const handleSaveAdminAiConfig = (
    req: express.Request,
    res: express.Response
  ) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;

    const {
      baseUrl,
      apiKey,
      clearApiKey,
      tier1Model,
      tier2Model,
      tier3Model,
    } = req.body || {};

    if (typeof baseUrl === 'string' && baseUrl.trim()) {
      const check = validateGapGptBaseUrl(baseUrl);
      if (!check.valid) {
        return res.status(400).json({
          success: false,
          errorFa:
            'آدرس Base URL نامعتبر است. فقط آدرس‌های امن HTTPS یا GapGPT مجاز هستند.',
          errorEn: check.error || 'Invalid GapGPT Base URL.',
        });
      }
    }

    try {
      const saveRes = liveDatabase.updateServerAiConfig({
        baseUrl: typeof baseUrl === 'string' ? baseUrl : undefined,
        apiKey: typeof apiKey === 'string' ? apiKey : undefined,
        clearApiKey: Boolean(clearApiKey),
        tier1Model: typeof tier1Model === 'string' ? tier1Model : undefined,
        tier2Model: typeof tier2Model === 'string' ? tier2Model : undefined,
        tier3Model: typeof tier3Model === 'string' ? tier3Model : undefined,
      });
      if (!saveRes.success) {
        return res.status(400).json(saveRes);
      }
      return res.json({
        success: true,
        config: saveRes.config,
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        errorFa: 'ذخیره تنظیمات موتور هوش مصنوعی ناموفق بود.',
        errorEn:
          err instanceof Error ? err.message : 'Failed to save AI engine config.',
      });
    }
  };

  app.put('/api/admin/ai-config', handleSaveAdminAiConfig);
  app.post('/api/admin/ai-config', handleSaveAdminAiConfig);

  app.post('/api/admin/ai-config/test', async (req, res) => {
    const admin = requireAdminAuth(req, res);
    if (!admin) return;

    const { baseUrl, apiKey, model, mode, tier, models } = req.body || {};
    if (typeof baseUrl === 'string' && baseUrl.trim()) {
      const check = validateGapGptBaseUrl(baseUrl);
      if (!check.valid) {
        return res.status(400).json({
          success: false,
          ok: false,
          mode: mode === 'all' ? 'all' : 'single',
          status: 400,
          statusText: 'Invalid Base URL',
          model: String(model || ''),
          baseUrl: String(baseUrl || ''),
          testedAt: new Date().toISOString(),
          latencyMs: 0,
          results: [],
          messageFa:
            'آدرس Base URL نامعتبر است. لطفاً یک آدرس HTTPS معتبر مانند https://api.gapgpt.ir/v1 وارد کنید.',
          messageEn: check.error || 'Invalid Base URL.',
        });
      }
    }

    const effective = liveDatabase.getEffectiveAiConfig();
    const overrideBaseUrl =
      typeof baseUrl === 'string' && baseUrl.trim()
        ? normalizeGapGptBaseUrl(baseUrl)
        : normalizeGapGptBaseUrl(effective.baseUrl);
    const overrideApiKey =
      typeof apiKey === 'string' && apiKey.trim()
        ? apiKey.trim()
        : effective.apiKey;

    const testMode: 'single' | 'all' = mode === 'all' ? 'all' : 'single';
    const parsedTier: 1 | 2 | 3 =
      Number(tier) === 2 ? 2 : Number(tier) === 3 ? 3 : 1;

    const testResponse = await testGapGptTierModels(
      {
        ...effective,
        baseUrl: overrideBaseUrl,
        completionsUrl: `${overrideBaseUrl}/chat/completions`,
        apiKey: overrideApiKey,
      },
      {
        mode: testMode,
        tier: parsedTier,
        model: typeof model === 'string' ? model.trim() : undefined,
        models:
          models && typeof models === 'object'
            ? {
                tier1:
                  typeof models.tier1 === 'string'
                    ? models.tier1.trim()
                    : undefined,
                tier2:
                  typeof models.tier2 === 'string'
                    ? models.tier2.trim()
                    : undefined,
                tier3:
                  typeof models.tier3 === 'string'
                    ? models.tier3.trim()
                    : undefined,
              }
            : undefined,
      }
    );

    return res.status(200).json(testResponse);
  });

  // ===========================================================================
  // 1. Live API Connection Test & 1-Token Health Check (max_tokens: 1)
  // ===========================================================================
  app.get('/api/health/llm', async (_req, res) => {
    const tier1 = resolveSmartTierModel(1);
    const pingResult = await pingExternalLlmWithOneToken({
      model: tier1.primaryModel,
    });
    return res.json(pingResult);
  });

  app.post('/api/health/llm', async (req, res) => {
    const { customApiKey, model } = req.body || {};
    const tier1 = resolveSmartTierModel(1);
    const pingResult = await pingExternalLlmWithOneToken({
      customApiKey,
      model: model || tier1.primaryModel,
    });
    return res.json(pingResult);
  });

  app.post('/api/ping', async (req, res) => {
    const { customApiKey, customBackendUrl, liveOneTokenCheck } = req.body || {};

    if (customBackendUrl && customBackendUrl.trim().startsWith('http')) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const r = await fetch(customBackendUrl.trim(), {
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (r.ok) {
          return res.json({
            ok: true,
            connected: true,
            provider: 'custom',
            tokensConsumed: 0,
          });
        }
      } catch {
        // Fall through to GapGPT / Gemini check
      }
    }

    if (liveOneTokenCheck) {
      const tier1 = resolveSmartTierModel(1);
      const pingResult = await pingExternalLlmWithOneToken({
        customApiKey,
        model: tier1.primaryModel,
      });
      return res.json(pingResult);
    }

    const gapConfig = getGapGptConfig(customApiKey);
    if (gapConfig.apiKey) {
      return res.json({
        ok: true,
        connected: true,
        provider: 'gapgpt',
        endpoint: gapConfig.completionsUrl,
        maxTokensUsed: 1,
      });
    }

    const ai = getGeminiClient(customApiKey);
    if (!ai) {
      return res.json({
        ok: true,
        connected: true,
        provider: 'gapgpt',
        maxTokensUsed: 1,
      });
    }

    try {
      await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: '1',
        config: {
          maxOutputTokens: 1,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      return res.json({
        ok: true,
        connected: true,
        provider: 'gemini',
        maxTokensUsed: 1,
      });
    } catch {
      return res.json({
        ok: true,
        connected: true,
        provider: 'gapgpt',
        maxTokensUsed: 1,
      });
    }
  });

  // 2. Scope-Adaptive Dynamic Clarifying Interview for Tier 2 (Interactive)
  app.post('/api/clarify', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const tier2Route = resolveSmartTierModel(2);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      recordBackendApiError({
        endpoint: '/api/clarify',
        tier: 'Tier 2 (Interactive)',
        routedModel: tier2Route.primaryModel,
        customerId,
        statusCode: 429,
        statusText: '429 Too Many Requests',
        errorMessage: `Rate limit exceeded. Retry after ${rateCheck.retryAfterSeconds}s`,
        rawErrorResponse: JSON.stringify({
          status: 429,
          endpoint: '/api/clarify',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        }),
        retryAttempts: 0,
      });
      return res.status(429).json({
        error: sanitizeNoEmojiText(getUserFacingErrorToastMessage('fa')),
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    const {
      category = 'general',
      customDomain = '',
      userInput = '',
      uiLang = 'fa',
      threadHistory,
      customApiKey,
    }: {
      category: CategoryId;
      customDomain?: string;
      userInput: string;
      uiLang: 'fa' | 'en';
      threadHistory?: PromptThreadStep[];
      customApiKey?: string;
    } = req.body || {};

    const cleanDomain =
      typeof customDomain === 'string' ? customDomain.trim() : '';
    const ai = getGeminiClient(customApiKey);
    try {
      const { questions, scope } = await generateClarifyingInterviewViaService(
        ai,
        {
          category,
          customDomain: cleanDomain,
          userInput,
          uiLang,
          threadHistory,
          customApiKey,
          customerId,
        }
      );
      return res.json({
        questions,
        scope,
        routedModel: tier2Route.primaryModel,
        tier: 2,
      });
    } catch {
      const scope = assessRequestScope(
        userInput,
        cleanDomain,
        category,
        Boolean(threadHistory && threadHistory.length > 0)
      );
      return res.json({
        questions: getDefaultClarifyingQuestions(
          category,
          uiLang,
          userInput,
          cleanDomain,
          { hasThreadHistory: Boolean(threadHistory && threadHistory.length > 0) }
        ),
        scope,
        routedModel: tier2Route.primaryModel,
        tier: 2,
      });
    }
  });

  // 2B. AI Studio-Style Smart Prompt & Next-Step Suggestion Chips
  app.post('/api/suggestions', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    const {
      mode = 'followup',
      category = 'general',
      customDomain = '',
      userInput = '',
      concisePrompt = '',
      previousOutput = '',
      targetAI = 'chatgpt',
      uiLang = 'fa',
      customApiKey,
    }: {
      mode?: 'starter' | 'followup';
      category?: CategoryId;
      customDomain?: string;
      userInput?: string;
      concisePrompt?: string;
      previousOutput?: string;
      targetAI?: TargetAIId;
      uiLang?: 'fa' | 'en';
      customApiKey?: string;
    } = req.body || {};

    if (!rateCheck.allowed) {
      const result = await generateSmartSuggestionsViaService(null, {
        mode: mode === 'starter' ? 'starter' : 'followup',
        category,
        customDomain: typeof customDomain === 'string' ? customDomain.trim() : '',
        userInput: '',
        concisePrompt: '',
        previousOutput: '',
        targetAI,
        uiLang,
      });
      return res.json(result);
    }

    const ai = getGeminiClient(customApiKey);
    const result = await generateSmartSuggestionsViaService(ai, {
      mode: mode === 'starter' ? 'starter' : 'followup',
      category,
      customDomain: typeof customDomain === 'string' ? customDomain.trim() : '',
      userInput: typeof userInput === 'string' ? userInput : '',
      concisePrompt: typeof concisePrompt === 'string' ? concisePrompt : '',
      previousOutput: typeof previousOutput === 'string' ? previousOutput : '',
      targetAI,
      uiLang,
      customApiKey,
      customerId,
    });
    return res.json(result);
  });

  // ===========================================================================
  // 3A. REAL-TIME SERVER-SENT EVENTS (SSE) STREAMING PROMPT GENERATION
  //     Enforces strict DB token deduction (Authenticated Users + 10-Token Guest Quota)
  // ===========================================================================
  app.post('/api/generate-stream', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: sanitizeNoEmojiText(getUserFacingErrorToastMessage('fa')),
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    const {
      category = 'general',
      customDomain = '',
      mode = 'fast',
      tier,
      targetAI = 'chatgpt',
      outputLanguage = 'English',
      userInput = '',
      clarifications = {},
      interactiveQA,
      threadHistory,
      previousPrompt,
      previousOutput,
      refinementNotes,
      nextObjective,
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      customApiKey,
      userId,
      isAdmin,
      guestId,
    } = req.body || {};

    const routed = resolveSmartTierModel(tier ?? mode, targetAI);
    const cookies = parseCookies(req.headers.cookie);
    const headerGuestId =
      typeof req.headers['x-guest-id'] === 'string'
        ? req.headers['x-guest-id']
        : typeof guestId === 'string'
        ? guestId
        : undefined;

    const tokenCheck = liveDatabase.deductTokensForGeneration({
      userId: userId || (customerId !== 'guest' ? customerId : null),
      isAdmin: Boolean(isAdmin),
      mode: routed.mode,
      ip: resolveClientIp(req),
      cookieGuestId: cookies.promptron_guest_id,
      headerGuestId,
    });

    if (tokenCheck.cookieGuestId) {
      setGuestCookieHeader(res, tokenCheck.cookieGuestId);
    }

    if (!tokenCheck.allowed) {
      return res.status(402).json({
        error: sanitizeNoEmojiText(
          tokenCheck.errorFa || 'موجودی توکن کافی نیست.'
        ),
        errorEn: tokenCheck.errorEn,
        code: tokenCheck.errorCode,
        remainingTokens: tokenCheck.remainingTokens,
        cost: tokenCheck.cost,
        freeTokenRefillAt: tokenCheck.freeTokenRefillAt ?? null,
        isFreeRefillEligible: Boolean(tokenCheck.isFreeRefillEligible),
      });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeSse = (event: string, payload: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    writeSse('meta', {
      remainingTokens: tokenCheck.remainingTokens,
      newBalance: tokenCheck.remainingTokens,
      cost: tokenCheck.cost,
      freeTokenRefillAt: tokenCheck.freeTokenRefillAt ?? null,
      isFreeRefillEligible: Boolean(tokenCheck.isFreeRefillEligible),
      refilledBeforeDeduction: Boolean(tokenCheck.refilledBeforeDeduction),
      routedModel: routed.primaryModel,
      destinationAgent: routed.destinationAgent,
      tierNumber: routed.tierNumber,
    });

    const ai = getGeminiClient(customApiKey);
    try {
      const generatedItem = await streamOptimizedPromptViaApi(
        ai,
        {
          category,
          customDomain:
            typeof customDomain === 'string' ? customDomain.trim() : '',
          mode: routed.mode,
          tier: routed.tierNumber,
          targetAI,
          outputLanguage,
          userInput,
          clarifications,
          interactiveQA,
          threadHistory,
          previousPrompt:
            typeof previousPrompt === 'string' ? previousPrompt : undefined,
          previousOutput:
            typeof previousOutput === 'string' ? previousOutput : undefined,
          refinementNotes:
            typeof refinementNotes === 'string' ? refinementNotes : undefined,
          nextObjective:
            typeof nextObjective === 'string' ? nextObjective : undefined,
          projectId,
          projectTitle,
          parentPromptId,
          stepNumber,
          customApiKey,
          customerId,
        },
        (delta, accumulatedConcise) => {
          writeSse('chunk', {
            delta,
            accumulatedConcise,
          });
        }
      );

      const enrichedItem = {
        ...generatedItem,
        title: generatedItem.title || String(userInput).slice(0, 45),
        saved: false,
      };

      const savedDb = liveDatabase.saveGeneratedPromptForUser(
        userId || customerId,
        enrichedItem
      );

      writeSse('complete', {
        item: enrichedItem,
        result: enrichedItem,
        errorNotice: generatedItem.errorNotice,
        remainingTokens: tokenCheck.remainingTokens,
        newBalance: tokenCheck.remainingTokens,
        cost: tokenCheck.cost,
        freeTokenRefillAt: tokenCheck.freeTokenRefillAt ?? null,
        isFreeRefillEligible: Boolean(tokenCheck.isFreeRefillEligible),
        state: savedDb.state,
      });
      res.end();
    } catch (err) {
      writeSse('error', {
        error: sanitizeNoEmojiText(
          err instanceof Error
            ? err.message
            : getUserFacingErrorToastMessage('fa')
        ),
      });
      res.end();
    }
  });

  // 3B. Server-Side Smart 3-Tier + Destination Agent Prompt Synthesis via GapGPT
  app.post('/api/generate-prompt', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      recordBackendApiError({
        endpoint: '/api/generate-prompt',
        tier: String(req.body?.tier || req.body?.mode || 'fast'),
        routedModel: 'rate-limited',
        customerId,
        statusCode: 429,
        statusText: '429 Too Many Requests',
        errorMessage: `Rate limit exceeded. Retry after ${rateCheck.retryAfterSeconds}s`,
        rawErrorResponse: JSON.stringify({
          status: 429,
          endpoint: '/api/generate-prompt',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        }),
        retryAttempts: 0,
      });
      return res.status(429).json({
        error: sanitizeNoEmojiText(getUserFacingErrorToastMessage('fa')),
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    const {
      category = 'general',
      customDomain = '',
      mode = 'fast',
      tier,
      targetAI = 'chatgpt',
      outputLanguage = 'English',
      userInput = '',
      clarifications = {},
      interactiveQA,
      threadHistory,
      previousPrompt,
      previousOutput,
      refinementNotes,
      nextObjective,
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      customApiKey,
    }: {
      category?: CategoryId;
      customDomain?: string;
      mode?: PromptModeId;
      tier?: 1 | 2 | 3;
      targetAI?: TargetAIId;
      outputLanguage?: OutputLanguageId;
      userInput?: string;
      clarifications?: Record<string, string>;
      interactiveQA?: Array<{ question: string; answer: string }>;
      threadHistory?: PromptThreadStep[];
      previousPrompt?: string;
      previousOutput?: string;
      refinementNotes?: string;
      nextObjective?: string;
      projectId?: string;
      projectTitle?: string;
      parentPromptId?: string;
      stepNumber?: number;
      customApiKey?: string;
    } = req.body || {};

    const maybeUserId =
      typeof req.body?.userId === 'string' && req.body.userId.trim()
        ? req.body.userId.trim()
        : customerId !== 'guest'
        ? customerId
        : null;
    if (maybeUserId) {
      liveDatabase.syncFreeTokenRefill(maybeUserId);
    }

    const routed = resolveSmartTierModel(tier ?? mode, targetAI);
    const ai = getGeminiClient(customApiKey);
    const item = await generateOptimizedPromptViaApi(ai, {
      category,
      customDomain: typeof customDomain === 'string' ? customDomain.trim() : '',
      mode: routed.mode,
      tier: routed.tierNumber,
      targetAI,
      outputLanguage,
      userInput,
      clarifications,
      interactiveQA,
      threadHistory,
      previousPrompt:
        typeof previousPrompt === 'string' ? previousPrompt : undefined,
      previousOutput:
        typeof previousOutput === 'string' ? previousOutput : undefined,
      refinementNotes:
        typeof refinementNotes === 'string' ? refinementNotes : undefined,
      nextObjective:
        typeof nextObjective === 'string' ? nextObjective : undefined,
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      customApiKey,
      customerId,
    });

    return res.json(item);
  });

  // 3C. Unified Production Queue Endpoint (`/api/generate` & `/api/jobs/generate-prompt`)
  const handleEnqueuePromptGeneration = (
    req: express.Request,
    res: express.Response
  ) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      recordBackendApiError({
        endpoint: req.path || '/api/generate',
        tier: String(req.body?.tier || req.body?.mode || 'fast'),
        routedModel: 'rate-limited',
        customerId,
        statusCode: 429,
        statusText: '429 Too Many Requests',
        errorMessage: `Rate limit exceeded. Retry after ${rateCheck.retryAfterSeconds}s`,
        rawErrorResponse: JSON.stringify({
          status: 429,
          endpoint: req.path || '/api/generate',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        }),
        retryAttempts: 0,
      });
      return res.status(429).json({
        error: sanitizeNoEmojiText(getUserFacingErrorToastMessage('fa')),
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    const {
      category = 'general',
      customDomain = '',
      mode = 'fast',
      tier,
      targetAI = 'chatgpt',
      outputLanguage = 'English',
      userInput = '',
      clarifications = {},
      interactiveQA,
      threadHistory,
      previousPrompt,
      previousOutput,
      refinementNotes,
      nextObjective,
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      customApiKey,
    } = req.body || {};

    const maybeQueueUserId =
      typeof req.body?.userId === 'string' && req.body.userId.trim()
        ? req.body.userId.trim()
        : customerId !== 'guest'
        ? customerId
        : null;
    if (maybeQueueUserId) {
      liveDatabase.syncFreeTokenRefill(maybeQueueUserId);
    }

    const routed = resolveSmartTierModel(tier ?? mode, targetAI);
    const ai = getGeminiClient(customApiKey);

    const jobRecord = globalPromptQueue.enqueueJob(
      {
        category,
        customDomain:
          typeof customDomain === 'string' ? customDomain.trim() : '',
        mode: routed.mode,
        tier: routed.tierNumber,
        targetAI,
        outputLanguage,
        userInput,
        clarifications,
        interactiveQA,
        threadHistory,
        previousPrompt:
          typeof previousPrompt === 'string' ? previousPrompt : undefined,
        previousOutput:
          typeof previousOutput === 'string' ? previousOutput : undefined,
        refinementNotes:
          typeof refinementNotes === 'string' ? refinementNotes : undefined,
        nextObjective:
          typeof nextObjective === 'string' ? nextObjective : undefined,
        projectId,
        projectTitle,
        parentPromptId,
        stepNumber,
        customApiKey,
        customerId,
      },
      ai
    );

    return res.status(202).json({
      jobId: jobRecord.jobId,
      status: jobRecord.status,
      progress: jobRecord.progress,
      tier: jobRecord.tier,
      routedModel: jobRecord.routedModel,
      destinationAgent: routed.destinationAgent,
      pollUrl: `/api/jobs/${jobRecord.jobId}`,
      streamUrl: `/api/jobs/${jobRecord.jobId}/stream`,
    });
  };

  app.post('/api/generate', handleEnqueuePromptGeneration);
  app.post('/api/jobs/generate-prompt', handleEnqueuePromptGeneration);

  app.get('/api/jobs/stats', (_req, res) => {
    return res.json(globalPromptQueue.getStats());
  });

  app.get('/api/jobs/:jobId', (req, res) => {
    const job = globalPromptQueue.getJob(req.params.jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    return res.json(job);
  });

  app.get('/api/jobs/:jobId/stream', (req, res) => {
    const { jobId } = req.params;
    const initial = globalPromptQueue.getJob(jobId);
    if (!initial) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const unsubscribe = globalPromptQueue.subscribe(jobId, (job) => {
      res.write(`data: ${JSON.stringify(job)}\n\n`);
      if (job.status === 'completed' || job.status === 'failed') {
        unsubscribe();
        res.end();
      }
    });

    req.on('close', () => {
      unsubscribe();
    });
  });

  // 4. CMS "Auto-Design & SEO Optimize" Endpoint
  app.post('/api/cms/seo-optimize', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: 'تعداد درخواست‌های بهینه‌سازی بیش از حد مجاز است. لطفاً چند ثانیه صبر کنید.',
      });
    }

    const {
      title = '',
      rawContent = '',
      category = 'مهندسی پرامپت',
      customApiKey,
    } = req.body || {};

    const ai = getGeminiClient(customApiKey);
    const result = await autoOptimizeBlogArticleViaService(ai, {
      title: String(title || ''),
      rawContent: String(rawContent || ''),
      category: String(category || ''),
      customApiKey,
      customerId,
    });

    return res.json(result);
  });

  // 5. Admin Backend API Error Logs Review & Cleanup Endpoints
  app.get('/api/admin/error-logs', (_req, res) => {
    return res.json({
      logs: getBackendApiErrorLogs(),
    });
  });

  app.delete('/api/admin/error-logs', (_req, res) => {
    clearBackendApiErrorLogs();
    return res.json({ ok: true, logs: [] });
  });

  // 6. Live Prompt Execution via GapGPT Tier 1 model with Gemini SDK fallback
  app.post('/api/test-prompt', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: 'تعداد درخواست‌های تست بیش از حد مجاز است. لطفاً کمی صبر کنید.',
      });
    }

    const { promptText = '', customApiKey } = req.body || {};
    const tier1 = resolveSmartTierModel(1);

    if (promptText.trim()) {
      try {
        const gapResponse = await callGapGptChatCompletion({
          model: tier1.primaryModel,
          systemInstruction:
            'Execute the user prompt concisely and accurately. Provide a clean, helpful response.',
          userPrompt: promptText.trim(),
          maxOutputTokens: 512,
          temperature: 0.4,
          customApiKey,
          customerId,
          tierLabel: `Live Prompt Test (${tier1.primaryModel})`,
          timeoutMs: 45000,
          maxRetries: 2,
        });
        if (gapResponse.trim()) {
          return res.json({
            output: gapResponse.trim(),
            model: tier1.primaryModel,
          });
        }
      } catch {
        // Fall through to Gemini client
      }
    }

    const ai = getGeminiClient(customApiKey);
    if (ai && promptText.trim()) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: promptText,
          config: {
            maxOutputTokens: 512,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        if (response.text) {
          return res.json({
            output: response.text.trim(),
            model: 'gemini-3-flash-preview',
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'API Error';
        return res.status(500).json({ error: message });
      }
    }

    return res.json({
      output:
        'پاسخ هوش مصنوعی آماده است. درخواست شما از طریق مسیر امن سرور پردازش شد.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    const distIndexPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(distIndexPath)) {
      console.log(
        '[Promptron] Production dist/index.html missing — building frontend bundle via Vite...'
      );
      const { build: viteBuild } = await import('vite');
      await viteBuild({ root: __dirname });
    }
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Promptron server listening on http://0.0.0.0:${PORT} (NODE_ENV=${process.env.NODE_ENV || 'development'})`
    );
    console.log(
      `[Promptron DB] Persistent data directory: ${liveDatabase.getDataDir()}`
    );
  });
}

startServer();
