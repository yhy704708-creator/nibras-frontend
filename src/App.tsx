/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  AccountStatus,
  AssignmentItem,
  AttendanceRecordItem,
  ClassGroup,
  ClassSessionRecord,
  ClassSessionSlot,
  CurriculumMapNode,
  CurriculumNodeStatus,
  ExamItem,
  ForumPostItem,
  LessonItem,
  PlatformConfig,
  PlatformNotification,
  StudentPlan,
  StudentProfile,
  TeacherMessage,
  ThemeMode,
  TrainingProgressSummary,
} from './types/platform';
import {
  INITIAL_PLATFORM_CONFIG,
  INITIAL_STUDENT_PLAN,
  INITIAL_TRAINING_PROGRESS,
} from './data/mockPlatformData';
import {
  addForumCommentInDb,
  addTeacherMessageCommentInDb,
  createForumPostInDb,
  fetchPlatformBundleForStudent,
  fetchStudentApprovalSnapshotFromDb,
  fetchStudentByIdFromDb,
  formatArabicTimestamp,
  initDatabaseSchema,
  markStudentSessionCompletedInDb,
  submitStudentAssignmentInDb,
  submitStudentExamResultInDb,
  toggleTeacherMessageReactionInDb,
  updateStudentPlanInDb,
  updateStudentProfileInDb,
  updateStudentTrainingStatusInDb,
} from './services/db';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { AuthWelcomeScreen } from './components/auth/AuthWelcomeScreen';
import { LoginScreen } from './components/auth/LoginScreen';
import { RegistrationFlow } from './components/auth/RegistrationFlow';
import { AppShell } from './components/app/AppShell';
import { TeacherPortal } from './components/teacher/TeacherPortal';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { SubscriptionPaymentPage } from './components/subscription/SubscriptionPaymentPage';
import {
  clearCachedStudentSession,
  clearSessionCookie,
  getCachedStudentSession,
  getSessionCookie,
  saveCachedStudentSession,
  setSessionCookie,
} from './utils/sessionCookie';

type AppView =
  | 'onboarding'
  | 'auth_welcome'
  | 'login'
  | 'register'
  | 'app'
  | 'subscription'
  | 'teacher_portal';

const EMPTY_STUDENT_FALLBACK: StudentProfile = {
  id: '',
  fullName: '',
  gender: 'male',
  phone: '',
  parentPhone: '',
  attendanceType: 'in_person',
  stageId: 'secondary',
  gradeId: 'sec-3',
  accountStatus: 'pending_approval',
  joinedAt: '',
  lastActiveAt: '',
  privacySettings: {
    postAnonymouslyByDefault: false,
    showAutoAchievementsInForum: true,
    hidePhoneInPublicLink: true,
  },
};

export default function App() {
  // 1. System-aware Theme State (In-Memory)
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // ignore
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // 2. Navigation View State & Multi-Route Synchronizer
  interface RouteInfo {
    view: AppView;
    studentId: string | null;
  }

  const parseRouteInfo = useCallback((): RouteInfo => {
    try {
      const rawPath = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
      const rawHash = window.location.hash.toLowerCase().replace(/\/+$/, '');
      const params = new URLSearchParams(window.location.search);

      // 1. Admin / Teacher Portal (/admin, #/admin, ?portal=admin)
      if (
        rawPath === '/admin' ||
        rawPath.startsWith('/admin/') ||
        rawHash === '#/admin' ||
        rawHash === '#admin' ||
        params.get('portal') === 'admin'
      ) {
        return { view: 'teacher_portal', studentId: null };
      }

      // 2. Direct Account URL (e.g. /account/01012345678 or /student/01012345678 or ?student=...)
      const accountMatch =
        window.location.pathname.match(/^\/(?:account|student|user)\/([^/?#]+)/i) ||
        window.location.hash.match(/^#\/(?:account|student|user)\/([^/?#]+)/i);

      if (accountMatch && accountMatch[1]) {
        return {
          view: 'app',
          studentId: decodeURIComponent(accountMatch[1].trim()),
        };
      }

      if (params.get('student')) {
        return {
          view: 'app',
          studentId: decodeURIComponent(params.get('student')!.trim()),
        };
      }

      // 3. Login (/login, #/login)
      if (rawPath === '/login' || rawHash === '#/login' || rawHash === '#login') {
        return { view: 'login', studentId: null };
      }

      // 4. Register (/register, #/register)
      if (rawPath === '/register' || rawHash === '#/register' || rawHash === '#register') {
        return { view: 'register', studentId: null };
      }

      // 5. Onboarding (/onboarding, #/onboarding)
      if (rawPath === '/onboarding' || rawHash === '#/onboarding' || rawHash === '#onboarding') {
        return { view: 'onboarding', studentId: null };
      }

      // 5.5 Subscription (/subscription, #/subscription)
      if (rawPath === '/subscription' || rawHash === '#/subscription' || rawHash === '#subscription') {
        const cookieId = getSessionCookie() || getCachedStudentSession()?.student?.id;
        return { view: 'subscription', studentId: cookieId || null };
      }

      // 6. Generic /account
      if (rawPath === '/account' || rawHash === '#/account') {
        const cookieId = getSessionCookie() || getCachedStudentSession()?.student?.id;
        return { view: 'app', studentId: cookieId || null };
      }

      // 7. Root / or default
      const activeId = getSessionCookie() || getCachedStudentSession()?.student?.id;
      if (activeId) {
        return { view: 'app', studentId: activeId };
      }
    } catch {
      // fallback
    }

    const cached = getCachedStudentSession();
    if (cached?.student?.id) {
      return { view: 'app', studentId: cached.student.id };
    }

    return { view: 'onboarding', studentId: null };
  }, []);

  const isAdminRoute = useCallback(() => {
    return parseRouteInfo().view === 'teacher_portal';
  }, [parseRouteInfo]);

  const [view, setView] = useState<AppView>(() => {
    return parseRouteInfo().view;
  });

  const navigateTo = useCallback((newView: AppView, newPath?: string) => {
    setView(newView);
    if (newPath) {
      try {
        if (window.location.pathname !== newPath) {
          window.history.pushState(null, '', newPath);
        }
      } catch {
        // ignore
      }
    }
  }, []);

  const [loginInitialForgot, setLoginInitialForgot] = useState(false);

  // Synchronize route changes on popstate and hashchange
  useEffect(() => {
    const handleLocationChange = () => {
      const parsed = parseRouteInfo();
      if (parsed.view === 'teacher_portal') {
        setView('teacher_portal');
        return;
      }
      if (parsed.studentId) {
        setView('app');
        return;
      }
      setView(parsed.view);
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, [parseRouteInfo]);

  // 3. Real Database State (Cached in Memory & Local Storage)
  const [platformConfig] = useState<PlatformConfig>(INITIAL_PLATFORM_CONFIG);
  const [student, setStudent] = useState<StudentProfile>(() => {
    try {
      const cached = getCachedStudentSession();
      if (cached?.student?.id) {
        return cached.student as StudentProfile;
      }
    } catch {
      // ignore
    }
    return EMPTY_STUDENT_FALLBACK;
  });
  const [studentPlan, setStudentPlan] = useState<StudentPlan>(() => {
    try {
      const cached = getCachedStudentSession();
      if (cached?.plan) {
        return cached.plan as StudentPlan;
      }
    } catch {
      // ignore
    }
    return INITIAL_STUDENT_PLAN;
  });
  const [isRestoringFromDb, setIsRestoringFromDb] = useState<boolean>(() => {
    try {
      const route = parseRouteInfo();
      if (route.view === 'teacher_portal') return false;
      const candidateId =
        route.studentId ||
        new URLSearchParams(window.location.search).get('student') ||
        getSessionCookie() ||
        getCachedStudentSession()?.student?.id;
      return Boolean(candidateId);
    } catch {
      return false;
    }
  });

  const [studentGroup, setStudentGroup] = useState<ClassGroup | null>(null);
  const [slots, setSlots] = useState<ClassSessionSlot[]>([]);
  const [sessions, setSessions] = useState<ClassSessionRecord[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [curriculumNodes, setCurriculumNodes] = useState<CurriculumMapNode[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<
    AttendanceRecordItem[]
  >([]);
  const [trainingProgress, setTrainingProgress] = useState<TrainingProgressSummary>(
    INITIAL_TRAINING_PROGRESS
  );
  const [teacherMessages, setTeacherMessages] = useState<TeacherMessage[]>([]);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [forumPosts, setForumPosts] = useState<ForumPostItem[]>([]);

  const applyBundle = useCallback(
    (bundle: Awaited<ReturnType<typeof fetchPlatformBundleForStudent>>) => {
      setStudentGroup(bundle.studentGroup || null);
      setSlots(bundle.slots);
      setSessions(bundle.sessions);
      setLessons(bundle.lessons);
      setAssignments(bundle.assignments);
      setExams(bundle.exams);
      setCurriculumNodes(bundle.curriculumNodes);
      setAttendanceRecords(bundle.attendanceRecords);
      setTrainingProgress(bundle.trainingProgress);
      setTeacherMessages(bundle.teacherMessages);
      setNotifications(bundle.notifications);
      setForumPosts(bundle.forumPosts);
    },
    []
  );

  const loadStudentDataFromDb = useCallback(
    async (targetStudent: StudentProfile, forceRefresh = false) => {
      if (!targetStudent.id) return;
      try {
        const bundle = await fetchPlatformBundleForStudent(
          targetStudent,
          forceRefresh
        );
        applyBundle(bundle);
      } catch {
        // ignore transient network errors
      }
    },
    [applyBundle]
  );

  // Initialize DB schema on mount and restore student session from Cookie or URL (?student=...) on refresh
  useEffect(() => {
    initDatabaseSchema().catch(() => {});

    // Never override teacher portal with student session
    if (isAdminRoute() || view === 'teacher_portal') {
      setIsRestoringFromDb(false);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const route = parseRouteInfo();
    const candidateId =
      route.studentId ||
      params.get('student') ||
      getSessionCookie() ||
      getCachedStudentSession()?.student?.id;

    if (!candidateId) {
      setIsRestoringFromDb(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setIsRestoringFromDb(true);
      const cached = getCachedStudentSession();
      if (cached?.student?.id && (!student.id || student.id !== cached.student.id)) {
        setStudent(cached.student);
        if (cached.plan) setStudentPlan(cached.plan);
      }

      try {
        const found = await fetchStudentByIdFromDb(candidateId, true);
        if (cancelled) return;
        if (found) {
          setStudent(found.student);
          setStudentPlan(found.plan);
          saveCachedStudentSession(found.student, found.plan);
          setSessionCookie(found.student.id);
          await loadStudentDataFromDb(found.student, true);
          // Only switch to 'app' if we are not on admin/teacher_portal
          if (!isAdminRoute()) {
            setView('app');
          }
        } else if (cached?.student?.id) {
          // Never wipe out session on temporary network or db issue
          setStudent(cached.student);
          if (cached.plan) setStudentPlan(cached.plan);
          setSessionCookie(cached.student.id);
          if (!isAdminRoute()) {
            setView('app');
          }
        } else {
          clearCachedStudentSession();
          clearSessionCookie();
          window.history.replaceState(null, '', window.location.pathname);
          setView('auth_welcome');
        }
      } catch {
        if (!cancelled) {
          if (cached?.student?.id) {
            setStudent(cached.student);
            if (cached.plan) setStudentPlan(cached.plan);
            setSessionCookie(cached.student.id);
            if (!isAdminRoute()) {
              setView('app');
            }
          }
        }
      } finally {
        if (!cancelled) {
          setIsRestoringFromDb(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadStudentDataFromDb]);

  // Refresh student approval status cleanly from DB (single check on manual click; preserves plan.isCompleted!)
  const handleRefreshStudentStatus = useCallback(async (): Promise<{
    ok: boolean;
    status: AccountStatus;
    message: string;
  }> => {
    if (!student.id) {
      return {
        ok: false,
        status: student.accountStatus,
        message: 'لم يتم العثور على بيانات الحساب.',
      };
    }
    try {
      const fresh = await fetchStudentApprovalSnapshotFromDb(student.id);
      if (!fresh) {
        return {
          ok: false,
          status: student.accountStatus,
          message: 'تعذر التحقق من حالة الحساب حاليًا.',
        };
      }

      setStudent(fresh.student);
      setStudentPlan(fresh.plan);
      saveCachedStudentSession(fresh.student, fresh.plan);
      setSessionCookie(fresh.student.id);
      await loadStudentDataFromDb(fresh.student, true);

      if (fresh.student.accountStatus === 'approved') {
        return {
          ok: true,
          status: 'approved',
          message: 'تمت الموافقة على حسابك! جاري تفعيل المنصة...',
        };
      }
      if (fresh.student.accountStatus === 'rejected') {
        return {
          ok: true,
          status: 'rejected',
          message: fresh.rejectionReason
            ? `تم رفض الطلب: ${fresh.rejectionReason}`
            : 'تم رفض طلب الحساب من الإدارة.',
        };
      }
      return {
        ok: true,
        status: 'pending_approval',
        message: 'ما زال حسابك قيد المراجعة حاليًا من قِبل الإدارة.',
      };
    } catch {
      return {
        ok: false,
        status: student.accountStatus,
        message: 'تعذر الاتصال بقاعدة البيانات، يرجى المحاولة بعد قليل.',
      };
    }
  }, [student.id, student.accountStatus, loadStudentDataFromDb]);

  // Handlers connected to Real Database
  const handleUpdateStudent = async (updated: Partial<StudentProfile>) => {
    setStudent((prev) => {
      const next = { ...prev, ...updated };
      saveCachedStudentSession(next, studentPlan);
      return next;
    });
    if (student.id) {
      try {
        const saved = await updateStudentProfileInDb(student.id, updated);
        if (saved) {
          setStudent(saved);
          saveCachedStudentSession(saved, studentPlan);
          if (updated.gradeId && updated.gradeId !== student.gradeId) {
            await loadStudentDataFromDb(saved, true);
          }
        }
      } catch {
        // ignore
      }
    }
  };

  const handleUpdateStudentPlan = async (newPlan: StudentPlan) => {
    setStudentPlan(newPlan);
    if (student.id) {
      saveCachedStudentSession(student, newPlan);
      try {
        await updateStudentPlanInDb(student.id, newPlan);
      } catch {
        // ignore
      }
    }
  };

  const handleMarkSessionCompleted = async (sessionId: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, isCompleted: true } : s))
    );
    setLessons((prev) =>
      prev.map((l) =>
        l.id === `les-${sessionId}`
          ? { ...l, isCompleted: true, progressPercent: 100, needsReview: false }
          : l
      )
    );
    if (student.id) {
      try {
        await markStudentSessionCompletedInDb({
          studentId: student.id,
          sessionId,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleMarkAssignmentCompleted = async (
    assignmentId: string,
    scorePercent = 100,
    scoreText?: string
  ) => {
    const target = assignments.find((a) => a.id === assignmentId);
    const finalText =
      scoreText ||
      (target ? `${target.questionsCount} / ${target.questionsCount}` : 'مكتمل');

    setAssignments((prev) =>
      prev.map((a) =>
        a.id === assignmentId
          ? {
              ...a,
              status: 'completed',
              scorePercent,
              scoreText: finalText,
            }
          : a
      )
    );
    setTrainingProgress((prev) => ({
      ...prev,
      weeklyCompletedCount: prev.weeklyCompletedCount + 1,
      weeklyCompletionPercent: Math.min(100, prev.weeklyCompletionPercent + 8),
    }));

    if (student.id) {
      try {
        await submitStudentAssignmentInDb({
          studentId: student.id,
          assignmentId,
          scorePercent,
          scoreText: finalText,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleSubmitExamResult = async (
    examId: string,
    scoreCount: number,
    totalCount: number
  ) => {
    const pct =
      totalCount > 0 ? Math.round((scoreCount / totalCount) * 100) : 100;
    const label = `${scoreCount} / ${totalCount}`;

    setExams((prev) =>
      prev.map((ex) =>
        ex.id === examId
          ? {
              ...ex,
              status: 'completed',
              scoreCount,
              totalCount,
              scorePercent: pct,
              scoreLabel: label,
            }
          : ex
      )
    );

    if (student.id) {
      try {
        await submitStudentExamResultInDb({
          studentId: student.id,
          examId,
          scoreCount,
          totalCount,
          scorePercent: pct,
          scoreLabel: label,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleUpdateCurriculumNodeStatus = async (
    nodeId: string,
    newStatus: CurriculumNodeStatus,
    completedCount?: number
  ) => {
    const targetNode = curriculumNodes.find((n) => n.id === nodeId);
    const nextCompleted =
      completedCount !== undefined
        ? completedCount
        : newStatus === 'completed'
        ? targetNode?.questionsCount || 100
        : Math.max(1, targetNode?.completedQuestionsCount || 10);

    setCurriculumNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              status: newStatus,
              completedQuestionsCount: nextCompleted,
            }
          : n
      )
    );

    if (student.id) {
      try {
        await updateStudentTrainingStatusInDb({
          studentId: student.id,
          trainingId: nodeId,
          status: newStatus,
          completedQuestionsCount: nextCompleted,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleReactTeacherMessage = async (
    messageId: string,
    emoji: string
  ) => {
    setTeacherMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        const currentMyReaction = msg.myReaction;
        const nextReactions = { ...msg.reactions };

        if (currentMyReaction && nextReactions[currentMyReaction]) {
          nextReactions[currentMyReaction] = Math.max(
            0,
            nextReactions[currentMyReaction] - 1
          );
        }

        if (currentMyReaction === emoji) {
          return {
            ...msg,
            reactions: nextReactions,
            myReaction: null,
          };
        }

        nextReactions[emoji] = (nextReactions[emoji] || 0) + 1;
        return {
          ...msg,
          reactions: nextReactions,
          myReaction: emoji,
        };
      })
    );

    if (student.id) {
      try {
        await toggleTeacherMessageReactionInDb({
          messageId,
          studentId: student.id,
          emoji,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleAddTeacherMessageComment = async (
    messageId: string,
    content: string,
    isAnonymous: boolean
  ) => {
    const commentId = `tmc-${Date.now()}`;
    const createdAt = formatArabicTimestamp();
    const authorName = isAnonymous ? 'طالب مجهول' : student.fullName;

    setTeacherMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        return {
          ...msg,
          comments: [
            ...msg.comments,
            {
              id: commentId,
              authorName,
              isAnonymous,
              content,
              createdAt,
              replies: [],
            },
          ],
        };
      })
    );

    if (student.id) {
      try {
        await addTeacherMessageCommentInDb({
          id: commentId,
          messageId,
          studentId: student.id,
          authorName,
          isAnonymous,
          content,
          createdAt,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleAddTeacherMessageReply = async (
    messageId: string,
    commentId: string,
    content: string,
    isAnonymous: boolean
  ) => {
    const replyId = `tmr-${Date.now()}`;
    const createdAt = formatArabicTimestamp();
    const authorName = isAnonymous ? 'طالب مجهول' : student.fullName;

    setTeacherMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        return {
          ...msg,
          comments: msg.comments.map((c) => {
            if (c.id !== commentId) return c;
            return {
              ...c,
              replies: [
                ...c.replies,
                {
                  id: replyId,
                  authorName,
                  isAnonymous,
                  content,
                  createdAt,
                },
              ],
            };
          }),
        };
      })
    );

    if (student.id) {
      try {
        await addTeacherMessageCommentInDb({
          id: replyId,
          messageId,
          parentCommentId: commentId,
          studentId: student.id,
          authorName,
          isAnonymous,
          content,
          createdAt,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const handleAddForumPost = async (newPost: ForumPostItem) => {
    const postWithTime: ForumPostItem = {
      ...newPost,
      createdAt: formatArabicTimestamp(),
    };
    setForumPosts((prev) => [postWithTime, ...prev]);
    try {
      await createForumPostInDb(postWithTime);
    } catch {
      // ignore
    }
  };

  const handleAddForumComment = async (
    postId: string,
    content: string,
    isAnonymous: boolean
  ) => {
    const commentId = `fc-${Date.now()}`;
    const createdAt = formatArabicTimestamp();
    const authorName = isAnonymous ? 'طالب مجهول' : student.fullName;

    setForumPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: [
            ...post.comments,
            {
              id: commentId,
              authorName,
              authorRole: 'student',
              isAnonymous,
              content,
              createdAt,
              replies: [],
            },
          ],
        };
      })
    );

    try {
      await addForumCommentInDb({
        id: commentId,
        postId,
        authorName,
        authorRole: 'student',
        isAnonymous,
        content,
        createdAt,
      });
    } catch {
      // ignore
    }
  };

  const handleAddForumReply = async (
    postId: string,
    commentId: string,
    content: string,
    isAnonymous: boolean
  ) => {
    const replyId = `fcr-${Date.now()}`;
    const createdAt = formatArabicTimestamp();
    const authorName = isAnonymous ? 'طالب مجهول' : student.fullName;

    setForumPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: post.comments.map((c) => {
            if (c.id !== commentId) return c;
            return {
              ...c,
              replies: [
                ...c.replies,
                {
                  id: replyId,
                  authorName,
                  authorRole: 'student',
                  isAnonymous,
                  content,
                  createdAt,
                },
              ],
            };
          }),
        };
      })
    );

    try {
      await addForumCommentInDb({
        id: replyId,
        postId,
        parentCommentId: commentId,
        authorName,
        authorRole: 'student',
        isAnonymous,
        content,
        createdAt,
      });
    } catch {
      // ignore
    }
  };

  if (isRestoringFromDb && !student.id && view !== 'teacher_portal') {
    return (
      <div
        dir="rtl"
        className="min-h-dvh w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 gap-3"
      >
        <div className="w-8 h-8 rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
        <p className="text-xs font-semibold text-slate-500">
          جاري تحميل بيانات حسابك من قاعدة البيانات...
        </p>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-dvh w-full font-sans overflow-x-hidden">
      {view === 'subscription' && student?.id && (
        <ErrorBoundary fallbackTitle="الاشتراك">
          <div className="min-h-dvh bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-4 sm:p-6">
            <SubscriptionPaymentPage
              student={student}
              onUpdateStudent={handleUpdateStudent}
            />
          </div>
        </ErrorBoundary>
      )}

      {view === 'teacher_portal' && (
        <ErrorBoundary fallbackTitle="لوحة التحكم">
          <TeacherPortal
            theme={theme}
            onToggleTheme={toggleTheme}
            platformConfig={platformConfig}
            onExit={() => navigateTo('login', '/login')}
          />
        </ErrorBoundary>
      )}

      {view === 'onboarding' && (
        <OnboardingFlow
          theme={theme}
          onToggleTheme={toggleTheme}
          onSkipToAuthWelcome={() => navigateTo('auth_welcome', '/')}
          onGoToLogin={() => {
            setLoginInitialForgot(false);
            navigateTo('login', '/login');
          }}
          onGoToRegister={() => navigateTo('register', '/register')}
        />
      )}

      {view === 'auth_welcome' && (
        <AuthWelcomeScreen
          theme={theme}
          onToggleTheme={toggleTheme}
          onGoToLogin={() => {
            setLoginInitialForgot(false);
            navigateTo('login', '/login');
          }}
          onGoToRegister={() => navigateTo('register', '/register')}
          onReplayOnboarding={() => navigateTo('onboarding', '/onboarding')}
          onGoToForgotPassword={() => {
            setLoginInitialForgot(true);
            navigateTo('login', '/login');
          }}
          onOpenTeacherPortal={() => navigateTo('teacher_portal', '/admin')}
        />
      )}

      {view === 'login' && (
        <LoginScreen
          theme={theme}
          onToggleTheme={toggleTheme}
          platformConfig={platformConfig}
          initialForgotMode={loginInitialForgot}
          onBack={() => navigateTo('auth_welcome', '/')}
          onGoToRegister={() => navigateTo('register', '/register')}
          onOpenTeacherPortal={() => navigateTo('teacher_portal', '/admin')}
          onLoginSuccess={async (loggedStudent, loggedPlan) => {
            setStudent(loggedStudent);
            setStudentPlan(loggedPlan);
            saveCachedStudentSession(loggedStudent, loggedPlan);
            setSessionCookie(loggedStudent.id);
            const accUrl = `/account/${encodeURIComponent(loggedStudent.phone || loggedStudent.id)}`;
            navigateTo('app', accUrl);
            await loadStudentDataFromDb(loggedStudent, false);
          }}
        />
      )}

      {view === 'register' && (
        <RegistrationFlow
          theme={theme}
          onToggleTheme={toggleTheme}
          platformConfig={platformConfig}
          onBackToWelcome={() => navigateTo('auth_welcome', '/')}
          onCompleteRegistration={async (newProfile, newPlan) => {
            setStudent(newProfile);
            setStudentPlan(newPlan);
            saveCachedStudentSession(newProfile, newPlan);
            setSessionCookie(newProfile.id);
            const accUrl = `/account/${encodeURIComponent(newProfile.phone || newProfile.id)}`;
            navigateTo('app', accUrl);
            await loadStudentDataFromDb(newProfile, false);
          }}
        />
      )}

      {view === 'app' && (
        <AppShell
          theme={theme}
          onToggleTheme={toggleTheme}
          platformConfig={platformConfig}
          student={student}
          studentPlan={studentPlan}
          studentGroup={studentGroup}
          slots={slots}
          sessions={sessions}
          lessons={lessons}
          assignments={assignments}
          exams={exams}
          curriculumNodes={curriculumNodes}
          attendanceRecords={attendanceRecords}
          trainingProgress={trainingProgress}
          teacherMessages={teacherMessages}
          notifications={notifications}
          forumPosts={forumPosts}
          onUpdateStudent={handleUpdateStudent}
          onUpdateStudentPlan={handleUpdateStudentPlan}
          onRefreshStudentStatus={handleRefreshStudentStatus}
          onMarkSessionCompleted={handleMarkSessionCompleted}
          onMarkAssignmentCompleted={handleMarkAssignmentCompleted}
          onSubmitExamResult={handleSubmitExamResult}
          onUpdateCurriculumNodeStatus={handleUpdateCurriculumNodeStatus}
          onReactTeacherMessage={handleReactTeacherMessage}
          onAddTeacherMessageComment={handleAddTeacherMessageComment}
          onAddTeacherMessageReply={handleAddTeacherMessageReply}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onMarkNotificationRead={handleMarkNotificationRead}
          onAddForumPost={handleAddForumPost}
          onAddForumComment={handleAddForumComment}
          onAddForumReply={handleAddForumReply}
          onReplayOnboarding={() => navigateTo('onboarding', '/onboarding')}
          onLogout={() => {
            clearCachedStudentSession();
            clearSessionCookie();
            setStudent(EMPTY_STUDENT_FALLBACK);
            navigateTo('auth_welcome', '/');
          }}
        />
      )}
    </div>
  );
}
