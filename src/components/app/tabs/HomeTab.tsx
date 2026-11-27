import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ArrowLeft,
  ArrowRight,
  Clock,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Send,
  SmilePlus,
  X,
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
  MainTabId,
  PlatformConfig,
  StudentPlan,
  StudentProfile,
  TeacherMessage,
  TrainingProgressSummary,
  WeeklyTaskItem,
} from '../../../types/platform';
import {
  evaluateStudentStatus,
  hydrateEffectiveWeeklySchedule,
  JS_DAY_TO_DAY_ID,
  queryBrowserAiAssistant,
  resolveStudentGroupSchedules,
} from '../../../utils/nibrasEngine';
import {
  StatusCheckOutcome,
  useStatusRefreshCooldown,
} from '../../../hooks/useStatusRefreshCooldown';

interface HomeTabProps {
  student: StudentProfile;
  studentPlan: StudentPlan;
  studentGroup?: ClassGroup | null;
  platformConfig: PlatformConfig;
  gradeConfig?: GradeConfig;
  sessions?: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  attendanceRecords?: AttendanceRecordItem[];
  trainingProgress: TrainingProgressSummary;
  teacherMessages: TeacherMessage[];
  onReactTeacherMessage: (messageId: string, emoji: string) => void;
  onAddTeacherMessageComment: (
    messageId: string,
    content: string,
    isAnonymous: boolean
  ) => void;
  onAddTeacherMessageReply: (
    messageId: string,
    commentId: string,
    content: string,
    isAnonymous: boolean
  ) => void;
  autoApprovalSecondsLeft: number | null;
  isAutoApprovalPaused: boolean;
  onTogglePauseAutoApproval: () => void;
  onApproveImmediately: () => Promise<StatusCheckOutcome | void> | void;
  onUpdateStudentPlan?: (plan: StudentPlan) => void;
  onNavigateTab: (tab: MainTabId) => void;
  onOpenSessions?: () => void;
  onReviewSession?: (sessionId: string) => void;
  onViewExamResult?: (examId: string) => void;
  onOpenAssignments?: () => void;
  onOpenExams?: () => void;
  onOpenSchedule?: () => void;
  onOpenTrainings?: () => void;
  onSendPromptToAiWorkspace?: (
    prompt: string,
    attachedFileName?: string | null
  ) => void;
}

const EMOJI_PICKER_LIST = [
  '❤️',
  '👍',
  '🔥',
  '👏',
  '🌟',
  '🎯',
  '📚',
  '💡',
  '🙌',
  '✨',
  '💪',
  '🤍',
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

// Picked once per browser page load; stays fixed until browser refresh
let cachedPageQuestion: string | null = null;

function getPageStaticQuestion(questions: string[]): string {
  if (cachedPageQuestion) return cachedPageQuestion;
  if (!questions || questions.length === 0) {
    cachedPageQuestion = 'ماذا تريد أن تفعل اليوم؟';
    return cachedPageQuestion;
  }
  const idx = Math.floor(Math.random() * questions.length);
  cachedPageQuestion = questions[idx];
  return cachedPageQuestion;
}

function getNearestDbSessionSlot(params: {
  now: Date;
  student: StudentProfile;
  studentGroup?: ClassGroup | null;
  gradeConfig?: GradeConfig;
  studentPlan: StudentPlan;
}): ClassSessionSlot | null {
  const { now, student, studentGroup, gradeConfig, studentPlan } = params;

  const groupMeetings = resolveStudentGroupSchedules({
    student,
    studentGroup,
    gradeConfig,
    selectedSlotIds: studentPlan.selectedSlotIds,
  });

  const candidateSlots: ClassSessionSlot[] =
    groupMeetings.length > 0
      ? groupMeetings.map((m) => ({
          id: m.id,
          gradeId: student.gradeId,
          dayId: m.dayId,
          dayLabel: m.dayLabel,
          timeLabel: m.timeLabel,
          locationLabel: m.locationLabel,
          sessionTitle: studentGroup?.name || 'حصة اللغة العربية',
        }))
      : gradeConfig?.availableSessionSlots || [];

  if (candidateSlots.length === 0) return null;

  const todayJsDay = now.getDay();
  const sorted = [...candidateSlots].sort((a, b) => {
    const dayA = JS_DAY_INDEX_BY_ID[a.dayId] ?? 5;
    const dayB = JS_DAY_INDEX_BY_ID[b.dayId] ?? 5;
    const diffA = (dayA - todayJsDay + 7) % 7;
    const diffB = (dayB - todayJsDay + 7) % 7;
    return diffA - diffB;
  });

  return sorted[0] || null;
}

type HomeSubView = 'main' | 'message_comments' | 'all_messages';

export const HomeTab: React.FC<HomeTabProps> = ({
  student,
  studentPlan,
  studentGroup,
  platformConfig,
  gradeConfig,
  sessions = [],
  lessons,
  assignments,
  exams,
  curriculumNodes = [],
  attendanceRecords = [],
  trainingProgress,
  teacherMessages,
  onReactTeacherMessage,
  onAddTeacherMessageComment,
  onAddTeacherMessageReply,
  onApproveImmediately,
  onUpdateStudentPlan,
  onNavigateTab,
  onOpenSessions,
  onReviewSession,
  onViewExamResult,
  onOpenAssignments,
  onOpenExams,
  onOpenSchedule,
  onOpenTrainings,
  onSendPromptToAiWorkspace,
}) => {
  const [subView, setSubView] = useState<HomeSubView>('main');
  const [showAttendanceDetails, setShowAttendanceDetails] =
    useState<boolean>(false);

  const {
    secondsRemaining: cooldownSeconds,
    cooldownLabel,
    isRefreshing: isRefreshingStatus,
    statusFeedback,
    handleRefreshClick,
  } = useStatusRefreshCooldown(student.id, onApproveImmediately);

  // Live Clock with Seconds
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const staticQuestion = getPageStaticQuestion(platformConfig.homeSmartQuestions);

  // AI Input State (Kept exactly as is per Section 24)
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);
  const [isRecordingMic, setIsRecordingMic] = useState<boolean>(false);
  const [showAttachMenu, setShowAttachMenu] = useState<boolean>(false);
  const [attachedFileInfo, setAttachedFileInfo] = useState<{
    name: string;
  } | null>(null);
  const [attachError, setAttachError] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [acceptedMimeType, setAcceptedMimeType] = useState<string>(
    'image/*,.txt,.doc,.docx'
  );

  // Teacher Message Reactions & Comments
  const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
  const [newCommentText, setNewCommentText] = useState<string>('');
  const [commentAsAnonymous, setCommentAsAnonymous] = useState<boolean>(
    student.privacySettings.postAnonymouslyByDefault
  );
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [replyAnonMap, setReplyAnonMap] = useState<Record<string, boolean>>({});

  const evaluation = evaluateStudentStatus({
    student,
    studentPlan,
    gradeConfig,
    lessons,
    assignments,
    exams,
    trainingProgress,
  });

  const latestMessage =
    teacherMessages.find((m) => m.isLatest) || teacherMessages[0] || null;

  const firstName = student.fullName.trim().split(/\s+/)[0] || 'طالب';

  // 1. PENDING APPROVAL OR REJECTED VIEW (Real Database Status + Cooldown)
  if (
    student.accountStatus === 'pending_approval' ||
    student.accountStatus === 'rejected'
  ) {
    const isRejected = student.accountStatus === 'rejected';
    return (
      <div className="max-w-md mx-auto py-12 px-3 flex flex-col items-center text-center">
        <div
          className={`w-14 h-14 rounded-2xl border flex items-center justify-center mb-4 ${
            isRejected
              ? 'bg-rose-50 dark:bg-rose-950/80 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
              : 'bg-amber-50 dark:bg-amber-950/80 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
          }`}
        >
          <Clock className="w-7 h-7" />
        </div>

        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>مرحبًا يا {firstName}</span>
          <span className="animate-wave-hand text-2xl">👋</span>
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          {isRejected
            ? student.rejectionReason || 'تم رفض طلب الحساب من قِبل إشراف المنصة.'
            : 'حسابك قيد المراجعة حاليًا — يمكنك التحقق من حالة الاعتماد باستخدام زر التحديث أدناه.'}
        </p>

        <div className="mt-5 flex flex-col items-center gap-2.5 w-full max-w-xs">
          <button
            type="button"
            disabled={isRefreshingStatus || cooldownSeconds > 0}
            onClick={handleRefreshClick}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-400 text-white text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed shadow-xs inline-flex items-center justify-center gap-2"
          >
            {isRefreshingStatus ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري التحقق من قاعدة البيانات...</span>
              </>
            ) : cooldownSeconds > 0 ? (
              <>
                <Clock className="w-3.5 h-3.5" />
                <span>متاح التحديث بعد {cooldownLabel}</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحديث حالة الحساب</span>
              </>
            )}
          </button>

          {statusFeedback && (
            <div
              className={`w-full px-3.5 py-2.5 rounded-xl text-[11px] font-semibold border ${
                isRejected
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {statusFeedback}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. TEACHER MESSAGE COMMENTS VIEW
  if (subView === 'message_comments' && latestMessage) {
    const handleCommentSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newCommentText.trim()) return;
      onAddTeacherMessageComment(
        latestMessage.id,
        newCommentText.trim(),
        commentAsAnonymous
      );
      setNewCommentText('');
    };

    const handleReplySubmit = (commentId: string) => {
      const text = replyTexts[commentId]?.trim();
      if (!text) return;
      onAddTeacherMessageReply(
        latestMessage.id,
        commentId,
        text,
        Boolean(replyAnonMap[commentId])
      );
      setReplyTexts((prev) => ({ ...prev, [commentId]: '' }));
    };

    return (
      <div className="space-y-3.5 pb-6 max-w-xl mx-auto">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSubView('main')}
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            التعليقات ({latestMessage.comments.length})
          </h1>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
          {latestMessage.content}
        </div>

        {!latestMessage.commentsLocked && (
          <form
            onSubmit={handleCommentSubmit}
            className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
          >
            <input
              type="text"
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              placeholder="اكتب تعليقًا..."
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none focus:border-teal-600"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setCommentAsAnonymous((prev) => !prev)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
                  commentAsAnonymous
                    ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-700 dark:text-teal-300'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>{commentAsAnonymous ? 'مجهول' : 'باسمي'}</span>
              </button>

              <button
                type="submit"
                className="h-8 px-4 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                إرسال
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2.5">
          {latestMessage.comments.length === 0 ? (
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500">
              لا توجد تعليقات حتى الآن.
            </div>
          ) : (
            latestMessage.comments.map((comment) => (
              <div
                key={comment.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {comment.isAnonymous ? 'طالب مجهول' : comment.authorName}
                  </span>
                  <span className="text-slate-400">{comment.createdAt}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  {comment.content}
                </p>

                {comment.replies.length > 0 && (
                  <div className="pr-2.5 border-r-2 border-slate-200 dark:border-slate-700 space-y-1.5 pt-1">
                    {comment.replies.map((rep) => (
                      <div key={rep.id} className="text-xs">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {rep.isAnonymous ? 'طالب مجهول' : rep.authorName}:{' '}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {rep.content}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    value={replyTexts[comment.id] || ''}
                    onChange={(e) =>
                      setReplyTexts((prev) => ({
                        ...prev,
                        [comment.id]: e.target.value,
                      }))
                    }
                    placeholder="رد..."
                    className="flex-1 h-8 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setReplyAnonMap((prev) => ({
                        ...prev,
                        [comment.id]: !prev[comment.id],
                      }))
                    }
                    className={`h-8 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      replyAnonMap[comment.id]
                        ? 'border-teal-600 text-teal-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-400'
                    }`}
                  >
                    مجهول
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReplySubmit(comment.id)}
                    className="h-8 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    رد
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // 3. ALL TEACHER MESSAGES ARCHIVE
  if (subView === 'all_messages') {
    return (
      <div className="space-y-3.5 pb-6 max-w-xl mx-auto">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSubView('main')}
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            رسائل المعلم
          </h1>
        </div>

        {teacherMessages.length === 0 ? (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500">
            لا توجد رسائل من المعلم حاليًا.
          </div>
        ) : (
          <div className="space-y-2.5">
            {teacherMessages.map((msg) => (
              <div
                key={msg.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-bold text-teal-700 dark:text-teal-400">
                    {msg.title}
                  </span>
                  <span>{msg.createdAt}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {msg.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 4. MAIN HOME VIEW (Sections 24–33)
  const dayNameArabic = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
  }).format(now);

  let gregorianDateText = '';
  try {
    gregorianDateText = new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);
  } catch {
    gregorianDateText = now.toLocaleDateString('ar-EG');
  }

  let hijriDateText = '';
  try {
    hijriDateText = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);
  } catch {
    try {
      hijriDateText = new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      hijriDateText = '';
    }
  }

  const hours = String(now.getHours() % 12 || 12).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'م' : 'ص';

  // Nearest session from student group first, then fallback to slots
  const nearestSessionSlot = getNearestDbSessionSlot({
    now,
    student,
    studentGroup,
    gradeConfig,
    studentPlan,
  });

  // Section 27: "عليك الآن" — Built from today's hydrated schedule (including yesterday's carry-over) + urgent DB items
  const todayDayId = JS_DAY_TO_DAY_ID[now.getDay()] || 'friday';
  const hydratedSchedule = hydrateEffectiveWeeklySchedule({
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
  });
  const todayPlan = hydratedSchedule.find((d) => d.dayId === todayDayId);

  const handleToggleScheduleTask = (task: WeeklyTaskItem) => {
    if (!onUpdateStudentPlan) return;
    const baseSchedule =
      studentPlan.weeklySchedule && studentPlan.weeklySchedule.length > 0
        ? studentPlan.weeklySchedule
        : hydratedSchedule;
    const nextSchedule = baseSchedule.map((day) => ({
      ...day,
      tasks: day.tasks.map((t) =>
        t.id === task.id ? { ...t, isCompleted: !t.isCompleted } : t
      ),
    }));
    onUpdateStudentPlan({
      ...studentPlan,
      weeklySchedule: nextSchedule,
    });
  };

  const navigateForScheduleTask = (task: WeeklyTaskItem) => {
    if (task.linkedExamId || task.type === 'exam') {
      if (onOpenExams) onOpenExams();
      else onNavigateTab('learning');
      return;
    }
    if (task.linkedAssignmentId || task.type === 'assignment') {
      if (onOpenAssignments) onOpenAssignments();
      else onNavigateTab('learning');
      return;
    }
    if (task.type === 'practice') {
      if (onOpenTrainings) onOpenTrainings();
      else onNavigateTab('trainings');
      return;
    }
    if (task.linkedSessionId && onReviewSession) {
      onReviewSession(task.linkedSessionId);
      return;
    }
    if (onOpenSessions) {
      onOpenSessions();
      return;
    }
    onNavigateTab('learning');
  };

  interface NowTaskItem {
    id: string;
    indicator: '🔴' | '🟡' | '🟢';
    text: string;
    subtext?: string;
    actionLabel: string;
    scheduleTask?: WeeklyTaskItem;
    onClick: () => void;
  }

  const nowTasks: NowTaskItem[] = [];
  const representedAssignmentIds = new Set<string>();
  const representedExamIds = new Set<string>();

  const todayArabicTasks = (todayPlan?.tasks || []).filter(
    (t) => !t.isPrivateLesson && t.type !== 'tutoring' && !t.isCompleted
  );

  // Order carried-over tasks first so missed work is immediately clear
  const prioritizedTodayTasks = [...todayArabicTasks].sort((a, b) => {
    if (a.isCarriedOver && !b.isCarriedOver) return -1;
    if (!a.isCarriedOver && b.isCarriedOver) return 1;
    return (a.startHour24 ?? 17) - (b.startHour24 ?? 17);
  });

  prioritizedTodayTasks.forEach((task) => {
    if (task.linkedAssignmentId) representedAssignmentIds.add(task.linkedAssignmentId);
    if (task.linkedExamId) representedExamIds.add(task.linkedExamId);

    const isUrgent = Boolean(task.isCarriedOver) || task.type === 'exam';
    const metaParts: string[] = [];
    if (task.isCarriedOver && task.carriedFromDayLabel) {
      metaParts.push(`مرحل من ${task.carriedFromDayLabel}`);
    }
    if (task.timeLabel) metaParts.push(task.timeLabel);
    if (task.questionsQuotaLabel) metaParts.push(task.questionsQuotaLabel);

    nowTasks.push({
      id: `now-plan-${task.id}`,
      indicator: isUrgent ? '🔴' : '🟡',
      text: task.title,
      subtext: metaParts.join(' · ') || undefined,
      actionLabel: task.type === 'lesson' ? 'الحصة' : 'ابدأ',
      scheduleTask: task,
      onClick: () => navigateForScheduleTask(task),
    });
  });

  // Append any unsubmitted assignments not already shown via today's schedule
  assignments
    .filter(
      (a) => a.status !== 'completed' && !representedAssignmentIds.has(a.id)
    )
    .forEach((a) => {
      nowTasks.push({
        id: `now-hw-${a.id}`,
        indicator: '🔴',
        text: `${a.title} — ${a.dueDateText || 'لم يتم التسليم'}`,
        actionLabel: 'ابدأ',
        onClick: () => {
          if (onOpenAssignments) {
            onOpenAssignments();
          } else {
            onNavigateTab('learning');
          }
        },
      });
    });

  // Append any unstarted exams not already shown
  exams
    .filter((e) => e.status !== 'completed' && !representedExamIds.has(e.id))
    .forEach((e) => {
      nowTasks.push({
        id: `now-ex-${e.id}`,
        indicator: '🟡',
        text: `${e.title} — ${e.status === 'available' ? 'متاح الآن' : 'قريبًا'}`,
        actionLabel: 'ابدأ',
        onClick: () => {
          if (onOpenExams) {
            onOpenExams();
          } else {
            onNavigateTab('learning');
          }
        },
      });
    });

  const sortedSessions = [...sessions].sort(
    (a, b) => a.orderNumber - b.orderNumber
  );

  // Section 28: آخر حصة (Latest actual session from DB)
  const latestSessionRecord =
    sortedSessions.length > 0
      ? sortedSessions[sortedSessions.length - 1]
      : null;

  // Section 29: آخر نتيجة (Latest completed exam from DB)
  const completedExams = exams.filter((e) => e.status === 'completed');
  const latestCompletedExam = completedExams.length > 0 ? completedExams[0] : null;

  // Section 30 & 32: تقدمي + الحضور والغياب (Calculated strictly from DB)
  const completedAssignmentsCount = assignments.filter(
    (a) => a.status === 'completed'
  ).length;
  const assignmentsPercent =
    assignments.length > 0
      ? Math.round((completedAssignmentsCount / assignments.length) * 100)
      : 0;

  const examsPercent =
    completedExams.length > 0
      ? Math.round(
          completedExams.reduce((sum, e) => sum + (e.scorePercent || 0), 0) /
            completedExams.length
        )
      : 0;

  const totalTrainingNodes = curriculumNodes.length;
  const completedTrainingNodes = curriculumNodes.filter(
    (n) => n.status === 'completed'
  ).length;
  const inProgressTrainingNodes = curriculumNodes.filter(
    (n) => n.status === 'in_progress'
  ).length;
  const trainingsPercent =
    totalTrainingNodes > 0
      ? Math.min(
          100,
          Math.round(
            ((completedTrainingNodes + inProgressTrainingNodes * 0.5) /
              totalTrainingNodes) *
              100
          )
        )
      : 0;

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
      : 0;

  // Section 31: أدائي في المنهج (Derived from real sessions or curriculumNodes in DB)
  interface CurriculumPerformanceItem {
    id: string;
    title: string;
    badge: '✅' | '⚠️' | '🔒';
    statusLabel: string;
    onClick: () => void;
  }

  const performanceItems: CurriculumPerformanceItem[] = [];
  if (sortedSessions.length > 0) {
    let foundFirstUncompleted = false;
    sortedSessions.forEach((sess) => {
      if (sess.isCompleted) {
        performanceItems.push({
          id: `perf-sess-${sess.id}`,
          title: sess.title,
          badge: '✅',
          statusLabel: 'مكتمل',
          onClick: () => {
            if (onReviewSession) {
              onReviewSession(sess.id);
            } else {
              onNavigateTab('learning');
            }
          },
        });
      } else if (!foundFirstUncompleted) {
        foundFirstUncompleted = true;
        performanceItems.push({
          id: `perf-sess-${sess.id}`,
          title: sess.title,
          badge: '⚠️',
          statusLabel: 'جاري المراجعة',
          onClick: () => {
            if (onReviewSession) {
              onReviewSession(sess.id);
            } else {
              onNavigateTab('learning');
            }
          },
        });
      } else {
        performanceItems.push({
          id: `perf-sess-${sess.id}`,
          title: sess.title,
          badge: '🔒',
          statusLabel: 'لم يبدأ',
          onClick: () => {
            if (onReviewSession) {
              onReviewSession(sess.id);
            } else {
              onNavigateTab('learning');
            }
          },
        });
      }
    });
  } else if (curriculumNodes.length > 0) {
    curriculumNodes.forEach((node) => {
      const badge =
        node.status === 'completed'
          ? '✅'
          : node.status === 'in_progress'
          ? '⚠️'
          : '🔒';
      const statusLabel =
        node.status === 'completed'
          ? 'مكتمل'
          : node.status === 'in_progress'
          ? 'قيد التدريب'
          : 'لم يبدأ';
      performanceItems.push({
        id: `perf-node-${node.id}`,
        title: node.title,
        badge,
        statusLabel,
        onClick: () => onNavigateTab('trainings'),
      });
    });
  }

  const handleTriggerAttachFile = (mimeFilter: string) => {
    setAttachError('');
    setAcceptedMimeType(mimeFilter);
    setShowAttachMenu(false);
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 40);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachError('');

    if (
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf')
    ) {
      setAttachError('ملفات PDF غير مدعومة هنا.');
      e.target.value = '';
      return;
    }

    setAttachedFileInfo({ name: file.name });
  };

  const handleSendAiPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = aiPrompt.trim();
    if (!clean && !attachedFileInfo) return;

    if (onSendPromptToAiWorkspace) {
      const fileToSend = attachedFileInfo?.name || null;
      setAiPrompt('');
      setAttachedFileInfo(null);
      onSendPromptToAiWorkspace(clean, fileToSend);
      return;
    }

    setIsAiLoading(true);
    const fullQuery = attachedFileInfo
      ? `${clean || 'ملف مرفق'} [${attachedFileInfo.name}]`
      : clean;

    const reply = await queryBrowserAiAssistant({
      prompt: fullQuery,
      endpointUrl: platformConfig.aiEndpointConfig.endpointUrl,
      model: platformConfig.aiEndpointConfig.model,
      studentName: student.fullName,
      gradeTitle: gradeConfig?.title || 'الصف الثالث الثانوي',
      dailyTasks: evaluation.dailyTasks,
    });

    setAiResponse(reply);
    setIsAiLoading(false);
  };

  const handleToggleMic = () => {
    if (isRecordingMic) {
      setIsRecordingMic(false);
      if (!aiPrompt.trim()) {
        setAiPrompt(staticQuestion);
      }
    } else {
      setIsRecordingMic(true);
    }
  };

  return (
    <div className="space-y-4 pb-6 max-w-xl mx-auto">
      {/* 1. GREETING + BOUNCING HAND + STATIC QUESTION + ROTATING NEON RECTANGLE (Section 24: Kept intact) */}
      <section className="space-y-2.5">
        <div className="px-0.5 space-y-0.5">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <span>مرحبًا يا {firstName}</span>
            <span className="animate-wave-hand text-xl sm:text-2xl">👋</span>
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
            {staticQuestion}
          </p>
        </div>

        {/* ROTATING NEON RECTANGLE */}
        <div className="relative">
          <div className="neon-orbit-box shadow-[0_0_20px_rgba(20,184,166,0.2)]">
            <div className="relative z-10 rounded-[16px] bg-white dark:bg-slate-900 p-1.5 sm:p-2">
              <input
                ref={fileInputRef}
                type="file"
                accept={acceptedMimeType}
                onChange={handleFileChange}
                className="hidden"
              />

              {attachedFileInfo && (
                <div className="mb-1.5 mx-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-200">
                  <FileText className="w-3 h-3 text-teal-600" />
                  <span className="truncate max-w-[150px]">
                    {attachedFileInfo.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachedFileInfo(null)}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSendAiPrompt} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAttachMenu((prev) => !prev)}
                  aria-label="إرفاق"
                  className="h-9 w-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>

                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={isRecordingMic ? 'جاري الاستماع...' : 'اسأل النبراس...'}
                  className="flex-1 h-9 px-2 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none min-w-0"
                />

                <button
                  type="button"
                  onClick={handleToggleMic}
                  aria-label="صوت"
                  className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
                    isRecordingMic
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isRecordingMic ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="submit"
                  disabled={isAiLoading}
                  aria-label="إرسال"
                  className="h-9 w-9 rounded-xl bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {isAiLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                </button>
              </form>
            </div>
          </div>

          {showAttachMenu && (
            <div className="absolute right-0 top-14 z-30 w-40 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-1.5 space-y-0.5 text-right">
              <button
                type="button"
                onClick={() => handleTriggerAttachFile('image/*')}
                className="w-full px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                <span>صورة</span>
              </button>
              <button
                type="button"
                onClick={() => handleTriggerAttachFile('.doc,.docx')}
                className="w-full px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-cyan-600" />
                <span>DOC / DOCX</span>
              </button>
              <button
                type="button"
                onClick={() => handleTriggerAttachFile('.txt')}
                className="w-full px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-600" />
                <span>TXT</span>
              </button>
            </div>
          )}

          {attachError && (
            <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400 px-1">
              {attachError}
            </p>
          )}

          {aiResponse && (
            <div className="mt-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-teal-500/30 flex items-start justify-between gap-2 text-xs text-slate-800 dark:text-slate-200">
              <p className="leading-relaxed">{aiResponse}</p>
              <button
                type="button"
                onClick={() => setAiResponse(null)}
                className="text-slate-400 hover:text-slate-600 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. MAIN CARD (Sections 25 & 26):
          - Row 1: الوقت الحقيقي مع الثواني + اليوم والتاريخ الميلادي والتاريخ الهجري
          - Row 2: الحصة القادمة من قاعدة البيانات + زر انتقل إلى الحصص
          - Row 3: رسالة المدرس من قاعدة البيانات (أو Empty State بسيط) */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {/* Row 1: الوقت مع الثواني | اليوم والتاريخ الميلادي والهجري */}
        <div className="px-3.5 py-3 flex items-center justify-between gap-2">
          <div
            dir="ltr"
            className="inline-flex items-center gap-0.5 font-mono tabular-nums text-sm sm:text-base font-bold text-slate-900 dark:text-white shrink-0"
          >
            <span>{hours}</span>
            <span className="text-teal-600 dark:text-teal-400">:</span>
            <span>{minutes}</span>
            <span className="text-teal-600 dark:text-teal-400">:</span>
            <span className="text-teal-600 dark:text-teal-400">{seconds}</span>
            <span className="text-[11px] font-sans font-semibold text-slate-400 ml-1">
              {ampm}
            </span>
          </div>

          <div className="text-left min-w-0">
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
              {dayNameArabic}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {gregorianDateText}
              {hijriDateText ? ` · ${hijriDateText}` : ''}
            </p>
          </div>
        </div>

        {/* Row 2: الحصة القادمة | انتقل إلى الحصص */}
        <div className="px-3.5 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-400">
              الحصة القادمة
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
              {nearestSessionSlot
                ? `${nearestSessionSlot.dayLabel}${
                    nearestSessionSlot.timeLabel
                      ? ` — ${nearestSessionSlot.timeLabel}`
                      : ''
                  }`
                : 'لم يتم تحديد موعد بعد'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onOpenSessions) {
                onOpenSessions();
              } else {
                onNavigateTab('learning');
              }
            }}
            className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>انتقل إلى الحصص</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Row 3: رسالة المدرس (Section 26) */}
        {latestMessage ? (
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-600 dark:text-amber-400">
                رسالة المعلم
              </span>
              <span className="text-[11px] text-slate-400">
                {latestMessage.createdAt}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {latestMessage.content}
            </p>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {/* Reactions */}
              <div className="relative flex flex-wrap items-center gap-1">
                {Object.entries(latestMessage.reactions).map(([emoji, count]) => {
                  if (count <= 0) return null;
                  const isMine = latestMessage.myReaction === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onReactTeacherMessage(latestMessage.id, emoji)}
                      className={`h-6 px-1.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer tabular-nums ${
                        isMine
                          ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-800 dark:text-teal-200'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span>{emoji}</span>
                      <span>{count}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((prev) => !prev)}
                  className="h-6 px-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center cursor-pointer"
                >
                  <SmilePlus className="w-3.5 h-3.5" />
                </button>

                {showEmojiPicker && (
                  <div className="absolute right-0 bottom-8 z-30 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg grid grid-cols-6 gap-1 w-52">
                    {EMOJI_PICKER_LIST.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          onReactTeacherMessage(latestMessage.id, em);
                          setShowEmojiPicker(false);
                        }}
                        className="h-7 rounded-lg text-sm flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Comments & All Messages */}
              <div className="flex items-center gap-2.5 text-[11px] font-semibold shrink-0">
                <button
                  type="button"
                  onClick={() => setSubView('message_comments')}
                  className="text-slate-600 dark:text-slate-300 hover:text-teal-600 inline-flex items-center gap-1 cursor-pointer"
                >
                  <MessageSquare className="w-3 h-3" />
                  <span>تعليق ({latestMessage.comments.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('all_messages')}
                  className="text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  كل الرسائل
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-600 dark:text-amber-400">
              رسالة المعلم
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              لا توجد رسائل من المعلم حاليًا.
            </span>
          </div>
        )}
      </section>

      {/* 3. قسم "عليك الآن" (Section 27 — Integrated with Study Schedule & Carry-Over) */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            عليك الآن
          </h2>
          {onOpenSchedule && (
            <button
              type="button"
              onClick={onOpenSchedule}
              className="text-[11px] font-bold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              عرض الجدول كاملًا
            </button>
          )}
        </div>

        {nowTasks.length === 0 ? (
          <div className="px-3.5 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-500">
            لا توجد مهام مستحقة الآن — أحسنت!
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {nowTasks.map((task) => (
              <div
                key={task.id}
                className="px-3.5 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 flex items-center justify-between gap-2 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {task.scheduleTask && onUpdateStudentPlan ? (
                    <button
                      type="button"
                      onClick={() => handleToggleScheduleTask(task.scheduleTask!)}
                      aria-label="تحديد كمكتمل"
                      className="w-5 h-5 rounded-md border border-slate-300 dark:border-slate-600 hover:border-teal-600 text-transparent hover:text-teal-600 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span className="text-xs shrink-0">{task.indicator}</span>
                  )}

                  <button
                    type="button"
                    onClick={task.onClick}
                    className="min-w-0 flex-1 text-right cursor-pointer"
                  >
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {task.text}
                    </p>
                    {task.subtext && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {task.subtext}
                      </p>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={task.onClick}
                  className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <span>{task.actionLabel}</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. آخر حصة & آخر نتيجة (Sections 28 & 29) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Section 28: آخر حصة */}
        <section className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-500 dark:text-slate-400">
              آخر حصة
            </span>
            {latestSessionRecord && (
              <span
                className={`text-[11px] font-bold ${
                  latestSessionRecord.isCompleted
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {latestSessionRecord.isCompleted ? 'مكتملة' : 'غير مكتملة'}
              </span>
            )}
          </div>

          {latestSessionRecord ? (
            <>
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {latestSessionRecord.title}
              </p>
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (onReviewSession) {
                      onReviewSession(latestSessionRecord.id);
                    } else if (onOpenSessions) {
                      onOpenSessions();
                    } else {
                      onNavigateTab('learning');
                    }
                  }}
                  className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>مراجعة الحصة</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500 py-1">
              لا توجد حصص مسجلة بعد.
            </p>
          )}
        </section>

        {/* Section 29: آخر نتيجة */}
        <section className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-500 dark:text-slate-400">
              آخر نتيجة
            </span>
            {latestCompletedExam && (
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {latestCompletedExam.scorePercent ?? 0}%
              </span>
            )}
          </div>

          {latestCompletedExam ? (
            <>
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {latestCompletedExam.title}
                </p>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {latestCompletedExam.scoreLabel ||
                    `${latestCompletedExam.scoreCount ?? 0} / ${
                      latestCompletedExam.totalCount ??
                      latestCompletedExam.questionsCount
                    }`}
                </p>
              </div>
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (onViewExamResult) {
                      onViewExamResult(latestCompletedExam.id);
                    } else if (onOpenExams) {
                      onOpenExams();
                    } else {
                      onNavigateTab('learning');
                    }
                  }}
                  className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>عرض النتيجة</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500 py-1">
              لا توجد نتائج اختبارات بعد.
            </p>
          )}
        </section>
      </div>

      {/* 5. قسم "تقدمي" + "الحضور والغياب" (Sections 30 & 32) */}
      <section className="space-y-1.5">
        <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white px-0.5">
          تقدمي
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              الواجبات
            </span>
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {assignmentsPercent}%
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              الاختبارات
            </span>
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {examsPercent}%
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              التدريبات
            </span>
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {trainingsPercent}%
            </span>
          </div>

          {/* Clickable Attendance Percentage (Section 32) */}
          <button
            type="button"
            onClick={() => setShowAttendanceDetails((prev) => !prev)}
            className={`p-3 rounded-2xl border flex items-center justify-between gap-2 text-right transition-colors cursor-pointer ${
              showAttendanceDetails
                ? 'bg-teal-50/70 dark:bg-teal-950/60 border-teal-600'
                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-teal-600/50'
            }`}
          >
            <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              الحضور
            </span>
            <span className="text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-300 tabular-nums">
              {attendancePercent}%
            </span>
          </button>
        </div>

        {/* Section 32: الحضور والغياب (Shown when clicking Attendance %) */}
        {showAttendanceDetails && (
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-teal-500/40 dark:border-teal-700/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                الحضور والغياب
              </h3>
              <button
                type="button"
                onClick={() => setShowAttendanceDetails(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  حضرت
                </p>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {attendedCount}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  غبت
                </p>
                <p className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  {absentCount}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  نسبة الحضور
                </p>
                <p className="text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  {attendancePercent}%
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 6. قسم "أدائي في المنهج" (Section 31) */}
      <section className="space-y-1.5">
        <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white px-0.5">
          أدائي في المنهج
        </h2>

        {performanceItems.length === 0 ? (
          <div className="px-3.5 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-500">
            لا توجد دروس مضافة في المنهج بعد.
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {performanceItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="w-full px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {item.title}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  <span className="text-[11px]">{item.statusLabel}</span>
                  <span>{item.badge}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
