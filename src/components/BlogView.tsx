import React, { useState, useEffect } from 'react';
import {
  Search,
  ArrowRight,
  ArrowLeft,
  MessageSquare,
  Send,
  BookOpen,
  Share2,
  Check,
  AlertCircle,
  LogIn,
} from 'lucide-react';
import {
  BlogArticle,
  SaasUser,
  buildArticleSeoMetadata,
} from '../utils/saasStore';
import { parseGeneratedEditorialCoverSvg } from '../utils/uiHelpers';

interface BlogCoverBannerProps {
  coverImageUrl: string;
  alt: string;
  variant: 'hero' | 'card';
}

const BlogCoverBanner: React.FC<BlogCoverBannerProps> = ({
  coverImageUrl,
  alt,
  variant,
}) => {
  const parsed = parseGeneratedEditorialCoverSvg(coverImageUrl);
  const isHero = variant === 'hero';

  if (parsed) {
    return (
      <div
        data-testid={isHero ? 'blog-cover-banner' : 'blog-card-cover-banner'}
        dir="ltr"
        className={`w-full relative overflow-hidden flex flex-col justify-between text-left select-none ${
          isHero
            ? 'min-h-[190px] sm:min-h-[260px] md:min-h-[300px] p-4 sm:p-6 md:p-8'
            : 'min-h-[168px] sm:min-h-[192px] p-4 sm:p-5'
        }`}
        style={{
          background: `linear-gradient(135deg, #0F172A 0%, #1E293B 55%, ${parsed.primaryColor} 100%)`,
        }}
      >
        {/* Subtle technical grid overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        {/* Decorative radial accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 sm:w-56 sm:h-56 rounded-full blur-2xl opacity-25"
          style={{ backgroundColor: parsed.secondaryColor }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-12 w-40 h-40 sm:w-56 sm:h-56 rounded-full blur-2xl opacity-25"
          style={{ backgroundColor: parsed.primaryColor }}
        />

        {/* Kicker badge */}
        <div className="relative z-10 max-w-full">
          <span
            className={`inline-block max-w-full truncate px-2.5 sm:px-3 py-1 rounded-full bg-white/12 text-[#93C5FD] font-bold tracking-wider uppercase ${
              isHero ? 'text-[10px] sm:text-xs' : 'text-[10px]'
            }`}
          >
            {parsed.kicker}
          </span>
        </div>

        {/* Responsive Title & Divider */}
        <div className="relative z-10 my-3 sm:my-4 max-w-full">
          <div
            data-testid={isHero ? 'blog-cover-title' : undefined}
            className={`font-display font-bold text-white leading-snug break-words ${
              isHero
                ? 'text-sm sm:text-xl md:text-2xl'
                : 'text-xs sm:text-base line-clamp-2'
            }`}
          >
            {parsed.title || alt}
          </div>
          <div className="w-14 sm:w-24 h-1 rounded-full bg-[#60A5FA] mt-2.5 sm:mt-3" />
        </div>

        {/* Footer editorial line — never overflows horizontally */}
        <div
          data-testid={isHero ? 'blog-cover-subtitle' : undefined}
          className={`relative z-10 font-mono text-[#CBD5E1] break-words leading-snug ${
            isHero ? 'text-[11px] sm:text-xs md:text-sm' : 'text-[10px] sm:text-[11px]'
          }`}
        >
          {parsed.subtitle}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={isHero ? 'blog-cover-banner' : 'blog-card-cover-banner'}
      className={`w-full bg-[#0F172A] relative overflow-hidden ${
        isHero ? 'aspect-[16/9] max-h-80' : 'aspect-[16/9]'
      }`}
    >
      <img
        src={coverImageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover ${
          isHero ? '' : 'transition-transform duration-300 hover:scale-105'
        }`}
      />
    </div>
  );
};

interface BlogViewProps {
  uiLang: 'fa' | 'en';
  articles: BlogArticle[];
  activeSlug: string | null;
  currentUser: SaasUser | null;
  onSelectArticleSlug: (slug: string | null) => void;
  onAddComment: (articleIdOrSlug: string, content: string) => {
    success: boolean;
    errorFa?: string;
    errorEn?: string;
  };
  onRequireLogin: () => void;
}

export const BlogView: React.FC<BlogViewProps> = ({
  uiLang,
  articles,
  activeSlug,
  currentUser,
  onSelectArticleSlug,
  onAddComment,
  onRequireLogin,
}) => {
  const isFa = uiLang === 'fa';
  const [searchQuery, setSearchQuery] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentSuccess, setCommentSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const selectedArticle = activeSlug
    ? articles.find(
        (a) => a.slug.toLowerCase() === activeSlug.toLowerCase()
      ) || null
    : null;

  // Dynamic SEO Head Management (<title>, <meta name="description">, <meta name="keywords">, canonical, JSON-LD)
  useEffect(() => {
    const origin = 'https://promptron.ir';

    const upsertMeta = (
      selector: string,
      attrName: 'name' | 'property',
      attrValue: string,
      content: string
    ) => {
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    let canonicalEl = document.head.querySelector(
      'link[rel="canonical"]'
    ) as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }

    let jsonLdScript = document.head.querySelector(
      'script[data-seo="blog-jsonld"]'
    ) as HTMLScriptElement | null;
    if (!jsonLdScript) {
      jsonLdScript = document.createElement('script');
      jsonLdScript.type = 'application/ld+json';
      jsonLdScript.setAttribute('data-seo', 'blog-jsonld');
      document.head.appendChild(jsonLdScript);
    }

    if (selectedArticle) {
      const seo = buildArticleSeoMetadata(selectedArticle, uiLang, origin);
      document.title = seo.title;
      upsertMeta('meta[name="description"]', 'name', 'description', seo.description);
      upsertMeta('meta[name="keywords"]', 'name', 'keywords', seo.keywords);
      upsertMeta('meta[property="og:title"]', 'property', 'og:title', seo.title);
      upsertMeta(
        'meta[property="og:description"]',
        'property',
        'og:description',
        seo.description
      );
      canonicalEl.setAttribute('href', seo.canonicalUrl);
      jsonLdScript.textContent = JSON.stringify(seo.jsonLd);
    } else {
      const indexTitle = isFa
        ? 'وبلاگ و مقالات تخصصی مهندسی پرامپت | Promptron'
        : 'Prompt Engineering Blog & Guides | Promptron';
      const indexDesc = isFa
        ? 'مقالات آموزشی مهندسی پرامپت، مسیریابی هوشمند مدل‌های هوش مصنوعی (ChatGPT, Claude, Gemini, DeepSeek) و بهینه‌سازی مصرف توکن.'
        : 'In-depth articles on AI prompt engineering, smart model routing across ChatGPT, Claude, Gemini, and DeepSeek, and token optimization.';
      document.title = indexTitle;
      upsertMeta('meta[name="description"]', 'name', 'description', indexDesc);
      upsertMeta('meta[property="og:title"]', 'property', 'og:title', indexTitle);
      upsertMeta(
        'meta[property="og:description"]',
        'property',
        'og:description',
        indexDesc
      );
      canonicalEl.setAttribute('href', `${origin}/blog`);
      jsonLdScript.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: indexTitle,
        description: indexDesc,
        url: `${origin}/blog`,
      });
    }
  }, [selectedArticle, uiLang, isFa]);

  const filteredArticles = articles.filter((art) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      art.titleFa.toLowerCase().includes(q) ||
      art.titleEn.toLowerCase().includes(q) ||
      art.excerptFa.toLowerCase().includes(q) ||
      art.categoryFa.toLowerCase().includes(q) ||
      (art.metaKeywords || []).some((k) => k.toLowerCase().includes(q))
    );
  });

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArticle) return;
    setCommentError(null);
    setCommentSuccess(false);

    const res = onAddComment(selectedArticle.slug, commentText);
    if (!res.success) {
      setCommentError(
        isFa ? res.errorFa || 'خطا در ثبت نظر' : res.errorEn || 'Error posting comment'
      );
      return;
    }
    setCommentText('');
    setCommentSuccess(true);
    setTimeout(() => setCommentSuccess(false), 3500);
  };

  const handleCopyArticleUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // ignore iframe clipboard restriction
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // =====================================================================
  // SINGLE ARTICLE VIEW (/blog/[slug])
  // =====================================================================
  if (selectedArticle) {
    const title = isFa
      ? selectedArticle.titleFa
      : selectedArticle.titleEn || selectedArticle.titleFa;
    const category = isFa
      ? selectedArticle.categoryFa
      : selectedArticle.categoryEn || selectedArticle.categoryFa;
    const htmlContent = isFa
      ? selectedArticle.contentHtmlFa
      : selectedArticle.contentHtmlEn || selectedArticle.contentHtmlFa;

    return (
      <article className="max-w-[900px] mx-auto px-3 sm:px-6 pt-5 sm:pt-8 pb-16 sm:pb-20 relative z-10">
        {/* Top Back & Share Navigation Bar — strictly single-line buttons on mobile */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 mb-4 sm:mb-6">
          <button
            type="button"
            data-testid="blog-back-btn"
            onClick={() => onSelectArticleSlug(null)}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-[38px] rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white hover:border-[#1A73E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFa ? (
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            ) : (
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            )}
            <span>{isFa ? 'بازگشت به وبلاگ' : 'Back to Blog'}</span>
          </button>

          <button
            type="button"
            data-testid="blog-share-btn"
            onClick={handleCopyArticleUrl}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm font-semibold text-[#5F6368] dark:text-gray-300 hover:text-[#1A73E8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#1E8E3E] shrink-0" />
                <span>{isFa ? 'کپی شد' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isFa ? 'اشتراک‌گذاری' : 'Share'}</span>
              </>
            )}
          </button>
        </div>

        {/* Main Article Card */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow overflow-hidden">
          {/* Responsive Cover Thumbnail Banner */}
          <BlogCoverBanner
            coverImageUrl={selectedArticle.coverImageUrl}
            alt={title}
            variant="hero"
          />

          <div className="p-4 sm:p-8 md:p-10">
            {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-[#5F6368] dark:text-gray-400 mb-2.5 sm:mb-3">
              <span className="font-semibold text-[#1A73E8] dark:text-blue-400">
                {category}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isFa ? (
                  <>
                    نویسنده: <bdi dir="auto">{selectedArticle.authorName}</bdi>
                  </>
                ) : (
                  <>
                    By <bdi dir="auto">{selectedArticle.authorName}</bdi>
                  </>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{selectedArticle.publishedAt}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {isFa
                  ? `${selectedArticle.readTimeMinutes.toLocaleString('fa-IR')} دقیقه مطالعه`
                  : `${selectedArticle.readTimeMinutes} min read`}
              </span>
            </div>

            {/* Primary H1 Title — crisp mobile typography rhythm */}
            <h1
              className="font-display text-lg sm:text-2xl md:text-3xl font-bold text-[#1F1F1F] dark:text-white leading-snug mb-3 sm:mb-4 break-words"
              style={{ textWrap: 'balance' }}
            >
              {title}
            </h1>

            {/* Meta Description Lead — matches active UI language */}
            <p
              dir="auto"
              className="text-xs sm:text-base text-[#5F6368] dark:text-gray-300 leading-relaxed pb-4 sm:pb-6 border-b border-[#F1F3F4] dark:border-gray-800"
            >
              {isFa
                ? selectedArticle.metaDescription
                : selectedArticle.excerptEn || selectedArticle.metaDescription}
            </p>

            {/* Rich Article Body Content (H2, Paragraphs, Lists, Images, Video, Audio, Links) */}
            <div
              className="blog-article-content mt-4 sm:mt-6 text-[13px] sm:text-base text-[#1F1F1F] dark:text-gray-100 leading-relaxed break-words"
              dangerouslySetInnerHTML={{ __html: htmlContent }}
            />

            {/* SEO Meta Keywords & Slug Footer */}
            <div className="mt-8 pt-6 border-t border-[#F1F3F4] dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5F6368] dark:text-gray-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#1F1F1F] dark:text-gray-200">
                  {isFa ? 'کلمات کلیدی سئو:' : 'SEO Keywords:'}
                </span>
                <span>{(selectedArticle.metaKeywords || []).join(' · ')}</span>
              </div>
              <span className="font-mono text-[11px]" dir="ltr">
                /blog/{selectedArticle.slug}
              </span>
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* AUTHENTICATED USER COMMENT THREAD SYSTEM                          */}
        {/* ================================================================= */}
        <section
          aria-label={isFa ? 'نظرات کاربران' : 'Article Comments'}
          className="mt-8 bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 sm:p-8"
        >
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F1F3F4] dark:border-gray-800">
            <h2 className="font-display text-lg font-bold text-[#1F1F1F] dark:text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-[#1A73E8] dark:text-blue-400" />
              <span>
                {isFa
                  ? `دیدگاه‌ها (${selectedArticle.comments.length.toLocaleString('fa-IR')})`
                  : `Comments (${selectedArticle.comments.length})`}
              </span>
            </h2>
          </div>

          {/* Comment Submission Form (Authenticated vs Guest Guard) */}
          <div className="mt-5">
            {currentUser ? (
              <form onSubmit={handleCommentSubmit} className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#5F6368] dark:text-gray-300">
                  <span>
                    {isFa
                      ? `ثبت دیدگاه به نام: ${currentUser.fullName}`
                      : `Posting as: ${currentUser.fullName}`}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value);
                    if (commentError) setCommentError(null);
                  }}
                  placeholder={
                    isFa
                      ? 'نظر، سوال یا تجربه خود را درباره این مقاله بنویسید...'
                      : 'Share your thoughts or questions about this article...'
                  }
                  aria-label={isFa ? 'متن نظر شما' : 'Your comment'}
                  className="w-full p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                />

                {commentError && (
                  <div
                    role="alert"
                    className="p-3 rounded-2xl bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-300 text-xs font-semibold flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{commentError}</span>
                  </div>
                )}

                {commentSuccess && (
                  <div className="p-3 rounded-2xl bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>
                      {isFa
                        ? 'دیدگاه شما با موفقیت در این مقاله ثبت شد.'
                        : 'Your comment has been published.'}
                    </span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isFa ? 'ثبت نظر' : 'Post Comment'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
                    {isFa
                      ? 'برای ثبت دیدگاه وارد شوید'
                      : 'Sign in to comment'}
                  </div>
                  <p className="text-xs text-[#5F6368] dark:text-gray-400 mt-0.5">
                    {isFa
                      ? 'کاربران عضو می‌توانند نظر و سوال خود را ثبت کنند.'
                      : 'Members can post questions and feedback.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFa ? 'ورود / ثبت‌نام' : 'Sign In'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Existing Comments List */}
          <div className="mt-6 space-y-3.5">
            {selectedArticle.comments.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#5F6368] dark:text-gray-400">
                {isFa
                  ? 'هنوز دیدگاهی ثبت نشده است.'
                  : 'No comments yet.'}
              </div>
            ) : (
              selectedArticle.comments.map((cmt) => (
                <div
                  key={cmt.id}
                  className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/80 border border-[#E2E8F0] dark:border-gray-700"
                >
                  <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1F1F1F] dark:text-white">
                        {cmt.userFullName}
                      </span>
                      {cmt.userRole === 'admin' && (
                        <span className="text-[#1A73E8] dark:text-blue-400 font-semibold">
                          {isFa ? '(مدیریت)' : '(Admin)'}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#5F6368] dark:text-gray-400 tabular-nums">
                      {cmt.createdAt}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#1F1F1F] dark:text-gray-200 leading-relaxed whitespace-pre-wrap">
                    {cmt.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </article>
    );
  }

  // =====================================================================
  // BLOG INDEX PAGE (/blog)
  // =====================================================================
  return (
    <div className="max-w-[1160px] mx-auto px-3 sm:px-6 pt-5 sm:pt-8 pb-16 sm:pb-20 relative z-10">
      {/* Blog Header & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3.5 sm:gap-4 mb-6 sm:mb-8">
        <div>
          <div className="inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold text-[#1A73E8] dark:text-blue-400 mb-1.5 sm:mb-2">
            <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>{isFa ? 'پایگاه دانش' : 'Knowledge Base'}</span>
          </div>
          <h1
            className="font-display text-xl sm:text-3xl font-bold text-[#1F1F1F] dark:text-white tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            {isFa ? 'وبلاگ Promptron' : 'Promptron Blog'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#5F6368] dark:text-gray-300 max-w-2xl leading-relaxed">
            {isFa
              ? 'راهنماهای مهندسی پرامپت و بهینه‌سازی مصرف توکن برای مدل‌های AI.'
              : 'Prompt engineering guides and token optimization tips for leading AI models.'}
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#5F6368] dark:text-gray-400 absolute top-3.5 start-3.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isFa ? 'جستجو در مقالات...' : 'Search articles...'
            }
            aria-label={isFa ? 'جستجو در مقالات وبلاگ' : 'Search blog articles'}
            className="w-full ps-10 pe-4 py-2.5 rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
          />
        </div>
      </div>

      {/* Articles Grid */}
      {filteredArticles.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 p-12 text-center">
          <p className="text-sm font-semibold text-[#5F6368] dark:text-gray-300">
            {isFa
              ? 'مقاله‌ای با این عبارت یافت نشد.'
              : 'No articles matched your search.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredArticles.map((art) => {
            const title = isFa ? art.titleFa : art.titleEn || art.titleFa;
            const excerpt = isFa
              ? art.excerptFa
              : art.excerptEn || art.excerptFa;
            const category = isFa
              ? art.categoryFa
              : art.categoryEn || art.categoryFa;

            return (
              <article
                key={art.id}
                className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow overflow-hidden flex flex-col justify-between transition-all hover:border-[#1A73E8]"
              >
                <div>
                  {/* Responsive Article Thumbnail */}
                  <button
                    type="button"
                    onClick={() => onSelectArticleSlug(art.slug)}
                    className="w-full block overflow-hidden cursor-pointer text-start"
                  >
                    <BlogCoverBanner
                      coverImageUrl={art.coverImageUrl}
                      alt={title}
                      variant="card"
                    />
                  </button>

                  <div className="p-4 sm:p-6">
                    {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5F6368] dark:text-gray-400 mb-2">
                      <span className="font-semibold text-[#1A73E8] dark:text-blue-400">
                        {category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{art.publishedAt}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {isFa
                          ? `${art.readTimeMinutes.toLocaleString('fa-IR')} دقیقه`
                          : `${art.readTimeMinutes} min`}
                      </span>
                    </div>

                    {/* Article Title */}
                    <h2 className="font-display text-sm sm:text-lg font-bold text-[#1F1F1F] dark:text-white leading-snug mb-2">
                      <button
                        type="button"
                        onClick={() => onSelectArticleSlug(art.slug)}
                        className="text-start hover:text-[#1A73E8] dark:hover:text-blue-400 transition-colors cursor-pointer"
                      >
                        {title}
                      </button>
                    </h2>

                    {/* Short Excerpt */}
                    <p className="text-xs sm:text-sm text-[#5F6368] dark:text-gray-300 leading-relaxed line-clamp-3">
                      {excerpt}
                    </p>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="px-5 sm:px-6 pb-5 pt-3 border-t border-[#F1F3F4] dark:border-gray-800 flex items-center justify-between text-xs">
                  <span className="text-[#5F6368] dark:text-gray-400 tabular-nums">
                    {isFa
                      ? `${art.comments.length.toLocaleString('fa-IR')} دیدگاه`
                      : `${art.comments.length} comments`}
                  </span>

                  <button
                    type="button"
                    onClick={() => onSelectArticleSlug(art.slug)}
                    className="inline-flex items-center gap-1 font-bold text-[#1A73E8] dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <span>{isFa ? 'مطالعه' : 'Read'}</span>
                    {isFa ? (
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
