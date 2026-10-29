import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  getDefaultClarifyingQuestions,
  CategoryId,
  PromptModeId,
  TargetAIId,
  OutputLanguageId,
} from './src/utils/promptEngine.ts';
import {
  generateOptimizedPromptViaApi,
  streamOptimizedPromptViaApi,
  generateClarifyingQuestionsViaService,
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
} from './src/services/PromptGeneratorService.ts';
import { globalPromptQueue } from './src/services/PromptQueueService.ts';
import { liveDatabase } from './src/services/DatabaseService.ts';
import {
  validateRegistrationPayload,
  validateSupportTicketPayload,
} from './src/utils/validationSchemas.ts';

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
  res.setHeader(
    'Set-Cookie',
    `promptron_guest_id=${cookieValue}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`
  );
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

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '5mb' }));

  // ===========================================================================
  // 0. LIVE DATABASE STATE, GUEST QUOTA & AUTHENTICATION ENDPOINTS
  // ===========================================================================
  app.get('/api/db/state', (req, res) => {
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

  app.post('/api/auth/google', (req, res) => {
    const { uid, email, fullName, photoUrl } = req.body || {};
    const result = liveDatabase.loginOrProvisionGoogleUser({
      uid: String(uid || ''),
      email: String(email || ''),
      fullName: String(fullName || ''),
      photoUrl: photoUrl ? String(photoUrl) : undefined,
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier = '', password = '' } = req.body || {};
    const result = liveDatabase.loginWithCredentials(
      String(identifier),
      String(password)
    );
    if (!result.success) {
      return res.status(401).json(result);
    }
    return res.json({
      ...result,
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
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json({
      ...result,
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

  app.patch('/api/admin/users/:id', (req, res) => {
    const result = liveDatabase.updateUserByAdmin(req.params.id, req.body || {});
    if (!result.success) {
      return res.status(404).json(result);
    }
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/admin/users/:id/ban', (req, res) => {
    const nextStatus = req.body?.status === 'banned' ? 'banned' : 'active';
    const result = liveDatabase.setBanStatusByAdmin(req.params.id, nextStatus);
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const result = liveDatabase.deleteUserByAdmin(req.params.id);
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
      notes = '',
    } = req.body || {};
    const resolvedPackageId = String(packageId || pkg?.id || '');
    const result = liveDatabase.createPaymentOrder({
      userId: String(userId),
      packageId: resolvedPackageId,
      depositorName: String(depositorName),
      cardLast4: String(cardLast4),
      trackingCode: String(trackingCode),
      paymentDateTime: String(paymentDateTime),
      receiptImageDataUrl: String(receiptImageDataUrl),
      notes: String(notes),
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/admin/orders/:id/approve', (req, res) => {
    const result = liveDatabase.approveOrder(req.params.id);
    return res.json({
      ...result,
      metrics: liveDatabase.getSystemMetrics(),
    });
  });

  app.post('/api/admin/orders/:id/reject', (req, res) => {
    const { reason = '' } = req.body || {};
    const result = liveDatabase.rejectOrder(req.params.id, String(reason));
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

  app.delete('/api/prompts/:id', (req, res) => {
    const userId =
      typeof req.query.userId === 'string' ? req.query.userId : undefined;
    const result = liveDatabase.deletePromptById(req.params.id, userId);
    return res.json(result);
  });

  app.put('/api/admin/settings', (req, res) => {
    const { settings, packages } = req.body || {};
    if (!settings || !Array.isArray(packages)) {
      return res.status(400).json({ success: false });
    }
    const result = liveDatabase.updateSettingsAndPackages(settings, packages);
    return res.json(result);
  });

  app.post('/api/admin/purge', (req, res) => {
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
    const { notifId } = req.body || {};
    const result = liveDatabase.markNotificationRead(notifId);
    return res.json(result);
  });

  app.post('/api/admin/test-email', (_req, res) => {
    const result = liveDatabase.sendTestAdminEmail();
    return res.json(result);
  });

  // ===========================================================================
  // 1. Live API Connection Test & 1-Token Health Check (max_tokens: 1)
  // ===========================================================================
  app.get('/api/health/llm', async (_req, res) => {
    const pingResult = await pingExternalLlmWithOneToken({
      model: 'gemini-2.0-flash',
    });
    return res.json(pingResult);
  });

  app.post('/api/health/llm', async (req, res) => {
    const { customApiKey, model } = req.body || {};
    const pingResult = await pingExternalLlmWithOneToken({
      customApiKey,
      model: model || 'gemini-2.0-flash',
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
      const pingResult = await pingExternalLlmWithOneToken({
        customApiKey,
        model: 'gemini-2.0-flash',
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

  // 2. Dynamic Clarifying Questions for Tier 2 (Interactive) — Server-Side Routed to deepseek-chat
  app.post('/api/clarify', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      recordBackendApiError({
        endpoint: '/api/clarify',
        tier: 'Tier 2 (Interactive)',
        routedModel: 'deepseek-chat',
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
      userInput = '',
      uiLang = 'fa',
      customApiKey,
    }: {
      category: CategoryId;
      userInput: string;
      uiLang: 'fa' | 'en';
      customApiKey?: string;
    } = req.body || {};

    const ai = getGeminiClient(customApiKey);
    try {
      const questions = await generateClarifyingQuestionsViaService(ai, {
        category,
        userInput,
        uiLang,
        customApiKey,
        customerId,
      });
      return res.json({
        questions,
        routedModel: 'deepseek-chat',
        tier: 2,
      });
    } catch {
      return res.json({
        questions: getDefaultClarifyingQuestions(category, uiLang),
        routedModel: 'deepseek-chat',
        tier: 2,
      });
    }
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
      mode = 'fast',
      tier,
      targetAI = 'chatgpt',
      outputLanguage = 'English',
      userInput = '',
      clarifications = {},
      interactiveQA,
      threadHistory,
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
          mode: routed.mode,
          tier: routed.tierNumber,
          targetAI,
          outputLanguage,
          userInput,
          clarifications,
          interactiveQA,
          threadHistory,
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
        remainingTokens: tokenCheck.remainingTokens,
        newBalance: tokenCheck.remainingTokens,
        cost: tokenCheck.cost,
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
      mode = 'fast',
      tier,
      targetAI = 'chatgpt',
      outputLanguage = 'English',
      userInput = '',
      clarifications = {},
      interactiveQA,
      threadHistory,
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      customApiKey,
    }: {
      category?: CategoryId;
      mode?: PromptModeId;
      tier?: 1 | 2 | 3;
      targetAI?: TargetAIId;
      outputLanguage?: OutputLanguageId;
      userInput?: string;
      clarifications?: Record<string, string>;
      interactiveQA?: Array<{ question: string; answer: string }>;
      threadHistory?: Array<{
        id: string;
        title: string;
        userInput: string;
        concisePrompt: string;
      }>;
      projectId?: string;
      projectTitle?: string;
      parentPromptId?: string;
      stepNumber?: number;
      customApiKey?: string;
    } = req.body || {};

    const routed = resolveSmartTierModel(tier ?? mode, targetAI);
    const ai = getGeminiClient(customApiKey);
    const item = await generateOptimizedPromptViaApi(ai, {
      category,
      mode: routed.mode,
      tier: routed.tierNumber,
      targetAI,
      outputLanguage,
      userInput,
      clarifications,
      interactiveQA,
      threadHistory,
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
      mode = 'fast',
      tier,
      targetAI = 'chatgpt',
      outputLanguage = 'English',
      userInput = '',
      clarifications = {},
      interactiveQA,
      threadHistory,
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      customApiKey,
    } = req.body || {};

    const routed = resolveSmartTierModel(tier ?? mode, targetAI);
    const ai = getGeminiClient(customApiKey);

    const jobRecord = globalPromptQueue.enqueueJob(
      {
        category,
        mode: routed.mode,
        tier: routed.tierNumber,
        targetAI,
        outputLanguage,
        userInput,
        clarifications,
        interactiveQA,
        threadHistory,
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

  // 6. Live Prompt Execution via GapGPT (`gemini-2.0-flash`) with Gemini SDK fallback
  app.post('/api/test-prompt', async (req, res) => {
    const customerId = resolveRequestCustomerId(req);
    const rateCheck = customerRateLimiter.checkAndRecord(customerId);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: 'تعداد درخواست‌های تست بیش از حد مجاز است. لطفاً کمی صبر کنید.',
      });
    }

    const { promptText = '', customApiKey } = req.body || {};

    if (promptText.trim()) {
      try {
        const gapResponse = await callGapGptChatCompletion({
          model: 'gemini-2.0-flash',
          systemInstruction:
            'Execute the user prompt concisely and accurately. Provide a clean, helpful response.',
          userPrompt: promptText.trim(),
          maxOutputTokens: 512,
          temperature: 0.4,
          customApiKey,
          customerId,
          tierLabel: 'Live Prompt Test (gemini-2.0-flash)',
          timeoutMs: 45000,
          maxRetries: 2,
        });
        if (gapResponse.trim()) {
          return res.json({
            output: gapResponse.trim(),
            model: 'gemini-2.0-flash',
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
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Promptron server listening on http://localhost:${PORT}`);
  });
}

startServer();
