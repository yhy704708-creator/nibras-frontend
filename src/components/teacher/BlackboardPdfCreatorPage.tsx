import React, { useState, useRef } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { jsPDF } from 'jspdf';

interface BlackboardPdfCreatorPageProps {
  sessionTitle: string;
  defaultTeacherName?: string;
  onBack: () => void;
  onGeneratedAndUploaded: (result: {
    pdfTitle: string;
    pdfUrl: string;
    pagesCount: number;
  }) => void;
}

interface BoardImageItem {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
}

export const BlackboardPdfCreatorPage: React.FC<BlackboardPdfCreatorPageProps> = ({
  sessionTitle,
  defaultTeacherName = 'مستر حمادة معتوق',
  onBack,
  onGeneratedAndUploaded,
}) => {
  const [images, setImages] = useState<BoardImageItem[]>([]);
  const [docTitle, setDocTitle] = useState<string>(
    sessionTitle ? `سبورة الحصة — ${sessionTitle}` : 'سبورة الحصة'
  );
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newItems: BoardImageItem[] = [];
    Array.from(fileList).forEach((file, idx) => {
      if (file.type.startsWith('image/')) {
        const previewUrl = URL.createObjectURL(file);
        newItems.push({
          id: `board-img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          previewUrl,
          name: file.name,
        });
      }
    });
    setImages((prev) => [...prev, ...newItems]);
  };

  const handleRemoveImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleCreatePdf = async () => {
    if (images.length === 0) {
      alert('يرجى إضافة صورة واحدة على الأقل لسبورة الحصة');
      return;
    }

    setIsGenerating(true);
    setProgressText('جاري إعداد صفحات سبورة الحصة...');

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 10;
      const contentWidth = pageWidth - margin * 2;
      const contentHeight = pageHeight - margin * 2 - 15; // reserve bottom for footer

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        setProgressText(`معالجة صورة السبورة (${i + 1} من ${images.length})...`);

        if (i > 0) {
          pdf.addPage('a4', 'portrait');
        }

        // Load image into HTML Image element
        const img = new Image();
        img.src = item.previewUrl;
        await new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve;
        });

        const naturalWidth = img.naturalWidth || 800;
        const naturalHeight = img.naturalHeight || 600;
        const ratio = Math.min(
          contentWidth / naturalWidth,
          contentHeight / naturalHeight
        );

        const renderWidth = naturalWidth * ratio;
        const renderHeight = naturalHeight * ratio;
        const posX = margin + (contentWidth - renderWidth) / 2;
        const posY = margin + (contentHeight - renderHeight) / 2;

        try {
          pdf.addImage(img, 'JPEG', posX, posY, renderWidth, renderHeight);
        } catch {
          // fallback if format issue
        }

        // Footer numbering
        pdf.setFontSize(10);
        pdf.setTextColor(100, 116, 139);
        const footerText = `منصة النبراس — ${defaultTeacherName} | سبورة الحصة — صفحة ${i + 1} من ${images.length}`;
        pdf.text(footerText, pageWidth / 2, pageHeight - 8, {
          align: 'center',
        });
      }

      setProgressText('تم الانتهاء، جاري حفظ وتعيين ملف السبورة...');

      const blob = pdf.output('blob');
      const generatedUrl = URL.createObjectURL(blob);

      onGeneratedAndUploaded({
        pdfTitle: docTitle.trim() || `سبورة الحصة — ${sessionTitle}`,
        pdfUrl: generatedUrl,
        pagesCount: images.length,
      });
    } catch (err) {
      console.error('Error generating blackboard PDF:', err);
      alert('حدث خطأ أثناء تجميع ملف الـ PDF للسبورة، يرجى المحاولة مرة أخرى.');
      setIsGenerating(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* Top Header Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع لتفاصيل الحصة</span>
          </button>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              إنشاء PDF من صور سبورة الحصة
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {sessionTitle ? `لحصة: ${sessionTitle}` : 'دمج صور السبورة في ملف PDF واحد مرقم الصفحات'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={images.length === 0 || isGenerating}
          onClick={handleCreatePdf}
          className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري الإنشاء...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              <span>إنشاء PDF واعتماده للسبورة ({images.length} صورة)</span>
            </>
          )}
        </button>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-4xl mx-auto w-full p-4 sm:p-8 space-y-6">
        {/* Title input */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2 shadow-2xs">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
            اسم ملف سبورة الحصة:
          </label>
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="مثال: سبورة الحصة — شرح الممنوع من الصرف"
            className="w-full h-11 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          />
        </div>

        {/* Upload Card */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-teal-300 dark:border-teal-800/80 text-center space-y-4 shadow-2xs">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleAddFiles(e.target.files)}
          />

          <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <ImageIcon className="w-7 h-7" />
          </div>

          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              اضغط لرفع صور سبورة الحصة المكتوبة
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              يمكنك اختيار صورة واحدة أو مجموعة صور دفعة واحدة من جهازك (10 أو 15 صورة أو أكثر) ليتم دمجها في ملف PDF مرتب الصفحات.
            </p>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-11 px-6 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صور السبورة من الجهاز</span>
          </button>
        </div>

        {/* Loading Progress */}
        {isGenerating && (
          <div className="p-5 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 flex items-center gap-3">
            <Loader2 className="w-5 h-5 text-teal-600 animate-spin shrink-0" />
            <span className="text-xs font-bold text-teal-900 dark:text-teal-200">
              {progressText}
            </span>
          </div>
        )}

        {/* Uploaded Images List */}
        {images.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                صفحات السبورة المضافة ({images.length} صفحة):
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة المزيد من الصور</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {images.map((img, index) => (
                <div
                  key={img.id}
                  className="group relative rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
                >
                  {/* Badge: Page number */}
                  <div className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-white text-[10px] font-bold">
                    صورة رقم {index + 1}
                  </div>

                  {/* Delete button */}
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(img.id)}
                    className="absolute top-2 left-2 z-10 w-7 h-7 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow-xs"
                    title="حذف هذه الصورة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="aspect-3/4 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                    <img
                      src={img.previewUrl}
                      alt={`سبورة ${index + 1}`}
                      className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                    />
                  </div>

                  <div className="p-2.5 text-center border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block truncate">
                      صفحة {index + 1}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
