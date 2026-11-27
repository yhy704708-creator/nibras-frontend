import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ClassSessionRecord,
  ClassSessionSlot,
  GradeConfig,
  StudentProfile,
} from '../../../types/platform';
import { queryBrowserAiAssistant } from '../../../utils/nibrasEngine';

export type SessionStageId =
  | 'details'
  | 'pdfs'
  | 'ai_assistant'
  | 'drills'
  | 'final_hub';

type SessionSubPageId =
  | null
  | 'pdf_viewer_main'
  | 'pdf_viewer_support'
  | 'interactive_drills'
  | 'ai_chat_fullscreen';

interface SessionChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

interface SessionExperienceViewProps {
  session: ClassSessionRecord;
  student?: StudentProfile;
  gradeConfig?: GradeConfig;
  nearestSessionSlot?: ClassSessionSlot | null;
  isOldSession?: boolean;
  onBack: () => void;
  onMarkSessionCompleted?: (sessionId: string) => void;
}

const SESSION_AI_SUGGESTIONS: {
  id: string;
  label: string;
  buildPrompt: (sessionTitle: string) => string;
}[] = [
  {
    id: 'explain-lesson',
    label: 'اشرح لي الدرس',
    buildPrompt: (title) =>
      `اشرح لي درس «${title}» شرحًا وافيًا ومبسطًا خطوة بخطوة مع الأمثلة التوضيحية.`,
  },
  {
    id: 'summarize-lesson',
    label: 'لخّص لي الدرس',
    buildPrompt: (title) =>
      `لخّص لي أهم القواعد والنقاط الأساسية في درس «${title}» في نقاط منظمة وسهلة المراجعة.`,
  },
  {
    id: 'explain-part',
    label: 'اشرح لي جزءًا معينًا',
    buildPrompt: (title) =>
      `أريد فهم جزء معين في درس «${title}»، ما هي أهم الجزئيات التي تحتاج تركيزًا في هذا الدرس وكيف أفهمها بسهولة؟`,
  },
  {
    id: 'ask-questions',
    label: 'اسألني أسئلة على الدرس',
    buildPrompt: (title) =>
      `اسألني ٣ أسئلة تدريبية متدرجة على درس «${title}» لاختبار فهمي، وانتظر إجابتي أو وضح لي فكرة كل سؤال.`,
  },
  {
    id: 'help-solve',
    label: 'ساعدني في حل سؤال',
    buildPrompt: (title) =>
      `ساعدني في معرفة خطوات وطريقة حل أسئلة درس «${title}» بدون أخطاء في الامتحان.`,
  },
];

function getFinalStageStorageKey(studentId: string | undefined, sessionId: string) {
  return `nibras_session_final_reached_${studentId || 'guest'}_${sessionId}`;
}

export const SessionExperienceView: React.FC<SessionExperienceViewProps> = ({
  session,
  student,
  gradeConfig,
  nearestSessionSlot,
  isOldSession = false,
  onBack,
  onMarkSessionCompleted,
}) => {
  const hasReachedFinalBefore = (() => {
    if (session.isCompleted || isOldSession) return true;
    try {
      return (
        localStorage.getItem(
          getFinalStageStorageKey(student?.id, session.id)
        ) === 'true'
      );
    } catch {
      return false;
    }
  })();

  const [stage, setStage] = useState<SessionStageId>(
    hasReachedFinalBefore ? 'final_hub' : 'details'
  );
  const [subPage, setSubPage] = useState<SessionSubPageId>(null);

  // Session AI Assistant state (shared between Stage 3 and Stage 5 AI Card)
  const [aiInput, setAiInput] = useState('');
  const [aiMessages, setAiMessages] = useState<SessionChatMsg[]>([]);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Interactive Drills state (when student clicks ابدأ الحل)
  const [drillAnswers, setDrillAnswers] = useState<Record<string, number>>({});
  const [drillChecked, setDrillChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMessages, isAiThinking]);

  const markReachedFinalHub = () => {
    try {
      localStorage.setItem(
        getFinalStageStorageKey(student?.id, session.id),
        'true'
      );
    } catch {
      // ignore
    }
    if (!session.isCompleted) {
      onMarkSessionCompleted?.(session.id);
    }
    setStage('final_hub');
    setSubPage(null);
  };

  // Derive schedule & center info
  const dayAndTimeDisplay =
    session.dayAndTimeText && session.dayAndTimeText.trim()
      ? session.dayAndTimeText
      : nearestSessionSlot
      ? `${nearestSessionSlot.dayLabel}${
          nearestSessionSlot.timeLabel ? ` — ${nearestSessionSlot.timeLabel}` : ''
        }`
      : session.dateText || 'حسب موعد المجموعة';

  const centerLocationDisplay =
    session.centerLocation && session.centerLocation.trim()
      ? session.centerLocation
      : nearestSessionSlot?.locationLabel || 'السنتر الرئيسي';

  const teacherNoteText =
    (session.teacherMessage && session.teacherMessage.trim()) ||
    (session.lessonSummary && session.lessonSummary.trim()) ||
    `أهلاً بكم يا أبطال في الحصة رقم ${session.orderNumber} بعنوان «${session.title}». ركّزوا جيدًا في قراءة ملف الشرح وملف الـ Support، واستعينوا بالمساعد الذكي في أي جزئية تحتاج توضيحًا قبل البدء في تدريبات الحصة.`;

  const sessionRules =
    session.keyRules && session.keyRules.length > 0
      ? session.keyRules
      : session.lessonSummary
      ? [session.lessonSummary]
      : [
          `القاعدة الأساسية لدرس «${session.title}» وتطبيقاتها في فرع ${session.branch}.`,
          'التركيز على الشواهد والأمثلة الإعرابية أو البلاغية الواردة في ملف الشرح.',
          'التدرب على أنماط الأسئلة الاستنتاجية في ملف الـ Support.',
        ];

  const defaultSessionDrills =
    session.sessionQuestions && session.sessionQuestions.length > 0
      ? session.sessionQuestions
      : [
          {
            id: `sd-${session.id}-1`,
            question: `في ضوء دراستك لدرس «${session.title}» (${session.branch})، ما الخطوة الأولى الصحيحة عند التعامل مع سؤال تطبيقي على هذا الدرس؟`,
            options: [
              'تحديد نوع الجملة وأركانها الأساسية قبل الحكم على الكلمة',
              'النظر إلى الكلمة مفردة دون قراءة سياق الجملة',
              'الاعتماد على التشابه اللفظي فقط',
              'تجاوز قراءة رأس السؤال والبدء بالبدائل',
            ],
            correctIndex: 0,
            explanation:
              'الفهم الصحيح للسياق وتحديد أركان الجملة هو الأساس في تطبيق قواعد الدرس بدقة.',
          },
          {
            id: `sd-${session.id}-2`,
            question: `أيٌّ مما يلي يُعد من أبرز النقاط التي ركّز عليها الشرح في حصة «${session.title}»؟`,
            options: [
              sessionRules[0] || `تطبيق قواعد ${session.title} في السياقات المختلفة`,
              'إهمال العلامات الفرعية والأصلية',
              'عدم الربط بين المعنى والإعراب',
              'حفظ الأمثلة دون فهم القاعدة',
            ],
            correctIndex: 0,
            explanation: `هذه النقطة من المرتكزات الأساسية في حصة «${session.title}».`,
          },
        ];

  // Download helper that triggers a real file download on the device
  const handleDownloadPdf = (type: 'main' | 'support') => {
    const targetUrl =
      type === 'main' ? session.pdfUrl : session.supportPdfUrl || session.pdfUrl;
    const fileName =
      type === 'main'
        ? `PDF-شرح-الحصة-${session.orderNumber}-${session.title}.pdf`
        : `PDF-Support-الحصة-${session.orderNumber}-${session.title}.pdf`;

    if (targetUrl) {
      const a = document.createElement('a');
      a.href = targetUrl;
      a.download = fileName;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    // If no external URL was uploaded yet, generate a downloadable study document file
    const docTitle =
      type === 'main' ? 'PDF شرح الحصة' : 'PDF Support الحصة';
    const contentLines = [
      `منصة النبراس — مستر حمادة معتوق`,
      `${docTitle} | الحصة رقم ${session.orderNumber}: ${session.title}`,
      `القسم / الفرع: ${session.branch}`,
      `الموعد: ${dayAndTimeDisplay} | المكان: ${centerLocationDisplay}`,
      `------------------------------------------------------------`,
      ``,
      `ملخص وشرح الحصة:`,
      teacherNoteText,
      ``,
      `أهم القواعد والنقاط الأساسية:`,
      ...sessionRules.map((r, i) => `${i + 1}. ${r}`),
    ].join('\n');

    const blob = new Blob([contentLines], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docTitle} - الحصة ${session.orderNumber} - ${session.title}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Send prompt to Session AI Assistant (linked to lesson explanation)
  const handleSendSessionAiPrompt = async (customPrompt?: string) => {
    const text = (customPrompt ?? aiInput).trim();
    if (!text || isAiThinking) return;

    if (!customPrompt) {
      setAiInput('');
    }

    const userMsg: SessionChatMsg = {
      id: `smsg-u-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: 'الآن',
    };

    const nextHistory = [...aiMessages, userMsg];
    setAiMessages(nextHistory);
    setIsAiThinking(true);

    try {
      const teacherExplanationContext = [
        `أنت المساعد الذكي الخاص بالحصة رقم ${session.orderNumber} في منصة النبراس التعليمية (أستاذ حمادة معتوق).`,
        `بيانات الحصة الحالية التي يدرسها الطالب الآن:`,
        `- رقم الحصة: الحصة رقم ${session.orderNumber}`,
        `- عنوان الدرس: ${session.title}`,
        `- القسم / الفرع: ${session.branch}`,
        `- الصف الدراسي: ${gradeConfig?.title || 'المرحلة الثانوية'}`,
        `- المحتوى العلمي المعتمد للحصة وشرح المدرس:\n${
          session.aiTeacherExplanation ||
          session.lessonSummary ||
          teacherNoteText
        }`,
        session.pdfExtractedText
          ? `- نص ملف شرح الحصة الأساسي (PDF):\n${session.pdfExtractedText.slice(0, 4500)}`
          : '',
        session.supportPdfExtractedText
          ? `- نص ملف Support الحصة (PDF):\n${session.supportPdfExtractedText.slice(0, 3000)}`
          : '',
        `- أهم القواعد في الحصة: ${sessionRules.join(' | ')}`,
        `اعتمد بشكل كامل على المحتوى العلمي المعتمد ومحتوى ملفات الـ PDF الخاصة بهذه الحصة في إجابتك، وقدّم شرحًا عربيًا فصيحًا، منظمًا، واضحًا، ومباشرًا يساعد الطالب على الفهم والحل.`,
      ]
        .filter(Boolean)
        .join('\n');

      const reply = await queryBrowserAiAssistant({
        prompt: `${teacherExplanationContext}\n\nطلب الطالب حول هذه الحصة: ${text}`,
        studentName: student?.fullName || 'الطالب',
        gradeTitle: gradeConfig?.title || 'المرحلة الدراسية',
        conversationHistory: nextHistory.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });

      const assistantMsg: SessionChatMsg = {
        id: `smsg-a-${Date.now()}`,
        role: 'assistant',
        content: reply,
        createdAt: 'الآن',
      };
      setAiMessages((prev) => [...prev, assistantMsg]);
    } catch {
      const fallbackMsg: SessionChatMsg = {
        id: `smsg-a-${Date.now()}`,
        role: 'assistant',
        content: `شرح مبسط لدرس «${session.title}» (${session.branch}):\n\n${sessionRules
          .map((r, i) => `${i + 1}. ${r}`)
          .join('\n')}\n\nيمكنك سؤالي عن أي نقطة محددة في الدرس وسأوضحها لك بالتفصيل.`,
        createdAt: 'الآن',
      };
      setAiMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsAiThinking(false);
    }
  };

  const handleToggleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-EG';
      rec.interimResults = false;
      rec.onstart = () => setIsListening(true);
      rec.onend = () => setIsListening(false);
      rec.onerror = () => setIsListening(false);
      rec.onresult = (e: any) => {
        const transcript = e?.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setAiInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleCopyAiMsg = (msg: SessionChatMsg) => {
    navigator.clipboard?.writeText(msg.content);
    setCopiedMsgId(msg.id);
    setTimeout(() => setCopiedMsgId(null), 1800);
  };

  const handleSpeakAiMsg = (msg: SessionChatMsg) => {
    if (!('speechSynthesis' in window)) return;
    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.content);
    utter.lang = 'ar-EG';
    utter.onend = () => setSpeakingMsgId(null);
    utter.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  // ============================================================================
  // SUB-PAGE 1: صفحة عرض ملف الـ PDF المستقلة (Independent PDF Viewer Page)
  // ============================================================================
  if (subPage === 'pdf_viewer_main' || subPage === 'pdf_viewer_support') {
    const isMain = subPage === 'pdf_viewer_main';
    const docLabel = isMain ? 'PDF شرح الحصة' : 'PDF Support الحصة';
    const targetUrl = isMain
      ? session.pdfUrl
      : session.supportPdfUrl || session.pdfUrl;

    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 pt-4 pb-10">
      <div className="space-y-4 pb-8 max-w-2xl mx-auto">
        {/* Back Button Only */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setSubPage(null)}
            aria-label="رجوع"
            className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Dedicated PDF Viewer Body */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>{docLabel}</span>
            </span>
            <span className="text-slate-400">معاينة المستند الكاملة</span>
          </div>

          {targetUrl ? (
            <div className="w-full h-[70vh] bg-slate-100 dark:bg-slate-950">
              <iframe
                src={targetUrl}
                title={docLabel}
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="p-6 sm:p-8 space-y-6 bg-white dark:bg-slate-900">
              <div className="p-6 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                      منصة النبراس في اللغة العربية — {session.branch}
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                      {docLabel}: {session.title}
                    </h2>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold">
                    الحصة رقم {session.orderNumber}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {isMain
                      ? 'أولًا: خلاصة الشرح والقواعد الأساسية للحصة'
                      : 'أولًا: ملخص الـ Support ومفاتيح التطبيق والحل'}
                  </p>
                  <p>{teacherNoteText}</p>
                </div>

                <div className="space-y-2 pt-2">
                  <p className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    النقاط والقواعد المقررة في الملف:
                  </p>
                  <ul className="space-y-2">
                    {sessionRules.map((rule, idx) => (
                      <li
                        key={idx}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 flex items-start gap-2.5"
                      >
                        <span className="w-5 h-5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-PAGE 2: صفحة التدريبات التفاعلية الخاصة بالحصة (Interactive Session Drills)
  // ============================================================================
  if (subPage === 'interactive_drills') {
    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 pt-4 pb-10">
      <div className="space-y-4 pb-8 max-w-xl mx-auto">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setSubPage(null)}
            aria-label="رجوع"
            className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="font-bold text-teal-700 dark:text-teal-400">
              {session.branch} — تدريبات الحصة
            </span>
            <span className="tabular-nums">
              {defaultSessionDrills.length} أسئلة تطبيقية
            </span>
          </div>

          <div className="space-y-3.5">
            {defaultSessionDrills.map((q, idx) => {
              const chosen = drillAnswers[q.id];
              const isChecked = Boolean(drillChecked[q.id]);

              return (
                <div
                  key={q.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-3"
                >
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                    س{idx + 1}: {q.question}
                  </p>

                  <div className="grid grid-cols-1 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const isSelected = chosen === optIdx;
                      const isCorrect = optIdx === q.correctIndex;

                      let cls =
                        'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200';
                      if (isChecked) {
                        if (isCorrect) {
                          cls =
                            'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-500 text-emerald-900 dark:text-emerald-200';
                        } else if (isSelected) {
                          cls =
                            'bg-rose-50 dark:bg-rose-950/70 border-rose-500 text-rose-900 dark:text-rose-200';
                        }
                      } else if (isSelected) {
                        cls =
                          'bg-teal-50 dark:bg-teal-950/80 border-teal-600 text-teal-900 dark:text-teal-200';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => {
                            setDrillAnswers((prev) => ({
                              ...prev,
                              [q.id]: optIdx,
                            }));
                            setDrillChecked((prev) => ({
                              ...prev,
                              [q.id]: true,
                            }));
                          }}
                          className={`min-h-[42px] px-3.5 py-2.5 rounded-xl border text-right text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${cls}`}
                        >
                          <span>{opt}</span>
                          {isChecked && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {isChecked && (
                    <p className="text-xs text-teal-800 dark:text-teal-300 pt-1 leading-relaxed">
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSubPage(null)}
            className="min-h-[46px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            العودة إلى صفحة الحصة
          </button>
        </div>
      </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 1: المرحلة الأولى — صفحة تفاصيل الحصة
  // ============================================================================
  if (stage === 'details') {
    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 pt-4 pb-10">
      <div className="min-h-[82vh] flex flex-col justify-between gap-6 pb-8 max-w-xl mx-auto">
        {/* 1. الجزء العلوي: زر الرجوع فقط */}
        <div className="space-y-4">
          <div className="flex items-center">
            <button
              type="button"
              onClick={onBack}
              aria-label="رجوع"
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold">
                <BookOpen className="w-3.5 h-3.5" />
                <span>الحصة رقم {session.orderNumber}</span>
              </span>

              <div className="flex items-center gap-1.5">
                {isOldSession && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
                    انتهت الحصة
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300">
                  {session.branch}
                </span>
              </div>
            </div>

            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
              {session.title}
            </h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* تفاصيل موعد الحصة: اليوم والساعة */}
              <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">موعد الحصة</p>
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    {dayAndTimeDisplay}
                  </p>
                </div>
              </div>

              {/* مكان الحصة الحضورية أو الـ Center */}
              <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">
                    مكان الحصة (Center)
                  </p>
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    {centerLocationDisplay}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. رسالة المدرس: نص عادي واضح ومباشر في وسط الشاشة كأن المدرس كتبها يدويًا */}
        <div className="my-auto py-8 px-4 sm:px-6 text-center space-y-2">
          <p className="text-sm sm:text-base text-slate-800 dark:text-slate-200 leading-loose whitespace-pre-line font-medium max-w-lg mx-auto">
            {teacherNoteText}
          </p>
        </div>

        {/* 3. زر ابدأ الحصة */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setStage('pdfs')}
            className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-sm sm:text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>ابدأ الحصة</span>
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>
      </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 2: المرحلة الثانية — صفحة ملفات الحصة (كارتان: PDF شرح الحصة + PDF Support الحصة)
  // ============================================================================
  if (stage === 'pdfs') {
    const pdfCards: {
      id: 'main' | 'support';
      title: string;
      subtitle: string;
      badge: string;
      previewLines: string[];
      onView: () => void;
      onDownload: () => void;
    }[] = [
      {
        id: 'main',
        title: 'PDF شرح الحصة',
        subtitle: `الشرح الكامل والقواعد الأساسية لدرس «${session.title}»`,
        badge: 'الصفحة الأولى · معاينة',
        previewLines: [
          `الحصة رقم ${session.orderNumber} — ${session.branch}`,
          `الدرس: ${session.title}`,
          sessionRules[0] || 'شرح القواعد الأساسية مع الأمثلة والشواهد',
        ],
        onView: () => setSubPage('pdf_viewer_main'),
        onDownload: () => handleDownloadPdf('main'),
      },
      {
        id: 'support',
        title: 'PDF Support الحصة',
        subtitle: `ملف الدعم والتطبيقات المساندة لدرس «${session.title}»`,
        badge: 'الصفحة الأولى · معاينة',
        previewLines: [
          `Support الحصة رقم ${session.orderNumber} — ${session.branch}`,
          `تطبيقات ومفاتيح حل درس: ${session.title}`,
          sessionRules[1] || 'خلاصة الملاحظات الهامة وأنماط الأسئلة',
        ],
        onView: () => setSubPage('pdf_viewer_support'),
        onDownload: () => handleDownloadPdf('support'),
      },
    ];

    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 pt-4 pb-10">
      <div className="min-h-[82vh] flex flex-col justify-between gap-6 pb-8 max-w-xl mx-auto">
        <div className="space-y-4">
          {/* Back Button Only */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setStage('details')}
              aria-label="رجوع"
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Two PDF Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {pdfCards.map((card) => (
              <div
                key={card.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-2xs hover:border-teal-600/60 transition-all"
              >
                {/* First-Page Document Preview Thumbnail */}
                <div className="p-4 bg-gradient-to-b from-slate-100 to-slate-50 dark:from-slate-800/80 dark:to-slate-900 border-b border-slate-200/70 dark:border-slate-800">
                  <div className="rounded-2xl bg-white dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 p-3.5 shadow-2xs space-y-2.5 relative overflow-hidden">
                    <div className="flex items-center justify-between gap-1.5 border-b border-slate-100 dark:border-slate-800/80 pb-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-700 dark:text-teal-400">
                        <FileText className="w-3 h-3" />
                        <span>{card.badge}</span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 text-[9px] font-bold">
                        PDF
                      </span>
                    </div>

                    {/* Simulated First Page Lines of the PDF */}
                    <div className="space-y-1.5 py-1 text-right">
                      <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {card.previewLines[0]}
                      </p>
                      <p className="text-[10px] font-semibold text-teal-700 dark:text-teal-400 truncate">
                        {card.previewLines[1]}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {card.previewLines[2]}
                      </p>
                      <div className="pt-1 space-y-1">
                        <div className="h-1.5 w-4/5 rounded-full bg-slate-100 dark:bg-slate-800" />
                        <div className="h-1.5 w-3/5 rounded-full bg-slate-100 dark:bg-slate-800" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Body: Name + View & Download Buttons */}
                <div className="p-4 space-y-3.5">
                  <div className="space-y-1">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {card.title}
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {card.subtitle}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={card.onView}
                      className="h-10 rounded-xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-teal-100/70 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>عرض</span>
                    </button>

                    <button
                      type="button"
                      onClick={card.onDownload}
                      className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>تحميل</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Button: أكمل */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setStage('ai_assistant')}
            className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-sm sm:text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>أكمل</span>
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>
      </div>
      </div>
    );
  }

  // ============================================================================
  // Reusable Session AI Composer & Suggestions Block (Used in Stage 3 & Stage 5)
  // ============================================================================
  const renderSessionAiComposerAndSuggestions = (isCompactCard = false) => (
    <div className="space-y-4">
      {/* Neon Composer Bar matching NibrasAiWorkspace */}
      <div className="relative">
        <div className="composer-neon-glow rounded-[26px]" />
        <div className="composer-neon-wrapper rounded-[24px] p-[1.5px]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendSessionAiPrompt();
            }}
            className="rounded-[23px] bg-white dark:bg-[#141923] px-3.5 pt-3 pb-2.5 flex flex-col gap-2.5"
          >
            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder={`اسأل المساعد الذكي عن درس «${session.title}»...`}
              className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/70 border border-teal-200/70 dark:border-teal-800 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                  <Sparkles className="w-3 h-3" />
                  <span>مرتبط بشرح الحصة #{session.orderNumber}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  title="الإدخال الصوتي"
                  className={`h-8 w-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                    isListening
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isListening ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="submit"
                  disabled={!aiInput.trim() || isAiThinking}
                  aria-label="إرسال"
                  className="h-8 px-3.5 rounded-full bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>إرسال</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Lesson-Specific Suggestion Buttons */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
          اقتراحات المساعد الذكي لدرس «{session.title}»:
        </p>
        <div className="flex flex-wrap gap-2">
          {SESSION_AI_SUGGESTIONS.map((sug) => (
            <button
              key={sug.id}
              type="button"
              disabled={isAiThinking}
              onClick={() =>
                handleSendSessionAiPrompt(sug.buildPrompt(session.title))
              }
              className="px-3.5 py-2 rounded-2xl bg-white dark:bg-slate-900 hover:bg-teal-50 dark:hover:bg-teal-950/60 border border-slate-200/90 dark:border-slate-800 hover:border-teal-500/60 text-xs font-bold text-slate-800 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-300 inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{sug.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Active Conversation Thread for this Session */}
      {(aiMessages.length > 0 || isAiThinking) && (
        <div
          className={`rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-4 space-y-3.5 ${
            isCompactCard ? 'max-h-[380px]' : 'max-h-[440px]'
          } overflow-y-auto`}
        >
          <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-2">
            <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>محادثة المساعد الذكي للحصة</span>
            </span>
            <button
              type="button"
              onClick={() => setAiMessages([])}
              className="text-[11px] font-semibold text-slate-400 hover:text-rose-500 cursor-pointer"
            >
              محادثة جديدة
            </button>
          </div>

          {aiMessages.map((msg) => (
            <div key={msg.id} className="space-y-1.5">
              {msg.role === 'user' ? (
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-xs bg-teal-700 text-white px-3.5 py-2.5 text-xs sm:text-sm font-medium leading-relaxed">
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-loose whitespace-pre-line">
                    {msg.content}
                  </div>
                  <div className="flex items-center gap-2 px-1">
                    <button
                      type="button"
                      onClick={() => handleCopyAiMsg(msg)}
                      className="h-7 px-2 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedMsgId === msg.id ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>نسخ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSpeakAiMsg(msg)}
                      className="h-7 px-2 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {speakingMsgId === msg.id ? (
                        <VolumeX className="w-3 h-3 text-teal-600" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>{speakingMsgId === msg.id ? 'إيقاف' : 'قراءة'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {isAiThinking && (
            <div className="flex items-center gap-2 py-2 px-1">
              <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
              <span className="text-xs font-bold thinking-shimmer-text">
                النبراس يفكر الآن...
              </span>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      )}
    </div>
  );

  // ============================================================================
  // STAGE 3: المرحلة الثالثة — صفحة المساعد الذكي الخاص بالحصة
  // ============================================================================
  if (stage === 'ai_assistant') {
    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 pt-4 pb-10">
      <div className="min-h-[82vh] flex flex-col justify-between gap-6 pb-8 max-w-xl mx-auto">
        <div className="space-y-5">
          {/* Back Button Only */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setStage('pdfs')}
              aria-label="رجوع"
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Intro Card */}
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2 text-center">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              المساعد الذكي لحصة «{session.title}»
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
              اكتب أي سؤال أو اختر من الاقتراحات التالية ليشرح لك المساعد الذكي الدرس أو يلخصه أو يساعدك في حل الأسئلة.
            </p>
          </div>

          {/* AI Bar + Suggestions + Live Response */}
          {renderSessionAiComposerAndSuggestions(false)}
        </div>

        {/* Bottom Button: أكمل */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setStage('drills')}
            className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-sm sm:text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>أكمل</span>
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>
      </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 4: المرحلة الرابعة — صفحة تدريبات الحصة
  // ============================================================================
  if (stage === 'drills') {
    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 pt-4 pb-10">
      <div className="min-h-[82vh] flex flex-col justify-between gap-6 pb-8 max-w-xl mx-auto">
        <div className="space-y-5">
          {/* Back Button Only */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setStage('ai_assistant')}
              aria-label="رجوع"
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Concise Clear Intro Text */}
          <div className="space-y-1 px-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              وصلت الآن إلى مرحلة تدريبات الحصة
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              طبّق ما تعلمته في حصة «{session.title}» من خلال حل التدريبات الخاصة بالحصة لتثبيت القواعد.
            </p>
          </div>

          {/* Interactive Card with Illustration of a Student Solving a Question + ابدأ الحل Button */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5 text-center">
            {/* Custom SVG Illustration representing a student solving a question */}
            <div className="w-36 h-36 mx-auto rounded-3xl bg-gradient-to-b from-teal-50 to-emerald-50/50 dark:from-teal-950/60 dark:to-slate-900 border border-teal-200/60 dark:border-teal-800/60 flex items-center justify-center relative">
              <svg
                viewBox="0 0 120 120"
                className="w-24 h-24 text-teal-700 dark:text-teal-400"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* Notebook / Question Sheet */}
                <rect
                  x="24"
                  y="20"
                  width="64"
                  height="80"
                  rx="10"
                  className="fill-white dark:fill-slate-900 stroke-current"
                  strokeWidth="3"
                />
                {/* Question lines */}
                <path
                  d="M36 38H74"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <path
                  d="M36 50H64"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity="0.6"
                />
                {/* Checkboxes & Checkmark */}
                <circle
                  cx="42"
                  cy="68"
                  r="6"
                  className="fill-emerald-500/20 stroke-emerald-600 dark:stroke-emerald-400"
                  strokeWidth="2.5"
                />
                <path
                  d="M39.5 68L41.5 70L45.5 65.5"
                  className="stroke-emerald-600 dark:stroke-emerald-400"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M54 68H76"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                {/* Student / Pen solving badge */}
                <circle
                  cx="84"
                  cy="80"
                  r="16"
                  className="fill-teal-600 dark:fill-teal-500"
                />
                <path
                  d="M78 83L81 86L90 75"
                  stroke="white"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 text-[11px] font-bold">
                <ListChecks className="w-3.5 h-3.5" />
                <span>تدريبات الحصة رقم {session.orderNumber}</span>
              </span>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                تدريبات تطبيقية على «{session.title}»
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                أعد حل تدريبات الحصة وتأكد من إجاباتك خطوة بخطوة.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSubPage('interactive_drills')}
              className="h-11 px-6 rounded-2xl bg-teal-50 dark:bg-teal-950/90 hover:bg-teal-100 dark:hover:bg-teal-900 border border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>ابدأ الحل</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom Button: أكمل -> Goes to Final Hub & Marks Session Completed */}
        <div className="pt-2">
          <button
            type="button"
            onClick={markReachedFinalHub}
            className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-sm sm:text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>أكمل</span>
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>
      </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 5: المرحلة الخامسة — الصفحة الأخيرة للحصة (Final Session Hub)
  // Opens directly whenever a student returns to a completed/old session!
  // ============================================================================
  return (
    <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 pt-4 pb-10">
    <div className="space-y-4 pb-8 max-w-xl mx-auto">
      {/* 1. الجزء العلوي من الصفحة: زر الرجوع فقط */}
      <div className="flex items-center">
        <button
          type="button"
          onClick={onBack}
          aria-label="رجوع"
          className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
              الحصة رقم {session.orderNumber} · {session.branch}
            </span>
            {isOldSession && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                انتهت الحصة
              </span>
            )}
          </div>
          <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
            {session.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setStage('details')}
          className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 shrink-0 cursor-pointer"
          title="عرض تفاصيل وموعد الحصة"
        >
          تفاصيل الحصة
        </button>
      </div>

      {/* 2. كارت ملفات الحصة (مقسم إلى قسمين واضحين داخل الكارت نفسه: شرح الحصة PDF + Support الحصة PDF) */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-2xs">
        {/* القسم الأول: شرح الحصة PDF */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                شرح الحصة PDF
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                ملف الشرح الأساسي للحصة رقم {session.orderNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSubPage('pdf_viewer_main')}
              className="h-9 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>عرض</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadPdf('main')}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل</span>
            </button>
          </div>
        </div>

        {/* القسم الثاني: Support الحصة PDF */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                Support الحصة PDF
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                ملف الـ Support والتطبيقات المساندة للحصة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSubPage('pdf_viewer_support')}
              className="h-9 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>عرض</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadPdf('support')}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. كارت الذكاء الاصطناعي (شريط الذكاء الاصطناعي الاحترافي + أزرار الاقتراحات تحت الشريط) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                المساعد الذكي للحصة
              </h2>
              <p className="text-[11px] text-slate-400">
                اسأل عن أي جزئية في درس «{session.title}» أو اختر من الاقتراحات
              </p>
            </div>
          </div>
        </div>

        {renderSessionAiComposerAndSuggestions(true)}
      </div>

      {/* 4. كارت التدريبات التفاعلية (يحتوي على زر ابدأ الحل) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
            <ListChecks className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              التدريبات التفاعلية للحصة
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              حل تدريبات حصة «{session.title}» مرة أخرى
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSubPage('interactive_drills')}
          className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <span>ابدأ الحل</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
    </div>
  );
};
