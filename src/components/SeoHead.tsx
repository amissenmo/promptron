import React, { useEffect } from 'react';
import type { ActiveViewId } from './Header';
import { BlogArticle, buildArticleSeoMetadata } from '../utils/saasStore';

export const PROMPTRON_CORE_SEO_KEYWORDS = [
  'promptron',
  'پرامت',
  'پرامت نویسی',
  'ساخت پرامت',
  'مهندسی پرامت',
  'هوش مصنوعی',
  'ایجنت',
  'ai',
  'پرامپت',
  'پرامپت نویسی',
  'مهندسی پرامپت',
  'ساخت پرامپت حرفه ای',
];

export const PROMPTRON_LOGO_PATH = '/assets/aistudio/logo_6bea8b2b.jpg';

interface SeoHeadProps {
  activeView: ActiveViewId;
  uiLang: 'fa' | 'en';
  activeBlogSlug?: string | null;
  articles?: BlogArticle[];
}

function upsertMetaTag(
  selector: string,
  attributes: Record<string, string>
): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  Object.entries(attributes).forEach(([k, v]) => {
    el!.setAttribute(k, v);
  });
}

function upsertLinkTag(
  selector: string,
  attributes: Record<string, string>
): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    document.head.appendChild(el);
  }
  Object.entries(attributes).forEach(([k, v]) => {
    el!.setAttribute(k, v);
  });
}

function upsertJsonLd(id: string, payload: Record<string, unknown>): void {
  if (typeof document === 'undefined') return;
  let script = document.getElementById(id) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function resolveRouteSeoMetadata(params: {
  activeView: ActiveViewId;
  uiLang: 'fa' | 'en';
  activeBlogSlug?: string | null;
  articles?: BlogArticle[];
}): {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogType: 'website' | 'article';
  jsonLd: Record<string, unknown>;
} {
  const { activeView, uiLang, activeBlogSlug, articles = [] } = params;
  const isFa = uiLang === 'fa';
  const baseKeywords = PROMPTRON_CORE_SEO_KEYWORDS.join(', ');

  if (activeView === 'blog' && activeBlogSlug) {
    const matched = articles.find(
      (a) => a.slug.toLowerCase() === activeBlogSlug.toLowerCase()
    );
    if (matched) {
      const articleMeta = buildArticleSeoMetadata(
        matched,
        uiLang,
        'https://promptron.ir'
      );
      return {
        title: articleMeta.title,
        description: articleMeta.description,
        keywords: `${baseKeywords}, ${articleMeta.keywords}`,
        canonicalUrl: articleMeta.canonicalUrl,
        ogType: 'article',
        jsonLd: articleMeta.jsonLd,
      };
    }
  }

  const routeMetaMap: Record<
    string,
    {
      path: string;
      titleFa: string;
      titleEn: string;
      descFa: string;
      descEn: string;
    }
  > = {
    studio: {
      path: '/',
      titleFa:
        'Promptron | پلتفرم تخصصی ساخت پرامت، مهندسی پرامت و ایجنت هوش مصنوعی (AI)',
      titleEn:
        'Promptron | Specialized AI Prompt Engineering & Multi-Agent Prompt Studio',
      descFa:
        'پرامپترون (Promptron) استودیو هوشمند ساخت پرامت و مهندسی پرامت فارسی و انگلیسی برای ایجنت و مدل‌های هوش مصنوعی (ai) شامل ChatGPT، Claude، Gemini و DeepSeek با کاهش ۷۰٪ مصرف توکن.',
      descEn:
        'Promptron is a specialized AI prompt engineering and agent prompt studio for ChatGPT, Claude, Gemini, and DeepSeek with 3-tier smart model routing.',
    },
    blog: {
      path: '/blog',
      titleFa:
        'وبلاگ تخصصی پرامت نویسی و مهندسی پرامت در هوش مصنوعی | Promptron',
      titleEn:
        'Prompt Engineering & AI Agent Architecture Blog | Promptron',
      descFa:
        'مقالات آموزشی پرامت نویسی، ساخت پرامت حرفه‌ای، مهندسی پرامت و بهینه‌سازی ایجنت هوش مصنوعی (ai) در پلتفرم Promptron.',
      descEn:
        'In-depth tutorials on prompt engineering, AI agent workflows, and token optimization on Promptron.',
    },
    pricing: {
      path: '/pricing',
      titleFa:
        'تعرفه‌ها و بسته‌های توکن ساخت پرامت و مهندسی پرامت | Promptron',
      titleEn: 'Pricing & Token Packages for AI Prompt Engineering | Promptron',
      descFa:
        'مشاهده تعرفه‌های اقتصادی پلتفرم Promptron برای ساخت پرامت، پرامت نویسی تعاملی و ایجنت هوش مصنوعی (ai) همراه با ۱۰ توکن رایگان آزمایشی.',
      descEn:
        'Explore Promptron token packages for fast, interactive, and advanced agentic prompt generation.',
    },
    dashboard: {
      path: '/dashboard',
      titleFa: 'داشبورد کاربری و کتابخانه پرامت | Promptron AI',
      titleEn: 'User Dashboard & Prompt Library | Promptron AI',
      descFa:
        'مدیریت پرامپت‌های ذخیره‌شده، زنجیره پروژه‌های مهندسی پرامت، پیگیری فیش‌ها و تیکت‌های پشتیبانی در پلتفرم هوش مصنوعی Promptron.',
      descEn:
        'Manage your saved prompts, project threads, orders, and support tickets in Promptron.',
    },
    guide: {
      path: '/guide',
      titleFa:
        'راهنمای جامع پرامت نویسی و مهندسی پرامت برای ایجنت هوش مصنوعی | Promptron',
      titleEn:
        'Complete Prompt Engineering & AI Agent Guide | Promptron',
      descFa:
        'آموزش گام‌به‌گام اصول ساخت پرامت، مهندسی پرامت پیشرفته و انتخاب ایجنت هوش مصنوعی (ai) در استودیو Promptron.',
      descEn:
        'Step-by-step guide to mastering prompt engineering and AI agent workflows in Promptron.',
    },
    faq: {
      path: '/faq',
      titleFa: 'سوالات متداول ساخت پرامت و مهندسی پرامت | Promptron AI',
      titleEn: 'Frequently Asked Questions (FAQ) | Promptron AI',
      descFa:
        'پاسخ به پرسش‌های متداول درباره نحوه ساخت پرامت، پرامت نویسی تعاملی، مصرف توکن و ایجنت‌های هوش مصنوعی در Promptron.',
      descEn:
        'Answers to common questions about Promptron AI prompt synthesis, token packages, and destination agents.',
    },
    terms: {
      path: '/terms',
      titleFa: 'قوانین و شرایط استفاده از پلتفرم هوش مصنوعی Promptron',
      titleEn: 'Terms of Service | Promptron AI Platform',
      descFa:
        'قوانین و مقررات استفاده از خدمات ساخت پرامت، مهندسی پرامت و ایجنت‌های هوش مصنوعی در وب‌سایت رسمی Promptron.',
      descEn:
        'Official Terms of Service for using the Promptron AI Prompt Engineering platform.',
    },
    privacy: {
      path: '/privacy',
      titleFa: 'سیاست حفظ حریم خصوصی کاربران | Promptron AI',
      titleEn: 'Privacy Policy | Promptron AI Platform',
      descFa:
        'تعهدنامه امنیت داده‌ها، احراز هویت امن Google OAuth و حفاظت از پرامپت‌های شخصی کاربران در پلتفرم Promptron.',
      descEn:
        'Privacy Policy and Google OAuth security standards at Promptron.',
    },
  };

  const selected = routeMetaMap[activeView] || routeMetaMap.studio;
  const title = isFa ? selected.titleFa : selected.titleEn;
  const description = isFa ? selected.descFa : selected.descEn;
  const canonicalUrl = `https://promptron.ir${selected.path}`;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Promptron',
    alternateName: ['پرامپترون', 'استودیو ساخت پرامت و مهندسی پرامت پرامپترون'],
    url: canonicalUrl,
    image: `https://promptron.ir${PROMPTRON_LOGO_PATH}`,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: ['fa-IR', 'en-US'],
    description,
    keywords: baseKeywords,
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'IRT',
      lowPrice: '145000',
      highPrice: '890000',
      offerCount: '3',
    },
  };

  return {
    title,
    description,
    keywords: baseKeywords,
    canonicalUrl,
    ogType: 'website',
    jsonLd,
  };
}

export const SeoHead: React.FC<SeoHeadProps> = ({
  activeView,
  uiLang,
  activeBlogSlug,
  articles,
}) => {
  useEffect(() => {
    const meta = resolveRouteSeoMetadata({
      activeView,
      uiLang,
      activeBlogSlug,
      articles,
    });

    document.title = meta.title;

    upsertMetaTag('meta[name="description"]', {
      name: 'description',
      content: meta.description,
    });
    upsertMetaTag('meta[name="keywords"]', {
      name: 'keywords',
      content: meta.keywords,
    });
    upsertLinkTag('link[rel="canonical"]', {
      rel: 'canonical',
      href: meta.canonicalUrl,
    });
    upsertLinkTag('link[rel="icon"]', {
      rel: 'icon',
      type: 'image/jpeg',
      href: PROMPTRON_LOGO_PATH,
    });

    upsertMetaTag('meta[property="og:title"]', {
      property: 'og:title',
      content: meta.title,
    });
    upsertMetaTag('meta[property="og:description"]', {
      property: 'og:description',
      content: meta.description,
    });
    upsertMetaTag('meta[property="og:url"]', {
      property: 'og:url',
      content: meta.canonicalUrl,
    });
    upsertMetaTag('meta[property="og:type"]', {
      property: 'og:type',
      content: meta.ogType,
    });
    upsertMetaTag('meta[property="og:image"]', {
      property: 'og:image',
      content: `https://promptron.ir${PROMPTRON_LOGO_PATH}`,
    });

    upsertMetaTag('meta[name="twitter:title"]', {
      name: 'twitter:title',
      content: meta.title,
    });
    upsertMetaTag('meta[name="twitter:description"]', {
      name: 'twitter:description',
      content: meta.description,
    });
    upsertMetaTag('meta[name="twitter:image"]', {
      name: 'twitter:image',
      content: `https://promptron.ir${PROMPTRON_LOGO_PATH}`,
    });

    upsertJsonLd('promptron-dynamic-jsonld', meta.jsonLd);
  }, [activeView, uiLang, activeBlogSlug, articles]);

  return null;
};
