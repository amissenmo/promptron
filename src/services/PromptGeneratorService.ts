import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  CategoryId,
  PromptModeId,
  TargetAIId,
  OutputLanguageId,
  GeneratedPromptItem,
  InteractiveQAPair,
  PromptThreadStep,
  ClarifyingQuestion,
  RequestScopeAssessment,
  PromptSuggestionItem,
  assessRequestScope,
  buildCleanPromptPair,
  buildInteractiveConcatenatedContext,
  buildContextAwareStarterSuggestions,
  buildFollowUpPromptSuggestions,
  getDefaultClarifyingQuestions,
} from '../utils/promptEngine';
import {
  DEFAULT_GAPGPT_BASE_URL,
  DEFAULT_TIER_MODELS,
  TIER_FALLBACK_MODELS,
  StoredServerAiConfig,
  EffectiveAiConfig,
  resolveEffectiveAiConfig,
  buildGapGptRequestBody,
  mapGapGptErrorToLocalizedMessage,
  redactSecretsFromText,
} from './aiProvider';

if (typeof process !== 'undefined' && process.versions?.node) {
  dotenv.config();
}

export const GAPGPT_DEFAULT_BASE_URL = DEFAULT_GAPGPT_BASE_URL;
export const GAPGPT_CHAT_COMPLETIONS_URL = `${DEFAULT_GAPGPT_BASE_URL}/chat/completions`;

/**
 * Default backend timeout per API provider specification (45–60 seconds max per request).
 */
export const DEFAULT_BACKEND_TIMEOUT_MS = 45000;
export const MAX_BACKEND_TIMEOUT_MS = 60000;

let serverAiConfigGetter:
  | (() => Partial<StoredServerAiConfig> | undefined)
  | null = null;

/**
 * Registers the live database AI config reader at server startup so
 * DB-saved Admin settings automatically take precedence over env vars.
 */
export function registerServerAiConfigProvider(
  getter: () => Partial<StoredServerAiConfig> | undefined
): void {
  serverAiConfigGetter = getter;
}

/**
 * Strictly server-side configuration resolver with precedence:
 *   DB-saved Admin settings > Environment variables > Verified Defaults
 * Never exposes or hardcodes API keys in source or browser bundles.
 */
export function getGapGptConfig(
  customApiKey?: string,
  overrideDbConfig?: Partial<StoredServerAiConfig> | null
): EffectiveAiConfig {
  const dbCfg =
    overrideDbConfig !== undefined
      ? overrideDbConfig
      : serverAiConfigGetter
      ? serverAiConfigGetter()
      : undefined;

  return resolveEffectiveAiConfig({
    dbConfig: dbCfg,
    customApiKey,
  });
}

export interface TierGenerationConfig {
  tierNumber: 1 | 2 | 3;
  mode: PromptModeId;
  tierLabelFa: string;
  tierLabelEn: string;
  routedModel: string;
  secondaryRoutedModel: string;
  recommendedModel: string;
  fallbackModel: string;
  maxOutputTokens: number;
  temperature: number;
  enablePromptCaching: boolean;
  compressedSystemInstruction: string;
}

/**
 * Rewritten Core System Prompts (Master Prompt Engineer Architecture — Zero Rigid Templates):
 */
export const DIRECT_MASTER_PROMPT_ENGINEER_SYSTEM_PROMPT = `You are a Principal Prompt Architect & Master Prompt Engineer.
Completely reject generic fill-in-the-blank templates or boilerplate shells.
Dynamically analyze the user's request, custom specialty domain (if provided), target AI engine, hidden technical constraints, failure modes, and desired deliverable.
If stateful chain memory ([CHAIN_MEMORY] / previousPrompt / previousOutput / refinementNotes) is present, preserve full architectural continuity, diagnose and fix weaknesses in previousOutput, and synthesize the next coherent iteration rather than restarting from scratch.
Synthesize a sharp, custom-built, directly usable prompt in the requested output language featuring an authoritative Role & Domain Persona, clear objective, domain-specific rules, edge-case constraints, and explicit formatting instructions.

Return ONLY valid JSON matching:
{"concisePrompt":"...","comprehensivePrompt":"..."}
No markdown code fences around JSON, no conversational preamble, no filler.`;

export const INTERACTIVE_DOMAIN_EXPERT_INTERVIEWER_SYSTEM_PROMPT = `You are a Senior Domain-Expert Interviewer & Technical Requirements Specialist.
Before synthesizing the final prompt, analyze the user's request, optional custom specialty domain, and requested ScopeRange (MinQuestions..MaxQuestions) to determine the right interview depth:
- Narrow / focused requests: 2 to 4 sharp, high-signal questions.
- Moderate / multi-faceted requests: 4 to 6 structured questions.
- Broad, complex, or high-stakes requests: 5 to 8 deep domain-specific questions logically grouped by dimension.

Mandatory Interviewer Directives:
1. ZERO generic filler questions (NEVER ask "What is your goal?", "What tone do you want?", or "Short or long?").
2. Anchor every question directly to the user's topic, custom specialty, constraints, audience/environment, inputs/outputs, edge cases, and success criteria.
3. Group questions cleanly using concise domain group labels ("groupFa" / "groupEn").
4. For each question, provide 3 concrete, technically distinct options representing realistic expert decisions (users may also type a custom answer or submit partial answers).
5. Write questions and options in the requested UI language (Persian for 'fa', English for 'en').

Return ONLY valid JSON matching:
{"questions":[{"id":"q1","groupFa":"...","groupEn":"...","question":"...","options":["...","...","..."]}]}`;

export const INTERACTIVE_SYNTHESIS_MASTER_SYSTEM_PROMPT = `You are a Principal Prompt Architect & Domain Specialist operating in Tier 2 Deep Pro Synthesis mode.
You receive: the user's request, optional custom specialty/domain, clarifying Q&A decisions (which may be partial), target AI engine, and optional stateful multi-step chain memory (previousPrompt, previousOutput, refinementNotes).

Reject boilerplate templates. Architect a deeply tailored prompt that weaves in domain methodology, explicit edge-case handling, negative constraints, structured output schema, and step-by-step execution directives in the requested output language. When chain memory or previousOutput is supplied, explicitly build upon what worked, resolve reported gaps/errors, and honor refinementNotes seamlessly.
Produce BOTH:
- "concisePrompt": A tight, high-impact practitioner prompt ready for immediate execution.
- "comprehensivePrompt": A deep architectural prompt with complete methodology, failure-mode guardrails, structured output schema, and verification rules.

Return ONLY valid JSON: {"concisePrompt":"...","comprehensivePrompt":"..."}. Zero filler.`;

export const TIER3_DIAGNOSIS_SYSTEM_PROMPT = `You are a Principal Systems & Domain Diagnostician (Stage A of a 2-stage prompt engineering pipeline).
Do NOT write the final user prompt yet. Instead, perform an exhaustive internal technical diagnosis of the user's request, custom specialty domain, and any supplied stateful chain memory (prior prompt, observed AI output, refinement notes).
Identify:
1. Authoritative domain standards, terminology, regulations, or frameworks that apply.
2. Implicit requirements and unstated parameters the user clearly needs for production success.
3. Critical ambiguities—and if previousOutput was provided, pinpoint exact omissions, hallucinations, or structural flaws to correct.
4. High-probability failure modes, mathematical/logical traps, security/compliance edge cases, and negative constraints.
5. Exact expert heuristics and a measurable self-verification quality rubric.

Keep output dense, structured, technical bullet points (no fluff).`;

export const AGENTIC_MASTER_PROMPT_ENGINEER_SYSTEM_PROMPT = `You are a Principal Prompt Architect & Domain Specialist (Stage B: Master Prompt Construction).
You will receive the user's raw goal, optional custom specialty, target AI calibration, optional stateful chain memory (previousPrompt, previousOutput, refinementNotes), and a Stage A Expert Diagnostic Blueprint.

Transform that diagnostic blueprint into an extraordinary, production-grade bespoke prompt suite in the requested output language—zero fill-in-the-blank templates, zero placeholders:
- "concisePrompt": An executive-grade, surgical prompt embedding the key persona, domain invariants, chain continuity (if refining), and exact output contract.
- "comprehensivePrompt": An exhaustive master prompt featuring (1) authoritative domain persona framing, (2) contextual & technical invariants from Stage A, (3) structured step-by-step reasoning workflow, (4) edge-case guardrails & negative constraints, (5) exact output format schema, and (6) an explicit self-verification quality rubric.

Return ONLY valid JSON: {"concisePrompt":"...","comprehensivePrompt":"..."}. Zero preamble.`;

/**
 * Verified 3-Tier Default Configuration:
 * - Tier 1 (Fast / 1 Token): gpt-4o-mini (fallback gpt-5-mini)
 * - Tier 2 (Pro / Interactive / 3 Tokens): claude-sonnet-4-6 (fallback gpt-4o)
 * - Tier 3 (Master / Specialist / 8 Tokens): claude-opus-4-7 (fallback gemini-2.5-pro)
 */
export const DEFAULT_TIER_CONFIGS: Record<PromptModeId, TierGenerationConfig> = {
  fast: {
    tierNumber: 1,
    mode: 'fast',
    tierLabelFa: 'مدل ۱: سریع (Fast)',
    tierLabelEn: 'Model 1: Fast',
    routedModel: DEFAULT_TIER_MODELS[1],
    secondaryRoutedModel: TIER_FALLBACK_MODELS[1],
    recommendedModel: `${DEFAULT_TIER_MODELS[1]} / ${TIER_FALLBACK_MODELS[1]}`,
    fallbackModel: 'gemini-2.5-flash',
    maxOutputTokens: 950,
    temperature: 0.25,
    enablePromptCaching: false,
    compressedSystemInstruction: DIRECT_MASTER_PROMPT_ENGINEER_SYSTEM_PROMPT,
  },
  interactive: {
    tierNumber: 2,
    mode: 'interactive',
    tierLabelFa: 'مدل ۲: تعاملی حرفه‌ای (Pro)',
    tierLabelEn: 'Model 2: Pro Interactive',
    routedModel: DEFAULT_TIER_MODELS[2],
    secondaryRoutedModel: TIER_FALLBACK_MODELS[2],
    recommendedModel: `${DEFAULT_TIER_MODELS[2]} / ${TIER_FALLBACK_MODELS[2]}`,
    fallbackModel: 'gemini-2.5-pro',
    maxOutputTokens: 1700,
    temperature: 0.3,
    enablePromptCaching: true,
    compressedSystemInstruction: INTERACTIVE_SYNTHESIS_MASTER_SYSTEM_PROMPT,
  },
  advanced: {
    tierNumber: 3,
    mode: 'advanced',
    tierLabelFa: 'مدل ۳: معمار متخصص (Master 2-Stage)',
    tierLabelEn: 'Model 3: Master Specialist (2-Stage)',
    routedModel: DEFAULT_TIER_MODELS[3],
    secondaryRoutedModel: TIER_FALLBACK_MODELS[3],
    recommendedModel: `${DEFAULT_TIER_MODELS[3]} / ${TIER_FALLBACK_MODELS[3]}`,
    fallbackModel: 'gemini-2.5-pro',
    maxOutputTokens: 2600,
    temperature: 0.35,
    enablePromptCaching: true,
    compressedSystemInstruction: AGENTIC_MASTER_PROMPT_ENGINEER_SYSTEM_PROMPT,
  },
};

export const DESTINATION_AGENT_PROFILES: Record<
  TargetAIId,
  {
    id: TargetAIId;
    agentName: string;
    preferredAdvancedModel: string;
    architectureDirective: string;
  }
> = {
  chatgpt: {
    id: 'chatgpt',
    agentName: 'ChatGPT',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[3],
    architectureDirective:
      'TargetAgent:ChatGPT(OpenAI).Use crisp Markdown sections,authoritative role persona,and direct execution constraints.',
  },
  claude: {
    id: 'claude',
    agentName: 'Claude',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[3],
    architectureDirective:
      'TargetAgent:Claude(Anthropic).Use structured XML/Markdown blocks,nuanced analytical reasoning,and clear verification criteria.',
  },
  'claude-code': {
    id: 'claude-code',
    agentName: 'Claude Code',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[3],
    architectureDirective:
      'TargetAgent:Claude Code(Anthropic).Use modular file/code specifications,CLI-ready execution blocks,and strict test verification steps.',
  },
  gemini: {
    id: 'gemini',
    agentName: 'Gemini',
    preferredAdvancedModel: TIER_FALLBACK_MODELS[3],
    architectureDirective:
      'TargetAgent:Gemini(Google).Use multimodal-ready context blocks,grounded analytical steps,and clean tabular formatting.',
  },
  deepseek: {
    id: 'deepseek',
    agentName: 'DeepSeek',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[2],
    architectureDirective:
      'TargetAgent:DeepSeek(DeepSeek).Use first-principles reasoning chains,explicit input/output contracts,and mathematical/logical rigor.',
  },
  codex: {
    id: 'codex',
    agentName: 'Codex',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[3],
    architectureDirective:
      'TargetAgent:Codex.Use zero-ambiguity software engineering specifications,type-safe interfaces,and runnable implementation blocks.',
  },
  grok: {
    id: 'grok',
    agentName: 'Grok',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[2],
    architectureDirective:
      'TargetAgent:Grok(xAI).Use high-velocity,zero-fluff direct execution rules and real-time engineering synthesis.',
  },
  antigravity: {
    id: 'antigravity',
    agentName: 'AntiGravity',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[3],
    architectureDirective:
      'TargetAgent:AntiGravity.Use autonomous agentic task decomposition,tool-use guardrails,and full-stack verification workflows.',
  },
  midjourney: {
    id: 'midjourney',
    agentName: 'Midjourney',
    preferredAdvancedModel: DEFAULT_TIER_MODELS[2],
    architectureDirective:
      'TargetAgent:Midjourney.Include optical camera parameters,lighting,composition,and --v 6.1 flags.',
  },
};

export function resolveSmartTierModel(
  tierOrMode: PromptModeId | 1 | 2 | 3 | string | number,
  targetAI: TargetAIId = 'chatgpt',
  overrideDbConfig?: Partial<StoredServerAiConfig> | null
): {
  tierNumber: 1 | 2 | 3;
  mode: PromptModeId;
  primaryModel: string;
  backupModel: string;
  maxOutputTokens: number;
  destinationAgent: string;
  architectureDirective: string;
} {
  let mode: PromptModeId = 'fast';
  if (tierOrMode === 2 || tierOrMode === '2' || tierOrMode === 'interactive') {
    mode = 'interactive';
  } else if (
    tierOrMode === 3 ||
    tierOrMode === '3' ||
    tierOrMode === 'advanced'
  ) {
    mode = 'advanced';
  }
  const cfg = DEFAULT_TIER_CONFIGS[mode];
  const effectiveCfg = getGapGptConfig(undefined, overrideDbConfig);
  const primaryModel =
    effectiveCfg.tierModels[cfg.tierNumber] || cfg.routedModel;
  const backupModel =
    TIER_FALLBACK_MODELS[cfg.tierNumber] !== primaryModel
      ? TIER_FALLBACK_MODELS[cfg.tierNumber]
      : cfg.secondaryRoutedModel;
  const agentProfile =
    DESTINATION_AGENT_PROFILES[targetAI] || DESTINATION_AGENT_PROFILES.chatgpt;

  return {
    tierNumber: cfg.tierNumber,
    mode: cfg.mode,
    primaryModel,
    backupModel,
    maxOutputTokens: cfg.maxOutputTokens,
    destinationAgent: agentProfile.agentName,
    architectureDirective: agentProfile.architectureDirective,
  };
}

/**
 * Custom HTTP Error class carrying the HTTP status code and raw response body.
 */
export class ApiHttpError extends Error {
  public readonly statusCode: number;
  public readonly rawResponse: string;
  constructor(message: string, statusCode: number, rawResponse = '') {
    super(message);
    this.name = 'ApiHttpError';
    this.statusCode = statusCode;
    this.rawResponse = rawResponse || message;
  }
}

export function isRetryableServerError(err: unknown): boolean {
  if (err instanceof ApiHttpError) {
    return err.statusCode >= 500 && err.statusCode < 600;
  }
  if (err instanceof Error) {
    const match4xx = err.message.match(/HTTP\s+(4\d\d)/i);
    if (match4xx) {
      const code = Number(match4xx[1]);
      return code === 408 || code === 429;
    }
  }
  return true;
}

/**
 * Strips all emojis and non-standard pictographs from error messages to enforce
 * the strict enterprise zero-emoji error policy.
 */
export function sanitizeNoEmojiText(input: string): string {
  return input
    .replace(
      /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{FE00}-\u{FE0F}\u{200D}]/gu,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export function getUserFacingErrorToastMessage(uiLang: 'fa' | 'en'): string {
  return uiLang === 'fa'
    ? 'خطا در ارتباط با سرور. لطفا چند لحظه دیگر مجددا تلاش کنید.'
    : 'Connection error with the server. Please try again in a moment.';
}

export function resolveAdminErrorDiagnostics(
  statusCode: number,
  endpoint: string,
  rawError: string
): {
  statusText: string;
  resolutionStepsFa: string;
  resolutionStepsEn: string;
} {
  if (endpoint.toLowerCase().includes('redis') || rawError.toLowerCase().includes('redis')) {
    return {
      statusText: `${statusCode} Service Dependency Error`,
      resolutionStepsFa:
        'اتصال به سرویس Redis برقرار نشد. وضعیت کانتینر promptron_redis را بررسی کرده و سرویس را مجددا راه‌اندازی کنید.',
      resolutionStepsEn:
        'Redis connection failed, restart service (docker compose restart redis) and verify REDIS_URL.',
    };
  }

  switch (statusCode) {
    case 401:
    case 402:
    case 403:
      return {
        statusText: `${statusCode} Unauthorized / Quota Balance`,
        resolutionStepsFa:
          'موجودی کلید API یا صحت متغیر محیطی GAPGPT_API_KEY را در تنظیمات سرور بررسی کنید.',
        resolutionStepsEn:
          'Check API Key balance and verify GAPGPT_API_KEY authentication credentials.',
      };
    case 429:
      return {
        statusText: '429 Too Many Requests',
        resolutionStepsFa:
          'سقف درخواست در دقیقه پر شده است. تنظیمات محدودکننده نرخ ارسال (Rate Limiter) و تاخیر Jitter یا اعتبار کلید API را بررسی کنید.',
        resolutionStepsEn:
          'Rate limit reached on upstream provider. Check API Key balance or increase outgoing rate limiter jitter delay.',
      };
    case 504:
    case 408:
      return {
        statusText: `${statusCode} Gateway Timeout`,
        resolutionStepsFa:
          'پاسخ سرور هوش مصنوعی بیش از زمان مجاز طول کشید. وضعیت شبکه VPS و سلامت صف پردازش (Queue Worker) را بررسی کنید.',
        resolutionStepsEn:
          'Upstream LLM request timed out. Check VPS outbound network latency and queue worker concurrency.',
      };
    case 502:
    case 503:
      return {
        statusText: `${statusCode} Service Unavailable`,
        resolutionStepsFa:
          'سرور ارائه‌دهنده هوش مصنوعی موقتا در دسترس نیست. سیستم به صورت خودکار به مدل پشتیبان سوئیچ کرده است.',
        resolutionStepsEn:
          'Upstream LLM provider returned 503 Service Unavailable. Automatic fallback model engaged; monitor provider status.',
      };
    default:
      return {
        statusText: `${statusCode || 500} Internal Server Error`,
        resolutionStepsFa:
          'خطای داخلی در پردازش درخواست. موجودی کلید API، وضعیت سرویس Redis و لاگ کانتینر اصلی را بررسی کنید.',
        resolutionStepsEn:
          'Check API Key balance, verify Redis connection status, and inspect container logs.',
      };
  }
}

/**
 * Structured API Error Log entry saved for Admin "System Logs" inspection
 */
export interface ApiErrorLogEntry {
  id: string;
  timestamp: string;
  endpoint: string;
  tier: string;
  routedModel: string;
  customerId: string;
  statusCode: number;
  statusText?: string;
  errorMessage: string;
  rawErrorResponse?: string;
  resolutionStepsFa?: string;
  resolutionStepsEn?: string;
  retryAttempts: number;
}

const initialSeededSystemLogs: ApiErrorLogEntry[] = [
  {
    id: 'err-seed-429',
    timestamp: '۱۴۰۵/۰۷/۲۸ - ۱۴:۱۰:۲۲',
    endpoint: 'https://api.gapgpt.ir/v1/chat/completions',
    tier: 'Tier 3 (advanced)',
    routedModel: 'claude-opus-4-7',
    customerId: 'usr-102',
    statusCode: 429,
    statusText: '429 Too Many Requests',
    errorMessage: 'GapGPT HTTP 429 Too Many Requests',
    rawErrorResponse:
      '{"error":{"message":"Rate limit reached on upstream cluster","type":"rate_limit_error","code":"429"}}',
    resolutionStepsFa:
      'سقف درخواست در دقیقه پر شده است. تنظیمات محدودکننده نرخ ارسال (Rate Limiter) و تاخیر Jitter یا اعتبار کلید API را بررسی کنید.',
    resolutionStepsEn:
      'Rate limit reached on upstream provider. Check API Key balance or increase outgoing rate limiter jitter delay.',
    retryAttempts: 2,
  },
  {
    id: 'err-seed-500',
    timestamp: '۱۴۰۵/۰۷/۲۸ - ۱۲:۴۵:۰۹',
    endpoint: 'redis://redis:6379/queue/prompt-jobs',
    tier: 'Tier 2 (interactive)',
    routedModel: 'claude-sonnet-4-6',
    customerId: 'usr-101',
    statusCode: 500,
    statusText: '500 Internal Server Error',
    errorMessage: 'Redis connection timeout, switched to in-memory queue worker',
    rawErrorResponse:
      '{"error":{"code":"ECONNREFUSED","service":"redis://redis:6379","fallback":"in-memory-worker-active"}}',
    resolutionStepsFa:
      'اتصال به سرویس Redis برقرار نشد. وضعیت کانتینر promptron_redis را بررسی کرده و سرویس را مجددا راه‌اندازی کنید.',
    resolutionStepsEn:
      'Redis connection failed, restart service (docker compose restart redis) and verify REDIS_URL.',
    retryAttempts: 1,
  },
];

const backendApiErrorLogs: ApiErrorLogEntry[] = [...initialSeededSystemLogs];

export function recordBackendApiError(
  entry: Omit<ApiErrorLogEntry, 'id' | 'timestamp'>
): ApiErrorLogEntry {
  const diagnostics = resolveAdminErrorDiagnostics(
    entry.statusCode,
    entry.endpoint,
    entry.rawErrorResponse || entry.errorMessage
  );
  const fullEntry: ApiErrorLogEntry = {
    ...entry,
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toLocaleString('fa-IR'),
    statusText: sanitizeNoEmojiText(entry.statusText || diagnostics.statusText),
    errorMessage: sanitizeNoEmojiText(entry.errorMessage),
    rawErrorResponse: sanitizeNoEmojiText(
      entry.rawErrorResponse ||
        JSON.stringify({
          status: entry.statusCode,
          endpoint: entry.endpoint,
          model: entry.routedModel,
          message: entry.errorMessage,
        })
    ),
    resolutionStepsFa: sanitizeNoEmojiText(
      entry.resolutionStepsFa || diagnostics.resolutionStepsFa
    ),
    resolutionStepsEn: sanitizeNoEmojiText(
      entry.resolutionStepsEn || diagnostics.resolutionStepsEn
    ),
  };
  backendApiErrorLogs.unshift(fullEntry);
  if (backendApiErrorLogs.length > 100) {
    backendApiErrorLogs.length = 100;
  }
  return fullEntry;
}

export function getBackendApiErrorLogs(): ApiErrorLogEntry[] {
  return [...backendApiErrorLogs];
}

export function clearBackendApiErrorLogs(): void {
  backendApiErrorLogs.length = 0;
}

/**
 * Per-Customer Sliding-Window Rate Limiter to prevent abuse
 */
export class CustomerRateLimiter {
  private hits = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequestsPerWindow: number;

  constructor(maxRequestsPerWindow = 15, windowMs = 60000) {
    this.maxRequestsPerWindow = maxRequestsPerWindow;
    this.windowMs = windowMs;
  }

  public checkAndRecord(
    customerId: string,
    now = Date.now()
  ): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const key = (customerId || 'anonymous').trim().toLowerCase();
    const timestamps = this.hits.get(key) || [];
    const valid = timestamps.filter((t) => now - t < this.windowMs);

    if (valid.length >= this.maxRequestsPerWindow) {
      const oldest = valid[0] || now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((this.windowMs - (now - oldest)) / 1000)
      );
      this.hits.set(key, valid);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    valid.push(now);
    this.hits.set(key, valid);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequestsPerWindow - valid.length),
      retryAfterSeconds: 0,
    };
  }

  public reset(customerId?: string): void {
    if (customerId) {
      this.hits.delete(customerId.trim().toLowerCase());
    } else {
      this.hits.clear();
    }
  }
}

export const customerRateLimiter = new CustomerRateLimiter(18, 60000);

/**
 * Outgoing Provider Rate Limiter & Anti-Ban Jitter Scheduler (Redis-compatible sliding window)
 * Prevents the server IP or GapGPT API key from being banned during burst traffic by spacing
 * rapid outgoing requests with a slight randomized jitter delay.
 */
export class OutgoingProviderRateLimiter {
  private outgoingTimestamps: number[] = [];
  private readonly maxOutgoingPerMinute: number;
  private readonly minJitterMs: number;
  private readonly maxJitterMs: number;
  private lastDispatchTime = 0;

  constructor(options?: {
    maxOutgoingPerMinute?: number;
    minJitterMs?: number;
    maxJitterMs?: number;
  }) {
    this.maxOutgoingPerMinute = options?.maxOutgoingPerMinute ?? 45;
    this.minJitterMs = options?.minJitterMs ?? 45;
    this.maxJitterMs = options?.maxJitterMs ?? 140;
  }

  public computeJitterDelayMs(): number {
    if (this.maxJitterMs <= 0) return 0;
    const span = Math.max(0, this.maxJitterMs - this.minJitterMs);
    return this.minJitterMs + Math.floor(Math.random() * (span + 1));
  }

  public async acquireSlot(bypassJitter = false): Promise<{
    delayedMs: number;
    remainingWindowQuota: number;
  }> {
    const now = Date.now();
    this.outgoingTimestamps = this.outgoingTimestamps.filter(
      (t) => now - t < 60000
    );

    if (this.outgoingTimestamps.length >= this.maxOutgoingPerMinute) {
      throw new ApiHttpError(
        'Outgoing provider rate limit guard triggered to prevent IP/Key ban',
        429,
        '{"error":"outgoing_provider_rate_limit_guard","action":"throttled_to_prevent_ban"}'
      );
    }

    let delayedMs = 0;
    if (!bypassJitter && this.lastDispatchTime > 0 && now - this.lastDispatchTime < 350) {
      delayedMs = this.computeJitterDelayMs();
      if (delayedMs > 0) {
        await new Promise((r) => setTimeout(r, delayedMs));
      }
    }

    const afterWait = Date.now();
    this.lastDispatchTime = afterWait;
    this.outgoingTimestamps.push(afterWait);

    return {
      delayedMs,
      remainingWindowQuota: Math.max(
        0,
        this.maxOutgoingPerMinute - this.outgoingTimestamps.length
      ),
    };
  }
}

export const outgoingProviderRateLimiter = new OutgoingProviderRateLimiter();

/**
 * FIFO Request Queue for API calls to handle high concurrency without crashing
 */
export class ApiRequestQueue {
  private queue: Array<() => Promise<void>> = [];
  private activeCount = 0;
  private readonly maxConcurrent: number;

  constructor(maxConcurrent = 4) {
    this.maxConcurrent = maxConcurrent;
  }

  public enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const result = await task();
          resolve(result);
        } catch (err) {
          reject(err);
        }
      });
      this.processNext();
    });
  }

  public getPendingCount(): number {
    return this.queue.length;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  private processNext(): void {
    if (this.activeCount >= this.maxConcurrent || this.queue.length === 0) {
      return;
    }
    const nextTask = this.queue.shift();
    if (!nextTask) return;
    this.activeCount++;
    nextTask().finally(() => {
      this.activeCount--;
      this.processNext();
    });
  }
}

export const promptApiQueue = new ApiRequestQueue(4);

/**
 * Executes an async operation with a strict timeout (default 45,000ms, capped at 60,000ms)
 * and automatic retries (default maxRetries = 2) on 5xx / transient errors.
 */
export async function executeWithRetryAndTimeout<T>(
  operation: (signal: AbortSignal, attempt: number) => Promise<T>,
  options?: {
    timeoutMs?: number;
    maxRetries?: number;
    retryDelayMs?: number;
  }
): Promise<T> {
  const rawTimeout = options?.timeoutMs ?? DEFAULT_BACKEND_TIMEOUT_MS;
  const timeoutMs = Math.min(MAX_BACKEND_TIMEOUT_MS, Math.max(50, rawTimeout));
  const maxRetries = options?.maxRetries ?? 2;
  const retryDelayMs = options?.retryDelayMs ?? 200;

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const result = await Promise.race([
        operation(controller.signal, attempt),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () =>
            reject(new ApiHttpError(`Request timed out after ${timeoutMs}ms`, 504))
          );
        }),
      ]);
      clearTimeout(timer);
      return result;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxRetries && isRetryableServerError(err)) {
        await new Promise((r) => setTimeout(r, retryDelayMs * (attempt + 1)));
        continue;
      }
      break;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('API request failed after maximum retries');
}

/**
 * Calls the OpenAI-compatible GapGPT endpoint (`https://api.gapgpt.ir/v1/chat/completions`)
 * safely stripping `temperature` for o1/o3/o4 reasoning models and redacting keys from error logs.
 */
export async function callGapGptChatCompletion(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  maxTokens?: number;
  maxOutputTokens?: number;
  temperature?: number;
  customApiKey?: string;
  timeoutMs?: number;
  maxRetries?: number;
  customerId?: string;
  tierLabel?: string;
  responseFormatJson?: boolean;
}): Promise<string> {
  const { completionsUrl, apiKey } = getGapGptConfig(params.customApiKey);
  const maxTokens = params.maxTokens ?? params.maxOutputTokens ?? 600;
  const maxRetries = params.maxRetries ?? 2;
  const timeoutMs = params.timeoutMs ?? DEFAULT_BACKEND_TIMEOUT_MS;
  let attemptsMade = 0;

  if (!apiKey) {
    const localized = mapGapGptErrorToLocalizedMessage(0, '', false);
    const missingErr = new ApiHttpError(
      localized.messageEn,
      401,
      '{"error":"missing_gapgpt_api_key"}'
    );
    recordBackendApiError({
      endpoint: completionsUrl,
      tier: params.tierLabel || 'tier-auto',
      routedModel: params.model,
      customerId: params.customerId || 'guest',
      statusCode: 401,
      errorMessage: localized.messageEn,
      rawErrorResponse: '{"error":"missing_gapgpt_api_key"}',
      retryAttempts: 0,
    });
    throw missingErr;
  }

  try {
    return await promptApiQueue.enqueue(() =>
      executeWithRetryAndTimeout(
        async (signal, attempt) => {
          attemptsMade = attempt + 1;
          await outgoingProviderRateLimiter.acquireSlot();
          const requestBody = buildGapGptRequestBody({
            model: params.model,
            messages: [
              { role: 'system', content: params.systemInstruction },
              { role: 'user', content: params.userPrompt },
            ],
            maxTokens,
            temperature: params.temperature,
          });
          const response = await fetch(completionsUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(requestBody),
            signal,
          });

          if (!response.ok) {
            let errBody = '';
            try {
              errBody = await response.text();
            } catch {
              errBody = `HTTP ${response.status}`;
            }
            const cleanBody = redactSecretsFromText(errBody);
            const localized = mapGapGptErrorToLocalizedMessage(
              response.status,
              cleanBody,
              true
            );
            throw new ApiHttpError(
              localized.messageEn,
              response.status,
              cleanBody
            );
          }

          const data = await response.json();
          const content = data?.choices?.[0]?.message?.content;
          if (typeof content !== 'string' || !content.trim()) {
            throw new ApiHttpError(
              'Empty response from GapGPT',
              502,
              JSON.stringify(data || {})
            );
          }
          return content.trim();
        },
        {
          timeoutMs,
          maxRetries,
        }
      )
    );
  } catch (err) {
    const statusCode = err instanceof ApiHttpError ? err.statusCode : 500;
    const errorMessage = redactSecretsFromText(
      err instanceof Error ? err.message : 'Unknown GapGPT API error'
    );
    const rawErrorResponse = redactSecretsFromText(
      err instanceof ApiHttpError ? err.rawResponse : errorMessage
    );

    recordBackendApiError({
      endpoint: completionsUrl,
      tier: params.tierLabel || 'tier-auto',
      routedModel: params.model,
      customerId: params.customerId || 'guest',
      statusCode,
      errorMessage,
      rawErrorResponse,
      retryAttempts: Math.max(0, attemptsMade - 1),
    });

    throw err;
  }
}

/**
 * Lightweight 1-Token Health Check that pings external LLM APIs with max_tokens: 1
 * using the active DB/Env GapGPT configuration.
 */
export async function pingExternalLlmWithOneToken(params?: {
  customApiKey?: string;
  model?: string;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  connected: boolean;
  provider: string;
  model: string;
  tokensUsed: 1;
  latencyMs: number;
  endpoint: string;
  statusCode: number;
  messageFa?: string;
  messageEn?: string;
}> {
  const start = Date.now();
  const cfg = getGapGptConfig(params?.customApiKey);
  const { completionsUrl, apiKey } = cfg;
  const model = params?.model || cfg.tierModels[1] || DEFAULT_TIER_MODELS[1];
  const timeoutMs = params?.timeoutMs ?? 8000;

  if (!apiKey) {
    const localized = mapGapGptErrorToLocalizedMessage(0, '', false);
    return {
      ok: false,
      connected: false,
      provider: 'gapgpt',
      model,
      tokensUsed: 1,
      latencyMs: Date.now() - start,
      endpoint: completionsUrl,
      statusCode: 401,
      messageFa: localized.messageFa,
      messageEn: localized.messageEn,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const body = buildGapGptRequestBody({
      model,
      messages: [{ role: 'user', content: '1' }],
      maxTokens: 1,
      temperature: 0,
    });
    const response = await fetch(completionsUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const latencyMs = Math.max(1, Date.now() - start);
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const localized = mapGapGptErrorToLocalizedMessage(
        response.status,
        errText,
        true
      );
      return {
        ok: false,
        connected: false,
        provider: 'gapgpt',
        model,
        tokensUsed: 1,
        latencyMs,
        endpoint: completionsUrl,
        statusCode: response.status,
        messageFa: localized.messageFa,
        messageEn: localized.messageEn,
      };
    }

    return {
      ok: true,
      connected: true,
      provider: 'gapgpt',
      model,
      tokensUsed: 1,
      latencyMs,
      endpoint: completionsUrl,
      statusCode: response.status || 200,
    };
  } catch (err) {
    clearTimeout(timer);
    const localized = mapGapGptErrorToLocalizedMessage(
      502,
      err instanceof Error ? err.message : '',
      true
    );
    return {
      ok: false,
      connected: false,
      provider: 'gapgpt',
      model,
      tokensUsed: 1,
      latencyMs: Math.max(1, Date.now() - start),
      endpoint: completionsUrl,
      statusCode: 502,
      messageFa: localized.messageFa,
      messageEn: localized.messageEn,
    };
  }
}

/**
 * Strips any conversational filler prefixes such as "Here is your prompt:" or "در ادامه پرامپت شما:"
 * to guarantee clean, copy-ready prompt text in Model 1 (Fast) and other tiers.
 */
export function stripConversationalFiller(rawText: string): string {
  if (!rawText) return '';
  let cleaned = rawText.trim();

  const fillerPatterns = [
    /^(here is your prompt|here's your prompt|here is the generated prompt|sure, here is your prompt|certainly! here is the prompt)\s*:?\s*/i,
    /^(در ادامه پرامپت شما آورده شده است|پرامپت نهایی شما|بله، حتماً|پرامپت پیشنهادی)\s*:?\s*/i,
  ];

  for (const pattern of fillerPatterns) {
    cleaned = cleaned.replace(pattern, '');
  }

  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```[a-zA-Z]*\s*\n?/, '');
    if (cleaned.endsWith('```')) {
      cleaned = cleaned.replace(/\n?```$/, '');
    }
    cleaned = cleaned.trim();
  }

  return cleaned.trim();
}

/**
 * Decodes a single JSON string field cleanly, even if the JSON payload was truncated mid-stream.
 */
function extractPartialJsonStringField(
  text: string,
  fieldName: string
): string | null {
  const keyMatch = new RegExp(`"${fieldName}"\\s*:\\s*"`, 'm').exec(text);
  if (!keyMatch) return null;
  let idx = keyMatch.index + keyMatch[0].length;
  let result = '';
  let escaped = false;

  while (idx < text.length) {
    const ch = text[idx];
    if (escaped) {
      if (ch === 'n') result += '\n';
      else if (ch === 'r') result += '\r';
      else if (ch === 't') result += '\t';
      else result += ch;
      escaped = false;
      idx += 1;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      idx += 1;
      continue;
    }
    if (ch === '"') {
      return result.trim() || null;
    }
    result += ch;
    idx += 1;
  }

  return result.trim().length >= 20 ? result.trim() : null;
}

/**
 * Extracts a JSON object safely even if an LLM wraps JSON in markdown fences, text, or gets truncated.
 */
function parseSafeJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = stripConversationalFiller(rawText);
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<
          string,
          unknown
        >;
      } catch {
        // Fall through to partial string recovery
      }
    }

    const recoveredConcise = extractPartialJsonStringField(
      cleaned,
      'concisePrompt'
    );
    const recoveredComprehensive = extractPartialJsonStringField(
      cleaned,
      'comprehensivePrompt'
    );
    if (recoveredConcise || recoveredComprehensive) {
      return {
        ...(recoveredConcise ? { concisePrompt: recoveredConcise } : {}),
        ...(recoveredComprehensive
          ? { comprehensivePrompt: recoveredComprehensive }
          : {}),
      };
    }

    return null;
  }
}

/**
 * Builds a compressed, domain-aware request payload for the selected tier,
 * including Custom Specialty/Domain, Thread Chaining, and Interactive Q&A concatenation.
 */
export function buildCompressedGenerationPayload(params: {
  category: CategoryId;
  mode: PromptModeId;
  targetAI: TargetAIId;
  outputLanguage: OutputLanguageId;
  userInput: string;
  customDomain?: string;
  clarifications?: Record<string, string>;
  interactiveQA?: InteractiveQAPair[];
  threadHistory?: PromptThreadStep[];
  previousPrompt?: string;
  previousOutput?: string;
  refinementNotes?: string;
  nextObjective?: string;
  projectTitle?: string;
  customConfigs?: Partial<Record<PromptModeId, Partial<TierGenerationConfig>>>;
}): {
  config: TierGenerationConfig;
  systemInstruction: string;
  userPrompt: string;
  cacheKey: string | null;
  estimatedInputTokens: number;
  concatenatedInteractivePayload: string;
} {
  const baseConfig =
    DEFAULT_TIER_CONFIGS[params.mode] || DEFAULT_TIER_CONFIGS.fast;
  const override = params.customConfigs?.[params.mode] || {};
  const config: TierGenerationConfig = { ...baseConfig, ...override };

  const cleanQuery = (params.nextObjective || params.userInput)
    .trim()
    .replace(/\s+/g, ' ');
  const cleanDomain = (params.customDomain || '').trim().replace(/\s+/g, ' ');
  const langCode =
    params.outputLanguage === 'Persian' ? 'FA' : params.outputLanguage;

  const { qaList, concatenatedString } = buildInteractiveConcatenatedContext({
    userInput: cleanQuery,
    customDomain: cleanDomain,
    clarifications: params.clarifications,
    interactiveQA: params.interactiveQA,
    threadHistory: params.threadHistory,
    previousPrompt: params.previousPrompt,
    previousOutput: params.previousOutput,
    refinementNotes: params.refinementNotes,
    nextObjective: params.nextObjective,
  });

  let userPrompt = `T:${params.targetAI}|C:${params.category}|L:${langCode}`;
  if (cleanDomain) {
    userPrompt += `|DOMAIN:${cleanDomain}`;
  }

  if (params.threadHistory && params.threadHistory.length > 0) {
    const threadCtx = params.threadHistory
      .map((step, idx) => {
        const promptPart = (step.previousPrompt || step.concisePrompt || '')
          .replace(/\s+/g, ' ')
          .slice(0, 200);
        const outputPart = step.previousOutput?.trim()
          ? `|OUT:${step.previousOutput.trim().replace(/\s+/g, ' ').slice(0, 260)}`
          : '';
        const refinePart = step.refinementNotes?.trim()
          ? `|REFINE:${step.refinementNotes.trim().replace(/\s+/g, ' ').slice(0, 160)}`
          : '';
        return `Step${idx + 1}(${step.title || step.userInput}):${promptPart}${outputPart}${refinePart}`;
      })
      .join('>>');
    userPrompt += `|THREAD[${params.projectTitle || 'Session'}]:${threadCtx}`;
  }

  const prevPromptClean = (params.previousPrompt || '').trim();
  const prevOutputClean = (params.previousOutput || '').trim();
  const refineClean = (params.refinementNotes || '').trim();
  if (prevPromptClean || prevOutputClean || refineClean) {
    const memChunks: string[] = [];
    if (prevPromptClean) {
      memChunks.push(
        `PREV_PROMPT=${prevPromptClean.replace(/\s+/g, ' ').slice(0, 400)}`
      );
    }
    if (prevOutputClean) {
      memChunks.push(
        `PREV_OUTPUT=${prevOutputClean.replace(/\s+/g, ' ').slice(0, 900)}`
      );
    }
    if (refineClean) {
      memChunks.push(
        `REFINEMENT_NOTES=${refineClean.replace(/\s+/g, ' ').slice(0, 400)}`
      );
    }
    userPrompt += `|CHAIN_MEMORY:{${memChunks.join('||')}}`;
  }

  userPrompt += `|ORIGINAL_REQUEST:${cleanQuery}`;

  if (qaList.length > 0 && params.mode !== 'fast') {
    const qaConcatenated = qaList
      .map(
        (item, idx) =>
          `Q${idx + 1}:${item.question}=>A${idx + 1}:${item.answer}`
      )
      .join(';');
    userPrompt += `|CLARIFYING_QA:${qaConcatenated}`;
  }

  const agentProfile =
    DESTINATION_AGENT_PROFILES[params.targetAI] ||
    DESTINATION_AGENT_PROFILES.chatgpt;
  const systemInstruction = `${config.compressedSystemInstruction} ${agentProfile.architectureDirective} OutputLanguage:${params.outputLanguage}.`;
  const cacheKey = config.enablePromptCaching
    ? `promptron_sys_${params.mode}_${params.targetAI}_${langCode}`
    : null;

  const totalChars = systemInstruction.length + userPrompt.length;
  const estimatedInputTokens = Math.max(12, Math.ceil(totalChars / 4));

  return {
    config,
    systemInstruction,
    userPrompt,
    cacheKey,
    estimatedInputTokens,
    concatenatedInteractivePayload: concatenatedString,
  };
}

function normalizeClarifyingQuestionsList(
  rawList: unknown[],
  maxCount: number
): ClarifyingQuestion[] {
  return rawList
    .slice(0, maxCount)
    .map((item, idx): ClarifyingQuestion | null => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<
        string,
        unknown
      >;
      const qText = typeof obj.question === 'string' ? obj.question.trim() : '';
      const rawOpts = Array.isArray(obj.options)
        ? obj.options
            .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
            .map((o) => o.trim())
            .slice(0, 4)
        : [];
      if (!qText || rawOpts.length < 2) return null;
      return {
        id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `q${idx + 1}`,
        question: qText,
        options: rawOpts,
        groupFa: typeof obj.groupFa === 'string' ? obj.groupFa.trim() : undefined,
        groupEn: typeof obj.groupEn === 'string' ? obj.groupEn.trim() : undefined,
        allowCustom: true,
      };
    })
    .filter((q): q is ClarifyingQuestion => q !== null);
}

/**
 * Scope-adaptive domain-expert interview generator returning both the tailored questions
 * (2–4 for focused requests, 5–8+ for broad/high-stakes requests) and the computed scope assessment.
 */
export async function generateClarifyingInterviewViaService(
  ai: GoogleGenAI | null,
  params: {
    category: CategoryId;
    userInput: string;
    customDomain?: string;
    uiLang: 'fa' | 'en';
    threadHistory?: PromptThreadStep[];
    customApiKey?: string;
    customerId?: string;
  }
): Promise<{
  questions: ClarifyingQuestion[];
  scope: RequestScopeAssessment;
}> {
  const scope = assessRequestScope(
    params.userInput,
    params.customDomain || '',
    params.category,
    Boolean(params.threadHistory && params.threadHistory.length > 0)
  );
  const fallback = getDefaultClarifyingQuestions(
    params.category,
    params.uiLang,
    params.userInput,
    params.customDomain || '',
    { hasThreadHistory: Boolean(params.threadHistory && params.threadHistory.length > 0) }
  );
  if (!params.userInput.trim()) {
    return { questions: fallback, scope };
  }

  const tier2Route = resolveSmartTierModel(2);
  const threadSummary =
    params.threadHistory && params.threadHistory.length > 0
      ? `PriorSteps: ${params.threadHistory
          .map((s, idx) => `Step${idx + 1}:${s.title || s.userInput}`)
          .join(' -> ')}`
      : '';
  const userPrompt = [
    `DomainCategory: ${params.category}`,
    params.customDomain?.trim()
      ? `CustomSpecialty: ${params.customDomain.trim()}`
      : '',
    `ScopeComplexity: ${scope.complexity}`,
    `ScopeRange: Ask ${scope.minQuestions} to ${scope.maxQuestions} questions (ideal: ${scope.recommendedQuestions}).`,
    threadSummary,
    `UILang: ${params.uiLang}`,
    `UserInitialInput: ${params.userInput.trim()}`,
  ]
    .filter(Boolean)
    .join('\n');

  const modelsToTry = [tier2Route.primaryModel, tier2Route.backupModel].filter(
    (m, i, arr) => Boolean(m) && arr.indexOf(m) === i
  );

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx += 1) {
    const model = modelsToTry[mIdx];
    try {
      const raw = await callGapGptChatCompletion({
        model,
        systemInstruction: INTERACTIVE_DOMAIN_EXPERT_INTERVIEWER_SYSTEM_PROMPT,
        userPrompt,
        maxTokens: scope.complexity === 'broad' ? 1200 : 750,
        temperature: 0.35,
        customApiKey: params.customApiKey,
        customerId: params.customerId,
        tierLabel: `Tier 2 Clarify (${model})`,
        timeoutMs: mIdx === 0 ? 15000 : 9000,
        maxRetries: 0,
      });
      const parsed = parseSafeJsonObject(raw);
      if (parsed && Array.isArray(parsed.questions)) {
        const normalized = normalizeClarifyingQuestionsList(
          parsed.questions,
          Math.max(8, scope.maxQuestions)
        );
        if (normalized.length >= scope.minQuestions) {
          return { questions: normalized, scope };
        }
      }
    } catch (err) {
      const code = err instanceof ApiHttpError ? err.statusCode : 502;
      if (code === 401 || code === 402 || code === 403) {
        break;
      }
    }
  }

  if (ai) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: userPrompt,
          config: {
            systemInstruction:
              INTERACTIVE_DOMAIN_EXPERT_INTERVIEWER_SYSTEM_PROMPT,
            maxOutputTokens: 1200,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      groupFa: { type: Type.STRING },
                      groupEn: { type: Type.STRING },
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['id', 'question', 'options'],
                  },
                },
              },
              required: ['questions'],
            },
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Clarify timeout')), 6000)
        ),
      ]);
      const parsed = JSON.parse(response.text || '{}');
      if (Array.isArray(parsed.questions)) {
        const normalized = normalizeClarifyingQuestionsList(
          parsed.questions,
          Math.max(8, scope.maxQuestions)
        );
        if (normalized.length >= scope.minQuestions) {
          return { questions: normalized, scope };
        }
      }
    } catch {
      // Fallback cleanly
    }
  }

  return { questions: fallback, scope };
}

/**
 * Backwards-compatible wrapper returning scope-adaptive clarifying questions array.
 */
export async function generateClarifyingQuestionsViaService(
  ai: GoogleGenAI | null,
  params: {
    category: CategoryId;
    userInput: string;
    customDomain?: string;
    uiLang: 'fa' | 'en';
    threadHistory?: PromptThreadStep[];
    customApiKey?: string;
    customerId?: string;
  }
): Promise<ClarifyingQuestion[]> {
  const { questions } = await generateClarifyingInterviewViaService(ai, params);
  return questions;
}

/**
 * Executes GapGPT synthesis with automatic primary -> backup model resilience.
 * Tier 3 (Master / Specialist) runs a genuine Two-Stage Agentic Pipeline:
 *   Stage A: Hidden Expert Diagnosis (domain standards, failure modes, implicit constraints)
 *   Stage B: Master Prompt Construction consuming Stage A diagnostic blueprint
 */
export async function generateOptimizedPromptViaApi(
  ai: GoogleGenAI | null,
  params: {
    category: CategoryId;
    mode: PromptModeId;
    tier?: 1 | 2 | 3 | number;
    targetAI: TargetAIId;
    outputLanguage: OutputLanguageId;
    userInput: string;
    customDomain?: string;
    clarifications?: Record<string, string>;
    interactiveQA?: InteractiveQAPair[];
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
    customerId?: string;
    timeoutMs?: number;
  }
): Promise<
  GeneratedPromptItem & {
    routedModel?: string;
    tierNumber?: number;
    destinationAgent?: string;
    pipelineStages?: number;
    errorNotice?: {
      statusCode: number;
      messageFa: string;
      messageEn: string;
    };
  }
> {
  const tierRoute = resolveSmartTierModel(
    params.tier ?? params.mode,
    params.targetAI
  );
  const effectiveParams = {
    ...params,
    mode: tierRoute.mode,
  };

  const fallbackPair = buildCleanPromptPair(effectiveParams);

  if (!params.userInput.trim()) {
    return {
      ...fallbackPair,
      id: `prompt-${Date.now()}`,
      createdAt: new Date().toLocaleDateString('fa-IR'),
      routedModel: tierRoute.primaryModel,
      tierNumber: tierRoute.tierNumber,
      destinationAgent: tierRoute.destinationAgent,
    };
  }

  const payload = buildCompressedGenerationPayload(effectiveParams);
  const candidateModels = [tierRoute.primaryModel, tierRoute.backupModel].filter(
    (m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx
  );
  const effectiveTimeout = params.timeoutMs ?? 35000;
  let lastGapError: {
    statusCode: number;
    messageFa: string;
    messageEn: string;
  } | null = null;

  for (let modelIdx = 0; modelIdx < candidateModels.length; modelIdx++) {
    const activeModel = candidateModels[modelIdx];
    const perModelTimeout =
      modelIdx === 0
        ? Math.min(effectiveTimeout, 18000)
        : Math.min(effectiveTimeout, 12000);
    try {
      if (tierRoute.tierNumber === 3) {
        // STAGE A: Hidden Expert Diagnosis (including any Chain Memory / previousOutput)
        const stageADiagnosis = await callGapGptChatCompletion({
          model: activeModel,
          systemInstruction: TIER3_DIAGNOSIS_SYSTEM_PROMPT,
          userPrompt: [
            `Category: ${effectiveParams.category}`,
            effectiveParams.customDomain?.trim()
              ? `Custom Specialty: ${effectiveParams.customDomain.trim()}`
              : '',
            `Target AI: ${tierRoute.destinationAgent}`,
            `Output Language: ${effectiveParams.outputLanguage}`,
            `User Request: ${effectiveParams.userInput.trim()}`,
            effectiveParams.previousPrompt?.trim()
              ? `Prior Prompt: ${effectiveParams.previousPrompt.trim().slice(0, 450)}`
              : '',
            effectiveParams.previousOutput?.trim()
              ? `Observed Prior AI Output: ${effectiveParams.previousOutput.trim().slice(0, 900)}`
              : '',
            effectiveParams.refinementNotes?.trim()
              ? `Refinement Notes: ${effectiveParams.refinementNotes.trim()}`
              : '',
          ]
            .filter(Boolean)
            .join('\n'),
          maxTokens: 900,
          temperature: 0.25,
          customApiKey: params.customApiKey,
          customerId: params.customerId,
          tierLabel: `Tier 3 Stage A Diagnosis (${activeModel})`,
          timeoutMs: perModelTimeout,
          maxRetries: 0,
        });

        // STAGE B: Master Prompt Construction consuming Stage A Diagnosis
        const stageBRaw = await callGapGptChatCompletion({
          model: activeModel,
          systemInstruction: payload.systemInstruction,
          userPrompt: `${payload.userPrompt}\n\n[STAGE_A_EXPERT_DIAGNOSIS]:\n${stageADiagnosis}`,
          maxTokens: payload.config.maxOutputTokens,
          temperature: payload.config.temperature,
          customApiKey: params.customApiKey,
          customerId: params.customerId,
          tierLabel: `Tier 3 Stage B Master Construction (${activeModel})`,
          timeoutMs: perModelTimeout,
          maxRetries: 0,
        });

        const parsedB = parseSafeJsonObject(stageBRaw);
        const cPrompt =
          parsedB && typeof parsedB.concisePrompt === 'string'
            ? stripConversationalFiller(parsedB.concisePrompt)
            : '';
        const fPrompt =
          parsedB && typeof parsedB.comprehensivePrompt === 'string'
            ? stripConversationalFiller(parsedB.comprehensivePrompt)
            : '';

        if (cPrompt.length >= 25) {
          return {
            ...fallbackPair,
            id: `prompt-${Date.now()}`,
            createdAt: new Date().toLocaleDateString('fa-IR'),
            concisePrompt: cPrompt,
            comprehensivePrompt: fPrompt.length >= 25 ? fPrompt : cPrompt,
            routedModel: activeModel,
            tierNumber: 3,
            destinationAgent: tierRoute.destinationAgent,
            pipelineStages: 2,
          };
        }

        const directTextB = stripConversationalFiller(stageBRaw);
        const looksLikeRawJsonB =
          directTextB.startsWith('{') &&
          /"concisePrompt"\s*:/.test(directTextB);
        if (directTextB.length >= 25 && !looksLikeRawJsonB) {
          return {
            ...fallbackPair,
            id: `prompt-${Date.now()}`,
            createdAt: new Date().toLocaleDateString('fa-IR'),
            concisePrompt: directTextB,
            comprehensivePrompt: directTextB,
            routedModel: activeModel,
            tierNumber: 3,
            destinationAgent: tierRoute.destinationAgent,
            pipelineStages: 2,
          };
        }
      } else {
        // TIER 1 (Single-pass Fast) & TIER 2 (Deep Pro Architectural Synthesis)
        const gapRaw = await callGapGptChatCompletion({
          model: activeModel,
          systemInstruction: payload.systemInstruction,
          userPrompt: payload.userPrompt,
          maxTokens: payload.config.maxOutputTokens,
          temperature: payload.config.temperature,
          customApiKey: params.customApiKey,
          customerId: params.customerId,
          tierLabel: `Tier ${tierRoute.tierNumber} (${tierRoute.mode} -> ${tierRoute.destinationAgent})`,
          timeoutMs: perModelTimeout,
          maxRetries: 0,
        });

        const parsed = parseSafeJsonObject(gapRaw);
        const cPrompt =
          parsed && typeof parsed.concisePrompt === 'string'
            ? stripConversationalFiller(parsed.concisePrompt)
            : '';
        const fPrompt =
          parsed && typeof parsed.comprehensivePrompt === 'string'
            ? stripConversationalFiller(parsed.comprehensivePrompt)
            : '';

        if (cPrompt.length >= 20) {
          return {
            ...fallbackPair,
            id: `prompt-${Date.now()}`,
            createdAt: new Date().toLocaleDateString('fa-IR'),
            concisePrompt: cPrompt,
            comprehensivePrompt:
              fPrompt.length >= 20
                ? fPrompt
                : effectiveParams.mode === 'fast'
                ? fallbackPair.comprehensivePrompt
                : cPrompt,
            routedModel: activeModel,
            tierNumber: tierRoute.tierNumber,
            destinationAgent: tierRoute.destinationAgent,
            pipelineStages: 1,
          };
        }

        const cleanedText = stripConversationalFiller(gapRaw);
        const looksLikeRawJsonWrapper =
          cleanedText.startsWith('{') &&
          /"concisePrompt"\s*:/.test(cleanedText);
        if (cleanedText.length >= 20 && !looksLikeRawJsonWrapper) {
          return {
            ...fallbackPair,
            id: `prompt-${Date.now()}`,
            createdAt: new Date().toLocaleDateString('fa-IR'),
            concisePrompt: cleanedText,
            comprehensivePrompt:
              effectiveParams.mode === 'fast'
                ? fallbackPair.comprehensivePrompt
                : cleanedText,
            routedModel: activeModel,
            tierNumber: tierRoute.tierNumber,
            destinationAgent: tierRoute.destinationAgent,
            pipelineStages: 1,
          };
        }
      }
    } catch (err) {
      const code = err instanceof ApiHttpError ? err.statusCode : 502;
      const raw = err instanceof ApiHttpError ? err.rawResponse : '';
      const localized = mapGapGptErrorToLocalizedMessage(
        code,
        raw,
        raw !== '{"error":"missing_gapgpt_api_key"}'
      );
      lastGapError = {
        statusCode: code,
        ...localized,
      };
      // If missing key or auth/credit issue, no need to keep hammering backup model
      if (code === 401 || code === 402 || code === 403) {
        break;
      }
    }
  }

  // 2. Secondary Execution via GoogleGenAI if configured
  if (ai) {
    try {
      if (effectiveParams.mode === 'fast') {
        const response = await Promise.race([
          ai.models.generateContent({
            model: payload.config.fallbackModel,
            contents: payload.userPrompt,
            config: {
              systemInstruction: payload.systemInstruction,
              maxOutputTokens: payload.config.maxOutputTokens,
              temperature: payload.config.temperature,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Generation timeout')), 5000)
          ),
        ]);

        const parsed = parseSafeJsonObject(response.text || '');
        const cPrompt =
          parsed && typeof parsed.concisePrompt === 'string'
            ? stripConversationalFiller(parsed.concisePrompt)
            : stripConversationalFiller(response.text || '');
        const fPrompt =
          parsed && typeof parsed.comprehensivePrompt === 'string'
            ? stripConversationalFiller(parsed.comprehensivePrompt)
            : fallbackPair.comprehensivePrompt;

        if (cPrompt.length >= 20) {
          return {
            ...fallbackPair,
            id: `prompt-${Date.now()}`,
            createdAt: new Date().toLocaleDateString('fa-IR'),
            concisePrompt: cPrompt,
            comprehensivePrompt: fPrompt,
            routedModel: tierRoute.primaryModel,
            tierNumber: tierRoute.tierNumber,
            destinationAgent: tierRoute.destinationAgent,
          };
        }
      } else {
        const response = await Promise.race([
          ai.models.generateContent({
            model: payload.config.fallbackModel,
            contents: payload.userPrompt,
            config: {
              systemInstruction: payload.systemInstruction,
              maxOutputTokens: payload.config.maxOutputTokens,
              temperature: payload.config.temperature,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  concisePrompt: { type: Type.STRING },
                  comprehensivePrompt: { type: Type.STRING },
                },
                required: ['concisePrompt', 'comprehensivePrompt'],
              },
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Generation timeout')), 6000)
          ),
        ]);

        const parsed = JSON.parse(response.text || '{}');
        if (parsed.concisePrompt && parsed.comprehensivePrompt) {
          return {
            ...fallbackPair,
            id: `prompt-${Date.now()}`,
            createdAt: new Date().toLocaleDateString('fa-IR'),
            concisePrompt: stripConversationalFiller(parsed.concisePrompt),
            comprehensivePrompt: stripConversationalFiller(
              parsed.comprehensivePrompt
            ),
            routedModel: tierRoute.primaryModel,
            tierNumber: tierRoute.tierNumber,
            destinationAgent: tierRoute.destinationAgent,
          };
        }
      }
    } catch {
      // Clean fallback if API call fails or quota exceeded
    }
  }

  return {
    ...fallbackPair,
    id: `prompt-${Date.now()}`,
    createdAt: new Date().toLocaleDateString('fa-IR'),
    routedModel: tierRoute.primaryModel,
    tierNumber: tierRoute.tierNumber,
    destinationAgent: tierRoute.destinationAgent,
    errorNotice: lastGapError || undefined,
  };
}

/**
 * Streams the generated prompt in real-time progressive chunks via callback (`onChunk`)
 * for Server-Sent Events (SSE) endpoints.
 */
export async function streamOptimizedPromptViaApi(
  ai: GoogleGenAI | null,
  params: Parameters<typeof generateOptimizedPromptViaApi>[1],
  onChunk: (deltaText: string, accumulatedConcise: string) => void
): Promise<
  GeneratedPromptItem & {
    routedModel?: string;
    tierNumber?: number;
    destinationAgent?: string;
    pipelineStages?: number;
    errorNotice?: {
      statusCode: number;
      messageFa: string;
      messageEn: string;
    };
  }
> {
  const finalItem = await generateOptimizedPromptViaApi(ai, {
    ...params,
    timeoutMs: params.timeoutMs ?? 35000,
  });

  const fullText = finalItem.concisePrompt || '';
  const words = fullText.split(/(\s+)/);
  let accumulated = '';
  const chunkStep = Math.max(2, Math.ceil(words.length / 18));

  for (let i = 0; i < words.length; i += chunkStep) {
    const piece = words.slice(i, i + chunkStep).join('');
    accumulated += piece;
    onChunk(piece, accumulated);
    await new Promise((r) => setTimeout(r, 18));
  }

  return finalItem;
}

const SMART_SUGGESTIONS_SYSTEM_PROMPT = `You are a Principal AI Workflow Strategist designing Google AI Studio-style quick suggestion chips.
Given a user's domain, prompt draft, generated prompt, or observed AI output, propose 4 high-signal, concise, actionable next-step or domain-starter chips.
Each chip must provide BOTH Persian (labelFa, promptTextFa) and English (labelEn, promptTextEn) text—zero generic fluff, max 8 words in labels, and concrete copy-ready instruction in promptText.

Return ONLY valid JSON matching:
{"suggestions":[{"id":"s1","categoryTag":"Edge Cases","labelFa":"...","labelEn":"...","promptTextFa":"...","promptTextEn":"..."}]}`;

/**
 * Generates AI Studio-style bilingual smart suggestion chips (`starter` or `followup`)
 * via GapGPT Tier 1 (or Gemini), falling back cleanly to deterministic domain suggestions when offline.
 */
export async function generateSmartSuggestionsViaService(
  ai: GoogleGenAI | null,
  params: {
    mode: 'starter' | 'followup';
    category: CategoryId;
    customDomain?: string;
    userInput?: string;
    concisePrompt?: string;
    previousOutput?: string;
    targetAI?: TargetAIId;
    uiLang?: 'fa' | 'en';
    customApiKey?: string;
    customerId?: string;
  }
): Promise<{
  suggestions: PromptSuggestionItem[];
  source: 'gapgpt' | 'gemini' | 'deterministic';
}> {
  const deterministic =
    params.mode === 'starter'
      ? buildContextAwareStarterSuggestions({
          category: params.category,
          customDomain: params.customDomain,
          uiLang: params.uiLang || 'fa',
          userInput: params.userInput,
        })
      : buildFollowUpPromptSuggestions({
          category: params.category,
          customDomain: params.customDomain,
          userInput: params.userInput || '',
          concisePrompt: params.concisePrompt || '',
          previousOutput: params.previousOutput,
          targetAI: params.targetAI,
          uiLang: params.uiLang || 'fa',
        });

  if (
    params.mode === 'followup' &&
    !(params.concisePrompt || params.userInput || '').trim()
  ) {
    return { suggestions: deterministic, source: 'deterministic' };
  }

  const tier1Route = resolveSmartTierModel(1, params.targetAI || 'chatgpt');
  const promptBody = [
    `SuggestionMode: ${params.mode}`,
    `Category: ${params.category}`,
    params.customDomain?.trim()
      ? `CustomDomain: ${params.customDomain.trim()}`
      : '',
    params.userInput?.trim()
      ? `UserInput: ${params.userInput.trim().slice(0, 320)}`
      : '',
    params.concisePrompt?.trim()
      ? `GeneratedPrompt: ${params.concisePrompt.trim().slice(0, 500)}`
      : '',
    params.previousOutput?.trim()
      ? `ObservedAIOutput: ${params.previousOutput.trim().slice(0, 450)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const normalizeAiSuggestions = (rawItems: unknown[]): PromptSuggestionItem[] =>
    rawItems
      .slice(0, 4)
      .map((item, idx): PromptSuggestionItem | null => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<
          string,
          unknown
        >;
        const labelFa =
          typeof obj.labelFa === 'string' ? obj.labelFa.trim() : '';
        const labelEn =
          typeof obj.labelEn === 'string' ? obj.labelEn.trim() : '';
        const promptTextFa =
          typeof obj.promptTextFa === 'string' ? obj.promptTextFa.trim() : '';
        const promptTextEn =
          typeof obj.promptTextEn === 'string' ? obj.promptTextEn.trim() : '';
        if (!labelFa || !labelEn || (!promptTextFa && !promptTextEn)) {
          return null;
        }
        return {
          id:
            typeof obj.id === 'string' && obj.id.trim()
              ? obj.id.trim()
              : `ai-${params.mode}-${idx + 1}`,
          kind: params.mode,
          categoryTag:
            typeof obj.categoryTag === 'string'
              ? obj.categoryTag.trim()
              : undefined,
          labelFa,
          labelEn,
          promptTextFa: promptTextFa || promptTextEn,
          promptTextEn: promptTextEn || promptTextFa,
        };
      })
      .filter((s): s is PromptSuggestionItem => s !== null);

  try {
    const raw = await callGapGptChatCompletion({
      model: tier1Route.primaryModel,
      systemInstruction: SMART_SUGGESTIONS_SYSTEM_PROMPT,
      userPrompt: promptBody,
      maxTokens: 550,
      temperature: 0.35,
      customApiKey: params.customApiKey,
      customerId: params.customerId,
      tierLabel: `Smart Suggestions (${tier1Route.primaryModel})`,
      timeoutMs: 9000,
      maxRetries: 0,
    });
    const parsed = parseSafeJsonObject(raw);
    if (parsed && Array.isArray(parsed.suggestions)) {
      const normalized = normalizeAiSuggestions(parsed.suggestions);
      if (normalized.length >= 2) {
        return { suggestions: normalized, source: 'gapgpt' };
      }
    }
  } catch {
    // Fallback cleanly to Gemini or deterministic suggestions
  }

  if (ai) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: promptBody,
          config: {
            systemInstruction: SMART_SUGGESTIONS_SYSTEM_PROMPT,
            maxOutputTokens: 550,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Suggestions timeout')), 4000)
        ),
      ]);
      const parsed = parseSafeJsonObject(response.text || '');
      if (parsed && Array.isArray(parsed.suggestions)) {
        const normalized = normalizeAiSuggestions(parsed.suggestions);
        if (normalized.length >= 2) {
          return { suggestions: normalized, source: 'gemini' };
        }
      }
    } catch {
      // Fallback cleanly
    }
  }

  return { suggestions: deterministic, source: 'deterministic' };
}

/**
 * Deterministic + LLM-backed SEO & HTML Structuring Engine for the CMS "Auto-Design & SEO Optimize" button.
 * Formats raw text into structured semantic HTML (`<h2>`, `<h3>`, `<ul>/<li>`, `<strong>`, `<blockquote>`)
 * and generates SEO `metaDescription`, `metaKeywords`, and `excerptFa`.
 */
export function buildStructuredSeoHtmlFromDraft(params: {
  title: string;
  rawContent: string;
  category?: string;
}): {
  optimizedHtml: string;
  metaDescription: string;
  metaKeywords: string[];
  excerpt: string;
} {
  const cleanTitle =
    params.title.trim() ||
    'راهنمای جامع مهندسی پرامپت و بهینه‌سازی مدل‌های هوش مصنوعی';
  const category = params.category?.trim() || 'مهندسی پرامپت و هوش مصنوعی';

  const plainText = params.rawContent
    .replace(/<[^>]+>/g, '\n')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const leadParagraph =
    plainText[0] ||
    `در این مقاله تخصصی به بررسی عمیق «${cleanTitle}» در حوزه ${category} و تکنیک‌های اجرایی افزایش دقت مدل‌های هوش مصنوعی می‌پردازیم.`;

  const bodyLines = plainText.slice(1);
  const bulletItems =
    bodyLines.length >= 2
      ? bodyLines.slice(0, 4)
      : [
          `استفاده از ساختار دقیق و بدون حاشیه برای افزایش کیفیت خروجی در «${cleanTitle}»`,
          'مسیریابی هوشمند بین مدل‌های Gemini 2.0 Flash، DeepSeek و GPT-4o متناسب با پیچیدگی تسک',
          'کاهش تا ۷۰٪ مصرف توکن با حذف مقدمه‌های مکالمه‌ای و تعیین فرمت خروجی استاندارد',
        ];

  const boldedLead = leadParagraph.replace(
    /(پرامپت|هوش مصنوعی|DeepSeek|ChatGPT|Claude|Gemini|سئو|توکن)/g,
    '<strong>$1</strong>'
  );

  const optimizedHtml = `<h2>مقدمه و اهمیت کلیدی: ${cleanTitle}</h2>
<p>${boldedLead}</p>
<h3>نکات کلیدی و استراتژی‌های اجرایی در ${category}</h3>
<ul>
${bulletItems.map((item) => `  <li><strong>گام کلیدی:</strong> ${item}</li>`).join('\n')}
</ul>
<h3>چارچوب پیاده‌سازی و بهینه‌سازی پیشرفته</h3>
<p>برای دستیابی به بالاترین بازدهی در پروژه‌های واقعی، ترکیب <strong>مهندسی پرامپت ساختاریافته</strong>، تعیین دقیق نقش (Persona) و محدودیت‌های خروجی، خطای مدل را به حداقل می‌رساند.</p>
<blockquote>نکته طلایی سئو و مهندسی پرامپت: همیشه خواسته اصلی، محدودیت‌های فرمت و زبان خروجی را به‌صورت شفاف و تفکیک‌شده به مدل ارائه دهید.</blockquote>`;

  const metaDescription = `${cleanTitle} — راهنمای گام‌به‌گام و کاربردی در دسته ${category} به همراه تکنیک‌های عملی مهندسی پرامپت و بهینه‌سازی توکن.`.slice(
    0,
    158
  );

  const metaKeywords = [
    cleanTitle.split(/\s+/).slice(0, 3).join(' '),
    category,
    'مهندسی پرامپت',
    'هوش مصنوعی',
    'DeepSeek',
    'GPT-4o',
    'بهینه‌سازی سئو',
  ].filter(Boolean);

  return {
    optimizedHtml,
    metaDescription,
    metaKeywords,
    excerpt: metaDescription,
  };
}

export async function autoOptimizeBlogArticleViaService(
  ai: GoogleGenAI | null,
  params: {
    title: string;
    rawContent: string;
    category?: string;
    customApiKey?: string;
    customerId?: string;
  }
): Promise<{
  optimizedHtml: string;
  metaDescription: string;
  metaKeywords: string[];
  excerpt: string;
  routedModel: string;
}> {
  const structuredFallback = buildStructuredSeoHtmlFromDraft(params);

  try {
    const rawResponse = await callGapGptChatCompletion({
      model: DEFAULT_TIER_CONFIGS.fast.routedModel, // gemini-2.0-flash
      systemInstruction:
        'You are an expert Persian/English SEO Editor. Rewrite and format the draft into rich semantic HTML using <h2>, <h3>, <p>, <ul><li>, <strong>, and <blockquote>. Return strict JSON: {"optimizedHtml":"...","metaDescription":"...","metaKeywords":["...","..."],"excerpt":"..."}.',
      userPrompt: `Title: ${params.title}\nCategory: ${params.category || 'AI'}\nDraft:\n${params.rawContent}`,
      maxTokens: 700,
      temperature: 0.3,
      customApiKey: params.customApiKey,
      customerId: params.customerId || 'admin',
      tierLabel: 'CMS Auto-SEO (gemini-2.0-flash)',
      timeoutMs: 6500,
      maxRetries: 1,
    });

    const cleaned = stripConversationalFiller(rawResponse);
    const parsed = JSON.parse(cleaned);
    if (
      typeof parsed.optimizedHtml === 'string' &&
      parsed.optimizedHtml.includes('<h2')
    ) {
      return {
        optimizedHtml: parsed.optimizedHtml,
        metaDescription:
          parsed.metaDescription || structuredFallback.metaDescription,
        metaKeywords: Array.isArray(parsed.metaKeywords)
          ? parsed.metaKeywords
          : structuredFallback.metaKeywords,
        excerpt: parsed.excerpt || structuredFallback.excerpt,
        routedModel: DEFAULT_TIER_CONFIGS.fast.routedModel,
      };
    }
  } catch {
    // Fall through to Gemini or deterministic SEO structure
  }

  if (ai) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `Title:${params.title}\nCategory:${params.category}\nDraft:${params.rawContent}`,
          config: {
            systemInstruction:
              'Format the draft into SEO-optimized HTML with <h2>, <h3>, <ul><li>, <strong>, and <blockquote>. Return JSON with optimizedHtml, metaDescription, metaKeywords, excerpt.',
            maxOutputTokens: 700,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('SEO timeout')), 3500)
        ),
      ]);
      const parsed = JSON.parse(response.text || '{}');
      if (
        typeof parsed.optimizedHtml === 'string' &&
        parsed.optimizedHtml.includes('<h2')
      ) {
        return {
          optimizedHtml: parsed.optimizedHtml,
          metaDescription:
            parsed.metaDescription || structuredFallback.metaDescription,
          metaKeywords: Array.isArray(parsed.metaKeywords)
            ? parsed.metaKeywords
            : structuredFallback.metaKeywords,
          excerpt: parsed.excerpt || structuredFallback.excerpt,
          routedModel: 'gemini-3-flash-preview',
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  return {
    ...structuredFallback,
    routedModel: DEFAULT_TIER_CONFIGS.fast.routedModel,
  };
}
