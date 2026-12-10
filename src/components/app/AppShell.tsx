import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  Home,
  Loader2,
  Lock,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  User,
} from 'lucide-react';
import {
  AssignmentItem,
  AttendanceRecordItem,
  ClassGroup,
  ClassSessionRecord,
  ClassSessionSlot,
  CurriculumMapNode,
  CurriculumNodeStatus,
  ExamItem,
  ForumPostItem,
  GradeConfig,
  LessonItem,
  MainTabId,
  PlatformConfig,
  PlatformNotification,
  StudentPlan,
  StudentProfile,
  TeacherMessage,
  ThemeMode,
  TrainingProgressSummary,
} from '../../types/platform';
import { BrandLogo } from '../common/BrandLogo';
import { NibrasPlanWizard } from '../plan/NibrasPlanWizard';
import { UpdatesPage } from './UpdatesPage';
import { HomeTab } from './tabs/HomeTab';
import { LearningTab, LearningSectionView } from './tabs/LearningTab';
import { TrainingsTab } from './tabs/TrainingsTab';
import { ForumTab } from './tabs/ForumTab';
import { AccountPage } from './AccountPage';
import { NibrasAiWorkspace } from '../ai/NibrasAiWorkspace';
import {
  StatusCheckOutcome,
  useStatusRefreshCooldown,
} from '../../hooks/useStatusRefreshCooldown';
import { StudentPaymentJourney } from '../auth/StudentPaymentJourney';
import { fetchPlatformSettingsMapFromDb } from '../../services/db';

interface AppShellProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  platformConfig: PlatformConfig;
  student: StudentProfile;
  studentPlan: StudentPlan;
  studentGroup?: ClassGroup | null;
  slots: ClassSessionSlot[];
  sessions: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  curriculumNodes: CurriculumMapNode[];
  attendanceRecords?: AttendanceRecordItem[];
  trainingProgress: TrainingProgressSummary;
  teacherMessages: TeacherMessage[];
  notifications: PlatformNotification[];
  forumPosts: ForumPostItem[];
  onUpdateStudent: (updated: Partial<StudentProfile>) => void;
  onUpdateStudentPlan: (plan: StudentPlan) => void;
  onRefreshStudentStatus: () => Promise<StatusCheckOutcome | void> | void;
  onMarkSessionCompleted?: (sessionId: string) => void;
  onMarkAssignmentCompleted: (
    assignmentId: string,
    scorePercent?: number,
    scoreText?: string
  ) => void;
  onSubmitExamResult: (
    examId: string,
    scoreCount: number,
    totalCount: number
  ) => void;
  onUpdateCurriculumNodeStatus: (
    nodeId: string,
    status: CurriculumNodeStatus,
    completedCount?: number
  ) => void;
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
  onMarkAllNotificationsRead: () => void;
  onMarkNotificationRead: (id: string) => void;
  onAddForumPost: (post: ForumPostItem) => void;
  onAddForumComment: (
    postId: string,
    content: string,
    isAnonymous: boolean
  ) => void;
  onAddForumReply: (
    postId: string,
    commentId: string,
    content: string,
    isAnonymous: boolean
  ) => void;
  onReplayOnboarding: () => void;
  onLogout: () => void;
}

const NAV_TABS: {
  id: MainTabId;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'learning', label: 'التعلم', icon: BookOpen },
  { id: 'trainings', label: 'التدريبات', icon: Target },
  { id: 'forum', label: 'المنتدى', icon: MessageSquare },
  { id: 'account', label: 'حسابي', icon: User },
];

export const AppShell: React.FC<AppShellProps> = ({
  theme,
  onToggleTheme,
  platformConfig,
  student,
  studentPlan,
  studentGroup,
  slots,
  sessions,
  lessons,
  assignments,
  exams,
  curriculumNodes,
  attendanceRecords = [],
  trainingProgress,
  teacherMessages,
  notifications,
  forumPosts,
  onUpdateStudent,
  onUpdateStudentPlan,
  onRefreshStudentStatus,
  onMarkSessionCompleted,
  onMarkAssignmentCompleted,
  onSubmitExamResult,
  onUpdateCurriculumNodeStatus,
  onReactTeacherMessage,
  onAddTeacherMessageComment,
  onAddTeacherMessageReply,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onAddForumPost,
  onAddForumComment,
  onAddForumReply,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<MainTabId>('home');
  const [learningInitialSection, setLearningInitialSection] =
    useState<LearningSectionView | undefined>(undefined);
  const [learningInitialSessionId, setLearningInitialSessionId] =
    useState<string | null>(null);
  const [learningInitialExamId, setLearningInitialExamId] =
    useState<string | null>(null);
  const [showUpdatesPage, setShowUpdatesPage] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [showApprovedBanner, setShowApprovedBanner] = useState<boolean>(false);
  const [isAiWorkspaceOpen, setIsAiWorkspaceOpen] = useState<boolean>(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const [aiInitialFileName, setAiInitialFileName] = useState<string | null>(
    null
  );
  const [isLearningFullScreen, setIsLearningFullScreen] = useState<boolean>(false);
  const [isTrainingFullScreen, setIsTrainingFullScreen] = useState<boolean>(false);
  const [isReplanWizardOpen, setIsReplanWizardOpen] = useState<boolean>(false);
  const [isPaymentJourneyOpen, setIsPaymentJourneyOpen] = useState(false);
  const [paymentSettings, setPaymentSettings] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetchPlatformSettingsMapFromDb().then((settings) => { if (active && settings) setPaymentSettings(settings); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const {
    secondsRemaining: cooldownSeconds,
    cooldownLabel,
    isRefreshing: isRefreshingStatus,
    statusFeedback,
    handleRefreshClick,
  } = useStatusRefreshCooldown(student.id, onRefreshStudentStatus);

  const isImmersiveStudentPage =
    !showUpdatesPage &&
    ((activeTab === 'learning' && isLearningFullScreen) ||
      (activeTab === 'trainings' && isTrainingFullScreen));

  const isPending =
    student.accountStatus === 'pending_approval' ||
    student.accountStatus === 'rejected';
  const isSubscriptionUnpaid = !isPending && student.subscriptionPaid !== true;
  const isLockedBySubscription = isSubscriptionUnpaid &&
    (activeTab === 'learning' || activeTab === 'trainings');

  // Resolve student's GradeConfig dynamically from PlatformConfig + real DB slots
  const allGrades = platformConfig.stages.flatMap((s) => s.grades);
  const baseGradeConfig =
    allGrades.find((g) => g.id === student.gradeId) || allGrades[2];
  const gradeSlots = slots.filter((sl) => sl.gradeId === student.gradeId);
  const studentGradeConfig: GradeConfig | undefined = baseGradeConfig
    ? {
        ...baseGradeConfig,
        availableSessionSlots: gradeSlots,
      }
    : undefined;

  // Real DB items for student's grade
  const activeSessions = sessions.filter((s) => s.gradeId === student.gradeId);
  const activeLessons = lessons.filter((l) => l.gradeId === student.gradeId);
  const activeAssignments = assignments.filter(
    (a) => a.gradeId === student.gradeId
  );
  const activeExams = exams.filter((e) => e.gradeId === student.gradeId);
  const activeCurriculumNodes = curriculumNodes.filter(
    (n) => n.gradeId === student.gradeId
  );

  // AFTER TEACHER APPROVAL: LAUNCH NIBRAS PLAN WIZARD (INITIAL SETUP OR MANUAL RE-PLAN)
  if (
    ((!isPending && !studentPlan.isCompleted) || (!isPending && isReplanWizardOpen)) &&
    studentGradeConfig
  ) {
    return (
      <NibrasPlanWizard
        student={student}
        studentGroup={studentGroup}
        gradeConfig={studentGradeConfig}
        platformConfig={platformConfig}
        sessions={activeSessions}
        lessons={activeLessons}
        assignments={activeAssignments}
        exams={activeExams}
        curriculumNodes={activeCurriculumNodes}
        initialPrivateLessonsPrompt={studentPlan.privateLessonsPrompt}
        onCompletePlan={(completedPlan) => {
          onUpdateStudentPlan(completedPlan);
          setIsReplanWizardOpen(false);
          setActiveTab('home');
        }}
        onCancelReplan={
          isReplanWizardOpen ? () => setIsReplanWizardOpen(false) : undefined
        }
      />
    );
  }

  if (isPaymentJourneyOpen) {
    return (
      <StudentPaymentJourney
        theme={theme}
        onToggleTheme={onToggleTheme}
        student={student}
        studentPlan={studentPlan}
        gradeObj={studentGradeConfig}
        platformConfig={platformConfig}
        dbSettings={paymentSettings}
        onBackToRegistration={() => setIsPaymentJourneyOpen(false)}
        onPaymentApprovedAndComplete={(profile) => {
          onUpdateStudent({ ...profile, subscriptionPaid: true });
          setIsPaymentJourneyOpen(false);
        }}
      />
    );
  }

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  const handleSwitchToPending = () => {
    setShowApprovedBanner(false);
    setShowUpdatesPage(false);
    setActiveTab('home');
    onUpdateStudent({ accountStatus: 'pending_approval' });
  };

  const handleSelectTab = (tabId: MainTabId) => {
    setShowUpdatesPage(false);
    setIsAiWorkspaceOpen(false);
    setActiveTab(tabId);
  };

  const handleOpenAiWorkspace = (
    initialPrompt?: string | null,
    attachedFileName?: string | null
  ) => {
    if (isPending) return;
    setShowUpdatesPage(false);
    setAiInitialPrompt(initialPrompt || null);
    setAiInitialFileName(attachedFileName || null);
    setIsAiWorkspaceOpen(true);
  };

  if (isAiWorkspaceOpen && !isPending) {
    return (
      <NibrasAiWorkspace
        student={student}
        gradeConfig={studentGradeConfig}
        platformConfig={platformConfig}
        initialPrompt={aiInitialPrompt}
        initialAttachedFileName={aiInitialFileName}
        onClearInitialPrompt={() => {
          setAiInitialPrompt(null);
          setAiInitialFileName(null);
        }}
        onBack={() => setIsAiWorkspaceOpen(false)}
      />
    );
  }

  return (
    <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* DESKTOP COLLAPSIBLE SIDEBAR (Right side in RTL — Section 13) */}
      {!isImmersiveStudentPage && (
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 z-30 bg-white dark:bg-slate-900 border-l border-slate-200/80 dark:border-slate-800/90 justify-between transition-all duration-300 select-none ${
          isSidebarCollapsed ? 'lg:w-20 p-3' : 'lg:w-68 p-5'
        }`}
      >
        <div className="space-y-6">
          {/* Brand Header + Collapse Button */}
          <div
            className={`flex items-center ${
              isSidebarCollapsed ? 'justify-center' : 'justify-between px-1'
            }`}
          >
            {!isSidebarCollapsed && (
              <BrandLogo size="sm" showText showSubtext />
            )}

            <button
              type="button"
              onClick={() => setIsSidebarCollapsed((prev) => !prev)}
              aria-label={
                isSidebarCollapsed ? 'فتح القائمة الجانبية' : 'طي القائمة الجانبية'
              }
              title={isSidebarCollapsed ? 'فتح القائمة' : 'طي القائمة'}
              className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isSidebarCollapsed ? (
                <PanelRightOpen className="w-5 h-5" />
              ) : (
                <PanelRightClose className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Primary Navigation Links (Includes 3rd option 'النبراس AI' on Desktop — Section 2.3) */}
          <nav aria-label="القائمة الرئيسية" className="space-y-1.5">
            {NAV_TABS.map((item, idx) => {
              const Icon = item.icon;
              const isActive =
                !showUpdatesPage && !isAiWorkspaceOpen && activeTab === item.id;
              const isLocked = (isPending && item.id !== 'home') || (isSubscriptionUnpaid && (item.id === 'learning' || item.id === 'trainings'));

              return (
                <React.Fragment key={item.id}>
                  <button
                    type="button"
                    title={isSidebarCollapsed ? item.label : undefined}
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full min-h-[48px] rounded-2xl text-sm font-semibold transition-all flex items-center cursor-pointer ${
                      isSidebarCollapsed
                        ? 'justify-center px-2 py-3'
                        : 'justify-between px-4 py-3'
                    } ${
                      isActive
                        ? 'bg-teal-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-5 h-5 shrink-0" />
                      {!isSidebarCollapsed && <span>{item.label}</span>}
                    </div>

                    {!isSidebarCollapsed && isLocked && (
                      <Lock
                        className={`w-3.5 h-3.5 ${
                          isActive
                            ? 'text-teal-200'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                    )}
                  </button>

                  {/* 3rd Option in Desktop Sidebar: النبراس AI (Right after 'التعلم' which is index 1) */}
                  {idx === 1 && (
                    <button
                      type="button"
                      title={isSidebarCollapsed ? 'النبراس AI' : undefined}
                      onClick={() => handleOpenAiWorkspace()}
                      className={`w-full min-h-[48px] rounded-2xl text-sm font-semibold transition-all flex items-center cursor-pointer ${
                        isSidebarCollapsed
                          ? 'justify-center px-2 py-3'
                          : 'justify-between px-4 py-3'
                      } ${
                        isAiWorkspaceOpen
                          ? 'bg-teal-700 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Sparkles className="w-5 h-5 shrink-0 text-teal-600 dark:text-teal-400" />
                        {!isSidebarCollapsed && <span>النبراس AI</span>}
                      </div>

                      {!isSidebarCollapsed && isPending && (
                        <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      )}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Student Summary */}
        <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800">
          {isSidebarCollapsed ? (
            <button
              type="button"
              onClick={() => handleSelectTab('account')}
              title={student.fullName}
              className="w-11 h-11 mx-auto rounded-full bg-teal-700/10 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 flex items-center justify-center overflow-hidden cursor-pointer"
            >
              {student.avatarUrl ? (
                <img
                  src={student.avatarUrl}
                  alt={student.fullName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <User className="w-5 h-5" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSelectTab('account')}
              className="w-full p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 flex items-center gap-2.5 text-right transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full bg-teal-700/10 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0 overflow-hidden">
                {student.avatarUrl ? (
                  <img
                    src={student.avatarUrl}
                    alt={student.fullName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {student.fullName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isPending ? 'قيد المراجعة' : studentGradeConfig?.shortTitle}
                </p>
              </div>
            </button>
          )}
        </div>
      </aside>
      )}

      {/* MAIN CONTENT VIEWPORT */}
      <div
        className={`flex-1 flex flex-col min-h-dvh transition-all duration-300 ${
          isImmersiveStudentPage
            ? ''
            : isSidebarCollapsed
            ? 'lg:mr-20'
            : 'lg:mr-68'
        }`}
      >
        {/* TOP HEADER */}
        {!isImmersiveStudentPage && (
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-8 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => handleSelectTab('home')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white cursor-pointer"
          >
            النبراس
          </button>

          {/* Zone 2: Clean grade or section status */}
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {isPending ? 'حساب قيد المراجعة' : studentGradeConfig?.title}
          </div>

          {/* Zone 3: Primary Action — الإشعارات / التحديثات */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowUpdatesPage((prev) => !prev)}
              aria-label="التحديثات والإشعارات"
              className={`relative min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                showUpdatesPage
                  ? 'bg-teal-700 border-teal-700 text-white'
                  : 'bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 border-slate-200/60 dark:border-slate-700/60 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Bell className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">التحديثات</span>
              {unreadNotificationsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        </header>
        )}

        {showApprovedBanner && !isImmersiveStudentPage && (
          <div className="mx-4 sm:mx-8 mt-4 p-4 rounded-2xl bg-emerald-600 text-white shadow-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-bold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>تمت الموافقة على حسابك! جميع أقسام النبراس متاحة لك الآن.</span>
            </div>
            <button
              type="button"
              onClick={() => setShowApprovedBanner(false)}
              className="text-xs text-emerald-100 hover:text-white font-medium cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}

        <main
          className={
            isImmersiveStudentPage
              ? 'flex-1 w-full'
              : 'flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 pt-6 pb-24 lg:pb-10'
          }
        >
          {showUpdatesPage ? (
            <UpdatesPage
              notifications={notifications}
              studentId={student.id}
              onClose={() => setShowUpdatesPage(false)}
              onMarkAllRead={onMarkAllNotificationsRead}
              onSelectNotification={(notif) => {
                onMarkNotificationRead(notif.id);
                setShowUpdatesPage(false);
                if (notif.targetTab) {
                  setActiveTab(notif.targetTab);
                }
              }}
              onNavigateTab={(tab) => {
                setShowUpdatesPage(false);
                setActiveTab(tab);
              }}
            />
          ) : isPending && activeTab !== 'home' ? (
            /* LOCKED TABS GATE WHEN ACCOUNT IS PENDING APPROVAL */
            <div className="max-w-lg mx-auto py-12 sm:py-20 px-4 text-center flex flex-col items-center">
              <div className="w-18 h-18 rounded-3xl bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-6 shadow-xs">
                <ShieldCheck className="w-9 h-9" />
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                حسابك قيد المراجعة
              </h1>

              <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm">
                انتظر موافقة المشرف حتى تتمكن من استخدام هذه الخاصية.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center gap-3 w-full max-w-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="min-h-[48px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  العودة للرئيسية
                </button>
                <button
                  type="button"
                  disabled={isRefreshingStatus || cooldownSeconds > 0}
                  onClick={handleRefreshClick}
                  className="min-h-[48px] w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 disabled:text-slate-400 text-xs font-semibold hover:bg-slate-100 disabled:hover:bg-white dark:disabled:hover:bg-slate-900 transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                >
                  {isRefreshingStatus ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : cooldownSeconds > 0 ? (
                    <Clock className="w-3.5 h-3.5" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isRefreshingStatus
                      ? 'جاري التحقق...'
                      : cooldownSeconds > 0
                      ? `انتظر ${cooldownLabel}`
                      : 'تحديث حالة الحساب'}
                  </span>
                </button>
              </div>

              {statusFeedback && (
                <p className="mt-3 text-xs font-semibold text-slate-600 dark:text-slate-300 max-w-xs">
                  {statusFeedback}
                </p>
              )}
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeTab
                  student={student}
                  studentPlan={studentPlan}
                  studentGroup={studentGroup}
                  platformConfig={platformConfig}
                  gradeConfig={studentGradeConfig}
                  sessions={activeSessions}
                  lessons={activeLessons}
                  assignments={activeAssignments}
                  exams={activeExams}
                  curriculumNodes={activeCurriculumNodes}
                  attendanceRecords={attendanceRecords}
                  trainingProgress={trainingProgress}
                  teacherMessages={teacherMessages}
                  onReactTeacherMessage={onReactTeacherMessage}
                  onAddTeacherMessageComment={onAddTeacherMessageComment}
                  onAddTeacherMessageReply={onAddTeacherMessageReply}
                  autoApprovalSecondsLeft={null}
                  isAutoApprovalPaused={true}
                  onTogglePauseAutoApproval={() => {}}
                  onApproveImmediately={onRefreshStudentStatus}
                  onUpdateStudentPlan={onUpdateStudentPlan}
                  onNavigateTab={handleSelectTab}
                  onOpenSessions={() => {
                    setShowUpdatesPage(false);
                    setLearningInitialSection('sessions');
                    setActiveTab('learning');
                  }}
                  onReviewSession={(sessionId) => {
                    setShowUpdatesPage(false);
                    setLearningInitialSessionId(sessionId);
                    setActiveTab('learning');
                  }}
                  onViewExamResult={(examId) => {
                    setShowUpdatesPage(false);
                    setLearningInitialExamId(examId);
                    setActiveTab('learning');
                  }}
                  onOpenAssignments={() => {
                    setShowUpdatesPage(false);
                    setLearningInitialSection('assignments');
                    setActiveTab('learning');
                  }}
                  onOpenExams={() => {
                    setShowUpdatesPage(false);
                    setLearningInitialSection('exams');
                    setActiveTab('learning');
                  }}
                  onOpenSchedule={() => {
                    setShowUpdatesPage(false);
                    setLearningInitialSection('schedule');
                    setActiveTab('learning');
                  }}
                  onOpenTrainings={() => {
                    setShowUpdatesPage(false);
                    setActiveTab('trainings');
                  }}
                  onSendPromptToAiWorkspace={(prompt, fileName) => {
                    handleOpenAiWorkspace(prompt, fileName);
                  }}
                />
              )}

              {activeTab === 'learning' && (isLockedBySubscription ? (
                <SubscriptionGate onPay={() => setIsPaymentJourneyOpen(true)} />
              ) : (
                <LearningTab
                  student={student}
                  studentPlan={studentPlan}
                  studentGroup={studentGroup}
                  platformConfig={platformConfig}
                  gradeConfig={studentGradeConfig}
                  sessions={activeSessions}
                  lessons={activeLessons}
                  assignments={activeAssignments}
                  exams={activeExams}
                  curriculumNodes={activeCurriculumNodes}
                  attendanceRecords={attendanceRecords}
                  initialSection={learningInitialSection}
                  initialSessionId={learningInitialSessionId}
                  initialExamId={learningInitialExamId}
                  onClearInitialSection={() => {
                    setLearningInitialSection(undefined);
                    setLearningInitialSessionId(null);
                    setLearningInitialExamId(null);
                  }}
                  onUpdateStudentPlan={onUpdateStudentPlan}
                  onOpenReplanWizard={() => setIsReplanWizardOpen(true)}
                  onMarkSessionCompleted={onMarkSessionCompleted}
                  onMarkAssignmentCompleted={onMarkAssignmentCompleted}
                  onSubmitExamResult={onSubmitExamResult}
                  onOpenAiAssistant={(prompt) => handleOpenAiWorkspace(prompt)}
                  onFullScreenChange={setIsLearningFullScreen}
                />
              ))}

              {activeTab === 'trainings' && (isLockedBySubscription ? (
                <SubscriptionGate onPay={() => setIsPaymentJourneyOpen(true)} />
              ) : (
                <TrainingsTab
                  gradeConfig={studentGradeConfig}
                  curriculumNodes={activeCurriculumNodes}
                  onUpdateNodeStatus={onUpdateCurriculumNodeStatus}
                  onFullScreenChange={setIsTrainingFullScreen}
                />
              ))}

              {activeTab === 'forum' && (
                <ForumTab
                  student={student}
                  gradeConfig={studentGradeConfig}
                  posts={forumPosts}
                  onAddPost={onAddForumPost}
                  onAddComment={onAddForumComment}
                  onAddReply={onAddForumReply}
                />
              )}

              {activeTab === 'account' && (
                <div className="space-y-4">
                  <AccountPage
                    student={student}
                    studentPlan={studentPlan}
                    platformConfig={platformConfig}
                    gradeConfig={studentGradeConfig}
                    sessions={activeSessions}
                    slots={slots}
                    lessons={activeLessons}
                    assignments={activeAssignments}
                    exams={activeExams}
                    curriculumNodes={activeCurriculumNodes}
                    attendanceRecords={attendanceRecords}
                    trainingProgress={trainingProgress}
                    theme={theme}
                    onToggleTheme={onToggleTheme}
                    onUpdateProfile={onUpdateStudent}
                    onUpdateStudentPlan={onUpdateStudentPlan}
                    onNavigateTab={handleSelectTab}
                    onOpenPayment={() => setIsPaymentJourneyOpen(true)}
                    onOpenSchedule={() => {
                      setShowUpdatesPage(false);
                      setLearningInitialSection('schedule');
                      setActiveTab('learning');
                    }}
                    onOpenSessions={() => {
                      setShowUpdatesPage(false);
                      setLearningInitialSection('sessions');
                      setActiveTab('learning');
                    }}
                    onOpenAssignments={() => {
                      setShowUpdatesPage(false);
                      setLearningInitialSection('assignments');
                      setActiveTab('learning');
                    }}
                    onOpenExams={() => {
                      setShowUpdatesPage(false);
                      setLearningInitialSection('exams');
                      setActiveTab('learning');
                    }}
                    onLogout={onLogout}
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      {!isImmersiveStudentPage && (
      <nav
        aria-label="التنقل السفلي"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-5 items-center px-1 select-none"
      >
        {NAV_TABS.map((item) => {
          const Icon = item.icon;
          const isActive = !showUpdatesPage && activeTab === item.id;
          const isLocked = (isPending && item.id !== 'home') || (isSubscriptionUnpaid && (item.id === 'learning' || item.id === 'trainings'));

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`relative h-full flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isActive
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 w-8 h-0.5 rounded-full bg-teal-600 dark:bg-teal-400" />
              )}
              <div className="relative">
                <Icon className="w-5 h-5" />
                {isLocked && (
                  <Lock className="w-2.5 h-2.5 absolute -top-1 -left-2 text-amber-500" />
                )}
              </div>
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
      )}
    </div>
  );
};


const SubscriptionGate: React.FC<{ onPay: () => void }> = ({ onPay }) => (
  <section className="min-h-[60vh] flex items-center justify-center px-4 py-10">
    <div className="relative w-full max-w-lg overflow-hidden rounded-[2rem] border border-teal-200 bg-white p-7 text-center shadow-xl shadow-teal-950/5 dark:border-teal-900/70 dark:bg-slate-900 sm:p-10">
      <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-teal-400/15 blur-3xl" />
      <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
        <Lock className="h-7 w-7" />
      </div>
      <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-teal-700 dark:text-teal-300">Nibras Plus</p>
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">افتح محتوى التعلم</h1>
      <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-slate-600 dark:text-slate-300">
        الحصص والواجبات والاختبارات والتدريبات متاحة مع الاشتراك. ابدأ طلب الدفع من صفحة آمنة، وسيظهر لك وضع المراجعة هنا.
      </p>
      <button type="button" onClick={onPay} className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 text-sm font-bold text-white shadow-lg shadow-teal-900/15 transition hover:bg-teal-800 sm:w-auto">
        <Sparkles className="h-4 w-4" /> ابدأ الاشتراك
      </button>
    </div>
  </section>
);
