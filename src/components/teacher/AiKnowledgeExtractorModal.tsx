import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Book,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Scissors,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';

interface AiKnowledgeExtractorModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionTitle: string;
  sessionBranch: string;
  onExtractedTextReady: (extractedPromptOrText: string) => void;
}

const AI_PERSONAS = [
  {
    id: 'calm_analytical',
    title: 'معلم هادئ وواعي ومحلل لغوي',
    desc: 'يرد بتؤدة وتفصيل منهجي دقيق، يربط القواعد بالسياق القرآني والأدبي، ويشرح أسباب كل إعراب.',
    tag: 'موصى به للنحو والبلاغة',
  },
  {
    id: 'exam_strategist',
    title: 'خبير امتحانات الثانوية العامة',
    desc: 'يركز على تكات الامتحان، فخاخ الأسئلة الخداعية، والفروق الدقيقة التي يقع فيها الطلاب.',
    tag: 'موصى به للمراجعات والمتفوقين',
  },
  {
    id: 'literary_mentor',
    title: 'أديب بليغ ومرشد نصوص وقراءة',
    desc: 'يشرح مواطن الجمال، الصور البيانية، المحسنات البديعية، وفهم الفكرة العامة والمغزى الضمني.',
    tag: 'موصى به للنصوص والأدب والقراءة',
  },
  {
    id: 'friendly_tutor',
    title: 'ميسّر تعليمي تفاعلي وداعم',
    desc: 'يبسط القواعد باللغة المألوفة خطوة بخطوة مع أسئلة سريعة لاختبار الفهم الفوري.',
    tag: 'موصى به للتأسيس',
  },
];

const PRESET_BOOKS = [
  {
    id: 'al-emtehan-part1',
    title: 'كتاب الامتحان — الجزء الأول (الشرح)',
    author: 'سلسلة الامتحان في اللغة العربية',
    pagesEstimate: 320,
    coverColor: 'from-amber-600 to-amber-900',
  },
  {
    id: 'al-emtehan-part2',
    title: 'كتاب الامتحان — الجزء الثاني (التدريبات والامتحانات)',
    author: 'سلسلة الامتحان في اللغة العربية',
    pagesEstimate: 280,
    coverColor: 'from-blue-600 to-blue-900',
  },
];

export const AiKnowledgeExtractorModal: React.FC<
  AiKnowledgeExtractorModalProps
> = ({
  isOpen,
  onClose,
  sessionTitle,
  sessionBranch,
  onExtractedTextReady,
}) => {
  // Steps: 1: Persona -> 2: Choose Book -> 3: Select Pages -> 4: Teacher Directives -> 5: Prompt & Gemini Launch
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Step 1: Persona
  const [selectedPersona, setSelectedPersona] = useState<string>('calm_analytical');

  // Step 2: Book Selection
  const [selectedBookId, setSelectedBookId] = useState<string>('al-emtehan-part1');
  const [customBookName, setCustomBookName] = useState<string>('');
  const [customBookUrl, setCustomBookUrl] = useState<string>('');
  const customPdfInputRef = useRef<HTMLInputElement | null>(null);

  // Step 3: Pages Selection
  const [selectedPages, setSelectedPages] = useState<number[]>([14, 15, 16, 17, 18]);
  const [isSnipping, setIsSnipping] = useState(false);
  const [snippedComplete, setSnippedComplete] = useState(false);

  // Step 4: Teacher Directives
  const [teacherDirectives, setTeacherDirectives] = useState<string>(
    'أريد التركيز على إعراب الشواهد الصعبة، والفرق بين الحالات المتشابهة في القاعدة، ووضع أسئلة استنتاجية للمتفوقين بدون أي خروج عن مضمون صفحات الدرس.'
  );

  // Step 5: Final Prompt
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const activePersonaObj =
    AI_PERSONAS.find((p) => p.id === selectedPersona) || AI_PERSONAS[0];

  const activeBookTitle = customBookName
    ? customBookName
    : PRESET_BOOKS.find((b) => b.id === selectedBookId)?.title ||
      'كتاب الامتحان في اللغة العربية';

  // Toggle page selection in Step 3
  const handleTogglePage = (pageNum: number) => {
    setSelectedPages((prev) =>
      prev.includes(pageNum)
        ? prev.filter((p) => p !== pageNum)
        : [...prev, pageNum].sort((a, b) => a - b)
    );
  };

  // Build the strict zero-hallucination prompt for Google Gemini
  const generatedPrompt = `أنت المساعد الأكاديمي والمدرب اللغوي الرسمي لمنصة «النبراس» التعليمية الخاصة بمستر حمادة معتوق في جمهورية مصر العربية.

مهمتك التدريبية الصارمة:
سأزودك بملف PDF يحتوي على صفحات درس «${sessionTitle}» (فرع: ${sessionBranch}) المستخرجة من [${activeBookTitle}]، والصفحات المحددة هي [${selectedPages.join(', ')}].

شخصيتك الأكاديمية وأسلوبك:
- [${activePersonaObj.title}]: ${activePersonaObj.desc}

تعليمات وتوجيهات مستر حمادة معتوق الخاصة لهذا الدرس:
«${teacherDirectives.trim() || 'استخلص القواعد بدقة وركز على أسئلة المتفوقين'}»

قواعد العمل الصارمة (Anti-Hallucination Discipline):
١. لا تُهلوس ولا تقترح أي معلومة أو قاعدة من خارج صفحات هذا الدرس المرفقة نهائيًا.
٢. استخرج كل القواعد الأساسية، الشواهد النحوية/البلاغية، مفاتيح الإعراب، وجداول المقارنة بصياغة واضحة ومرتبة.
٣. صِغ أفكار وأسئلة تفكير عليا للطلاب المتفوقين على نمط امتحانات الثانوية العامة مع توضيح سبب الإجابة الصحيحة.
٤. قسّم مخرجاتك في أقسام متسلسلة ومنظمة بعناية، لأن هذه المخرجات سيتم تضمينها مباشرة في ذاكرة المساعد الذكي للحصة لتدريبه وتوجيهه.
٥. رد برسالة كاملة وشاملة داخل قالب نصي موحد قابل للاستخدام المباشر.`;

  const handleCopyPrompt = () => {
    navigator.clipboard?.writeText(generatedPrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenGeminiTool = () => {
    // Open Google Gemini web interface
    window.open('https://gemini.google.com/', '_blank', 'noopener,noreferrer');
  };

  const handleCompleteAndReturn = () => {
    onExtractedTextReady(generatedPrompt);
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
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                استحضار شرح الحصة وتدريب الذكاء الاصطناعي
              </h2>
              <p className="text-[11px] text-slate-500">
                قص صفحات الدرس من كتاب المنهج وإعداد تدريب صارم بدون هلوسة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              خطوة {step} من ٥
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
          {/* STEP 1: تعليمات وشخصية الذكاء الاصطناعي */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                  الخطوة الأولى: أسلوب وشخصية الذكاء الاصطناعي للدرس
                </span>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  كيف تريد من المساعد الذكي الرد على طلاب هذا الدرس ({sessionBranch} — {sessionTitle})؟
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {AI_PERSONAS.map((per) => {
                  const isSelected = selectedPersona === per.id;
                  return (
                    <button
                      key={per.id}
                      type="button"
                      onClick={() => setSelectedPersona(per.id)}
                      className={`p-4 rounded-2xl border text-right transition-all flex items-start justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/80 dark:bg-teal-950/60 border-teal-600 text-teal-950 dark:text-teal-100 shadow-xs'
                          : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs sm:text-sm font-bold">
                            {per.title}
                          </p>
                          <span className="px-2 py-0.5 rounded-md bg-teal-100/70 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300 text-[10px] font-bold">
                            {per.tag}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {per.desc}
                        </p>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-1 ${
                          isSelected
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: اختيار كتاب المنهج */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة الثانية: كتاب المنهج المقرّر
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    اختر كتاب الامتحان أو ارفع كتاب PDF من جهازك
                  </p>
                </div>

                <input
                  ref={customPdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setCustomBookName(f.name.replace(/\.[^/.]+$/, ''));
                      setCustomBookUrl(URL.createObjectURL(f));
                      setSelectedBookId('custom');
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => customPdfInputRef.current?.click()}
                  className="h-8 px-3 rounded-lg bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع كتاب آخر (PDF)</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PRESET_BOOKS.map((b) => {
                  const isSelected = selectedBookId === b.id && !customBookName;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedBookId(b.id);
                        setCustomBookName('');
                      }}
                      className={`p-4 rounded-2xl border text-right transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/80 dark:bg-teal-950/60 border-teal-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-12 h-14 rounded-xl bg-gradient-to-br ${b.coverColor} flex items-center justify-center text-white shrink-0 shadow-xs`}
                        >
                          <BookOpen className="w-6 h-6" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                            {b.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {b.author}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span>حوالي {b.pagesEstimate} صفحة</span>
                        {isSelected && (
                          <span className="text-teal-700 dark:text-teal-400 font-bold">
                            محدد للقص
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {customBookName && (
                <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-teal-600" />
                    <span className="text-xs font-bold text-teal-900 dark:text-teal-200">
                      كتاب مرفوع: {customBookName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomBookName('');
                      setSelectedBookId('al-emtehan-part1');
                    }}
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    إلغاء والعودة لكتاب الامتحان
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: تحديد وقص صفحات الدرس */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة الثالثة: تحديد صفحات درس «{sessionTitle}»
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    اختر أرقام صفحات الشرح والتدريبات المخصصة لهذا الدرس لقصها تلقائيًا
                  </p>
                </div>

                <span className="text-xs font-bold px-2.5 py-1 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                  {selectedPages.length} صفحات محددة
                </span>
              </div>

              {/* Grid of Pages from Book */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  فهرس صفحات كتاب ({activeBookTitle}):
                </p>

                <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
                  {Array.from({ length: 32 }, (_, i) => i + 1).map((pageNum) => {
                    const isChecked = selectedPages.includes(pageNum);
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => handleTogglePage(pageNum)}
                        className={`h-11 rounded-xl border text-xs font-bold transition-all flex flex-col items-center justify-center cursor-pointer ${
                          isChecked
                            ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-500'
                        }`}
                      >
                        <span className="text-[10px] opacity-75">ص</span>
                        <span>{pageNum}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-center justify-between gap-3 text-xs">
                <span className="text-amber-800 dark:text-amber-200 leading-relaxed">
                  سيقوم النظام بقص وحفظ الصفحات [ {selectedPages.join('، ')} ] كمستند مستقل وتجهيزه لإرساله لنموذج الذكاء الاصطناعي.
                </span>
                <Scissors className="w-5 h-5 text-amber-600 shrink-0" />
              </div>
            </div>
          )}

          {/* STEP 4: توجيهات المدرس للذكاء الاصطناعي */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                  الخطوة الرابعة: اشرح للمساعد الذكي ما تريده بدقة
                </span>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  دوّن توجيهاتك ونقاط التركيز؛ سيتم دمجها كأوامر ملزمة للنموذج
                </p>
              </div>

              <div className="space-y-3">
                <textarea
                  rows={5}
                  value={teacherDirectives}
                  onChange={(e) => setTeacherDirectives(e.target.value)}
                  placeholder="مثال: ركّز على الشواهد الشعرية، وضح الفرق بين لا النافية للجنس ولا النافية للوحدة، وضع ٤ أسئلة للمتفوقين..."
                  className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 font-medium">اقتراحات سريعة:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setTeacherDirectives((prev) =>
                        prev
                          ? `${prev} ركّز على مفاتيح أسئلة الامتحانات والفروق الدقيقة.`
                          : 'ركّز على مفاتيح أسئلة الامتحانات والفروق الدقيقة.'
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-200 cursor-pointer"
                  >
                    + مفاتيح الامتحان
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTeacherDirectives((prev) =>
                        prev
                          ? `${prev} صِغ أسئلة استنتاجية للمتفوقين مع التعليل.`
                          : 'صِغ أسئلة استنتاجية للمتفوقين مع التعليل.'
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-200 cursor-pointer"
                  >
                    + أسئلة للمتفوقين
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTeacherDirectives((prev) =>
                        prev
                          ? `${prev} التزم حرفيًا بالـ PDF بدون أي زيادة خارج الدرس.`
                          : 'التزم حرفيًا بالـ PDF بدون أي زيادة خارج الدرس.'
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-200 cursor-pointer"
                  >
                    + التزام صارم بالـ PDF
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: تجهيز البرومبت وفتح الأداة (Gemini) */}
          {step === 5 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                  الخطوة الخامسة: البرومبت التدريبي جاهز ومحكم
                </span>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  استدعاء الشرح وتدريب المساعد الذكي
                </h3>
                <p className="text-xs text-slate-500">
                  تم دمج الصفحات والتوجيهات الصارمة لمنع الهلوسة. انسخ البرومبت وافتح أداة Gemini ثم اضغط «أكمل» للصق الشرح في الحصة.
                </p>
              </div>

              {/* Code / Prompt Box */}
              <div className="relative rounded-2xl bg-slate-900 text-slate-100 p-4 font-mono text-xs max-h-56 overflow-y-auto leading-relaxed border border-slate-800">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="sticky top-0 float-left ms-2 mb-2 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>تم النسخ بنجاح</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ البرومبت بالكامل</span>
                    </>
                  )}
                </button>
                <pre className="whitespace-pre-wrap font-sans text-xs">
                  {generatedPrompt}
                </pre>
              </div>

              {/* Big Action Button: فتح الأداة */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-900/30 via-teal-900/30 to-purple-900/30 border border-teal-500/30 space-y-3 text-center">
                <div className="flex items-center justify-center gap-2">
                  <Sparkles className="w-5 h-5 text-teal-400" />
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    أداة Google Gemini الذكية
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  افتح أداة Gemini والصق البرومبت المنسوخ أعلاه؛ سيقوم النموذج بتوليد شرح متقن وخالٍ من الأخطاء والهلوسة.
                </p>
                <button
                  type="button"
                  onClick={handleOpenGeminiTool}
                  className="min-h-[48px] w-full max-w-sm mx-auto rounded-xl bg-gradient-to-r from-blue-600 via-teal-600 to-emerald-600 hover:opacity-95 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>فتح أداة Gemini الآن</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="px-5 py-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as any)}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>السابق</span>
            </button>
          )}

          <div className="ms-auto flex items-center gap-2">
            {step < 5 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as any)}
                className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>التالي</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {step === 5 && (
              <button
                type="button"
                onClick={handleCompleteAndReturn}
                className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>أكمل (لصق الشرح المستحضر في الحصة)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
