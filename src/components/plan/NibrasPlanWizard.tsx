import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Loader2,
  MapPin,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  AssignmentItem,
  ClassGroup,
  ClassSessionRecord,
  CurriculumMapNode,
  ExamItem,
  GradeConfig,
  LessonItem,
  PlatformConfig,
  PrivateTutoringLesson,
  StudentPlan,
  StudentProfile,
  WeeklyDayPlan,
} from '../../types/platform';
import {
  generateSmartNibrasSchedule,
  requestGeminiScheduleBuild,
  resolveStudentGroupSchedules,
} from '../../utils/nibrasEngine';
import { BrandLogo } from '../common/BrandLogo';
import { StudySchedulePage } from '../app/tabs/StudySchedulePage';

interface NibrasPlanWizardProps {
  student: StudentProfile;
  studentGroup?: ClassGroup | null;
  gradeConfig: GradeConfig;
  platformConfig: PlatformConfig;
  sessions?: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams?: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  initialPrivateLessonsPrompt?: string;
  onCompletePlan: (completedPlan: StudentPlan) => void;
  onCancelReplan?: () => void;
}

type WizardStep = 'question' | 'building' | 'result';

const BUILDING_MESSAGES = [
  'جاري قراءة مواعيد دروسك الخصوصية...',
  'تطبيق هامش الأمان (ساعة قبل وساعة بعد كل درس)...',
  'توزيع الحصص والمراجعات وربط الواجبات والاختبارات...',
  'الجدول الأسبوعي جاهز الآن',
];

export const NibrasPlanWizard: React.FC<NibrasPlanWizardProps> = ({
  student,
  studentGroup,
  gradeConfig,
  platformConfig,
  sessions = [],
  lessons,
  assignments,
  exams = [],
  curriculumNodes = [],
  initialPrivateLessonsPrompt = '',
  onCompletePlan,
  onCancelReplan,
}) => {
  const [step, setStep] = useState<WizardStep>('question');
  const [privateLessonsText, setPrivateLessonsText] = useState<string>(
    initialPrivateLessonsPrompt
  );
  const [inputNotice, setInputNotice] = useState<string>('');
  const [buildingStageIndex, setBuildingStageIndex] = useState<number>(0);
  const [aiError, setAiError] = useState<string>('');
  const [aiReply, setAiReply] = useState<string>('');
  const [parsedPrivateLessons, setParsedPrivateLessons] = useState<
    PrivateTutoringLesson[]
  >([]);
  const [generatedSchedule, setGeneratedSchedule] = useState<WeeklyDayPlan[]>([]);
  const [isFinishingToHome, setIsFinishingToHome] = useState<boolean>(false);

  const groupSchedules = useMemo(
    () =>
      resolveStudentGroupSchedules({
        student,
        studentGroup,
        gradeConfig,
      }),
    [student, studentGroup, gradeConfig]
  );

  const activeAssignment = useMemo(
    () => assignments.find((a) => a.status !== 'completed') || assignments[0],
    [assignments]
  );

  const activeDrillsCount = useMemo(() => {
    const sessDrills = sessions.reduce(
      (max, s) => Math.max(max, s.electronicDrillsCount || 0),
      0
    );
    if (sessDrills > 0) return sessDrills;
    const nodeQ = curriculumNodes.reduce(
      (max, n) => Math.max(max, n.questionsCount || 0),
      0
    );
    return nodeQ || gradeConfig.defaultQuestionsPerLesson || 60;
  }, [sessions, curriculumNodes, gradeConfig]);

  const draftPlanForPreview: StudentPlan = useMemo(
    () => ({
      isCompleted: false,
      weeklySessionsCount: groupSchedules.length === 2 ? 2 : 1,
      selectedSlotIds: groupSchedules.map((g) => g.id),
      groupId: studentGroup?.id || student.groupId,
      privateLessonsPrompt: privateLessonsText.trim() || undefined,
      privateLessons: parsedPrivateLessons,
      aiNotes: aiReply || undefined,
      weeklySchedule: generatedSchedule,
    }),
    [
      groupSchedules,
      studentGroup,
      student.groupId,
      privateLessonsText,
      parsedPrivateLessons,
      aiReply,
      generatedSchedule,
    ]
  );

  const runBuildWithAi = async () => {
    setAiError('');
    setStep('building');
    setBuildingStageIndex(0);

    const t1 = setTimeout(() => setBuildingStageIndex(1), 650);
    const t2 = setTimeout(() => setBuildingStageIndex(2), 1400);

    try {
      const geminiRes = await requestGeminiScheduleBuild({
        studentName: student.fullName,
        gradeTitle: gradeConfig.title,
        attendanceType: student.attendanceType,
        groupName: studentGroup?.name,
        groupSchedules,
        activeAssignmentTitle: activeAssignment?.title,
        activeAssignmentQuestionsCount:
          activeAssignment?.questionsCount ||
          gradeConfig.defaultQuestionsPerLesson ||
          60,
        activeDrillsCount,
        upcomingExams: exams
          .filter((e) => e.status !== 'completed')
          .map((e) => ({
            id: e.id,
            title: e.title,
            scheduledDate: e.scheduledDate,
          })),
        privateLessonsText: privateLessonsText.trim(),
      });

      clearTimeout(t1);
      clearTimeout(t2);
      setBuildingStageIndex(3);

      const smartSchedule = generateSmartNibrasSchedule({
        student,
        studentGroup,
        gradeConfig,
        platformConfig,
        sessions,
        lessons,
        assignments,
        exams,
        curriculumNodes,
        geminiResult: geminiRes,
      });

      const mappedPrivate: PrivateTutoringLesson[] = (
        geminiRes.parsedPrivateLessons || []
      ).map((pl, idx) => ({
        id: `priv-${pl.dayId}-${idx}`,
        subject: pl.subject,
        dayId: pl.dayId,
        dayLabel: pl.dayLabel,
        startTimeLabel: pl.startTimeLabel,
        startHour24: Number(pl.startHour24),
        startMinute: Number(pl.startMinute || 0),
      }));

      setAiReply(geminiRes.aiReply || 'تم تنظيم جدولك الأسبوعي بدقة بدون تعارض.');
      setParsedPrivateLessons(mappedPrivate);
      setGeneratedSchedule(smartSchedule);

      setTimeout(() => {
        setStep('result');
      }, 450);
    } catch (err: any) {
      clearTimeout(t1);
      clearTimeout(t2);
      setAiError(
        err?.message ||
          'تعذر إنشاء الجدول بواسطة الذكاء الاصطناعي حاليًا. يرجى المحاولة مرة أخرى.'
      );
    }
  };

  const handleSubmitQuestion = () => {
    const clean = privateLessonsText.trim();
    if (!clean) {
      setInputNotice(
        'اكتب مواعيد دروسك الخصوصية أولًا، أو اضغط على زر «تخطي» بالأعلى لإنشاء الجدول مباشرة.'
      );
      return;
    }
    setInputNotice('');
    runBuildWithAi();
  };

  const handleSkipQuestion = () => {
    setInputNotice('');
    setAiError('');
    setPrivateLessonsText('');
    setParsedPrivateLessons([]);
    setAiReply(
      'تم تخطي إدخال الدروس الخصوصية وتجهيز جدول اللغة العربية بناءً على مواعيد مجموعتك المسجلة.'
    );
    setStep('building');
    setBuildingStageIndex(0);

    setTimeout(() => setBuildingStageIndex(2), 500);
    setTimeout(() => {
      setBuildingStageIndex(3);
      const schedule = generateSmartNibrasSchedule({
        student,
        studentGroup,
        gradeConfig,
        platformConfig,
        sessions,
        lessons,
        assignments,
        exams,
        curriculumNodes,
        geminiResult: null,
      });
      setGeneratedSchedule(schedule);
      setStep('result');
    }, 1150);
  };

  const handleFinishToHome = () => {
    setIsFinishingToHome(true);
    setTimeout(() => {
      onCompletePlan({
        isCompleted: true,
        weeklySessionsCount: groupSchedules.length === 2 ? 2 : 1,
        selectedSlotIds: groupSchedules.map((s) => s.id),
        groupId: studentGroup?.id || student.groupId,
        generatedAt: new Date().toISOString(),
        privateLessonsPrompt: privateLessonsText.trim() || undefined,
        privateLessons: parsedPrivateLessons,
        aiNotes: aiReply || undefined,
        weeklySchedule: generatedSchedule,
      });
    }, 550);
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col justify-between bg-slate-950 text-slate-100 overflow-x-hidden select-none">
      {/* Calm Ambient Gradient */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-36 left-1/2 -translate-x-1/2 w-[560px] h-[340px] rounded-full bg-gradient-to-b from-teal-500/18 via-cyan-500/8 to-transparent blur-3xl animate-pulse-soft" />
        <div className="absolute bottom-0 right-1/4 w-[420px] h-[260px] rounded-full bg-gradient-to-t from-emerald-500/10 to-transparent blur-3xl" />
      </div>

      {/* Header */}
      <header className="relative z-20 w-full max-w-5xl mx-auto px-5 sm:px-8 pt-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {step === 'result' ? (
            <button
              type="button"
              onClick={() => setStep('question')}
              aria-label="رجوع"
              className="min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>تعديل الدروس</span>
            </button>
          ) : onCancelReplan ? (
            <button
              type="button"
              onClick={onCancelReplan}
              aria-label="رجوع"
              className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <BrandLogo size="sm" />
          )}
        </div>

        <div
          dir="ltr"
          className="text-xs font-semibold tracking-wider text-teal-400/90 px-3 py-1.5 rounded-full border border-teal-500/30 bg-teal-950/40 shadow-[0_0_18px_rgba(20,184,166,0.18)]"
        >
          Nibras Plan
        </div>
      </header>

      {/* Center Stage */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-4 sm:px-8 py-6 max-w-5xl mx-auto w-full">
        {/* STEP 1: SINGLE ANIMATED QUESTION + SKIP BUTTON */}
        {step === 'question' && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="max-w-2xl mx-auto w-full space-y-5"
          >
            {/* Header Row: Animated Prompt Title + Skip Button */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-teal-950/80 border border-teal-500/40 text-teal-300 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(20,184,166,0.22)]">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-white leading-snug">
                  جاوبنا على السؤال ده علشان نظبط لك الجدول
                </h1>
              </div>

              <button
                type="button"
                onClick={handleSkipQuestion}
                className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs sm:text-sm font-bold text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                تخطي
              </button>
            </div>

            {/* Registered Group Card (Automatic from DB) */}
            <div className="p-4 rounded-2xl bg-slate-900/75 border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <span className="text-[11px] font-semibold text-teal-400 block">
                  مجموعتك المسجلة في اللغة العربية
                </span>
                <p className="text-sm font-bold text-white">
                  {studentGroup?.name || gradeConfig.title}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                {groupSchedules.map((sch) => (
                  <span
                    key={sch.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-800/90 border border-slate-700/70"
                  >
                    <Calendar className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    <span>
                      {sch.dayLabel} — {sch.timeLabel}
                    </span>
                    {sch.locationLabel && student.attendanceType === 'in_person' && (
                      <span className="text-slate-400 inline-flex items-center gap-0.5">
                        <MapPin className="w-3 h-3" />
                        {sch.locationLabel}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Single Question Input Card */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08, ease: 'easeOut' }}
              className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-[0_0_28px_rgba(20,184,166,0.08)]"
            >
              <label
                htmlFor="private-lessons-input"
                className="block text-sm sm:text-base font-bold text-slate-100 leading-relaxed select-text"
              >
                هل إنت بتحضر دروس خصوصية في أي يوم في الأسبوع؟ لو بتحضر اذكر المادة واليوم والساعة (مثلاً: عندي لغة عربية يوم التلات الساعة ٨، وعندي تاريخ يوم الأربعاء الساعة ١:٠٠ ظهرًا، وعندي إنجليزي يوم الخميس الساعة ٢:٠٠ ظهرًا وهكذا)، اذكرهم بالساعات علشان نظبط لك الجدول
              </label>

              <textarea
                id="private-lessons-input"
                rows={4}
                value={privateLessonsText}
                onChange={(e) => {
                  setPrivateLessonsText(e.target.value);
                  if (inputNotice) setInputNotice('');
                }}
                placeholder="اكتب مواعيد دروسك الخصوصية هنا... مثلاً: عندي فيزياء يوم السبت الساعة ٤ عصرًا، وتاريخ يوم الأربعاء الساعة ١ ظهرًا"
                className="w-full p-3.5 rounded-2xl bg-slate-950/80 border border-slate-700/80 focus:border-teal-500 focus:outline-none text-sm text-white placeholder:text-slate-500 leading-relaxed select-text resize-y"
              />

              {inputNotice && (
                <p className="text-xs font-semibold text-amber-400">{inputNotice}</p>
              )}

              <button
                type="button"
                onClick={handleSubmitQuestion}
                className="min-h-[52px] w-full rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm sm:text-base shadow-[0_0_24px_rgba(20,184,166,0.28)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>أجب على السؤال وإنشاء الجدول</span>
              </button>
            </motion.div>
          </motion.div>
        )}

        {/* STEP 2: BUILDING ANIMATION OR REAL AI ERROR WITH RETRY */}
        {step === 'building' && (
          <div className="max-w-md mx-auto w-full text-center space-y-6 py-10">
            {aiError ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-6 rounded-3xl bg-slate-900 border border-rose-500/40 space-y-4"
              >
                <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-950/70 text-rose-400 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-white">تعذر إنشاء الجدول بالذكاء الاصطناعي</h2>
                  <p className="text-xs sm:text-sm text-rose-300 leading-relaxed">
                    {aiError}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={runBuildWithAi}
                    className="flex-1 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>إعادة المحاولة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiError('');
                      setStep('question');
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    تعديل الإجابة
                  </button>
                </div>
              </motion.div>
            ) : (
              <>
                <div className="relative mx-auto w-22 h-22 rounded-3xl bg-slate-900 border border-teal-500/40 flex items-center justify-center shadow-[0_0_36px_rgba(20,184,166,0.26)]">
                  <Loader2 className="w-9 h-9 text-teal-400 animate-spin" />
                </div>

                <div className="space-y-2.5">
                  <h2 className="text-xl sm:text-2xl font-bold text-white">
                    {BUILDING_MESSAGES[buildingStageIndex]}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400">
                    يتم التنسيق مع حصص مجموعتك وواجبات وتدريبات {gradeConfig.title}
                  </p>
                </div>

                <div className="w-full max-w-xs mx-auto grid grid-cols-4 gap-2 h-1.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`rounded-full transition-all duration-500 ${
                        buildingStageIndex >= idx
                          ? 'bg-teal-400 shadow-[0_0_12px_rgba(45,212,191,0.65)]'
                          : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 3: FULL REAL SCHEDULE PREVIEW + COMPLETE BUTTON */}
        {step === 'result' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32 }}
            className="w-full space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  جدولك في Nibras Plan جاهز
                </h1>
                {aiReply && (
                  <p className="mt-1.5 text-xs sm:text-sm text-teal-300/95 leading-relaxed max-w-3xl">
                    {aiReply}
                  </p>
                )}
              </div>
            </div>

            {/* Real Embedded StudySchedulePage Preview */}
            <div className="dark rounded-3xl bg-slate-900/95 border border-slate-800 p-3 sm:p-5 shadow-[0_0_32px_rgba(20,184,166,0.1)]">
              <StudySchedulePage
                student={student}
                studentPlan={draftPlanForPreview}
                studentGroup={studentGroup}
                platformConfig={platformConfig}
                gradeConfig={gradeConfig}
                sessions={sessions}
                lessons={lessons}
                assignments={assignments}
                exams={exams}
                curriculumNodes={curriculumNodes}
                embeddedPreviewMode
                onUpdateStudentPlan={(nextPlan) => {
                  setGeneratedSchedule(nextPlan.weeklySchedule);
                }}
                onBack={() => setStep('question')}
              />
            </div>

            <div className="pt-1">
              <button
                type="button"
                disabled={isFinishingToHome}
                onClick={handleFinishToHome}
                className="min-h-[54px] w-full rounded-2xl bg-teal-600 hover:bg-teal-500 disabled:opacity-75 text-white font-bold text-base shadow-[0_0_26px_rgba(20,184,166,0.32)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isFinishingToHome ? (
                  <span>جاري حفظ جدولك والدخول إلى المنصة...</span>
                ) : (
                  <>
                    <span>أكمل إلى النبراس</span>
                    <ArrowLeft className="w-5 h-5" />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        )}
      </main>

      <div className="pb-4" />
    </div>
  );
};
