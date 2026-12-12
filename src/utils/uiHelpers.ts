/**
 * Pure UI formatting and cover-parsing helpers for Promptron.
 * Kept framework-free for deterministic unit testing via node:test.
 */

export interface ParsedEditorialCover {
  isEditorialSvg: boolean;
  kicker: string;
  title: string;
  subtitle: string;
  primaryColor: string;
  secondaryColor: string;
}

/**
 * Strips parenthetical role titles (e.g., "(مدیر کل سیستم)" or "(System Admin)")
 * so the desktop header user pill stays crisp without forced ellipsis clipping.
 */
export function formatCleanHeaderUserName(
  fullName: string | null | undefined,
  fallback = 'User'
): string {
  if (!fullName || typeof fullName !== 'string') return fallback;
  const cleaned = fullName
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*（[^）]*）\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fullName.trim() || fallback;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

/**
 * Detects Promptron's auto-generated SVG data-URL editorial covers so the blog UI
 * can render a true responsive HTML/CSS cover banner that never clips text on narrow viewports.
 * External URLs and uploaded raster images return `isEditorialSvg: false`.
 */
export function parseGeneratedEditorialCoverSvg(
  coverImageUrl: string | null | undefined
): ParsedEditorialCover | null {
  if (!coverImageUrl || !coverImageUrl.startsWith('data:image/svg+xml')) {
    return null;
  }

  let svgText = '';
  try {
    const commaIdx = coverImageUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = coverImageUrl.slice(0, commaIdx).toLowerCase();
    const payload = coverImageUrl.slice(commaIdx + 1);
    if (header.includes(';base64')) {
      svgText =
        typeof Buffer !== 'undefined'
          ? Buffer.from(payload, 'base64').toString('utf8')
          : atob(payload);
    } else {
      svgText = decodeURIComponent(payload);
    }
  } catch {
    return null;
  }

  if (!svgText.includes('Promptron Editorial')) {
    return null;
  }

  const textMatches = Array.from(
    svgText.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/gi)
  ).map((m) => decodeXmlEntities(m[1] || ''));

  const stopColorMatch = svgText.match(
    /offset="100%"\s+stop-color="(#[0-9a-fA-F]{3,8})"/i
  );
  const circleColorMatch = svgText.match(
    /<circle[^>]*fill="(#[0-9a-fA-F]{3,8})"/i
  );

  return {
    isEditorialSvg: true,
    kicker: textMatches[0] || 'PROMPTRON EDITORIAL',
    title: textMatches[1] || '',
    subtitle:
      textMatches[2] || 'Promptron Editorial • AI Architecture & Prompt Engineering',
    primaryColor: stopColorMatch?.[1] || '#1D4ED8',
    secondaryColor: circleColorMatch?.[1] || '#3B82F6',
  };
}
