import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  FileText,
  Laptop,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { uploadDocumentFile } from '../../services/storage';

export interface AssignmentDraftQuestion {
  id: string;
  questionType?: 'mcq' | 'essay';
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  modelAnswer?: string;
}

export interface AssignmentDraftData {
  title: string;
  description: string;
  submissionMode: 'paper_and_online' | 'online_only';
  dueDateText: string;
  branch: string;
  fileUrl?: string;
  fileMeta?: string;
  questions: AssignmentDraftQuestion[];
}

interface AssignmentCreatorFlowProps {
  contextLabel?: string;
  autoDueDateText: string;
  defaultBranch?: string;
  defaultTitle?: string;
  initialDraft?: Partial<AssignmentDraftData> | null;
  submitLabel?: string;
  onBackToSteps: () => void;
  onComplete: (draft: AssignmentDraftData) => Promise<void> | void;
}

const createEmptyQuestion = (idx = 1): AssignmentDraftQuestion => ({
  id: `hwq-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
  questionType: 'mcq',
  question: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
  modelAnswer: '',
});

export const AssignmentCreatorFlow: React.FC<AssignmentCreatorFlowProps> = ({
  contextLabel,
  autoDueDateText,
  defaultBranch = 'النحو',
  defaultTitle = '',
  initialDraft,
  submitLabel = 'إكمال',
  onBackToSteps,
  onComplete,
}) => {
  const [page, setPage] = useState<1 | 2>(1);
  const [title, setTitle] = useState<string>(
    initialDraft?.title ?? (defaultTitle ? `واجب: ${defaultTitle}` : '')
  );
  const [description, setDescription] = useState<string>(
    initialDraft?.description ?? ''
  );
  const [submissionMode, setSubmissionMode] = useState<
    'paper_and_online' | 'online_only'
  >(initialDraft?.submissionMode || 'paper_and_online');
  const [branch, setBranch] = useState<string>(
    initialDraft?.branch || defaultBranch
  );
  const [fileUrl, setFileUrl] = useState<string>(initialDraft?.fileUrl || '');
  const [fileMeta, setFileMeta] = useState<string>(initialDraft?.fileMeta || '');
  const [isUploadingFile, setIsUploadingFile] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [questions, setQuestions] = useState<AssignmentDraftQuestion[]>(() => {
    if (initialDraft?.questions && initialDraft.questions.length > 0) {
      return initialDraft.questions.map((q, i) => ({
        id: q.id || `hwq-${i + 1}`,
        questionType: q.questionType || 'mcq',
        question: q.question || '',
        options: [
          q.options?.[0] || '',
          q.options?.[1] || '',
          q.options?.[2] || '',
          q.options?.[3] || '',
        ],
        correctIndex: q.correctIndex || 0,
        explanation: q.explanation || '',
        modelAnswer: q.modelAnswer || '',
      }));
    }
    return [createEmptyQuestion(1)];
  });

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [infoNotice, setInfoNotice] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const effectiveDueDateText =
    initialDraft?.dueDateText || autoDueDateText || 'الحصة القادمة تلقائيًا';

  const handleFinish = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('يرجى إدخال عنوان الواجب أولًا');
      setPage(1);
      return;
    }
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await onComplete({
        title: cleanTitle,
        description: description.trim(),
        submissionMode,
        dueDateText: effectiveDueDateText,
        branch: branch.trim() || defaultBranch,
        fileUrl: fileUrl || undefined,
        fileMeta: fileMeta || undefined,
        questions,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 sm:px-6 pt-4 pb-12"
    >
      <div className="max-w-2xl mx-auto min-h-[85vh] flex flex-col justify-between gap-6">
        <div className="space-y-5">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (page === 2) {
                  setPage(1);
                } else {
                  onBackToSteps();
                }
              }}
              className="h-10 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>{page === 2 ? 'رجوع لبيانات الواجب' : 'رجوع للخطوات'}</span>
            </button>

            <div className="flex items-center gap-2">
              {page === 2 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setInfoNotice(
                        'ميزة «استحضار أسئلة الواجب» ستُفعّل في التحديث القادم، يمكنك إضافة الأسئلة يدويًا الآن.'
                      );
                      setTimeout(() => setInfoNotice(''), 3500);
                    }}
                    className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:border-teal-600/60"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>استحضار أسئلة الواجب</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleFinish}
                    className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>تم إكمال الواجب</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {infoNotice && (
            <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-xs font-bold text-teal-800 dark:text-teal-200">
              {infoNotice}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* PAGE 1: Assignment Details */}
          {page === 1 && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    إعداد الواجب · صفحة ١ من ٢
                  </span>
                  {contextLabel && (
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {contextLabel}
                    </span>
                  )}
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  بيانات الواجب
                </h1>
              </div>

              {/* Automatic Next-Session Delivery Banner */}
              <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 flex items-center gap-2.5 text-xs">
                <Calendar className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">
                    موعد التسليم (تلقائي):{' '}
                  </span>
                  <span className="font-bold text-teal-900 dark:text-teal-200">
                    {effectiveDueDateText}
                  </span>
                </div>
              </div>

              {/* Submission Mode Selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  نوع الواجب وطريقة الحل:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSubmissionMode('paper_and_online')}
                    className={`p-3.5 rounded-2xl border-2 text-right transition-all flex items-start justify-between gap-2 cursor-pointer ${
                      submissionMode === 'paper_and_online'
                        ? 'bg-teal-50/80 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold">
                        <BookOpen className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>ورقي + أونلاين</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        يحل الطالب في الكراسة أولًا ثم ينقل إجاباته هنا
                      </p>
                    </div>
                    {submissionMode === 'paper_and_online' && (
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubmissionMode('online_only')}
                    className={`p-3.5 rounded-2xl border-2 text-right transition-all flex items-start justify-between gap-2 cursor-pointer ${
                      submissionMode === 'online_only'
                        ? 'bg-teal-50/80 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold">
                        <Laptop className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>أونلاين فقط</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        يحل الطالب الواجب مباشرة على المنصة
                      </p>
                    </div>
                    {submissionMode === 'online_only' && (
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Title + Branch + Description */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      عنوان الواجب:
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setErrorMsg('');
                      }}
                      placeholder="مثال: واجب إعمال اسم الفاعل"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      الفرع:
                    </label>
                    <input
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      placeholder="النحو"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    وصف الواجب (يظهر للطالب قبل البدء):
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="اكتب وصفًا مختصرًا للواجب أو تعليمات الحل..."
                    className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-teal-600"
                  />
                </div>

                {/* Optional Attachment */}
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setIsUploadingFile(true);
                      try {
                        const meta = await uploadDocumentFile(file, 'assignments');
                        setFileUrl(meta.storage_url || meta.url || '');
                        setFileMeta(JSON.stringify(meta));
                      } catch {
                        setErrorMsg('تعذر رفع الملف المرفق');
                      } finally {
                        setIsUploadingFile(false);
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:border-teal-600/50"
                  >
                    {isUploadingFile ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-teal-600" />
                    )}
                    <span>
                      {isUploadingFile
                        ? 'جاري الرفع...'
                        : fileUrl
                        ? 'تم إرفاق ملف للواجب ✓'
                        : 'إرفاق ملف للواجب (اختياري)'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 2: Assignment Questions */}
          {page === 2 && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    صفحة ٢ من ٢ · أسئلة الواجب
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {title} ({questions.length} سؤال)
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setQuestions((prev) => [
                      ...prev,
                      createEmptyQuestion(prev.length + 1),
                    ])
                  }
                  className="h-9 px-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة سؤال</span>
                </button>
              </div>

              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {questions.map((q, qIdx) => {
                  const qType = q.questionType || 'mcq';
                  return (
                    <div
                      key={q.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                            سؤال #{qIdx + 1}
                          </span>
                          <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() =>
                                setQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id
                                      ? { ...item, questionType: 'mcq' }
                                      : item
                                  )
                                )
                              }
                              className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                qType === 'mcq'
                                  ? 'bg-teal-700 text-white'
                                  : 'text-slate-500'
                              }`}
                            >
                              اختياري
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id
                                      ? { ...item, questionType: 'essay' }
                                      : item
                                  )
                                )
                              }
                              className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                qType === 'essay'
                                  ? 'bg-teal-700 text-white'
                                  : 'text-slate-500'
                              }`}
                            >
                              مقالي
                            </button>
                          </div>
                        </div>

                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.filter((item) => item.id !== q.id)
                              )
                            }
                            className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        value={q.question}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, question: val }
                                : item
                            )
                          );
                        }}
                        placeholder="نص السؤال..."
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold focus:outline-none"
                      />

                      {qType === 'mcq' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-1.5">
                              <input
                                type="radio"
                                name={`hw-correct-${q.id}`}
                                checked={q.correctIndex === optIdx}
                                onChange={() =>
                                  setQuestions((prev) =>
                                    prev.map((item) =>
                                      item.id === q.id
                                        ? { ...item, correctIndex: optIdx }
                                        : item
                                    )
                                  )
                                }
                                className="accent-teal-600 cursor-pointer"
                                title="الإجابة الصحيحة"
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setQuestions((prev) =>
                                    prev.map((item) => {
                                      if (item.id !== q.id) return item;
                                      const nextOpts = [...item.options] as [
                                        string,
                                        string,
                                        string,
                                        string,
                                      ];
                                      nextOpts[optIdx] = val;
                                      return { ...item, options: nextOpts };
                                    })
                                  );
                                }}
                                placeholder={`الاختيار ${optIdx + 1}`}
                                className="flex-1 h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <textarea
                          rows={2}
                          value={q.modelAnswer || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuestions((prev) =>
                              prev.map((item) =>
                                item.id === q.id
                                  ? { ...item, modelAnswer: val }
                                  : item
                              )
                            );
                          }}
                          placeholder="الإجابة النموذجية / ملاحظات التصحيح للمقالي (اختياري)..."
                          className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                        />
                      )}

                      <input
                        type="text"
                        value={q.explanation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, explanation: val }
                                : item
                            )
                          );
                        }}
                        placeholder="توضيح الإجابة (اختياري)..."
                        className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom CTA */}
        <div className="pt-2">
          {page === 1 ? (
            <button
              type="button"
              onClick={() => {
                if (!title.trim()) {
                  setErrorMsg('يرجى إدخال عنوان الواجب للمتابعة');
                  return;
                }
                setErrorMsg('');
                setPage(2);
              }}
              className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm sm:text-base shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>التالي</span>
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleFinish}
              className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-bold text-sm sm:text-base shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
              <span>{submitLabel}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
