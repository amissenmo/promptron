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
      <article className="max-w-[900px] mx-auto px-4 sm:px-6 pt-8 pb-20 relative z-10">
        {/* Top Back Navigation Bar */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={() => onSelectArticleSlug(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white hover:border-[#1A73E8] transition-colors cursor-pointer"
          >
            {isFa ? (
              <ArrowRight className="w-4 h-4" />
            ) : (
              <ArrowLeft className="w-4 h-4" />
            )}
            <span>
              {isFa ? 'بازگشت به فهرست مقالات وبلاگ' : 'Back to Blog Articles'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyArticleUrl}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#5F6368] dark:text-gray-300 hover:text-[#1A73E8] cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#1E8E3E]" />
                <span>{isFa ? 'لینک مقاله کپی شد' : 'Link Copied'}</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'اشتراک‌گذاری مقاله' : 'Share Article'}</span>
              </>
            )}
          </button>
        </div>

        {/* Main Article Card */}
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow overflow-hidden">
          {/* Cover Thumbnail Banner */}
          <div className="w-full h-56 sm:h-80 bg-[#0F172A] relative overflow-hidden">
            <img
              src={selectedArticle.coverImageUrl}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-10">
            {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5F6368] dark:text-gray-400 mb-3">
              <span className="font-semibold text-[#1A73E8] dark:text-blue-400">
                {category}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isFa ? `نویسنده: ${selectedArticle.authorName}` : `By ${selectedArticle.authorName}`}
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

            {/* Primary H1 Title */}
            <h1
              className="font-display text-2xl sm:text-3xl font-bold text-[#1F1F1F] dark:text-white leading-snug mb-4"
              style={{ textWrap: 'balance' }}
            >
              {title}
            </h1>

            {/* Meta Description Lead */}
            <p className="text-sm sm:text-base text-[#5F6368] dark:text-gray-300 leading-relaxed pb-6 border-b border-[#F1F3F4] dark:border-gray-800">
              {selectedArticle.metaDescription}
            </p>

            {/* Rich Article Body Content (H2, Paragraphs, Lists, Images, Video, Audio, Links) */}
            <div
              className="blog-article-content mt-6 text-sm sm:text-base text-[#1F1F1F] dark:text-gray-100 leading-relaxed"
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
                  ? `دیدگاه‌ها و نظرات کاربران (${selectedArticle.comments.length.toLocaleString('fa-IR')})`
                  : `Reader Comments (${selectedArticle.comments.length})`}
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
              <div className="p-5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
                    {isFa
                      ? 'برای ثبت نظر در این مقاله وارد حساب کاربری خود شوید'
                      : 'Sign in to join the discussion'}
                  </div>
                  <p className="text-xs text-[#5F6368] dark:text-gray-400 mt-0.5">
                    {isFa
                      ? 'کاربران عضو می‌توانند دیدگاه‌ها و سوالات تخصصی خود را در انتهای هر مقاله منتشر کنند.'
                      : 'Authenticated members can post comments and questions on any article.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>
                    {isFa ? 'ورود / ثبت‌نام برای ثبت نظر' : 'Sign In to Comment'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Existing Comments List */}
          <div className="mt-6 space-y-3.5">
            {selectedArticle.comments.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#5F6368] dark:text-gray-400">
                {isFa
                  ? 'هنوز دیدگاهی برای این مقاله ثبت نشده است. اولین نفری باشید که نظر می‌دهید!'
                  : 'No comments yet. Be the first to share your thoughts!'}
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
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 pt-8 pb-20 relative z-10">
      {/* Blog Header & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#1A73E8] dark:text-blue-400 mb-2">
            <BookOpen className="w-4 h-4" />
            <span>
              {isFa
                ? 'مجله تخصصی و پایگاه دانش مهندسی پرامپت'
                : 'Prompt Engineering Knowledge Base & Editorial'}
            </span>
          </div>
          <h1
            className="font-display text-2xl sm:text-3xl font-bold text-[#1F1F1F] dark:text-white tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            {isFa
              ? 'وبلاگ و مقالات آموزشی Promptron'
              : 'Promptron Blog & Technical Guides'}
          </h1>
          <p className="mt-1.5 text-sm text-[#5F6368] dark:text-gray-300 max-w-2xl">
            {isFa
              ? 'جدیدترین تکنیک‌های پرامپت‌نویسی برای ChatGPT، Claude، Gemini و DeepSeek به همراه راهکارهای بهینه‌سازی مصرف توکن.'
              : 'Practical techniques for ChatGPT, Claude, Gemini, and DeepSeek alongside token optimization architectures.'}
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
              isFa
                ? 'جستجو در عنوان یا کلمات کلیدی مقالات...'
                : 'Search articles or SEO keywords...'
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
                  {/* Article Thumbnail */}
                  <button
                    type="button"
                    onClick={() => onSelectArticleSlug(art.slug)}
                    className="w-full h-48 bg-[#0F172A] block overflow-hidden cursor-pointer text-start"
                  >
                    <img
                      src={art.coverImageUrl}
                      alt={title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                    />
                  </button>

                  <div className="p-5 sm:p-6">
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
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white leading-snug mb-2.5">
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
                    className="inline-flex items-center gap-1 font-bold text-[#1A73E8] dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>{isFa ? 'مطالعه مقاله کامل' : 'Read Article'}</span>
                    {isFa ? (
                      <ArrowLeft className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5" />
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
