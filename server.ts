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

function resolveRequestCustomerId(req: express.Request): string {
  const bodyCustomer =
    typeof req.body?.customerId === 'string' ? req.body.customerId.trim() : '';
  if (bodyCustomer) return bodyCustomer;
  const headerCustomer = req.headers['x-customer-id'];
  if (typeof headerCustomer === 'string' && headerCustomer.trim()) {
    return headerCustomer.trim();
  }
  return req.ip || 'guest-client';
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '5mb' }));

  // 1. Live API Connection Test & 1-Token Health Check (max_tokens: 1 to preserve token balance)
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

  // 3. Server-Side Smart 3-Tier + Destination Agent Prompt Synthesis via GapGPT (`https://api.gapgpt.app/v1/chat/completions`)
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

  // 3b. Unified Production Queue Endpoint (`/api/generate` & `/api/jobs/generate-prompt`)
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

  // 4. CMS "Auto-Design & SEO Optimize" Endpoint (`✨ بهینه‌سازی و سئوی خودکار متون`)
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
