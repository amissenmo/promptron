import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  Edit3,
  Trash2,
  Eye,
  Heading1,
  Heading2,
  Bold,
  Italic,
  List,
  Image as ImageIcon,
  Video,
  Music,
  Link as LinkIcon,
  Globe,
  Check,
  AlertCircle,
  Sparkles,
  Code,
  Quote,
  UploadCloud,
  Wand2,
  Loader2,
  X,
} from 'lucide-react';
import { BlogArticle, normalizeArticleSlug } from '../utils/saasStore';

interface AdminBlogCmsModuleProps {
  uiLang: 'fa' | 'en';
  articles: BlogArticle[];
  onSaveArticle: (input: {
    id?: string;
    slug: string;
    titleFa: string;
    titleEn?: string;
    excerptFa: string;
    excerptEn?: string;
    contentHtmlFa: string;
    contentHtmlEn?: string;
    coverImageUrl?: string;
    categoryFa?: string;
    categoryEn?: string;
    metaDescription: string;
    metaKeywords: string[] | string;
  }) => {
    success: boolean;
    article?: BlogArticle;
    errorFa?: string;
    errorEn?: string;
  };
  onDeleteArticle: (articleId: string) => void;
  onOpenArticleInBlog: (slug: string) => void;
}

export const AdminBlogCmsModule: React.FC<AdminBlogCmsModuleProps> = ({
  uiLang,
  articles,
  onSaveArticle,
  onDeleteArticle,
  onOpenArticleInBlog,
}) => {
  const isFa = uiLang === 'fa';

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [titleFa, setTitleFa] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryFa, setCategoryFa] = useState(() =>
    isFa ? 'آموزش مهندسی پرامپت' : 'Prompt Engineering Guides'
  );
  const [excerptFa, setExcerptFa] = useState('');
  const [contentHtmlFa, setContentHtmlFa] = useState(() =>
    isFa
      ? '<h2>مقدمه و اهمیت موضوع</h2>\n<p>متن اصلی مقاله را در این بخش وارد کنید...</p>'
      : '<h2>Introduction & Key Context</h2>\n<p>Write the main body of your article here...</p>'
  );
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [metaKeywords, setMetaKeywords] = useState(() =>
    isFa
      ? 'مهندسی پرامپت, هوش مصنوعی, بهینه‌سازی توکن, DeepSeek'
      : 'Prompt Engineering, AI Agents, Token Optimization, DeepSeek'
  );

  // Media / Link insertion drawer state
  const [embedType, setEmbedType] = useState<
    'image' | 'video' | 'audio' | 'link' | null
  >(null);
  const [embedUrl, setEmbedUrl] = useState('');
  const [embedLabel, setEmbedLabel] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  // Drag & Drop visual states
  const [isDraggingCover, setIsDraggingCover] = useState(false);
  const [isDraggingEditorMedia, setIsDraggingEditorMedia] = useState(false);

  // AI Auto-SEO state
  const [isAutoSeoRunning, setIsAutoSeoRunning] = useState(false);

  // Backend API Error Logs state (for Admin review)
  const [apiErrorLogs, setApiErrorLogs] = useState<
    Array<{
      id: string;
      timestamp: string;
      endpoint: string;
      tier: string;
      routedModel: string;
      customerId: string;
      statusCode: number;
      errorMessage: string;
      retryAttempts: number;
    }>
  >([]);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/admin/error-logs')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.logs)) {
          setApiErrorLogs(data.logs);
        }
      })
      .catch(() => {
        // ignore if offline
      });
  }, []);

  const resetEditorForm = () => {
    setEditingId(undefined);
    setTitleFa('');
    setSlug('');
    setCategoryFa(isFa ? 'آموزش مهندسی پرامپت' : 'Prompt Engineering Guides');
    setExcerptFa('');
    setContentHtmlFa(
      isFa
        ? '<h2>عنوان بخش اول مقاله</h2>\n<p>متن کامل و تخصصی مقاله را اینجا بنویسید...</p>'
        : '<h2>Section One Heading</h2>\n<p>Write the full article content here...</p>'
    );
    setCoverImageUrl('');
    setMetaDescription('');
    setMetaKeywords(
      isFa
        ? 'مهندسی پرامپت, هوش مصنوعی, Promptron'
        : 'Prompt Engineering, Artificial Intelligence, Promptron'
    );
    setEmbedType(null);
    setStatusBanner(null);
  };

  const handleLoadForEdit = (art: BlogArticle) => {
    setEditingId(art.id);
    setTitleFa(art.titleFa);
    setSlug(art.slug);
    setCategoryFa(art.categoryFa);
    setExcerptFa(art.excerptFa);
    setContentHtmlFa(art.contentHtmlFa);
    setCoverImageUrl(art.coverImageUrl);
    setMetaDescription(art.metaDescription);
    setMetaKeywords((art.metaKeywords || []).join(', '));
    setStatusBanner(null);
  };

  const appendHtmlSnippet = (snippet: string) => {
    setContentHtmlFa((prev) => `${prev.trim()}\n${snippet}`);
  };

  const handleConfirmEmbed = () => {
    const url = embedUrl.trim();
    const label = embedLabel.trim();
    if (!url) return;

    if (embedType === 'image') {
      appendHtmlSnippet(
        `<figure><img src="${url}" alt="${
          label || titleFa || 'Article Image'
        }" referrerpolicy="no-referrer" /></figure>`
      );
    } else if (embedType === 'video') {
      appendHtmlSnippet(
        `<video controls src="${url}" preload="metadata"></video>`
      );
    } else if (embedType === 'audio') {
      appendHtmlSnippet(`<audio controls src="${url}"></audio>`);
    } else if (embedType === 'link') {
      appendHtmlSnippet(
        `<p><a href="${url}" target="_blank" rel="noopener noreferrer">${
          label || url
        }</a></p>`
      );
    }

    setEmbedUrl('');
    setEmbedLabel('');
    setEmbedType(null);
  };

  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Invalid file result'));
        }
      };
      reader.onerror = () => reject(new Error('File read error'));
      reader.readAsDataURL(file);
    });
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCoverImageUrl(dataUrl);
      setStatusBanner({
        type: 'success',
        message: isFa
          ? `تصویر کاور «${file.name}» با موفقیت بارگذاری شد.`
          : `Cover image "${file.name}" uploaded successfully.`,
      });
    } catch {
      // ignore
    }
  };

  const handleCoverDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingCover(false);

    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCoverImageUrl(dataUrl);
      setStatusBanner({
        type: 'success',
        message: isFa
          ? `تصویر کاور «${file.name}» از طریق Drag & Drop بارگذاری شد.`
          : `Cover image "${file.name}" uploaded via Drag & Drop.`,
      });
    } catch {
      // ignore
    }
  };

  const handleEditorMediaFile = async (file: File) => {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const safeAlt =
        embedLabel.trim() ||
        titleFa.trim() ||
        file.name.replace(/\.[^.]+$/, '');
      if (file.type.startsWith('video/')) {
        appendHtmlSnippet(
          `<video controls src="${dataUrl}" preload="metadata"></video>`
        );
      } else if (file.type.startsWith('audio/')) {
        appendHtmlSnippet(`<audio controls src="${dataUrl}"></audio>`);
      } else {
        appendHtmlSnippet(
          `<figure><img src="${dataUrl}" alt="${safeAlt}" referrerpolicy="no-referrer" /></figure>`
        );
      }
      setStatusBanner({
        type: 'success',
        message: isFa
          ? `فایل رسانه‌ای «${file.name}» مستقیماً درون متن مقاله درج شد.`
          : `Media file "${file.name}" embedded directly into the article body.`,
      });
    } catch {
      // ignore
    }
  };

  const handleEditorDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingEditorMedia(false);

    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    await handleEditorMediaFile(file);
  };

  const handleInlineMediaInput = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleEditorMediaFile(file);
  };

  /**
   * "Auto-Design & SEO Optimize" Magic Button (`✨ بهینه‌سازی و سئوی خودکار متون`)
   * Sends the current raw draft text to `/api/cms/seo-optimize` and replaces the content
   * with a formatted, highly readable, SEO-optimized HTML version (H2/H3, bullets, bold keywords, meta tags).
   */
  const handleAutoDesignAndSeoOptimize = async () => {
    if (!contentHtmlFa.trim() && !titleFa.trim()) {
      setStatusBanner({
        type: 'error',
        message: isFa
          ? 'لطفاً ابتدا عنوان یا پیش‌نویس اولیه متن مقاله را وارد کنید.'
          : 'Please enter a draft title or text before running Auto-SEO.',
      });
      return;
    }

    setIsAutoSeoRunning(true);
    setStatusBanner(null);

    try {
      const response = await fetch('/api/cms/seo-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title:
            titleFa.trim() ||
            (isFa
              ? 'راهنمای تخصصی مهندسی پرامپت و هوش مصنوعی'
              : 'Complete Guide to Prompt Engineering & AI Agents'),
          rawContent: contentHtmlFa,
          category: categoryFa,
          customerId: 'admin-cms',
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (data.optimizedHtml) {
        setContentHtmlFa(data.optimizedHtml);
      }
      if (data.metaDescription) {
        setMetaDescription(data.metaDescription);
      }
      if (Array.isArray(data.metaKeywords) && data.metaKeywords.length > 0) {
        setMetaKeywords(data.metaKeywords.join(', '));
      }
      if (data.excerpt && !excerptFa.trim()) {
        setExcerptFa(data.excerpt);
      }
      if (!slug.trim() && titleFa.trim()) {
        setSlug(normalizeArticleSlug(titleFa));
      }

      setStatusBanner({
        type: 'success',
        message: isFa
          ? '✨ متن مقاله با موفقیت ساختاردهی، صفحه‌آرایی (H2/H3، بولت‌پوینت، کلمات کلیدی بولد) و برای موتورهای جستجو سئو شد.'
          : '✨ Article content automatically structured and SEO-optimized with H2/H3 headings, bullet points, and bold keywords.',
      });
    } catch {
      setStatusBanner({
        type: 'error',
        message: isFa
          ? 'خطا در ارتباط با سرویس هوشمند سئو. لطفاً دوباره تلاش کنید.'
          : 'Failed to run Auto-SEO optimization.',
      });
    } finally {
      setIsAutoSeoRunning(false);
    }
  };

  const handleSubmitArticle = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);

    const res = onSaveArticle({
      id: editingId,
      slug: slug || normalizeArticleSlug(titleFa),
      titleFa,
      excerptFa,
      contentHtmlFa,
      coverImageUrl,
      categoryFa,
      metaDescription,
      metaKeywords,
    });

    if (!res.success) {
      setStatusBanner({
        type: 'error',
        message: isFa
          ? res.errorFa || 'خطا در ذخیره مقاله'
          : res.errorEn || 'Failed to save article',
      });
      return;
    }

    setStatusBanner({
      type: 'success',
      message: isFa
        ? `مقاله «${res.article?.titleFa}» با موفقیت در وبلاگ منتشر/بروزرسانی شد.`
        : `Article "${res.article?.titleFa}" published successfully.`,
    });

    if (!editingId) {
      resetEditorForm();
    }
  };

  return (
    <div data-testid="admin-blog-cms-module" className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#1A73E8] dark:text-blue-400" />
            <span>
              {isFa
                ? 'مدیریت مقالات و وبلاگ (سیستم جامع CMS، Drag & Drop و سئوی هوشمند)'
                : 'Blog & SEO Content Management System (CMS)'}
            </span>
          </h2>
          <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
            {isFa
              ? 'انتشار و ویرایش مقالات با قابلیت کشیدن و رها کردن تصویر (Drag & Drop)، دکمه سئوی خودکار با هوش مصنوعی و تنظیمات کامل متاتگ‌ها.'
              : 'Write and edit articles with Drag & Drop media uploads, 1-click AI Auto-SEO structuring, and dedicated SEO metadata.'}
          </p>
        </div>

        {editingId && (
          <button
            type="button"
            onClick={resetEditorForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {isFa ? 'ایجاد مقاله جدید' : 'Create New Article'}
            </span>
          </button>
        )}
      </div>

      {/* Rich Text / WYSIWYG Editor + SEO Metadata Form */}
      <form
        onSubmit={handleSubmitArticle}
        className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F1F3F4] dark:border-gray-800">
          <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
            {editingId
              ? isFa
                ? 'ویرایش مقاله'
                : 'Edit Article'
              : isFa
              ? 'مقاله جدید'
              : 'New Article'}
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            {/* Magic "Auto-Design & SEO Optimize" Button */}
            <button
              type="button"
              data-testid="cms-auto-seo-button"
              disabled={isAutoSeoRunning}
              onClick={handleAutoDesignAndSeoOptimize}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#1A73E8] to-[#7C3AED] hover:from-[#1557B0] hover:to-[#6D28D9] text-white text-xs font-bold shadow-xs transition-all whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {isAutoSeoRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>{isFa ? 'سئوی خودکار' : 'Auto SEO'}</span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1A73E8] dark:text-blue-400 whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                {previewMode
                  ? isFa
                    ? 'ویرایشگر'
                    : 'Editor'
                  : isFa
                  ? 'پیش‌نمایش'
                  : 'Preview'}
              </span>
            </button>
          </div>
        </div>

        {/* Title & Category */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label
              htmlFor="cms-article-title"
              className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
            >
              {isFa ? 'عنوان مقاله (H1) *' : 'Title (H1) *'}
            </label>
            <input
              id="cms-article-title"
              type="text"
              value={titleFa}
              onChange={(e) => setTitleFa(e.target.value)}
              placeholder={
                isFa
                  ? 'مثلاً: راهنمای پرامپت‌نویسی برای DeepSeek'
                  : 'e.g., DeepSeek Prompt Engineering Guide'
              }
              className="w-full px-4 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
            />
          </div>

          <div>
            <label
              htmlFor="cms-article-category"
              className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
            >
              {isFa ? 'دسته‌بندی' : 'Category'}
            </label>
            <input
              id="cms-article-category"
              type="text"
              value={categoryFa}
              onChange={(e) => setCategoryFa(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
            />
          </div>
        </div>

        {/* WYSIWYG Formatting & Drag-and-Drop Media Editor */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200">
              {isFa ? 'متن مقاله *' : 'Article Body *'}
            </label>
            <span className="text-[11px] text-[#5F6368] dark:text-gray-400">
              {isFa
                ? 'تصویر را می‌توانید مستقیم داخل متن بکشید.'
                : 'Drag & drop images directly into the editor.'}
            </span>
          </div>

          <div className="p-2 rounded-t-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-b-0 border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                appendHtmlSnippet(
                  isFa
                    ? '<h1>تیتر اصلی بخش (H1)</h1>'
                    : '<h1>Main Section Heading (H1)</h1>'
                )
              }
              title="Heading 1 (H1)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 hover:border-[#1A73E8] cursor-pointer"
            >
              <Heading1 className="w-3.5 h-3.5" />
              <span>H1</span>
            </button>

            <button
              type="button"
              onClick={() =>
                appendHtmlSnippet(
                  isFa
                    ? '<h2>زیرتیتر تخصصی سئو (H2)</h2>'
                    : '<h2>SEO Subheading (H2)</h2>'
                )
              }
              title="Heading 2 (H2)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 hover:border-[#1A73E8] cursor-pointer"
            >
              <Heading2 className="w-3.5 h-3.5" />
              <span>H2</span>
            </button>

            <button
              type="button"
              onClick={() =>
                appendHtmlSnippet(
                  isFa
                    ? '<p><strong>متن برجسته و مهم</strong></p>'
                    : '<p><strong>Highlighted key point</strong></p>'
                )
              }
              title="Bold"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 hover:border-[#1A73E8] cursor-pointer"
            >
              <Bold className="w-3.5 h-3.5" />
              <span>Bold</span>
            </button>

            <button
              type="button"
              onClick={() =>
                appendHtmlSnippet(
                  isFa ? '<p><em>متن مورب</em></p>' : '<p><em>Italic emphasis</em></p>'
                )
              }
              title="Italic"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 hover:border-[#1A73E8] cursor-pointer"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                appendHtmlSnippet(
                  isFa
                    ? '<ul>\n  <li>نکته کلیدی اول</li>\n  <li>نکته کلیدی دوم</li>\n</ul>'
                    : '<ul>\n  <li>First key takeaway</li>\n  <li>Second key takeaway</li>\n</ul>'
                )
              }
              title="List"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 hover:border-[#1A73E8] cursor-pointer"
            >
              <List className="w-3.5 h-3.5" />
              <span>{isFa ? 'لیست' : 'List'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                appendHtmlSnippet(
                  isFa
                    ? '<blockquote>نقل قول یا نکته طلایی مهندسی پرامپت</blockquote>'
                    : '<blockquote>Key prompt engineering insight or quote</blockquote>'
                )
              }
              title="Quote"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 hover:border-[#1A73E8] cursor-pointer"
            >
              <Quote className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                appendHtmlSnippet(
                  '<p><code>Act as a Senior AI Architect</code></p>'
                )
              }
              title="Code"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 hover:border-[#1A73E8] cursor-pointer"
            >
              <Code className="w-3.5 h-3.5" />
            </button>

            <div className="h-5 w-px bg-[#E2E8F0] dark:bg-gray-700 mx-1" />

            <button
              type="button"
              onClick={() =>
                setEmbedType(embedType === 'image' ? null : 'image')
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن تصویر' : 'Embed Image'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setEmbedType(embedType === 'video' ? null : 'video')
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن ویدیو' : 'Embed Video'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setEmbedType(embedType === 'audio' ? null : 'audio')
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
            >
              <Music className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن صوت' : 'Embed Audio'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setEmbedType(embedType === 'link' ? null : 'link')
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
            >
              <LinkIcon className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن لینک' : 'Insert Link'}</span>
            </button>
          </div>

          {/* Inline Multimedia / Drag & Drop Insertion Drawer */}
          {embedType && (
            <div className="p-3.5 bg-[#E8F0FE]/60 dark:bg-blue-950/40 border border-b-0 border-[#E2E8F0] dark:border-gray-700 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="url"
                  dir="ltr"
                  value={embedUrl}
                  onChange={(e) => setEmbedUrl(e.target.value)}
                  placeholder={
                    embedType === 'image'
                      ? 'https://example.com/image.jpg'
                      : embedType === 'video'
                      ? 'https://example.com/video.mp4'
                      : embedType === 'audio'
                      ? 'https://example.com/podcast.mp3'
                      : 'https://nextron.ir'
                  }
                  className="flex-1 min-w-[220px] px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                />
                {(embedType === 'image' || embedType === 'link') && (
                  <input
                    type="text"
                    value={embedLabel}
                    onChange={(e) => setEmbedLabel(e.target.value)}
                    placeholder={
                      embedType === 'image'
                        ? isFa
                          ? 'متن جایگزین سئو (Alt Text)'
                          : 'Image Alt Text'
                        : isFa
                        ? 'عنوان لینک قابل کلیک'
                        : 'Link Anchor Text'
                    }
                    className="w-52 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                  />
                )}
                <button
                  type="button"
                  onClick={handleConfirmEmbed}
                  className="px-4 py-1.5 rounded-xl bg-[#1A73E8] text-white text-xs font-bold cursor-pointer"
                >
                  {isFa ? 'درج لینک در متن' : 'Insert URL'}
                </button>
              </div>

              {embedType !== 'link' && (
                <div
                  data-testid="cms-inline-media-dropzone"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingEditorMedia(true);
                  }}
                  onDragLeave={() => setIsDraggingEditorMedia(false)}
                  onDrop={handleEditorDrop}
                  className={`p-3 rounded-xl border-2 border-dashed transition-colors flex flex-wrap items-center justify-between gap-2 ${
                    isDraggingEditorMedia
                      ? 'border-[#1A73E8] bg-[#E8F0FE] dark:bg-blue-950/70'
                      : 'border-[#93C5FD] dark:border-blue-800 bg-white/80 dark:bg-gray-900/80'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs text-[#1F1F1F] dark:text-gray-200">
                    <UploadCloud className="w-4 h-4 text-[#1A73E8] dark:text-blue-400" />
                    <span>
                      {isFa
                        ? 'فایل تصویر یا رسانه را از کامپیوتر خود به اینجا بکشید و رها کنید (Drag & Drop)'
                        : 'Drag & Drop your media file here to embed directly into the article'}
                    </span>
                  </div>
                  <label className="px-3 py-1 rounded-lg bg-[#1A73E8] text-white text-xs font-bold cursor-pointer">
                    <span>{isFa ? 'انتخاب فایل از کامپیوتر' : 'Browse File'}</span>
                    <input
                      type="file"
                      accept="image/*,video/*,audio/*"
                      onChange={handleInlineMediaInput}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Editor Dropzone Container */}
          <div
            data-testid="cms-editor-dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingEditorMedia(true);
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              setIsDraggingEditorMedia(true);
            }}
            onDragLeave={() => setIsDraggingEditorMedia(false)}
            onDrop={handleEditorDrop}
            className={`relative rounded-b-2xl transition-all ${
              isDraggingEditorMedia
                ? 'ring-2 ring-[#1A73E8] bg-[#E8F0FE]/30 dark:bg-blue-950/30'
                : ''
            }`}
          >
            {isDraggingEditorMedia && (
              <div className="absolute inset-0 z-20 rounded-b-2xl bg-[#1A73E8]/15 backdrop-blur-[1px] border-2 border-dashed border-[#1A73E8] flex items-center justify-center pointer-events-none">
                <div className="px-4 py-2.5 rounded-2xl bg-white dark:bg-gray-900 shadow-md text-xs font-bold text-[#1A73E8] dark:text-blue-400 flex items-center gap-2">
                  <UploadCloud className="w-4 h-4" />
                  <span>
                    {isFa
                      ? 'رها کنید تا تصویر مستقیماً درون متن مقاله درج شود'
                      : 'Drop file to embed directly in the article'}
                  </span>
                </div>
              </div>
            )}

            {previewMode ? (
              <div
                className="blog-article-content p-5 rounded-b-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 min-h-[220px] text-sm text-[#1F1F1F] dark:text-gray-100"
                dangerouslySetInnerHTML={{ __html: contentHtmlFa }}
              />
            ) : (
              <textarea
                id="cms-article-body"
                rows={8}
                value={contentHtmlFa}
                onChange={(e) => setContentHtmlFa(e.target.value)}
                aria-label={
                  isFa ? 'محتوای اصلی مقاله' : 'Article Body Content'
                }
                className="w-full p-4 rounded-b-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white leading-relaxed focus:outline-none focus:border-[#1A73E8]"
              />
            )}
          </div>
        </div>

        {/* Short Excerpt & Drag-and-Drop Cover Image Uploader */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cms-article-excerpt"
              className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
            >
              {isFa ? 'چکیده مقاله' : 'Excerpt'}
            </label>
            <textarea
              id="cms-article-excerpt"
              rows={4}
              value={excerptFa}
              onChange={(e) => setExcerptFa(e.target.value)}
              placeholder={
                isFa
                  ? 'خلاصه کوتاه ۱ تا ۲ خطی...'
                  : '1-2 sentence summary...'
              }
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
              {isFa ? 'تصویر شاخص' : 'Cover Image'}
            </label>

            {/* Intuitive Drag & Drop Cover Image Zone */}
            <div
              data-testid="cms-cover-dropzone"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingCover(true);
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                setIsDraggingCover(true);
              }}
              onDragLeave={() => setIsDraggingCover(false)}
              onDrop={handleCoverDrop}
              className={`p-3.5 rounded-2xl border-2 border-dashed transition-all space-y-2.5 ${
                isDraggingCover
                  ? 'border-[#1A73E8] bg-[#E8F0FE]/60 dark:bg-blue-950/60'
                  : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[#5F6368] dark:text-gray-300">
                  <UploadCloud className="w-4 h-4 text-[#1A73E8] dark:text-blue-400 shrink-0" />
                  <span>
                    {isFa
                      ? 'تصویر کاور را اینجا رها کنید'
                      : 'Drop cover image or browse'}
                  </span>
                </div>

                <label className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1A73E8] dark:text-blue-400 whitespace-nowrap cursor-pointer shrink-0">
                  <span>{isFa ? 'آپلود' : 'Browse'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  placeholder={
                    isFa
                      ? 'https://... (خالی = کاور خودکار)'
                      : 'https://... (blank = auto cover)'
                  }
                  className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                />
                {coverImageUrl && (
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl('')}
                    title={isFa ? 'پاک کردن کاور' : 'Clear cover'}
                    className="p-1.5 rounded-xl bg-[#FCE8E6] dark:bg-red-950/50 text-[#D93025] dark:text-red-300 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated SEO Metadata Panel (Custom Slug, Meta Description, Meta Keywords) */}
        <div className="p-5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/80 border border-[#E2E8F0] dark:border-gray-700 space-y-4">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#1A73E8] dark:text-blue-400">
            <Globe className="w-4 h-4 shrink-0" />
            <span>{isFa ? 'تنظیمات سئو' : 'SEO Settings'}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cms-seo-slug"
                className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1"
              >
                {isFa ? 'نامک (URL Slug)' : 'URL Slug'}
              </label>
              <div
                className="flex items-center rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 overflow-hidden"
                dir="ltr"
              >
                <span className="px-3 py-2 bg-[#F1F3F4] dark:bg-gray-800 text-[11px] font-mono text-[#5F6368] dark:text-gray-400 border-r border-[#E2E8F0] dark:border-gray-700">
                  /blog/
                </span>
                <input
                  id="cms-seo-slug"
                  type="text"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="deepseek-prompt-engineering-guide"
                  className="flex-1 px-3 py-2 text-xs font-mono text-left text-[#1F1F1F] dark:text-white bg-transparent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cms-seo-keywords"
                className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1"
              >
                {isFa ? 'کلمات کلیدی (با ویرگول)' : 'Keywords (comma-separated)'}
              </label>
              <input
                id="cms-seo-keywords"
                type="text"
                value={metaKeywords}
                onChange={(e) => setMetaKeywords(e.target.value)}
                placeholder={
                  isFa
                    ? 'مهندسی پرامپت, DeepSeek, بهینه‌سازی توکن'
                    : 'Prompt Engineering, DeepSeek, Token Optimization'
                }
                className="w-full px-3.5 py-2 rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="cms-seo-description"
                className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200"
              >
                {isFa ? 'توضیحات متا' : 'Meta Description'}
              </label>
              <span className="text-[11px] font-mono text-[#5F6368] dark:text-gray-400 tabular-nums">
                {metaDescription.length} / 160
              </span>
            </div>
            <textarea
              id="cms-seo-description"
              rows={2}
              value={metaDescription}
              onChange={(e) => setMetaDescription(e.target.value)}
              placeholder={
                isFa
                  ? 'توضیح ۱۵۰ کاراکتری برای نتایج گوگل...'
                  : '150-character search snippet...'
              }
              className="w-full px-3.5 py-2 rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
            />
          </div>
        </div>

        {statusBanner && (
          <div
            role="alert"
            data-testid="cms-status-banner"
            className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 ${
              statusBanner.type === 'success'
                ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300'
                : 'bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-300'
            }`}
          >
            {statusBanner.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          {editingId && (
            <button
              type="button"
              onClick={resetEditorForm}
              className="px-4 py-2.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 whitespace-nowrap cursor-pointer"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {editingId
                ? isFa
                  ? 'ذخیره تغییرات'
                  : 'Update'
                : isFa
                ? 'انتشار مقاله'
                : 'Publish'}
            </span>
          </button>
        </div>
      </form>

      {/* Published Articles Table */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 sm:p-6">
        <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white mb-4">
          {isFa
            ? `مقالات منتشرشده (${articles.length.toLocaleString('fa-IR')})`
            : `Published Articles (${articles.length})`}
        </h3>

        <div className="w-full overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-gray-700">
          <table className="w-full min-w-[640px] text-start border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-gray-700 text-[11px] font-bold text-[#5F6368] dark:text-gray-400">
                <th className="py-3 px-3 text-start">
                  {isFa ? 'عنوان مقاله' : 'Article Title'}
                </th>
                <th className="py-3 px-3 text-start">
                  {isFa ? 'آدرس سئو (Slug)' : 'SEO Slug'}
                </th>
                <th className="py-3 px-3 text-start">
                  {isFa ? 'تاریخ انتشار' : 'Published'}
                </th>
                <th className="py-3 px-3 text-start">
                  {isFa ? 'نظرات' : 'Comments'}
                </th>
                <th className="py-3 px-3 text-end">
                  {isFa ? 'عملیات' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F4] dark:divide-gray-800 text-xs">
              {articles.map((art) => (
                <tr
                  key={art.id}
                  data-testid={`cms-article-row-${art.slug}`}
                  className="hover:bg-[#F8FAFD] dark:hover:bg-gray-800/60 transition-colors"
                >
                  <td className="py-3.5 px-3 font-bold text-[#1F1F1F] dark:text-white max-w-xs truncate">
                    {isFa ? art.titleFa : art.titleEn || art.titleFa}
                  </td>
                  <td
                    className="py-3.5 px-3 font-mono text-[11px] text-[#1A73E8] dark:text-blue-400"
                    dir="ltr"
                  >
                    /blog/{art.slug}
                  </td>
                  <td className="py-3.5 px-3 text-[#5F6368] dark:text-gray-300 tabular-nums">
                    {art.publishedAt}
                  </td>
                  <td className="py-3.5 px-3 text-[#5F6368] dark:text-gray-300 tabular-nums">
                    {isFa
                      ? `${art.comments.length.toLocaleString('fa-IR')} دیدگاه`
                      : `${art.comments.length}`}
                  </td>
                  <td className="py-3.5 px-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenArticleInBlog(art.slug)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1A73E8] dark:text-blue-400 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isFa ? 'مشاهده' : 'View'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadForEdit(art)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteArticle(art.id)}
                        aria-label={`Delete ${art.titleFa}`}
                        className="p-1.5 rounded-xl bg-[#FCE8E6]/60 dark:bg-red-950/40 text-[#D93025] dark:text-red-400 hover:bg-[#FCE8E6] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Backend API Error Log Monitor (For Admin Review per Backend Specs) */}
      {apiErrorLogs.length > 0 && (
        <div
          data-testid="admin-api-error-logs"
          className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
              {isFa
                ? `گزارش خطاهای ثبت‌شده API در سرور (${apiErrorLogs.length.toLocaleString('fa-IR')})`
                : `Logged Backend API Errors (${apiErrorLogs.length})`}
            </h3>
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/admin/error-logs', { method: 'DELETE' });
                setApiErrorLogs([]);
              }}
              className="text-xs font-bold text-[#D93025] dark:text-red-400 cursor-pointer"
            >
              {isFa ? 'پاکسازی لاگ خطاها' : 'Clear Error Logs'}
            </button>
          </div>
          <div className="space-y-2 text-xs">
            {apiErrorLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="font-mono text-[#D93025] dark:text-red-300">
                  [{log.statusCode}] {log.routedModel} — {log.errorMessage}
                </span>
                <span className="text-[#5F6368] dark:text-gray-400 tabular-nums">
                  {log.timestamp} • Retries: {log.retryAttempts}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
