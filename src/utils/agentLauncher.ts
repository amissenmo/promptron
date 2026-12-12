import type { TargetAIId } from './promptEngine';

export type AgentPlatformId = TargetAIId | 'perplexity';

export type AgentBanRiskTier = 'strict' | 'moderate';

export type AgentLaunchMode = 'clipboard-first' | 'query-prefill';

export interface AgentLaunchConfig {
  id: AgentPlatformId;
  name: string;
  provider: string;
  baseUrl: string;
  domain: string;
  supportsQueryPrefill: boolean;
  queryParamName?: 'q' | 'prompt' | 'text';
  banRiskTier: AgentBanRiskTier;
  labelFa: string;
  labelEn: string;
}

export interface AgentLaunchPlan {
  agent: AgentLaunchConfig;
  targetUrl: string;
  mode: AgentLaunchMode;
  usedLongPromptFallback: boolean;
  target: '_blank';
  rel: 'noopener noreferrer';
  referrerPolicy: 'no-referrer';
}

export interface AgentLaunchResult {
  plan: AgentLaunchPlan;
  clipboardTriggered: boolean;
  navigationTriggered: boolean;
  toastMessageFa: string;
  toastMessageEn: string;
}

/**
 * Maximum prompt character length eligible for URL query-parameter prefill.
 * Any prompt exceeding this threshold automatically switches to clean base URL + clipboard-first
 * launch to avoid URL truncation or upstream WAF/Cloudflare rejections.
 */
export const MAX_QUERY_PREFILL_LENGTH = 1500;

/**
 * Centralized, strongly-typed registry of all supported external AI agents.
 * - Zero tracking/UTM parameters.
 * - Gemini strictly enforces clipboard-first launch to `https://gemini.google.com/app`.
 * - Ban-risk tiers drive tailored Anti-Ban Shield warnings.
 */
export const AGENT_LAUNCH_REGISTRY: Record<AgentPlatformId, AgentLaunchConfig> = {
  chatgpt: {
    id: 'chatgpt',
    name: 'ChatGPT',
    provider: 'OpenAI',
    baseUrl: 'https://chatgpt.com/',
    domain: 'chatgpt.com',
    supportsQueryPrefill: true,
    queryParamName: 'q',
    banRiskTier: 'strict',
    labelFa: 'باز کردن در ChatGPT',
    labelEn: 'Open in ChatGPT',
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    provider: 'Google',
    baseUrl: 'https://gemini.google.com/app',
    domain: 'gemini.google.com/app',
    supportsQueryPrefill: false,
    banRiskTier: 'strict',
    labelFa: 'باز کردن در Gemini',
    labelEn: 'Open in Gemini',
  },
  grok: {
    id: 'grok',
    name: 'Grok',
    provider: 'xAI',
    baseUrl: 'https://grok.com/',
    domain: 'grok.com',
    supportsQueryPrefill: true,
    queryParamName: 'q',
    banRiskTier: 'strict',
    labelFa: 'باز کردن در Grok',
    labelEn: 'Open in Grok',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    provider: 'DeepSeek',
    baseUrl: 'https://chat.deepseek.com/',
    domain: 'chat.deepseek.com',
    supportsQueryPrefill: true,
    queryParamName: 'q',
    banRiskTier: 'moderate',
    labelFa: 'باز کردن در DeepSeek',
    labelEn: 'Open in DeepSeek',
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    provider: 'Anthropic',
    baseUrl: 'https://claude.ai/new',
    domain: 'claude.ai/new',
    supportsQueryPrefill: true,
    queryParamName: 'q',
    banRiskTier: 'strict',
    labelFa: 'باز کردن در Claude',
    labelEn: 'Open in Claude',
  },
  'claude-code': {
    id: 'claude-code',
    name: 'Claude Code',
    provider: 'Anthropic',
    baseUrl: 'https://claude.ai/new',
    domain: 'claude.ai/new',
    supportsQueryPrefill: true,
    queryParamName: 'q',
    banRiskTier: 'strict',
    labelFa: 'باز کردن در Claude Code',
    labelEn: 'Open in Claude Code',
  },
  codex: {
    id: 'codex',
    name: 'Codex',
    provider: 'OpenAI',
    baseUrl: 'https://chatgpt.com/',
    domain: 'chatgpt.com',
    supportsQueryPrefill: true,
    queryParamName: 'q',
    banRiskTier: 'strict',
    labelFa: 'باز کردن در Codex',
    labelEn: 'Open in Codex',
  },
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity',
    provider: 'Perplexity AI',
    baseUrl: 'https://www.perplexity.ai/search',
    domain: 'perplexity.ai',
    supportsQueryPrefill: true,
    queryParamName: 'q',
    banRiskTier: 'moderate',
    labelFa: 'باز کردن در Perplexity',
    labelEn: 'Open in Perplexity',
  },
  antigravity: {
    id: 'antigravity',
    name: 'AntiGravity',
    provider: 'Google',
    baseUrl: 'https://idx.google.com/',
    domain: 'idx.google.com',
    supportsQueryPrefill: false,
    banRiskTier: 'strict',
    labelFa: 'باز کردن در AntiGravity',
    labelEn: 'Open in AntiGravity',
  },
  midjourney: {
    id: 'midjourney',
    name: 'Midjourney',
    provider: 'Midjourney',
    baseUrl: 'https://www.midjourney.com/imagine',
    domain: 'midjourney.com',
    supportsQueryPrefill: false,
    banRiskTier: 'moderate',
    labelFa: 'باز کردن در Midjourney',
    labelEn: 'Open in Midjourney',
  },
};

export function getAgentLaunchConfig(
  agentId: AgentPlatformId | undefined
): AgentLaunchConfig {
  if (agentId && agentId in AGENT_LAUNCH_REGISTRY) {
    return AGENT_LAUNCH_REGISTRY[agentId];
  }
  return AGENT_LAUNCH_REGISTRY.chatgpt;
}

/**
 * Validates that a custom webhook/override URL uses an explicit safe http(s) scheme
 * so untrusted schemes (`javascript:`, `data:`, `vbscript:`) can never be navigated.
 */
export function sanitizeSafeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

/**
 * Computes a deterministic, zero-tracking launch plan for any destination AI agent.
 * - Gemini (and other clipboard-first agents) ALWAYS target their clean base URL without `?q=`.
 * - Any prompt longer than `MAX_QUERY_PREFILL_LENGTH` (1500 chars) falls back to the clean
 *   base URL + clipboard copy to prevent URL truncation and upstream WAF blocks.
 */
export function resolveAgentLaunchPlan(
  agentId: AgentPlatformId | undefined,
  promptText: string,
  customWebhookUrl?: string
): AgentLaunchPlan {
  const agent = getAgentLaunchConfig(agentId);
  const cleanPrompt = typeof promptText === 'string' ? promptText : '';
  const isLongPrompt = cleanPrompt.length > MAX_QUERY_PREFILL_LENGTH;

  const safeCustomUrl = sanitizeSafeExternalUrl(customWebhookUrl);
  if (safeCustomUrl) {
    if (isLongPrompt || !agent.supportsQueryPrefill) {
      const stripped = safeCustomUrl.replace(/\{prompt\}/g, '').replace(/[?&][^=&]*=$/, '');
      return {
        agent,
        targetUrl: stripped || safeCustomUrl,
        mode: 'clipboard-first',
        usedLongPromptFallback: isLongPrompt && agent.supportsQueryPrefill,
        target: '_blank',
        rel: 'noopener noreferrer',
        referrerPolicy: 'no-referrer',
      };
    }
    const encoded = encodeURIComponent(cleanPrompt);
    const customTarget = safeCustomUrl.includes('{prompt}')
      ? safeCustomUrl.replace('{prompt}', encoded)
      : `${safeCustomUrl}${safeCustomUrl.includes('?') ? '&' : '?'}q=${encoded}`;
    return {
      agent,
      targetUrl: customTarget,
      mode: 'query-prefill',
      usedLongPromptFallback: false,
      target: '_blank',
      rel: 'noopener noreferrer',
      referrerPolicy: 'no-referrer',
    };
  }

  // Clipboard-first agents (e.g., Gemini, AntiGravity, Midjourney) or long prompts (>1500 chars)
  if (!agent.supportsQueryPrefill || isLongPrompt || !cleanPrompt.trim()) {
    return {
      agent,
      targetUrl: agent.baseUrl,
      mode: 'clipboard-first',
      usedLongPromptFallback: isLongPrompt && agent.supportsQueryPrefill,
      target: '_blank',
      rel: 'noopener noreferrer',
      referrerPolicy: 'no-referrer',
    };
  }

  const paramName = agent.queryParamName || 'q';
  const separator = agent.baseUrl.includes('?') ? '&' : '?';
  const targetUrl = `${agent.baseUrl}${separator}${paramName}=${encodeURIComponent(
    cleanPrompt
  )}`;

  return {
    agent,
    targetUrl,
    mode: 'query-prefill',
    usedLongPromptFallback: false,
    target: '_blank',
    rel: 'noopener noreferrer',
    referrerPolicy: 'no-referrer',
  };
}

/**
 * Synchronous hidden `<textarea>` + `document.execCommand('copy')` fallback.
 * Executes in the exact same user-gesture call stack with zero `await`.
 */
export function copyViaExecCommandFallback(
  text: string,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): boolean {
  if (!doc || !doc.body || typeof doc.createElement !== 'function') {
    return false;
  }
  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = doc.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    doc.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange?.(0, text.length);
    const copied =
      typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false;
    return Boolean(copied);
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

/**
 * Reliable prompt clipboard copy.
 * Starts `navigator.clipboard.writeText` immediately (non-blocking) with automatic fallback
 * to hidden `<textarea>` + `execCommand('copy')`. Never throws.
 */
export function triggerPromptClipboardCopy(
  text: string,
  deps?: {
    nav?: Pick<Navigator, 'clipboard'>;
    doc?: Document;
  }
): boolean {
  const nav =
    deps?.nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const doc =
    deps?.doc ?? (typeof document !== 'undefined' ? document : undefined);

  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      const promise = nav.clipboard.writeText(text);
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          copyViaExecCommandFallback(text, doc);
        });
      }
      return true;
    } catch {
      return copyViaExecCommandFallback(text, doc);
    }
  }

  return copyViaExecCommandFallback(text, doc);
}

/**
 * Async version for explicit "Copy Prompt Only" buttons where awaiting completion is fine.
 */
export async function copyPromptToClipboardAsync(
  text: string,
  deps?: {
    nav?: Pick<Navigator, 'clipboard'>;
    doc?: Document;
  }
): Promise<boolean> {
  const nav =
    deps?.nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const doc =
    deps?.doc ?? (typeof document !== 'undefined' ? document : undefined);

  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(text);
      return true;
    } catch {
      return copyViaExecCommandFallback(text, doc);
    }
  }
  return copyViaExecCommandFallback(text, doc);
}

/**
 * Builds a synthetic `<a>` element with strict Zero-Referer & opener isolation attributes.
 * Guarantees third-party AI servers NEVER receive `Referer: https://promptron.ir` or `window.opener`.
 */
export function createZeroLeakAnchorElement(
  plan: AgentLaunchPlan,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): HTMLAnchorElement | null {
  if (!doc || typeof doc.createElement !== 'function') {
    return null;
  }
  const anchor = doc.createElement('a');
  anchor.href = plan.targetUrl;
  anchor.target = plan.target; // '_blank'
  anchor.rel = plan.rel; // 'noopener noreferrer'
  anchor.referrerPolicy = plan.referrerPolicy; // 'no-referrer'
  anchor.setAttribute('rel', 'noopener noreferrer');
  anchor.setAttribute('referrerpolicy', 'no-referrer');
  anchor.style.display = 'none';
  return anchor;
}

/**
 * Builds clear bilingual launch confirmation copy (including explicit Ctrl+V paste guidance
 * for Gemini and long-prompt clipboard-first launches).
 */
export function buildAgentLaunchToastMessages(plan: AgentLaunchPlan): {
  toastMessageFa: string;
  toastMessageEn: string;
} {
  const agentName = plan.agent.name;
  if (plan.mode === 'clipboard-first') {
    return {
      toastMessageFa: `پرامپت در کلیپ‌بورد کپی شد و ${agentName} به صورت امن (بدون ارسال Referer) باز شد — کافی است کلید Ctrl+V / Paste را بزنید.`,
      toastMessageEn: `Prompt copied to clipboard & ${agentName} opened safely (Zero-Referer) — press Ctrl+V / Paste inside the chat.`,
    };
  }
  return {
    toastMessageFa: `${agentName} با ایزوله‌سازی Zero-Referer باز شد و یک نسخه از پرامپت نیز در کلیپ‌بورد کپی گردید.`,
    toastMessageEn: `${agentName} opened safely with Zero-Referer isolation (prompt also copied to clipboard).`,
  };
}

/**
 * Synchronously executes a Zero-Leak outbound launch inside a direct user click handler.
 * CRITICAL: Never `await` before calling `anchor.click()`, preserving browser user-gesture
 * activation so Gemini and all external tabs open reliably without popup-blocker suppression.
 */
export function launchAgentSynchronously(
  agentId: AgentPlatformId | undefined,
  promptText: string,
  options?: {
    customWebhookUrl?: string;
    doc?: Document;
    nav?: Pick<Navigator, 'clipboard'>;
    onAnchorCreated?: (anchor: HTMLAnchorElement) => void;
  }
): AgentLaunchResult {
  const plan = resolveAgentLaunchPlan(
    agentId,
    promptText,
    options?.customWebhookUrl
  );
  const doc =
    options?.doc ?? (typeof document !== 'undefined' ? document : undefined);

  // 1. Trigger clipboard copy in parallel WITHOUT awaiting (stays synchronous!)
  const clipboardTriggered = triggerPromptClipboardCopy(promptText, {
    nav: options?.nav,
    doc,
  });

  // 2. Immediately synthesize Zero-Leak <a> element & trigger navigation in same user-gesture tick
  let navigationTriggered = false;
  const anchor = createZeroLeakAnchorElement(plan, doc);
  if (anchor && doc?.body) {
    options?.onAnchorCreated?.(anchor);
    doc.body.appendChild(anchor);
    try {
      anchor.click();
      navigationTriggered = true;
    } finally {
      if (anchor.parentNode) {
        anchor.parentNode.removeChild(anchor);
      }
    }
  }

  const { toastMessageFa, toastMessageEn } =
    buildAgentLaunchToastMessages(plan);

  return {
    plan,
    clipboardTriggered,
    navigationTriggered,
    toastMessageFa,
    toastMessageEn,
  };
}
