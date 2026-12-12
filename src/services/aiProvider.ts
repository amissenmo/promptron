export type AiTierNumber = 1 | 2 | 3;

export const DEFAULT_GAPGPT_BASE_URL = 'https://api.gapgpt.ir/v1';

export const DEFAULT_TIER_MODELS: Record<AiTierNumber, string> = {
  1: 'gpt-4o-mini',
  2: 'claude-sonnet-4-6',
  3: 'claude-opus-4-7',
};

export const TIER_FALLBACK_MODELS: Record<AiTierNumber, string> = {
  1: 'gpt-5-mini',
  2: 'gpt-4o',
  3: 'gemini-2.5-pro',
};

export const ADMIN_MODEL_QUICK_SELECTS: Record<AiTierNumber, readonly string[]> = {
  1: ['gpt-4o-mini', 'gpt-5-mini', 'gemini-2.5-flash', 'gpt-4.1-mini'],
  2: ['claude-sonnet-4-6', 'gpt-4o', 'gpt-5.1', 'gemini-2.5-pro'],
  3: [
    'claude-opus-4-7',
    'claude-opus-4-6',
    'gemini-3.1-pro-preview',
    'o3',
    'gpt-5.4',
  ],
};

export interface StoredServerAiConfig {
  baseUrl: string;
  apiKey: string;
  tier1Model: string;
  tier2Model: string;
  tier3Model: string;
  updatedAt: string;
}

export interface PublicSanitizedAiConfig {
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
  tier1Model: string;
  tier2Model: string;
  tier3Model: string;
  updatedAt: string;
}

export interface EffectiveAiConfig {
  baseUrl: string;
  completionsUrl: string;
  apiKey: string;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
  tierModels: Record<AiTierNumber, string>;
}

/**
 * Redacts any accidental API keys from logs or upstream error messages.
 */
export function redactSecretsFromText(input: string): string {
  if (!input) return '';
  return input
    .replace(/sk-[a-zA-Z0-9_-]{6,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[a-zA-Z0-9._-]{8,}/gi, 'Bearer [REDACTED_KEY]');
}

/**
 * Produces a safe masked display string (e.g., "sk-••••Pcqo") for Admin UI.
 * Never returns the plaintext key.
 */
export function maskApiKey(apiKey?: string | null): string | null {
  const trimmed = (apiKey || '').trim();
  if (!trimmed) return null;
  if (trimmed.length < 8) return '••••';
  const suffix = trimmed.slice(-4);
  const prefix = trimmed.startsWith('sk-') ? 'sk-' : '';
  return `${prefix}••••${suffix}`;
}

/**
 * Detects reasoning-class models where sampling parameters like `temperature`
 * must be omitted to guarantee compatibility with OpenAI / GapGPT gateways.
 */
export function isReasoningModel(modelId: string): boolean {
  const normalized = (modelId || '').trim().toLowerCase();
  if (!normalized) return false;
  return (
    /^(o1|o3|o4)($|[-_.])/.test(normalized) ||
    normalized.includes('deepseek-reasoner') ||
    normalized.includes('-thinking')
  );
}

/**
 * Validates and normalizes the GapGPT OpenAI-compatible Base URL,
 * automatically migrating legacy `api.gapgpt.app` domains to `https://api.gapgpt.ir/v1`,
 * blocking unsafe protocols and SSRF loopback/metadata hosts.
 */
export function validateGapGptBaseUrl(rawUrl?: string | null): {
  valid: boolean;
  normalizedUrl: string;
  migratedFromLegacy?: boolean;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: true,
      normalizedUrl: DEFAULT_GAPGPT_BASE_URL,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: DEFAULT_GAPGPT_BASE_URL,
      error: 'Invalid Base URL format. Expected https://api.gapgpt.ir/v1',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalizedUrl: DEFAULT_GAPGPT_BASE_URL,
      error: 'Base URL must start with https:// or http://',
    };
  }

  const host = parsed.hostname.toLowerCase();

  // Auto-migrate legacy GapGPT domain (api.gapgpt.app / gapgpt.app) -> https://api.gapgpt.ir/v1
  if (host === 'api.gapgpt.app' || host === 'gapgpt.app' || host.endsWith('.gapgpt.app')) {
    return {
      valid: true,
      normalizedUrl: DEFAULT_GAPGPT_BASE_URL,
      migratedFromLegacy: true,
    };
  }

  const isBlockedPrivateHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);

  if (
    isBlockedPrivateHost &&
    (typeof process === 'undefined' ||
      process.env?.ALLOW_LOCAL_AI_PROXY !== 'true')
  ) {
    return {
      valid: false,
      normalizedUrl: DEFAULT_GAPGPT_BASE_URL,
      error: 'Private or loopback hosts are not allowed for AI Gateway URL.',
    };
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  pathname = pathname.replace(/\/chat\/completions$/i, '');
  if ((host === 'api.gapgpt.ir' || host === 'gapgpt.ir') && !pathname) {
    pathname = '/v1';
  }
  const normalizedUrl = `${parsed.origin}${pathname}`;

  return {
    valid: true,
    normalizedUrl,
  };
}

export function normalizeGapGptBaseUrl(rawUrl?: string | null): string {
  const res = validateGapGptBaseUrl(rawUrl);
  return res.valid ? res.normalizedUrl : DEFAULT_GAPGPT_BASE_URL;
}

/**
 * Resolves effective runtime configuration strictly server-side with precedence:
 *   DB-saved Admin settings > Environment variables > Verified Defaults
 * Never reads or returns API keys inside browser bundles.
 */
export function resolveEffectiveAiConfig(options?: {
  dbConfig?: Partial<StoredServerAiConfig> | null;
  customApiKey?: string;
  env?: Record<string, string | undefined>;
}): EffectiveAiConfig {
  if (typeof window !== 'undefined') {
    return {
      baseUrl: DEFAULT_GAPGPT_BASE_URL,
      completionsUrl: `${DEFAULT_GAPGPT_BASE_URL}/chat/completions`,
      apiKey: '',
      hasApiKey: false,
      apiKeyMasked: null,
      tierModels: { ...DEFAULT_TIER_MODELS },
    };
  }

  const envObj =
    options?.env ||
    (typeof process !== 'undefined' && process.env ? process.env : {});
  const dbCfg = options?.dbConfig || {};

  const rawBaseUrl =
    (typeof dbCfg.baseUrl === 'string' && dbCfg.baseUrl.trim()) ||
    (typeof envObj.GAPGPT_BASE_URL === 'string' &&
      envObj.GAPGPT_BASE_URL.trim()) ||
    DEFAULT_GAPGPT_BASE_URL;
  const baseUrl = normalizeGapGptBaseUrl(rawBaseUrl);

  const dbKey =
    typeof dbCfg.apiKey === 'string' ? dbCfg.apiKey.trim() : '';
  const envKey =
    typeof envObj.GAPGPT_API_KEY === 'string'
      ? envObj.GAPGPT_API_KEY.trim()
      : '';
  const callerCustomKey =
    typeof options?.customApiKey === 'string' ? options.customApiKey.trim() : '';

  const apiKey = callerCustomKey || dbKey || envKey || '';

  const tier1Model =
    (typeof dbCfg.tier1Model === 'string' && dbCfg.tier1Model.trim()) ||
    (typeof envObj.GAPGPT_MODEL_TIER_1 === 'string' &&
      envObj.GAPGPT_MODEL_TIER_1.trim()) ||
    DEFAULT_TIER_MODELS[1];

  const tier2Model =
    (typeof dbCfg.tier2Model === 'string' && dbCfg.tier2Model.trim()) ||
    (typeof envObj.GAPGPT_MODEL_TIER_2 === 'string' &&
      envObj.GAPGPT_MODEL_TIER_2.trim()) ||
    DEFAULT_TIER_MODELS[2];

  const tier3Model =
    (typeof dbCfg.tier3Model === 'string' && dbCfg.tier3Model.trim()) ||
    (typeof envObj.GAPGPT_MODEL_TIER_3 === 'string' &&
      envObj.GAPGPT_MODEL_TIER_3.trim()) ||
    DEFAULT_TIER_MODELS[3];

  return {
    baseUrl,
    completionsUrl: `${baseUrl}/chat/completions`,
    apiKey,
    hasApiKey: Boolean(apiKey),
    apiKeyMasked: maskApiKey(apiKey),
    tierModels: {
      1: tier1Model,
      2: tier2Model,
      3: tier3Model,
    },
  };
}

export function toPublicSanitizedAiConfig(
  stored: Partial<StoredServerAiConfig> | null | undefined,
  env?: Record<string, string | undefined>
): PublicSanitizedAiConfig {
  const effective = resolveEffectiveAiConfig({ dbConfig: stored, env });
  return {
    baseUrl: effective.baseUrl,
    hasApiKey: effective.hasApiKey,
    apiKeyMasked: effective.apiKeyMasked,
    tier1Model: effective.tierModels[1],
    tier2Model: effective.tierModels[2],
    tier3Model: effective.tierModels[3],
    updatedAt: stored?.updatedAt || new Date().toISOString(),
  };
}

/**
 * Constructs a GapGPT OpenAI-compatible chat completion payload, safely
 * omitting unsupported parameters like `temperature` for o1/o3/o4 reasoning models
 * and supporting `useMaxCompletionTokens` fallback when required by newer models.
 */
export function buildGapGptRequestBody(params: {
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
  useMaxCompletionTokens?: boolean;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
  };

  if (typeof params.maxTokens === 'number' && params.maxTokens > 0) {
    const tokenLimit = Math.round(params.maxTokens);
    if (params.useMaxCompletionTokens) {
      body.max_completion_tokens = tokenLimit;
    } else {
      body.max_tokens = tokenLimit;
    }
  }

  if (
    typeof params.temperature === 'number' &&
    !isReasoningModel(params.model)
  ) {
    body.temperature = params.temperature;
  }

  return body;
}

export function mapGapGptErrorToLocalizedMessage(
  statusCode: number,
  rawBody = '',
  hasApiKey = true
): {
  messageFa: string;
  messageEn: string;
  shortReasonFa: string;
  shortReasonEn: string;
} {
  const lower = redactSecretsFromText(rawBody).toLowerCase();

  if (!hasApiKey || statusCode === 0) {
    return {
      messageFa:
        'کلید API سرویس GapGPT تنظیم نشده است. لطفاً از پنل مدیریت کلید را ثبت کنید.',
      messageEn:
        'GapGPT API key is not configured. Please add your key in Admin Panel settings.',
      shortReasonFa: 'بدون کلید API',
      shortReasonEn: 'Missing API Key',
    };
  }

  if (
    statusCode === 402 ||
    lower.includes('insufficient') ||
    lower.includes('balance') ||
    lower.includes('credit') ||
    lower.includes('quota')
  ) {
    return {
      messageFa:
        'اعتبار کیف پول حساب GapGPT کافی نیست (کد 402). لطفاً حساب خود را در GapGPT شارژ کنید.',
      messageEn:
        'GapGPT wallet credit is exhausted or insufficient (402). Please top up your GapGPT account.',
      shortReasonFa: 'کمبود اعتبار کیف‌پول',
      shortReasonEn: 'Insufficient balance',
    };
  }

  if (statusCode === 401 || statusCode === 403) {
    return {
      messageFa:
        'کلید API سرویس GapGPT نامعتبر است یا دسترسی ندارد (کد 401/403).',
      messageEn:
        'GapGPT API key authentication failed (401/403). Please check your configured key.',
      shortReasonFa: 'کلید نامعتبر/عدم دسترسی',
      shortReasonEn: 'Unauthorized API key',
    };
  }

  if (
    statusCode === 404 ||
    (statusCode === 400 &&
      (lower.includes('model') ||
        lower.includes('not found') ||
        lower.includes('does not exist') ||
        lower.includes('unsupported') ||
        lower.includes('invalid model')))
  ) {
    return {
      messageFa:
        'شناسه مدل انتخاب‌شده نامعتبر است یا در GapGPT پشتیبانی نمی‌شود.',
      messageEn:
        'Selected model ID is invalid or not supported on GapGPT.',
      shortReasonFa: 'مدل نامعتبر/پشتیبانی‌نشده',
      shortReasonEn: 'Invalid or unsupported model',
    };
  }

  if (statusCode === 429) {
    return {
      messageFa:
        'سقف مجاز درخواست لحظه‌ای به GapGPT پر شده است (کد 429). لطفاً چند ثانیه بعد تلاش کنید.',
      messageEn:
        'GapGPT rate limit reached (429). Please retry in a few moments.',
      shortReasonFa: 'محدودیت نرخ درخواست',
      shortReasonEn: 'Rate limit exceeded',
    };
  }

  if (statusCode === 408 || statusCode === 504) {
    return {
      messageFa:
        'پاسخ از سرور GapGPT بیش از حد مجاز طول کشید. لطفاً مجدداً تلاش کنید.',
      messageEn: 'GapGPT request timed out. Please try again.',
      shortReasonFa: 'مهلت پاسخ تمام شد',
      shortReasonEn: 'Request timeout',
    };
  }

  return {
    messageFa:
      statusCode >= 400
        ? `خطا در ارتباط با GapGPT (کد وضعیت ${statusCode}). لطفاً تنظیمات مدل و کلید را بررسی کنید.`
        : 'خطا در ارتباط با سرویس هوش مصنوعی GapGPT.',
    messageEn:
      statusCode >= 400
        ? `GapGPT upstream error (HTTP ${statusCode}). Please verify model ID and API key.`
        : 'Failed to communicate with GapGPT AI gateway.',
    shortReasonFa: statusCode >= 400 ? `خطای سرویس (${statusCode})` : 'خطای شبکه',
    shortReasonEn: statusCode >= 400 ? `Upstream error (${statusCode})` : 'Network error',
  };
}

export interface GapGptConnectionTestResult {
  ok: boolean;
  statusCode: number;
  model: string;
  endpoint: string;
  latencyMs: number;
  messageFa: string;
  messageEn: string;
  shortReasonFa: string;
  shortReasonEn: string;
  preview?: string;
}

export interface GapGptTierTestItemResult {
  tier: AiTierNumber;
  model: string;
  ok: boolean;
  status: number;
  latencyMs: number;
  error?: string;
  errorFa?: string;
  errorEn?: string;
  messageFa: string;
  messageEn: string;
  preview?: string;
}

/**
 * Executes a minimal 16-token live connectivity test against GapGPT /chat/completions.
 * Automatically retries with `max_completion_tokens` if an upstream reasoning model
 * rejects `max_tokens` with HTTP 400.
 */
export async function testGapGptConnection(
  config: EffectiveAiConfig,
  options?: {
    model?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<GapGptConnectionTestResult> {
  const startedAt = Date.now();
  const model = (options?.model || config.tierModels[1] || DEFAULT_TIER_MODELS[1]).trim();
  const normalizedBaseUrl = normalizeGapGptBaseUrl(config.baseUrl);
  const endpoint = `${normalizedBaseUrl}/chat/completions`;

  if (!config.apiKey) {
    const localized = mapGapGptErrorToLocalizedMessage(0, '', false);
    return {
      ok: false,
      statusCode: 401,
      model,
      endpoint,
      latencyMs: Date.now() - startedAt,
      messageFa: localized.messageFa,
      messageEn: localized.messageEn,
      shortReasonFa: localized.shortReasonFa,
      shortReasonEn: localized.shortReasonEn,
    };
  }

  const fetchFn = options?.fetchImpl || globalThis.fetch;
  const timeoutMs = Math.min(20000, Math.max(1000, options?.timeoutMs ?? 12000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const sendPing = async (useMaxCompletionTokens: boolean) => {
      const payload = buildGapGptRequestBody({
        model,
        messages: [{ role: 'user', content: 'Reply with OK only.' }],
        maxTokens: 16,
        temperature: 0,
        useMaxCompletionTokens,
      });

      return fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    };

    let response = await sendPing(false);
    let errText = '';
    if (!response.ok) {
      errText = await response.text().catch(() => '');
      if (
        response.status === 400 &&
        errText.toLowerCase().includes('max_completion_tokens')
      ) {
        response = await sendPing(true);
        if (!response.ok) {
          errText = await response.text().catch(() => '');
        }
      }
    }
    clearTimeout(timer);

    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (!response.ok) {
      const localized = mapGapGptErrorToLocalizedMessage(
        response.status,
        errText,
        true
      );
      return {
        ok: false,
        statusCode: response.status,
        model,
        endpoint,
        latencyMs,
        messageFa: localized.messageFa,
        messageEn: localized.messageEn,
        shortReasonFa: localized.shortReasonFa,
        shortReasonEn: localized.shortReasonEn,
      };
    }

    const data = await response.json().catch(() => ({}));
    const rawPreview = String(data?.choices?.[0]?.message?.content || 'OK')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 64);

    return {
      ok: true,
      statusCode: response.status,
      model,
      endpoint,
      latencyMs,
      messageFa: `اتصال به GapGPT با مدل ${model} موفقیت‌آمیز بود (${latencyMs}ms).`,
      messageEn: `Connected cleanly to GapGPT with ${model} (${latencyMs}ms).`,
      shortReasonFa: 'متصل',
      shortReasonEn: 'Connected',
      preview: redactSecretsFromText(rawPreview),
    };
  } catch (err) {
    clearTimeout(timer);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const localized = mapGapGptErrorToLocalizedMessage(
      isAbort ? 504 : 502,
      err instanceof Error ? err.message : '',
      true
    );
    return {
      ok: false,
      statusCode: isAbort ? 504 : 502,
      model,
      endpoint,
      latencyMs,
      messageFa: localized.messageFa,
      messageEn: localized.messageEn,
      shortReasonFa: localized.shortReasonFa,
      shortReasonEn: localized.shortReasonEn,
    };
  }
}

/**
 * Tests either a single tier model or all 3 tier models concurrently via Promise.allSettled.
 */
export async function testGapGptTierModels(
  config: EffectiveAiConfig,
  options: {
    mode: 'single' | 'all';
    tier?: AiTierNumber;
    model?: string;
    models?: Partial<Record<'tier1' | 'tier2' | 'tier3', string>>;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<{
  success: boolean;
  partialSuccess: boolean;
  ok: boolean;
  mode: 'single' | 'all';
  baseUrl: string;
  testedAt: string;
  results: GapGptTierTestItemResult[];
  status: number;
  statusText: string;
  model: string;
  latencyMs: number;
  messageFa: string;
  messageEn: string;
  preview?: string;
}> {
  const normalizedBaseUrl = normalizeGapGptBaseUrl(config.baseUrl);
  const effectiveConfig: EffectiveAiConfig = {
    ...config,
    baseUrl: normalizedBaseUrl,
    completionsUrl: `${normalizedBaseUrl}/chat/completions`,
  };
  const testedAt = new Date().toISOString();

  const targets: Array<{ tier: AiTierNumber; model: string }> =
    options.mode === 'all'
      ? [
          {
            tier: 1,
            model:
              (options.models?.tier1 || '').trim() ||
              effectiveConfig.tierModels[1] ||
              DEFAULT_TIER_MODELS[1],
          },
          {
            tier: 2,
            model:
              (options.models?.tier2 || '').trim() ||
              effectiveConfig.tierModels[2] ||
              DEFAULT_TIER_MODELS[2],
          },
          {
            tier: 3,
            model:
              (options.models?.tier3 || '').trim() ||
              effectiveConfig.tierModels[3] ||
              DEFAULT_TIER_MODELS[3],
          },
        ]
      : [
          {
            tier: options.tier === 2 || options.tier === 3 ? options.tier : 1,
            model:
              (options.model || '').trim() ||
              effectiveConfig.tierModels[
                options.tier === 2 || options.tier === 3 ? options.tier : 1
              ] ||
              DEFAULT_TIER_MODELS[
                options.tier === 2 || options.tier === 3 ? options.tier : 1
              ],
          },
        ];

  const settled = await Promise.allSettled(
    targets.map((target) =>
      testGapGptConnection(effectiveConfig, {
        model: target.model,
        timeoutMs: options.timeoutMs,
        fetchImpl: options.fetchImpl,
      })
    )
  );

  const results: GapGptTierTestItemResult[] = settled.map((entry, idx) => {
    const target = targets[idx];
    if (entry.status === 'fulfilled') {
      const res = entry.value;
      return {
        tier: target.tier,
        model: target.model,
        ok: res.ok,
        status: res.statusCode,
        latencyMs: res.latencyMs,
        error: res.ok ? undefined : res.shortReasonEn,
        errorFa: res.ok ? undefined : res.shortReasonFa,
        errorEn: res.ok ? undefined : res.shortReasonEn,
        messageFa: res.messageFa,
        messageEn: res.messageEn,
        preview: res.preview,
      };
    }
    const localized = mapGapGptErrorToLocalizedMessage(502, '', Boolean(effectiveConfig.apiKey));
    return {
      tier: target.tier,
      model: target.model,
      ok: false,
      status: 502,
      latencyMs: 0,
      error: localized.shortReasonEn,
      errorFa: localized.shortReasonFa,
      errorEn: localized.shortReasonEn,
      messageFa: localized.messageFa,
      messageEn: localized.messageEn,
    };
  });

  const passedCount = results.filter((r) => r.ok).length;
  const totalCount = results.length;
  const allOk = passedCount === totalCount && totalCount > 0;
  const partialSuccess = passedCount > 0 && passedCount < totalCount;
  const first = results[0];

  const summaryFa =
    options.mode === 'all'
      ? allOk
        ? `${totalCount} از ${totalCount} مدل با موفقیت متصل شدند`
        : passedCount > 0
        ? `${passedCount} از ${totalCount} مدل موفق — ${totalCount - passedCount} مدل دارای خطا`
        : `تست هر ۳ مدل ناموفق بود (${ first?.errorFa || 'خطای اتصال' })`
      : first?.messageFa || 'تست مدل انجام شد.';

  const summaryEn =
    options.mode === 'all'
      ? allOk
        ? `${totalCount}/${totalCount} models connected`
        : passedCount > 0
        ? `${passedCount}/${totalCount} passed — ${totalCount - passedCount} failed`
        : `0/${totalCount} models connected (${first?.errorEn || 'Connection failed'})`
      : first?.messageEn || 'Model test completed.';

  return {
    success: allOk,
    partialSuccess,
    ok: allOk,
    mode: options.mode,
    baseUrl: normalizedBaseUrl,
    testedAt,
    results,
    status: first?.status ?? 200,
    statusText: allOk ? 'OK' : `HTTP ${first?.status ?? 502}`,
    model: first?.model ?? DEFAULT_TIER_MODELS[1],
    latencyMs: first?.latencyMs ?? 0,
    messageFa: summaryFa,
    messageEn: summaryEn,
    preview: first?.preview,
  };
}
