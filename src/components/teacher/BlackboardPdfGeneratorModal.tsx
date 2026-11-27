import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';

interface BlackboardPdfGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTeacherName?: string;
  defaultPhone?: string;
  defaultSessionTitle?: string;
  onGenerated: (result: {
    pdfTitle: string;
    pdfUrl: string;
    pdfBlob: Blob;
    pagesCount: number;
  }) => void;
}

// 10 Distinctive Professional Arabic Covers for Mr. Hamada Moatouk
const READY_COVERS = [
  {
    id: 'cover-1',
    title: 'النسيم الزمردي',
    bg: 'from-emerald-800 via-teal-900 to-slate-950',
    accent: '#0D9488',
    pattern: 'radial-gradient(circle at 20% 20%, rgba(20, 184, 166, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-2',
    title: 'الملكي الكحلي',
    bg: 'from-blue-900 via-slate-900 to-slate-950',
    accent: '#2563EB',
    pattern: 'radial-gradient(circle at 80% 20%, rgba(59, 130, 246, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-3',
    title: 'نبراس العقيق',
    bg: 'from-rose-900 via-stone-900 to-slate-950',
    accent: '#E11D48',
    pattern: 'radial-gradient(circle at 50% 30%, rgba(244, 63, 94, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-4',
    title: 'البنفسج الوقور',
    bg: 'from-purple-900 via-slate-900 to-slate-950',
    accent: '#9333EA',
    pattern: 'radial-gradient(circle at 20% 80%, rgba(168, 85, 247, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-5',
    title: 'الأصالة الذهبية',
    bg: 'from-amber-900 via-stone-900 to-slate-950',
    accent: '#D97706',
    pattern: 'radial-gradient(circle at 70% 70%, rgba(245, 158, 11, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-6',
    title: 'الصفوة الفيروزي',
    bg: 'from-cyan-900 via-teal-950 to-slate-950',
    accent: '#0891B2',
    pattern: 'radial-gradient(circle at 30% 50%, rgba(6, 182, 212, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-7',
    title: 'البرهان القرمزي',
    bg: 'from-red-950 via-slate-900 to-black',
    accent: '#DC2626',
    pattern: 'radial-gradient(circle at 50% 20%, rgba(239, 68, 68, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-8',
    title: 'البيان النيلي',
    bg: 'from-indigo-950 via-slate-900 to-slate-950',
    accent: '#4F46E5',
    pattern: 'radial-gradient(circle at 80% 80%, rgba(99, 102, 241, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-9',
    title: 'الفجر الزيتوني',
    bg: 'from-emerald-950 via-stone-900 to-slate-950',
    accent: '#059669',
    pattern: 'radial-gradient(circle at 20% 30%, rgba(16, 185, 129, 0.25) 0%, transparent 50%)',
  },
  {
    id: 'cover-10',
    title: 'الفخامة السوداء',
    bg: 'from-slate-900 via-neutral-900 to-black',
    accent: '#14B8A6',
    pattern: 'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.1) 0%, transparent 50%)',
  },
];

interface BoardPageItem {
  id: string;
  file?: File;
  previewUrl: string;
  name: string;
}

export const BlackboardPdfGeneratorModal: React.FC<
  BlackboardPdfGeneratorModalProps
> = ({
  isOpen,
  onClose,
  defaultTeacherName = 'مستر حمادة معتوق',
  defaultPhone = '01114711585',
  defaultSessionTitle = '',
  onGenerated,
}) => {
  // Wizard steps: 1: meta -> 2: cover -> 3: pages & images -> 4: generate & preview
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Meta info
  const [docTitle, setDocTitle] = useState(
    defaultSessionTitle
      ? `صبورة الحصة — ${defaultSessionTitle}`
      : 'صبورة الحصة التفاعلية'
  );
  const [docDesc, setDocDesc] = useState(
    'مخططات وخرائط الصبورة المكتوبة بخط اليد لشرح الدرس والشواهد النحوية والبلاغية'
  );
  const [teacherName, setTeacherName] = useState(defaultTeacherName);
  const [teacherPhone, setTeacherPhone] = useState(defaultPhone);

  // Cover selection
  const [selectedCoverId, setSelectedCoverId] = useState<string>('cover-1');
  const [customCoverUrl, setCustomCoverUrl] = useState<string>('');
  const customCoverInputRef = useRef<HTMLInputElement | null>(null);

  // Blackboard Pages
  const [pages, setPages] = useState<BoardPageItem[]>([]);
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);
  const singleFileInputRef = useRef<HTMLInputElement | null>(null);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generatedPdfUrl, setGeneratedPdfUrl] = useState<string>('');
  const [generatedBlob, setGeneratedBlob] = useState<Blob | null>(null);

  if (!isOpen) return null;

  // Multi-file upload handler
  const handleUploadMultipleImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newItems: BoardPageItem[] = [];
    Array.from(files).forEach((file, idx) => {
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        newItems.push({
          id: `page-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          previewUrl: url,
          name: file.name.replace(/\.[^/.]+$/, ''),
        });
      }
    });
    setPages((prev) => [...prev, ...newItems]);
  };

  const handleRemovePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  // Generate Real Multi-page PDF with jsPDF
  const handleBuildPdf = async () => {
    if (pages.length === 0) {
      alert('يرجى إضافة صورة واحدة على الأقل لصفحات الصبورة');
      return;
    }

    setIsGenerating(true);
    setGenerationProgress(5);

    try {
      // Standard A4 portrait: 210 x 297 mm
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pdfWidth = 210;
      const pdfHeight = 297;

      // 1. Draw Cover Page (Page 1)
      setGenerationProgress(15);
      const chosenCover =
        READY_COVERS.find((c) => c.id === selectedCoverId) || READY_COVERS[0];

      // Create a canvas for the cover page to render text & background cleanly
      const coverCanvas = document.createElement('canvas');
      coverCanvas.width = 1240;
      coverCanvas.height = 1754; // A4 150dpi ratio
      const ctx = coverCanvas.getContext('2d');

      if (ctx) {
        if (customCoverUrl) {
          // Custom Cover Image
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = customCoverUrl;
          await new Promise((res) => {
            img.onload = res;
            img.onerror = res;
          });
          ctx.drawImage(img, 0, 0, coverCanvas.width, coverCanvas.height);
        } else {
          // Dynamic Artistic Gradient Cover
          const grad = ctx.createLinearGradient(0, 0, 0, coverCanvas.height);
          grad.addColorStop(0, '#0f172a');
          grad.addColorStop(0.4, chosenCover.accent);
          grad.addColorStop(1, '#020617');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, coverCanvas.width, coverCanvas.height);

          // Decorative Gold/Accent Border
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.lineWidth = 14;
          ctx.strokeRect(40, 40, coverCanvas.width - 80, coverCanvas.height - 80);

          ctx.strokeStyle = chosenCover.accent;
          ctx.lineWidth = 4;
          ctx.strokeRect(55, 55, coverCanvas.width - 110, coverCanvas.height - 110);

          // Top Header
          ctx.textAlign = 'center';
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 42px sans-serif';
          ctx.fillText('منصة النبراس في اللغة العربية', coverCanvas.width / 2, 220);

          ctx.fillStyle = chosenCover.accent;
          ctx.font = 'bold 30px sans-serif';
          ctx.fillText('ملفات صبورة الحصة الحصرية', coverCanvas.width / 2, 280);

          // Title
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 64px sans-serif';
          ctx.fillText(docTitle, coverCanvas.width / 2, 680);

          // Description
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '32px sans-serif';
          ctx.fillText(docDesc.slice(0, 50), coverCanvas.width / 2, 780);

          // Footer
          ctx.fillStyle = '#94a3b8';
          ctx.font = '34px sans-serif';
          ctx.fillText(`إعداد: ${teacherName}`, coverCanvas.width / 2, 1420);

          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 36px monospace';
          ctx.fillText(`للتواصل والدعم: ${teacherPhone}`, coverCanvas.width / 2, 1490);
        }

        const coverDataUrl = coverCanvas.toDataURL('image/jpeg', 0.92);
        pdf.addImage(coverDataUrl, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      }

      setGenerationProgress(30);

      // 2. Add Blackboard Pages
      for (let i = 0; i < pages.length; i++) {
        pdf.addPage();
        const pItem = pages[i];

        // Load image to compute aspect ratio and draw on A4
        const img = new Image();
        img.src = pItem.previewUrl;
        await new Promise((res) => {
          img.onload = res;
          img.onerror = res;
        });

        // Fit within margins
        const margin = 10;
        const maxW = pdfWidth - margin * 2;
        const maxH = pdfHeight - margin * 2 - 15; // reserve space for header/footer

        let drawW = maxW;
        let drawH = (img.height / (img.width || 1)) * drawW;

        if (drawH > maxH) {
          drawH = maxH;
          drawW = (img.width / (img.height || 1)) * drawH;
        }

        const posX = margin + (maxW - drawW) / 2;
        const posY = margin + 12 + (maxH - drawH) / 2;

        pdf.addImage(pItem.previewUrl, 'JPEG', posX, posY, drawW, drawH);

        // Header text on page
        pdf.setFontSize(9);
        pdf.setTextColor(100, 116, 139);
        pdf.text(
          `${docTitle} — ${teacherName}`,
          pdfWidth / 2,
          8,
          { align: 'center' }
        );

        // Footer Page Number
        pdf.setFontSize(9);
        pdf.setTextColor(148, 163, 184);
        pdf.text(
          `الصفحة ${i + 1} من ${pages.length}`,
          pdfWidth / 2,
          pdfHeight - 6,
          { align: 'center' }
        );

        const currentProg = Math.round(30 + ((i + 1) / pages.length) * 65);
        setGenerationProgress(currentProg);
      }

      setGenerationProgress(98);

      const blob = pdf.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      setGeneratedBlob(blob);
      setGeneratedPdfUrl(blobUrl);

      setGenerationProgress(100);
      setStep(4);
    } catch (err: any) {
      alert(`حدث خطأ أثناء بناء ملف الـ PDF: ${err?.message || 'خطأ غير معروف'}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadLocally = () => {
    if (!generatedPdfUrl) return;
    const a = document.createElement('a');
    a.href = generatedPdfUrl;
    a.download = `${docTitle.trim() || 'صبورة-الحصة'}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleConfirmAndInsert = () => {
    if (!generatedPdfUrl || !generatedBlob) return;
    onGenerated({
      pdfTitle: docTitle,
      pdfUrl: generatedPdfUrl,
      pdfBlob: generatedBlob,
      pagesCount: pages.length + 1,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                منشئ PDF صبورة الحصة الذكي
              </h2>
              <p className="text-[11px] text-slate-500">
                تحويل صور الصبورة المكتوبة بخط اليد إلى مستند PDF احترافي مع غلاف وترقيم
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              خطوة {step} من ٤
            </span>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* STEP 1: معلومات الصبورة والمدرس */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                  الخطوة الأولى: بيانات ملف الصبورة
                </span>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اكتب اسم الملف ووصفه ومعلومات التواصل التي ستُطبع على غلاف الـ PDF
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    عنوان مستند صبورة الحصة *
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="مثال: صبورة الحصة — شرح الممنوع من الصرف"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    وصف مختصر عن محتوى الصبورة
                  </label>
                  <textarea
                    rows={2}
                    value={docDesc}
                    onChange={(e) => setDocDesc(e.target.value)}
                    placeholder="مثال: خرائط ذهنية، أمثلة إعرابية، وشواهد الدرس بخط يد المعلم"
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      اسم المعلم
                    </label>
                    <input
                      type="text"
                      value={teacherName}
                      onChange={(e) => setTeacherName(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      رقم الموبايل / واتساب المعلم
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={teacherPhone}
                      onChange={(e) => setTeacherPhone(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold focus:outline-none text-right"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: اختيار غلاف الكتاب */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة الثانية: تصميم غلاف الصبورة
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    اختر من بين ١٠ أغلفة جاهزة للغة العربية أو ارفع صورة غلاف مخصصة
                  </p>
                </div>

                <input
                  ref={customCoverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setCustomCoverUrl(URL.createObjectURL(f));
                      setSelectedCoverId('custom');
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => customCoverInputRef.current?.click()}
                  className="h-8 px-3 rounded-lg bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع غلاف من جهازك</span>
                </button>
              </div>

              {/* Cover Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {READY_COVERS.map((cov) => {
                  const isSelected =
                    selectedCoverId === cov.id && !customCoverUrl;
                  return (
                    <button
                      key={cov.id}
                      type="button"
                      onClick={() => {
                        setSelectedCoverId(cov.id);
                        setCustomCoverUrl('');
                      }}
                      className={`relative aspect-[3/4] rounded-2xl p-2.5 flex flex-col justify-between text-right border transition-all cursor-pointer overflow-hidden ${
                        isSelected
                          ? 'border-teal-500 ring-2 ring-teal-500/30 shadow-md scale-[1.02]'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      } bg-gradient-to-br ${cov.bg}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-[9px] font-bold text-slate-300">
                          غلاف
                        </span>
                        {isSelected && (
                          <div className="w-4 h-4 rounded-full bg-teal-500 text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                      </div>

                      <div className="space-y-0.5">
                        <p className="text-[10px] font-bold text-white truncate">
                          {cov.title}
                        </p>
                        <p className="text-[8px] text-slate-300 truncate">
                          {docTitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {customCoverUrl && (
                <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-800 dark:text-teal-200">
                    تم اختيار غلاف مخصص تم رفعه من جهازك
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomCoverUrl('');
                      setSelectedCoverId('cover-1');
                    }}
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    إلغاء واستخدام الأغلفة الجاهزة
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: رفع صفحات الصبورة بالترتيب */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة الثالثة: صور صفحات الصبورة ({pages.length} صفحة)
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ارفع صور السبورة الملتقطة بكاميرا الموبايل؛ يمكنك رفعها جميعًا مرة واحدة
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={multiFileInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadMultipleImages(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => multiFileInputRef.current?.click()}
                    className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>رفع الصور دفعة واحدة</span>
                  </button>

                  <input
                    ref={singleFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadMultipleImages(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => singleFileInputRef.current?.click()}
                    className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة صفحة</span>
                  </button>
                </div>
              </div>

              {pages.length === 0 ? (
                <div
                  onClick={() => multiFileInputRef.current?.click()}
                  className="p-10 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 bg-slate-50/60 dark:bg-slate-800/40 text-center space-y-3 cursor-pointer transition-all"
                >
                  <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                    اضغط هنا لرفع صور صبورة الحصة من هاتفك أو جهازك
                  </p>
                  <p className="text-xs text-slate-500">
                    يقبل جميع صيغ الصور (JPG, PNG, WEBP) وتُرتب الصفحات تلقائيًا
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {pages.map((p, idx) => (
                    <div
                      key={p.id}
                      className="group relative rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-[4/3] bg-black/10 flex items-center justify-center overflow-hidden">
                        <img
                          src={p.previewUrl}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-bold backdrop-blur-xs">
                          صفحة {idx + 1}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemovePage(p.id)}
                          className="absolute top-2 left-2 w-7 h-7 rounded-lg bg-rose-600/90 text-white flex items-center justify-center opacity-90 hover:opacity-100 transition-opacity cursor-pointer shadow-xs"
                          title="حذف هذه الصفحة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="p-2 text-center text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {p.name || `صفحة الصبورة #${idx + 1}`}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STEP 4: التقدم، الإنشاء، الفتح والتحميل */}
          {step === 4 && (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-3xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  تم إنشاء ملف PDF لصبورة الحصة بنجاح!
                </h3>
                <p className="text-xs text-slate-500">
                  تم دمج الغلاف الفني و{pages.length} صفحة من صفحات الصبورة وترقيمها بالكامل
                </p>
              </div>

              {/* Progress bar */}
              <div className="w-full max-w-sm mx-auto space-y-1.5">
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-teal-600 transition-all duration-300 rounded-full"
                    style={{ width: `${generationProgress}%` }}
                  />
                </div>
                <span className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400">
                  {generationProgress}% مكتمل
                </span>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto pt-2">
                <a
                  href={generatedPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 rounded-xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-teal-100/70 transition-colors cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>فتح وعرض الـ PDF</span>
                </a>

                <button
                  type="button"
                  onClick={handleDownloadLocally}
                  className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل الـ PDF على الجهاز</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="px-5 py-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
          {step > 1 && step < 4 && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => setStep((s) => (s - 1) as any)}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>السابق</span>
            </button>
          )}

          <div className="ms-auto flex items-center gap-2">
            {step < 3 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as any)}
                className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>التالي</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                disabled={isGenerating || pages.length === 0}
                onClick={handleBuildPdf}
                className="h-10 px-6 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري التوليد ({generationProgress}%)...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>إنشاء PDF صبورة الحصة</span>
                  </>
                )}
              </button>
            )}

            {step === 4 && (
              <button
                type="button"
                onClick={handleConfirmAndInsert}
                className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>اعتماد وربط بالدرس الآن</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
