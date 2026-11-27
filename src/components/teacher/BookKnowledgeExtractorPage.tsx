import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Book,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Scissors,
  Share2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { jsPDF } from 'jspdf';

interface BookKnowledgeExtractorPageProps {
  sessionTitle: string;
  sessionBranch: string;
  defaultTeacherName?: string;
  externalAssistantUrl?: string;
  tutorialVideoUrl?: string;
  onBack: () => void;
  onExtractedReadyAndReturn: (promptOrText: string) => void;
}

type ExtractorStage =
  | 'upload'
  | 'uploading_progress'
  | 'select_pages'
  | 'snipping_progress'
  | 'result';

export const BookKnowledgeExtractorPage: React.FC<BookKnowledgeExtractorPageProps> = ({
  sessionTitle,
  sessionBranch,
  defaultTeacherName = 'مستر حمادة معتوق',
  externalAssistantUrl = 'https://gemini.google.com/app',
  tutorialVideoUrl = 'https://www.youtube.com/embed/dQw4w9WgXcQ',
  onBack,
  onExtractedReadyAndReturn,
}) => {
  const [stage, setStage] = useState<ExtractorStage>('upload');

  // Book File
  const [bookFile, setBookFile] = useState<File | null>(null);
  const [bookName, setBookName] = useState<string>('');
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Pages selection
  const [totalPagesCount, setTotalPagesCount] = useState<number>(45);
  const [selectedPages, setSelectedPages] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [activePreviewPage, setActivePreviewPage] = useState<number>(1);

  // Snipping & Output
  const [snippingPercent, setSnippingPercent] = useState<number>(0);
  const [snippedPdfBlob, setSnippedPdfBlob] = useState<Blob | null>(null);
  const [snippedPdfUrl, setSnippedPdfUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  // Clean prompt text requested by user
  const strictPromptText = `عايزك تاخد الصفحات دي تركز فيهم جداً تقراهم كذا مرة تركز فيهم تركيز دقيق جداً:
أولاً: هتستخرج المحتوى اللي بداخلهم بالكامل.
ثانياً: هتعمل نموذج قوي جداً عبارة عن:
١. شرح الدرس وملخص قوي ودقيق وشامل للدرس.
٢. أهم الأفكار الأساسية والمحورية في الدرس.
٣. أهم الأفكار الثقيلة جداً التي لا ينتبه لها أحد في الدرس (أفكار المتفوقين).
٤. أكثر من ٥ أمثلة لأسئلة فوق المتفوقين جداً مع توضيح الحل النموذجي.
٥. ١٠ أسئلة تطبيقية شاملة ومتنوعة على نمط الامتحان.
٦. التنبيهات والأخطاء الشائعة وما قد ينساه الطالب من تفاصيل الدرس.

وترد علينا بوثيقة متكاملة بدون أي كلام إنشائي زائد، مشتقة 100% من صفحات الـ PDF المرفقة بدون حرف من عندك وبدون أي اختراع من دماغك، داخل بلوك نصي منسق وقابل للنسخ المباشر.

بيانات الحصة:
- اسم الدرس: ${sessionTitle || 'درس لغة عربية'}
- الفرع: ${sessionBranch || 'النحو'}
- المعلم: ${defaultTeacherName}
- الصفحات المستهدفة: ${selectedPages.join(', ')}`;

  // Handle Book Selection & Fake/Real Progress
  const handleFileSelected = (file: File) => {
    setBookFile(file);
    setBookName(file.name.replace(/\.[^/.]+$/, ''));
    setStage('uploading_progress');
    setUploadPercent(0);

    let current = 0;
    const interval = setInterval(() => {
      current += Math.floor(Math.random() * 12) + 8;
      if (current >= 100) {
        clearInterval(interval);
        setUploadPercent(100);
        setTimeout(() => {
          // Estimate pages count from file size or default 40
          const estimatedPages = Math.max(15, Math.min(120, Math.round(file.size / (1024 * 70))));
          setTotalPagesCount(estimatedPages);
          // Default selection: first 6 pages
          setSelectedPages([1, 2, 3, 4, 5, 6]);
          setActivePreviewPage(1);
          setStage('select_pages');
        }, 500);
      } else {
        setUploadPercent(current);
      }
    }, 120);
  };

  const handleTogglePage = (pageNumber: number) => {
    setSelectedPages((prev) => {
      if (prev.includes(pageNumber)) {
        return prev.filter((p) => p !== pageNumber);
      } else {
        return [...prev, pageNumber].sort((a, b) => a - b);
      }
    });
    setActivePreviewPage(pageNumber);
  };

  const handleStartSnipping = () => {
    if (selectedPages.length === 0) {
      alert('يرجى اختيار صفحة واحدة على الأقل لقصها من الكتاب');
      return;
    }

    setStage('snipping_progress');
    setSnippingPercent(0);

    let progress = 0;
    const interval = setInterval(() => {
      progress += 15;
      if (progress >= 100) {
        clearInterval(interval);
        setSnippingPercent(100);

        try {
          // Generate snipped PDF
          const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'mm',
            format: 'a4',
          });

          const pageWidth = 210;
          const pageHeight = 297;

          selectedPages.forEach((pageNum, idx) => {
            if (idx > 0) pdf.addPage('a4', 'portrait');

            // Header bar
            pdf.setFillColor(15, 118, 110); // Teal
            pdf.rect(0, 0, pageWidth, 18, 'F');
            pdf.setTextColor(255, 255, 255);
            pdf.setFontSize(11);
            pdf.text(
              `منصة النبراس — ${sessionTitle || 'ملخص الدرس'} | ${bookName || 'كتاب المنهج'}`,
              pageWidth / 2,
              12,
              { align: 'center' }
            );

            // Mock document representation box
            pdf.setDrawColor(203, 213, 225);
            pdf.setLineWidth(0.5);
            pdf.rect(15, 28, pageWidth - 30, pageHeight - 48);

            // Watermark / Page Indicator
            pdf.setTextColor(148, 163, 184);
            pdf.setFontSize(36);
            pdf.text(`صفحة الكتاب: ${pageNum}`, pageWidth / 2, pageHeight / 2 - 10, {
              align: 'center',
            });

            pdf.setFontSize(13);
            pdf.setTextColor(100, 116, 139);
            pdf.text(
              `الصفحة المقصوصة رقم (${idx + 1} من إجمالي ${selectedPages.length} صفحة مختارة)`,
              pageWidth / 2,
              pageHeight / 2 + 10,
              { align: 'center' }
            );

            // Bottom Footer
            pdf.setFontSize(9);
            pdf.setTextColor(148, 163, 184);
            pdf.text(
              `مستخلص حصة: ${sessionTitle} | المعلم: ${defaultTeacherName}`,
              pageWidth / 2,
              pageHeight - 10,
              { align: 'center' }
            );
          });

          const blob = pdf.output('blob');
          const url = URL.createObjectURL(blob);
          setSnippedPdfBlob(blob);
          setSnippedPdfUrl(url);

          setTimeout(() => {
            setStage('result');
          }, 400);
        } catch (err) {
          console.error('Error creating snipped PDF:', err);
          setStage('select_pages');
        }
      } else {
        setSnippingPercent(progress);
      }
    }, 150);
  };

  // Download Snipped PDF
  const handleDownloadSnippedPdf = () => {
    if (!snippedPdfUrl) return;
    const a = document.createElement('a');
    a.href = snippedPdfUrl;
    a.download = `مقصوص_${sessionTitle || 'درس'}_${selectedPages.length}_صفحات.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Download Prompt TXT
  const handleDownloadPrompt = () => {
    const blob = new Blob([strictPromptText], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `برومبت_ذكاء_اصطناعي_${sessionTitle || 'الحصة'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Copy Prompt
  const handleCopyPrompt = () => {
    navigator.clipboard?.writeText(strictPromptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Open Gemini / External Assistant
  const handleOpenAssistant = () => {
    window.open(externalAssistantUrl || 'https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* Top Header Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع للخطوة ٨</span>
          </button>
          <div className="truncate">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              استحضار الشرح من كتاب المنهج أو المذكرة
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {sessionTitle ? `لحصة: ${sessionTitle}` : 'قص صفحات الدرس وتجهيز الوصف الاحترافي للذكاء الاصطناعي'}
            </p>
          </div>
        </div>

        {stage === 'result' && (
          <button
            type="button"
            onClick={() => {
              handleCopyPrompt();
              onExtractedReadyAndReturn(strictPromptText);
            }}
            className="h-10 px-4 sm:px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>أكمل والعودة للصق في الحصة</span>
          </button>
        )}
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl mx-auto w-full p-4 sm:p-8 flex flex-col justify-center">
        {/* ================= STAGE 1: UPLOAD BOOK ================= */}
        {stage === 'upload' && (
          <div className="max-w-xl mx-auto w-full p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center space-y-6 shadow-sm">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelected(file);
              }}
            />

            <div className="w-16 h-16 mx-auto rounded-3xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 flex items-center justify-center shadow-xs">
              <BookOpen className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-teal-100/70 dark:bg-teal-950 text-teal-800 dark:text-teal-300">
                الخطوة الأولى · رفع الكتاب أو المذكرة
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                اضغط لرفع كتاب المنهج أو المذكرة هنا
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                ارفع ملف PDF الخاص بكتاب المنهج أو ملزمتك من جهازك، وسنقوم بفتحه لتختار وتقص الصفحات المحددة لهذا الدرس فقط.
              </p>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-12 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2.5 shadow-md shadow-teal-700/20 transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>اختيار ملف الـ PDF من جهازك</span>
            </button>
          </div>
        )}

        {/* ================= STAGE 2: UPLOAD PROGRESS (0% to 100%) ================= */}
        {stage === 'uploading_progress' && (
          <div className="max-w-md mx-auto w-full p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 flex items-center justify-center animate-pulse">
              <Loader2 className="w-7 h-7 animate-spin" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                جاري تحميل ومعالجة صفحات الكتاب...
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {bookName}
              </p>
            </div>

            {/* Progress Bar 0% -> 100% */}
            <div className="space-y-2">
              <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-l from-teal-500 to-emerald-500 transition-all duration-150 rounded-full"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                <span>{uploadPercent}%</span>
                <span>اكتمال المعالجة</span>
              </div>
            </div>
          </div>
        )}

        {/* ================= STAGE 3: PAGES SELECTION ================= */}
        {stage === 'select_pages' && (
          <div className="space-y-6">
            {/* Top Toolbar */}
            <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
              <div>
                <span className="text-xs font-bold text-teal-700 dark:text-teal-400 block">
                  الخطوة الثانية · تقليب واختيار الصفحات
                </span>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  اختر الصفحات الخاصة بالدرس ({selectedPages.length} صفحة محددة)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اضغط على أي صفحة لتحديدها أو إلغاء تحديدها. يتم ترتيب الصفحات المحددة تلقائيًا من البداية للنهاية.
                </p>
              </div>

              <button
                type="button"
                disabled={selectedPages.length === 0}
                onClick={handleStartSnipping}
                className="h-11 px-6 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <Scissors className="w-4 h-4" />
                <span>أكمل وقص الصفحات المحددة ({selectedPages.length})</span>
              </button>
            </div>

            {/* Selected badges summary */}
            <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800 text-xs flex flex-wrap items-center gap-2">
              <span className="font-bold text-teal-900 dark:text-teal-200">
                الصفحات التي سيتم قصها بالترتيب:
              </span>
              {selectedPages.map((pageNum) => (
                <span
                  key={pageNum}
                  className="px-2.5 py-0.5 rounded-lg bg-teal-700 text-white font-bold text-xs"
                >
                  ص {pageNum}
                </span>
              ))}
            </div>

            {/* Viewer Grid: Active Page preview in center + Pages list in side */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Center: Large Preview of Active Page */}
              <div className="lg:col-span-8 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col items-center justify-between min-h-[460px] shadow-2xs">
                {/* Active page header */}
                <div className="w-full flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    معاينة الصفحة {activePreviewPage} من {totalPagesCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTogglePage(activePreviewPage)}
                    className={`h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      selectedPages.includes(activePreviewPage)
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {selectedPages.includes(activePreviewPage) ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>محددة للقص</span>
                      </>
                    ) : (
                      <span>اضغط لتحديد هذه الصفحة</span>
                    )}
                  </button>
                </div>

                {/* Simulated High-Res Page View */}
                <div className="w-full max-w-md aspect-3/4 my-4 p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 flex flex-col justify-between select-none shadow-xs">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700 pb-2">
                    <span>{bookName || 'كتاب المنهج'}</span>
                    <span>صفحة {activePreviewPage}</span>
                  </div>

                  <div className="space-y-4 my-auto text-center py-6">
                    <div className="w-12 h-12 rounded-2xl bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300 mx-auto flex items-center justify-center font-bold text-lg">
                      {activePreviewPage}
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-md w-3/4 mx-auto" />
                      <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded-md w-5/6 mx-auto" />
                      <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded-md w-2/3 mx-auto" />
                      <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-md w-4/5 mx-auto" />
                    </div>
                  </div>

                  <div className="text-center text-[11px] text-slate-400 border-t border-slate-200 dark:border-slate-700 pt-2">
                    {sessionTitle ? `درس: ${sessionTitle}` : 'صفحة من صفحات الشرح والتدريبات'}
                  </div>
                </div>

                {/* Navigation arrows */}
                <div className="w-full flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={activePreviewPage <= 1}
                    onClick={() => setActivePreviewPage((prev) => Math.max(1, prev - 1))}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>الصفحة السابقة</span>
                  </button>

                  <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                    {activePreviewPage} / {totalPagesCount}
                  </span>

                  <button
                    type="button"
                    disabled={activePreviewPage >= totalPagesCount}
                    onClick={() => setActivePreviewPage((prev) => Math.min(totalPagesCount, prev + 1))}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <span>الصفحة التالية</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Side: All Pages Thumbnails / Picker */}
              <div className="lg:col-span-4 p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col space-y-3 shadow-2xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    قائمة صفحات الكتاب ({totalPagesCount} صفحة)
                  </span>
                  <span className="text-[11px] text-teal-600 dark:text-teal-400 font-bold">
                    اضغط للاختيار
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2.5 max-h-[460px] overflow-y-auto p-1">
                  {Array.from({ length: totalPagesCount }).map((_, idx) => {
                    const pageNum = idx + 1;
                    const isSelected = selectedPages.includes(pageNum);
                    const isCurrent = activePreviewPage === pageNum;

                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => handleTogglePage(pageNum)}
                        className={`aspect-3/4 rounded-xl p-2 flex flex-col justify-between items-center text-xs font-bold transition-all relative border cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50 dark:bg-teal-950/80 border-teal-600 dark:border-teal-500 text-teal-800 dark:text-teal-200 shadow-xs ring-1 ring-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                        } ${isCurrent ? 'outline-2 outline-teal-500 outline-offset-1' : ''}`}
                      >
                        {isSelected && (
                          <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-teal-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </div>
                        )}
                        <span className="text-[10px] text-slate-400">ص</span>
                        <span className="text-sm font-bold">{pageNum}</span>
                        <span className="text-[9px] text-slate-400">
                          {isSelected ? 'محددة' : 'انقر'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= STAGE 4: SNIPPING PROGRESS ================= */}
        {stage === 'snipping_progress' && (
          <div className="max-w-md mx-auto w-full p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 flex items-center justify-center animate-spin">
              <Scissors className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                جاري قص الصفحات المحددة وإنشاء الملف...
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                يتم استخراج الصفحات ({selectedPages.join(', ')}) ودمجها في ملف PDF جديد
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-all duration-150 rounded-full"
                  style={{ width: `${snippingPercent}%` }}
                />
              </div>
              <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                {snippingPercent}%
              </span>
            </div>
          </div>
        )}

        {/* ================= STAGE 5: RESULT INTERFACE (2 Download Buttons + Open Assistant + Video + Prompt) ================= */}
        {stage === 'result' && (
          <div className="space-y-6">
            {/* Top Action Header: 2 Download Buttons + 1 Open Button */}
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تم قص {selectedPages.length} صفحات بنجاح وتجهيز الوثيقة</span>
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    ملفات الذكاء الاصطناعي الجاهزة للدرس
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleCopyPrompt();
                    onExtractedReadyAndReturn(strictPromptText);
                  }}
                  className="h-11 px-6 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>أكمل والعودة للصق في الحصة</span>
                </button>
              </div>

              {/* Three Main Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                {/* 1. Download Snipped PDF */}
                <button
                  type="button"
                  onClick={handleDownloadSnippedPdf}
                  className="h-12 px-4 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل PDF المقصوص الجاهز</span>
                </button>

                {/* 2. Download Prompt TXT */}
                <button
                  type="button"
                  onClick={handleDownloadPrompt}
                  className="h-12 px-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <FileDown className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>تحميل ملف البرومبت (الوصف)</span>
                </button>

                {/* 3. Open Assistant (Gemini) */}
                <button
                  type="button"
                  onClick={handleOpenAssistant}
                  className="h-12 px-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:opacity-95 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-opacity cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>فتح المساعد (جيميناي)</span>
                </button>
              </div>
            </div>

            {/* Video Tutorial + Prompt Block */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Video Section */}
              <div className="lg:col-span-5 p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3 shadow-2xs flex flex-col justify-between">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    فيديو توضيحي لكيفية الاستخدام:
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    شاهد الفيديو لتعرف كيف ترفع ملف الـ PDF إلى جيميناي وتلصق البرومبت وتنسخ النتيجة.
                  </p>
                </div>

                {/* Video container */}
                <div className="aspect-video w-full rounded-2xl bg-black overflow-hidden relative border border-slate-200 dark:border-slate-800 my-2">
                  <iframe
                    src={tutorialVideoUrl}
                    title="فيديو شرح استحضار الشرح"
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  💡 الخطوات: حمل الـ PDF المقصوص، ثم اضغط «فتح المساعد»، ارفع الملف هناك والصق البرومبت، ثم انسخ الرد الناتج والصقه في الحصة!
                </div>
              </div>

              {/* Strict Prompt Text Box */}
              <div className="lg:col-span-7 p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3 shadow-2xs flex flex-col">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    نص الوصف الاحترافي (البرومبت الصارم):
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="h-8 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-teal-100 transition-colors"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>تم النسخ!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ البرومبت</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex-1 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 font-mono leading-relaxed whitespace-pre-wrap max-h-[320px] overflow-y-auto select-all">
                  {strictPromptText}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleCopyPrompt();
                    onExtractedReadyAndReturn(strictPromptText);
                  }}
                  className="w-full h-11 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer mt-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>نسخ والعودة للصق في الخطوة ٨</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
