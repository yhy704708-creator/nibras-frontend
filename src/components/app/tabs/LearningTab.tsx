import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  Laptop,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  AssignmentItem,
  AttendanceRecordItem,
  ClassGroup,
  ClassSessionRecord,
  ClassSessionSlot,
  CurriculumMapNode,
  DayOfWeekId,
  ExamItem,
  GradeConfig,
  LessonItem,
  PlatformConfig,
  StudentPlan,
  StudentProfile,
} from '../../../types/platform';
import { StudySchedulePage } from './StudySchedulePage';
import { SessionExperienceView } from './SessionExperienceView';
import { getSessionAutoScheduleStatus } from '../../../utils/sessionTiming';
import {
  hydrateEffectiveWeeklySchedule,
  resolveStudentGroupSchedules,
} from '../../../utils/nibrasEngine';

export type LearningSectionView =
  | 'overview'
  | 'sessions'
  | 'assignments'
  | 'exams'
  | 'schedule';

type SessionBranchTab =
  | 'الحصص'
  | 'نحو'
  | 'قراءة'
  | 'بلاغة'
  | 'مراجعة'
  | 'مراجعات';

const SESSION_TABS: SessionBranchTab[] = [
  'الحصص',
  'نحو',
  'قراءة',
  'بلاغة',
  'مراجعة',
  'مراجعات',
];

const JS_DAY_INDEX_BY_ID: Record<DayOfWeekId, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const JS_DAY_TO_DAY_ID: Record<number, DayOfWeekId> = {
  0: 'sunday',
  1: 'monday',
  2: 'tuesday',
  3: 'wednesday',
  4: 'thursday',
  5: 'friday',
  6: 'saturday',
};

function matchesSessionTab(
  session: ClassSessionRecord,
  tab: SessionBranchTab
): boolean {
  if (tab === 'الحصص') return true;
  const branch = (session.branch || '').trim();
  const title = (session.title || '').trim();
  if (tab === 'نحو') {
    return branch === 'النحو' || branch === 'نحو' || branch.includes('نحو');
  }
  if (tab === 'قراءة') {
    return (
      branch === 'القراءة' || branch === 'قراءة' || branch.includes('قراءة')
    );
  }
  if (tab === 'بلاغة') {
    return (
      branch === 'البلاغة' || branch === 'بلاغة' || branch.includes('بلاغة')
    );
  }
  if (tab === 'مراجعة') {
    return (
      branch === 'مراجعة' ||
      branch.includes('مراجعة') ||
      title.includes('مراجعة')
    );
  }
  if (tab === 'مراجعات') {
    return (
      branch === 'مراجعات' ||
      branch === 'شامل' ||
      branch.includes('مراجع') ||
      title.includes('مراجعة')
    );
  }
  return false;
}

interface LearningTabProps {
  student?: StudentProfile;
  studentPlan?: StudentPlan;
  studentGroup?: ClassGroup | null;
  platformConfig?: PlatformConfig;
  gradeConfig?: GradeConfig;
  sessions: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  attendanceRecords?: AttendanceRecordItem[];
  initialSection?: LearningSectionView;
  initialSessionId?: string | null;
  initialExamId?: string | null;
  onClearInitialSection?: () => void;
  onUpdateStudentPlan?: (plan: StudentPlan) => void;
  onOpenReplanWizard?: () => void;
  onMarkSessionCompleted?: (sessionId: string) => void;
  onMarkAssignmentCompleted: (
    assignmentId: string,
    scorePercent?: number,
    scoreText?: string
  ) => void;
  onSubmitExamResult?: (
    examId: string,
    scoreCount: number,
    totalCount: number
  ) => void;
  onOpenAiAssistant?: (initialPrompt?: string) => void;
  onFullScreenChange?: (isFullScreen: boolean) => void;
}

export const LearningTab: React.FC<LearningTabProps> = ({
  student,
  studentPlan,
  studentGroup,
  platformConfig,
  gradeConfig,
  sessions,
  lessons,
  assignments,
  exams,
  curriculumNodes = [],
  attendanceRecords = [],
  initialSection,
  initialSessionId,
  initialExamId,
  onClearInitialSection,
  onUpdateStudentPlan,
  onOpenReplanWizard,
  onMarkSessionCompleted,
  onMarkAssignmentCompleted,
  onSubmitExamResult,
  onOpenAiAssistant,
  onFullScreenChange,
}) => {
  const [activeSection, setActiveSection] = useState<LearningSectionView>(
    initialSection || 'overview'
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    initialSessionId || null
  );
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<
    string | null
  >(null);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(
    initialExamId || null
  );

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [essayAnswers, setEssayAnswers] = useState<Record<string, string>>({});
  const [hasStartedAssignment, setHasStartedAssignment] =
    useState<boolean>(false);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);

  const isSubpageFullScreen =
    Boolean(selectedSessionId) ||
    Boolean(selectedAssignmentId) ||
    Boolean(selectedExamId) ||
    activeSection !== 'overview';

  useEffect(() => {
    onFullScreenChange?.(isSubpageFullScreen);
    return () => {
      onFullScreenChange?.(false);
    };
  }, [isSubpageFullScreen, onFullScreenChange]);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
      onClearInitialSection?.();
    }
  }, [initialSection, onClearInitialSection]);

  useEffect(() => {
    if (initialSessionId) {
      setSelectedSessionId(initialSessionId);
      setSelectedExamId(null);
      setSelectedAssignmentId(null);
      onClearInitialSection?.();
    }
  }, [initialSessionId, onClearInitialSection]);

  useEffect(() => {
    if (initialExamId) {
      setSelectedExamId(initialExamId);
      setSelectedSessionId(null);
      setSelectedAssignmentId(null);
      const targetExam = exams.find((e) => e.id === initialExamId);
      if (targetExam?.status === 'completed') {
        setIsSubmitted(true);
      }
      onClearInitialSection?.();
    }
  }, [initialExamId, exams, onClearInitialSection]);

  const sortedSessions = [...sessions].sort(
    (a, b) => a.orderNumber - b.orderNumber
  );

  const isSessionExplicitlyUpcoming = (s: ClassSessionRecord) =>
    s.sessionState === 'upcoming' ||
    (s.dateText || '').includes('قريب') ||
    (s.dateText || '').includes('لم تبدأ');

  const nonUpcomingSessions = sortedSessions.filter(
    (s) => !isSessionExplicitlyUpcoming(s)
  );

  // Determine the Current Session (الحصة الحالية):
  // Stays as the current session in its full original colors even after the student completes it!
  const explicitCurrent = [...nonUpcomingSessions]
    .reverse()
    .find((s) => s.sessionState === 'current');
  const firstUncompletedAvailable = nonUpcomingSessions.find(
    (s) => !s.isCompleted && s.sessionState !== 'old'
  );
  const lastAvailableSession =
    nonUpcomingSessions[nonUpcomingSessions.length - 1];

  const primaryCurrentSession =
    explicitCurrent ||
    firstUncompletedAvailable ||
    lastAvailableSession ||
    sortedSessions[0];

  const latestSession = primaryCurrentSession;

  const activeSession = sessions.find((s) => s.id === selectedSessionId);
  const activeAssignment = assignments.find(
    (a) => a.id === selectedAssignmentId
  );
  const activeExam = exams.find((e) => e.id === selectedExamId);

  const newAssignments = assignments.filter((a) => a.status === 'new');
  const overdueAssignments = assignments.filter((a) => a.status === 'overdue');
  const completedAssignments = assignments.filter(
    (a) => a.status === 'completed'
  );
  const availableExams = exams.filter((e) => e.status === 'available');

  const completedSessionsCount = sessions.filter((s) => s.isCompleted).length;
  const progressPercent =
    sessions.length > 0
      ? Math.round((completedSessionsCount / sessions.length) * 100)
      : 0;

  // Attendance calculation for the top card
  const attendedCount = attendanceRecords.filter(
    (r) => r.status === 'present'
  ).length;
  const absentCount = attendanceRecords.filter(
    (r) => r.status === 'absent'
  ).length;
  const totalAttendanceCount = attendedCount + absentCount;
  const attendancePercent =
    totalAttendanceCount > 0
      ? Math.round((attendedCount / totalAttendanceCount) * 100)
      : progressPercent;

  // Nearest upcoming session slot from student group first, then fallback to grade slots
  const now = new Date();
  const todayJsDay = now.getDay();
  const todayDayId: DayOfWeekId = JS_DAY_TO_DAY_ID[todayJsDay] || 'friday';
  const allGradeSlots: ClassSessionSlot[] =
    gradeConfig?.availableSessionSlots || [];
  const resolvedGroupMeetings = student
    ? resolveStudentGroupSchedules({
        student,
        studentGroup,
        gradeConfig,
        selectedSlotIds: studentPlan?.selectedSlotIds,
      })
    : [];
  const candidateSlots: ClassSessionSlot[] =
    resolvedGroupMeetings.length > 0
      ? resolvedGroupMeetings.map((m) => ({
          id: m.id,
          gradeId: student?.gradeId || gradeConfig?.id || 'sec_3',
          dayId: m.dayId,
          dayLabel: m.dayLabel,
          timeLabel: m.timeLabel,
          locationLabel: m.locationLabel,
          sessionTitle: studentGroup?.name || 'حصة اللغة العربية',
        }))
      : allGradeSlots;
  const nearestSessionSlot =
    [...candidateSlots].sort((a, b) => {
      const dayA = JS_DAY_INDEX_BY_ID[a.dayId] ?? 5;
      const dayB = JS_DAY_INDEX_BY_ID[b.dayId] ?? 5;
      return (dayA - todayJsDay + 7) % 7 - ((dayB - todayJsDay + 7) % 7);
    })[0] || null;

  // Today's task from hydrated weekly schedule (with automatic carry-over & DB exams)
  const hydratedSchedule =
    student && studentPlan && platformConfig
      ? hydrateEffectiveWeeklySchedule({
          student,
          studentPlan,
          studentGroup,
          gradeConfig,
          platformConfig,
          sessions,
          lessons,
          assignments,
          exams,
          curriculumNodes,
          now,
        })
      : studentPlan?.weeklySchedule || [];

  const todaySchedulePlan = hydratedSchedule.find(
    (d) => d.dayId === todayDayId
  );
  const todayUncompletedTasks = (todaySchedulePlan?.tasks || []).filter(
    (t) => !t.isCompleted && !t.isPrivateLesson && t.type !== 'tutoring'
  );
  const primaryTodayScheduleTask =
    todayUncompletedTasks[0] ||
    todaySchedulePlan?.tasks?.find((t) => !t.isPrivateLesson) ||
    todaySchedulePlan?.tasks?.[0] ||
    null;

  // 1. Inside a Single Session -> Full-Screen Student Session Experience (Back button only)
  if (activeSession) {
    const autoSchedule = getSessionAutoScheduleStatus({
      session: activeSession,
      allGradeSessions: sortedSessions,
      slots: allGradeSlots,
      now,
    });
    const isOldCompletedSession =
      autoSchedule.isEnded ||
      activeSession.sessionState === 'old' ||
      (activeSession.isCompleted &&
        primaryCurrentSession?.id !== activeSession.id);

    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <SessionExperienceView
          session={activeSession}
          student={student}
          gradeConfig={gradeConfig}
          nearestSessionSlot={nearestSessionSlot}
          isOldSession={isOldCompletedSession}
          onBack={() => setSelectedSessionId(null)}
          onMarkSessionCompleted={onMarkSessionCompleted}
        />
      </div>
    );
  }

  // 2. Assignment Pre-Start Overview OR Interactive Assignment / Exam Runner
  if (activeAssignment && !hasStartedAssignment) {
    const isPaperAndOnline =
      activeAssignment.submissionMode !== 'online_only';
    const totalScore =
      activeAssignment.totalScore ?? activeAssignment.questionsCount;

    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <div className="space-y-4 pb-8 max-w-xl mx-auto">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => {
                setSelectedAssignmentId(null);
                setHasStartedAssignment(false);
                setAnswers({});
                setEssayAnswers({});
                setIsSubmitted(false);
              }}
              aria-label="رجوع"
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>
          </div>

          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
            {/* Mode Banner */}
            <div className="p-3.5 rounded-2xl bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/70 flex items-start gap-2.5">
              {isPaperAndOnline ? (
                <BookOpen className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              ) : (
                <Laptop className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-teal-950 dark:text-teal-100">
                  {isPaperAndOnline ? 'واجب ورقي + أونلاين' : 'واجب أونلاين فقط'}
                </p>
                <p className="text-[11px] text-teal-800/80 dark:text-teal-300 leading-relaxed">
                  {isPaperAndOnline
                    ? 'قم بحل الأسئلة في الكراسة أولًا ثم ابدأ الواجب لنقل إجاباتك هنا.'
                    : 'واجب تفاعلي يُحل مباشرة على المنصة.'}
                </p>
              </div>
            </div>

            {/* Title & Description */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-700 dark:text-teal-400">
                <span>{activeAssignment.branch}</span>
                <span>·</span>
                <span>{activeAssignment.lessonTitle}</span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                {activeAssignment.title}
              </h1>
              {activeAssignment.description && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1 whitespace-pre-line">
                  {activeAssignment.description}
                </p>
              )}
            </div>

            {/* Key Stats Grid */}
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <p className="text-[11px] text-slate-400">عدد الأسئلة</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {activeAssignment.questionsCount}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <p className="text-[11px] text-slate-400">الدرجة الكلية</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {totalScore}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <p className="text-[11px] text-slate-400">موعد التسليم</p>
                <p className="text-[11px] font-bold text-teal-700 dark:text-teal-400 mt-0.5 leading-snug">
                  {activeAssignment.dueDateText}
                </p>
              </div>
            </div>

            {activeAssignment.fileUrl && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  ملف الواجب المرفق
                </span>
                <a
                  href={activeAssignment.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold"
                >
                  فتح الملف
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => setHasStartedAssignment(true)}
              className="min-h-[48px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>ابدأ الواجب</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeAssignment || activeExam) {
    const title = activeAssignment ? activeAssignment.title : activeExam!.title;
    const questions = activeAssignment
      ? activeAssignment.sampleQuestions
      : activeExam!.sampleQuestions;
    const isCompletedExam = activeExam?.status === 'completed';
    const effectiveSubmitted = isSubmitted || Boolean(isCompletedExam);

    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <div className="space-y-4 pb-8 max-w-xl mx-auto">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => {
                setSelectedAssignmentId(null);
                setHasStartedAssignment(false);
                setSelectedExamId(null);
                setAnswers({});
                setEssayAnswers({});
                setIsSubmitted(false);
              }}
              aria-label="رجوع"
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {title}
            </h1>

            {isCompletedExam && activeExam && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  النتيجة المسجلة
                </span>
                <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  <span>
                    {activeExam.scoreLabel ||
                      `${activeExam.scoreCount ?? 0} / ${
                        activeExam.totalCount ?? activeExam.questionsCount
                      }`}
                  </span>
                  <span>·</span>
                  <span>{activeExam.scorePercent ?? 0}%</span>
                </div>
              </div>
            )}

            {activeAssignment?.fileUrl && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  مرفق الواجب
                </span>
                <a
                  href={activeAssignment.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 rounded-lg bg-teal-700 text-white font-semibold"
                >
                  تحميل الملف
                </a>
              </div>
            )}

            <div className="space-y-3">
              {questions.map((q, qIdx) => {
                const isEssay = q.questionType === 'essay';
                const chosen = answers[q.id];
                return (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-2.5"
                  >
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                      {qIdx + 1}. {q.question}
                    </p>

                    {isEssay ? (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          disabled={effectiveSubmitted}
                          value={essayAnswers[q.id] || ''}
                          onChange={(e) =>
                            setEssayAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="اكتب إجابتك المقالية هنا..."
                          className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed focus:outline-none focus:border-teal-600"
                        />
                        {effectiveSubmitted && q.modelAnswer && (
                          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-900 dark:text-emerald-200">
                            <span className="font-bold">الإجابة النموذجية: </span>
                            {q.modelAnswer}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isCorrect = optIdx === q.correctIndex;
                          let cls =
                            'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200';
                          if (effectiveSubmitted) {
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
                              disabled={effectiveSubmitted}
                              onClick={() =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className={`min-h-[40px] px-3 py-2 rounded-xl border text-right text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${cls}`}
                            >
                              <span>{opt}</span>
                              {effectiveSubmitted && isCorrect && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {effectiveSubmitted && q.explanation && (
                      <p className="text-[11px] text-teal-800 dark:text-teal-300 pt-0.5">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {!effectiveSubmitted ? (
              <button
                type="button"
                onClick={() => {
                  setIsSubmitted(true);
                  const totalQ = Math.max(1, questions.length);
                  let correctCount = 0;
                  questions.forEach((q) => {
                    if (q.questionType === 'essay') {
                      if ((essayAnswers[q.id] || '').trim().length > 0) {
                        correctCount++;
                      }
                    } else if (answers[q.id] === q.correctIndex) {
                      correctCount++;
                    }
                  });
                  const pct =
                    questions.length > 0
                      ? Math.round((correctCount / totalQ) * 100)
                      : 100;
                  const label =
                    questions.length > 0
                      ? `${correctCount} / ${questions.length}`
                      : 'مكتمل';

                  if (activeAssignment) {
                    onMarkAssignmentCompleted(activeAssignment.id, pct, label);
                  } else if (activeExam && onSubmitExamResult) {
                    onSubmitExamResult(
                      activeExam.id,
                      correctCount,
                      questions.length
                    );
                  }
                }}
                className="h-11 w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                تسليم الإجابات
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-center text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                تم تسليم الإجابات وحفظ النتيجة بنجاح
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. STUDY SCHEDULE PAGE (صفحة الجدول الدراسي)
  if (
    activeSection === 'schedule' &&
    student &&
    studentPlan &&
    platformConfig &&
    onUpdateStudentPlan
  ) {
    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <StudySchedulePage
          student={student}
          studentPlan={studentPlan}
          studentGroup={studentGroup}
          platformConfig={platformConfig}
          gradeConfig={gradeConfig}
          sessions={sessions}
          lessons={lessons}
          assignments={assignments}
          exams={exams}
          curriculumNodes={curriculumNodes}
          onUpdateStudentPlan={onUpdateStudentPlan}
          onOpenAiAssistant={onOpenAiAssistant}
          onOpenReplanWizard={onOpenReplanWizard}
          onBack={() => setActiveSection('overview')}
        />
      </div>
    );
  }

  // 4. SECTION 1: صفحة الحصص (Full-Screen with Back Button ONLY — No Top Header or Upper/Lower Tabs)
  if (activeSection === 'sessions') {
    const getSessionCardState = (sess: ClassSessionRecord) => {
      const autoStatus = getSessionAutoScheduleStatus({
        session: sess,
        allGradeSessions: sortedSessions,
        slots: allGradeSlots,
        now,
      });

      // 1. الحصص التي لم تبدأ بعد
      const isUpcoming =
        autoStatus.isUpcoming ||
        isSessionExplicitlyUpcoming(sess) ||
        (primaryCurrentSession &&
          sess.orderNumber > primaryCurrentSession.orderNumber &&
          !sess.isCompleted &&
          !autoStatus.isEnded &&
          sess.sessionState !== 'current' &&
          sess.sessionState !== 'old');

      if (isUpcoming) {
        return {
          kind: 'upcoming' as const,
          borderClass: 'border-slate-200/90 dark:border-slate-800',
          cardFadeClass: 'opacity-50 cursor-not-allowed select-none',
          statusBadge: (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
              <span>○</span>
              <span>لم تبدأ · قريبًا</span>
            </span>
          ),
        };
      }

      // 2. الحصص التي انتهى موعدها تلقائيًا (النظام يحدد انتهاء الحصة تلقائيًا حسب موعدها ويظهر للطالب أنها انتهت)
      if (
        autoStatus.isEnded ||
        sess.sessionState === 'old' ||
        (primaryCurrentSession &&
          sess.orderNumber < primaryCurrentSession.orderNumber)
      ) {
        return {
          kind: 'old' as const,
          borderClass: 'border-emerald-500/40 dark:border-emerald-500/35',
          cardFadeClass:
            'opacity-60 hover:opacity-95 hover:border-teal-600 cursor-pointer',
          statusBadge: (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              <span>✓</span>
              <span>انتهت</span>
            </span>
          ),
        };
      }

      // 3. الحصة الحالية الجارية حسب موعدها
      return {
        kind: 'current' as const,
        borderClass:
          'border-teal-500/60 dark:border-teal-400/50 shadow-[0_0_16px_rgba(20,184,166,0.12)]',
        cardFadeClass: 'hover:border-teal-600 cursor-pointer',
        statusBadge: (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 dark:text-teal-400">
            <span>{sess.isCompleted ? '✓' : '◐'}</span>
            <span>الحصة الحالية</span>
          </span>
        ),
      };
    };

    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <div className="space-y-4 pb-10 max-w-xl mx-auto">
          {/* الجزء العلوي: زر رجوع فقط (بدون Header علوي أو تبويبات علوية أو سفلية) */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              aria-label="رجوع"
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>
          </div>

          {/* ZIGZAG / STEPPED CARDS REPLICA OF TRAININGSTAB.TSX */}
          {sortedSessions.length === 0 ? (
            <div className="relative py-6">
              <div
                aria-hidden="true"
                className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0.5 bg-gradient-to-b from-teal-600/40 via-slate-300/40 to-transparent dark:from-teal-500/40 dark:via-slate-700/40"
              />
              <div className="relative z-10 p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center space-y-1.5 max-w-sm mx-auto">
                <Layers className="w-5 h-5 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  لا توجد حصص مسجلة حاليًا
                </p>
              </div>
            </div>
          ) : (
            <div className="relative py-2">
              <div
                aria-hidden="true"
                className="absolute top-4 bottom-4 left-1/2 -translate-x-1/2 w-0.5 bg-gradient-to-b from-teal-600 via-slate-300 to-slate-200 dark:from-teal-500 dark:via-slate-700 dark:to-slate-800"
              />

              <div className="space-y-3.5 relative z-10">
                {sortedSessions.map((sess, index) => {
                  const isRightSide = index % 2 === 0;
                  const cardState = getSessionCardState(sess);
                  const isUpcoming = cardState.kind === 'upcoming';
                  const isCurrent = cardState.kind === 'current';

                  return (
                    <div
                      key={sess.id}
                      className={`relative flex items-center w-full ${
                        isRightSide ? 'justify-start' : 'justify-end'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isUpcoming}
                        onClick={() => {
                          if (!isUpcoming) {
                            setSelectedSessionId(sess.id);
                          }
                        }}
                        className={`w-[84%] sm:w-[72%] p-3.5 rounded-2xl bg-white dark:bg-slate-900 border ${cardState.borderClass} text-right transition-all ${cardState.cardFadeClass} space-y-2`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                            {isCurrent && <Sparkles className="w-3 h-3" />}
                            <span>{sess.branch}</span>
                          </span>
                          {cardState.statusBadge}
                        </div>

                        <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {sess.title}
                        </h2>

                        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                          <span className="tabular-nums">
                            الحصة رقم {sess.orderNumber}
                          </span>
                          {isUpcoming ? (
                            <span className="font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                              <span>قريبًا</span>
                            </span>
                          ) : (
                            <span className="font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                              <span>الحصة</span>
                              <ArrowLeft className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. SECTION 2: الواجبات (Full-Screen with Back Button Only)
  if (activeSection === 'assignments') {
    const renderAssignmentRow = (hw: AssignmentItem) => {
      const isOverdue = hw.status === 'overdue';
      const isDone = hw.status === 'completed';
      const isPaperAndOnline = hw.submissionMode !== 'online_only';

      return (
        <div
          key={hw.id}
          className="px-3.5 py-3.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
              <span className="font-bold text-teal-700 dark:text-teal-400">
                {hw.branch}
              </span>
              <span>·</span>
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {isPaperAndOnline ? 'ورقي + أونلاين' : 'أونلاين فقط'}
              </span>
              <span>·</span>
              <span className="tabular-nums">{hw.questionsCount} س</span>
              <span>·</span>
              <span
                className={
                  isOverdue ? 'text-rose-600 dark:text-rose-400 font-bold' : ''
                }
              >
                {hw.dueDateText}
              </span>
            </div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {hw.title}
            </h3>
          </div>

          <div className="shrink-0">
            {isDone ? (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {hw.scoreText || `${hw.scorePercent || 100}٪`}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setEssayAnswers({});
                  setIsSubmitted(false);
                  setHasStartedAssignment(false);
                  setSelectedAssignmentId(hw.id);
                }}
                className={`h-8 px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  isOverdue ? 'bg-rose-600' : 'bg-teal-700'
                }`}
              >
                <span>عرض</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      );
    };

    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <div className="space-y-4 pb-8 max-w-xl mx-auto">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              aria-label="رجوع"
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>
          </div>

          {overdueAssignments.length > 0 && (
            <div className="space-y-1.5">
              <h2 className="text-xs font-bold text-rose-600 dark:text-rose-400 px-0.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>متأخرة ({overdueAssignments.length})</span>
              </h2>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {overdueAssignments.map(renderAssignmentRow)}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <h2 className="text-xs font-bold text-slate-900 dark:text-white px-0.5">
              جديدة ({newAssignments.length})
            </h2>
            {newAssignments.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500">
                لا توجد واجبات جديدة.
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {newAssignments.map(renderAssignmentRow)}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xs font-bold text-slate-900 dark:text-white px-0.5">
              مكتملة ({completedAssignments.length})
            </h2>
            {completedAssignments.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500">
                لا توجد واجبات مكتملة.
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {completedAssignments.map(renderAssignmentRow)}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 6. SECTION 3: الاختبارات (Full-Screen with Back Button Only)
  if (activeSection === 'exams') {
    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <div className="space-y-4 pb-8 max-w-xl mx-auto">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              aria-label="رجوع"
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {exams.map((exam) => (
              <div
                key={exam.id}
                className="px-3.5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span className="font-bold text-teal-700 dark:text-teal-400">
                      {exam.branch}
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">{exam.questionsCount} س</span>
                    <span>·</span>
                    <span className="tabular-nums">{exam.durationMinutes} د</span>
                  </div>
                  <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {exam.title}
                  </h2>
                </div>

                <div className="shrink-0">
                  {exam.status === 'available' && (
                    <button
                      type="button"
                      onClick={() => setSelectedExamId(exam.id)}
                      className="h-8 px-3.5 rounded-xl bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>ابدأ</span>
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                  )}

                  {exam.status === 'upcoming' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      <Clock className="w-3 h-3" />
                      <span>قريبًا</span>
                    </span>
                  )}

                  {exam.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExamId(exam.id);
                        setIsSubmitted(true);
                      }}
                      className="h-8 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
                    >
                      <span>{exam.scorePercent}٪</span>
                      <span>·</span>
                      <span>عرض النتيجة</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 7. MAIN LEARNING OVERVIEW:
  // 1 LARGE CARD AT THE TOP + 3 CARDS UNDERNEATH IT (الحصص | الواجبات | الاختبارات)
  return (
    <div className="space-y-3.5 pb-6 max-w-xl mx-auto">
      <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white px-0.5">
        التعلم
      </h1>

      {/* 1. الكارت العلوي (Preserves exact current design + adds Next Session, Today's Schedule Task & Schedule Button, and Attendance %) */}
      <div className="w-full p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-right transition-all space-y-3.5">
        {/* Current Session + Enter Session Button */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {latestSession
                ? `الحصة الحالية #${latestSession.orderNumber}`
                : gradeConfig?.shortTitle || 'متابعة الدراسة'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => {
              if (latestSession) {
                setSelectedSessionId(latestSession.id);
              } else {
                setActiveSection('sessions');
              }
            }}
            className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>دخول الحصة</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
          {latestSession ? latestSession.title : 'حصص المنهج المقررة'}
        </h2>

        {/* Next Session & Time */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-400 font-medium">الحصة القادمة</span>
          <span className="font-bold text-slate-800 dark:text-slate-100">
            {nearestSessionSlot
              ? `${nearestSessionSlot.dayLabel}${
                  nearestSessionSlot.timeLabel
                    ? ` — ${nearestSessionSlot.timeLabel}`
                    : ''
                }`
              : 'حسب جدول المواعيد'}
          </span>
        </div>

        {/* Today's Schedule Item + Enter Schedule Button */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
              <Calendar className="w-3 h-3 text-teal-600 dark:text-teal-400" />
              <span>
                جدول اليوم ({todaySchedulePlan?.dayLabel || 'اليوم'})
              </span>
            </span>
            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {primaryTodayScheduleTask
                ? primaryTodayScheduleTask.title
                : 'مراجعة وتنظيم جدول الأسبوع'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveSection('schedule')}
            className="h-8 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1 shrink-0 hover:bg-teal-100/70 transition-colors cursor-pointer"
          >
            <span>دخول الجدول</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Progress & Attendance Rate Row */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-400">إنجاز الحصص</span>
            <div className="flex items-center gap-2 flex-1 max-w-[200px]">
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {progressPercent}٪
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-400">نسبة الحضور والغياب</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {attendancePercent}٪
            </span>
          </div>
        </div>

        {/* زر الدخول إلى المساعد الذكي (Section 2.2) */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => onOpenAiAssistant?.()}
            className="w-full h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>الدخول إلى المساعد الذكي</span>
            </span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. وتحتهم ثلاث كروت (3 Clean Cards Underneath: الحصص | الواجبات | الاختبارات — Kept 100% intact) */}
      <div className="grid grid-cols-3 gap-2.5">
        {/* Card 1: الحصص */}
        <button
          type="button"
          onClick={() => setActiveSection('sessions')}
          className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-teal-600/60 flex flex-col items-start justify-between gap-3 text-right transition-all cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="w-full space-y-0.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              الحصص
            </h3>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="tabular-nums">{sessions.length} حصص</span>
              <ArrowLeft className="w-3 h-3 text-teal-600 dark:text-teal-400" />
            </div>
          </div>
        </button>

        {/* Card 2: الواجبات */}
        <button
          type="button"
          onClick={() => setActiveSection('assignments')}
          className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-teal-600/60 flex flex-col items-start justify-between gap-3 text-right transition-all cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ClipboardList className="w-4 h-4" />
          </div>
          <div className="w-full space-y-0.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              الواجبات
            </h3>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="tabular-nums">
                {overdueAssignments.length > 0
                  ? `${overdueAssignments.length} متأخر`
                  : `${newAssignments.length} جديد`}
              </span>
              <ArrowLeft className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            </div>
          </div>
        </button>

        {/* Card 3: الاختبارات */}
        <button
          type="button"
          onClick={() => setActiveSection('exams')}
          className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-teal-600/60 flex flex-col items-start justify-between gap-3 text-right transition-all cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="w-full space-y-0.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              الاختبارات
            </h3>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="tabular-nums">{availableExams.length} متاح</span>
              <ArrowLeft className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
