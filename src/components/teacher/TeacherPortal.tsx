import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Clock,
  CreditCard,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  Home,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  User,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  AccountStatus,
  AdminPermissionGrant,
  PlatformConfig,
  StudentProfile,
  ThemeMode,
} from '../../types/platform';
import {
  AdminAccount,
  AdminPermission,
  fetchAuditLog,
  createExamByTeacher,
  createTrainingNodeByTeacher,
  deleteAdminAccount,
  deleteExamByTeacher,
  deleteForumComment,
  deleteForumCommentsByPost,
  deleteForumPost,
  deleteStudentByTeacher,
  deleteTrainingNodeByTeacher,
  fetchAdminAccounts,
  fetchTeacherAdminBundle,
  loginAdminAccount,
  pinForumPost,
  queryRows,
  saveAdminAccount,
  savePlatformSettingInDb,
  TeacherAdminDataBundle,
  updateAdminCredentials,
  updateGateSecurityCode,
  updateStudentPaymentStatusByTeacher,
  updatePaymentRequestStatusByTeacher,
  updateStudentStatusByTeacher,
  verifyGateSecurityCode,
} from '../../services/db';
import { uploadDocumentFile } from '../../services/storage';
import {
  formatGrantScopeText,
  getSectionLabelArabic,
  grantsToLegacyPermissions,
  isItemAllowedInScope,
  resolveAdminSectionScope,
} from '../../utils/adminScope';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeToggle } from '../common/ThemeToggle';
import { TeacherSessionsManager } from './TeacherSessionsManager';
import { TeacherAttendanceManager } from './TeacherAttendanceManager';
import { TeacherAssignmentsManager } from './TeacherAssignmentsManager';
import { TeacherGroupsManager } from './TeacherGroupsManager';
import { AdminScopeWizard } from './AdminScopeWizard';
import {
  HierarchySelection,
  HierarchySelectorWizard,
} from './HierarchySelectorWizard';

interface TeacherPortalProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  platformConfig: PlatformConfig;
  onExit?: () => void;
}

type AdminSectionId =
  | 'home'
  | 'session'
  | 'attendance'
  | 'trainings'
  | 'exams'
  | 'assignments'
  | 'groups'
  | 'access_requests'
  | 'payment_requests'
  | 'forum'
  | 'settings'
  | 'admins'
  | 'account_edit';

interface DraftQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

const TypewriterText: React.FC<{ text: string; speed?: number }> = ({
  text,
  speed = 22,
}) => {
  const [displayed, setDisplayed] = useState('');
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    setDisplayed('');
    setIsDone(false);
    let i = 0;
    const timer = setInterval(() => {
      i++;
      if (i <= text.length) {
        setDisplayed(text.slice(0, i));
      } else {
        clearInterval(timer);
        setIsDone(true);
      }
    }, speed);
    return () => clearInterval(timer);
  }, [text, speed]);

  return (
    <span className="inline">
      {displayed}
      {!isDone && (
        <span className="inline-block w-1.5 h-4 bg-teal-600 dark:bg-teal-400 ms-1 animate-pulse align-middle" />
      )}
    </span>
  );
};

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  theme,
  onToggleTheme,
  platformConfig,
  onExit,
}) => {
  // Dual-Layer Security Auth Flow: 'gate' (رمز المرور) -> 'login' (تسجيل دخول المسؤول) -> authenticated
  const [authPhase, setAuthPhase] = useState<'gate' | 'login'>('gate');
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Gate Security Code State
  const [gateCodeInput, setGateCodeInput] = useState('');
  const [showGateCode, setShowGateCode] = useState(false);
  const [gateError, setGateError] = useState('');
  const [isVerifyingGate, setIsVerifyingGate] = useState(false);
  const [gateFailedAttempts, setGateFailedAttempts] = useState(0);
  const [gateLockUntil, setGateLockUntil] = useState<number>(0);
  const [gateRemainingSeconds, setGateRemainingSeconds] = useState(0);

  // Admin Login State
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState('');
  const [isLoggingInAdmin, setIsLoggingInAdmin] = useState(false);
  const [adminFailedAttempts, setAdminFailedAttempts] = useState(0);
  const [adminLockUntil, setAdminLockUntil] = useState<number>(0);
  const [adminRemainingSeconds, setAdminRemainingSeconds] = useState(0);

  // Currently logged in admin profile
  const [currentAdmin, setCurrentAdmin] = useState<AdminAccount | null>(null);

  // Main Admin Navigation & Layout
  const [activeSection, setActiveSection] = useState<AdminSectionId>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [bundle, setBundle] = useState<TeacherAdminDataBundle | null>(null);
  const [isLoadingBundle, setIsLoadingBundle] = useState(false);
  const [actionNotice, setActionNotice] = useState<string>('');

  // Admins Management (Only accessible by Super Admin)
  const [adminsList, setAdminsList] = useState<AdminAccount[]>([]);
  const [isLoadingAdmins, setIsLoadingAdmins] = useState(false);
  const [adminSubView, setAdminSubView] = useState<
    'list' | 'create' | 'details' | 'add_permission'
  >('list');
  const [selectedAdminForEdit, setSelectedAdminForEdit] = useState<AdminAccount | null>(null);
  const [selectedAdminNewPassword, setSelectedAdminNewPassword] = useState('');
  const [confirmDeleteAdminId, setConfirmDeleteAdminId] = useState<string | null>(null);

  // Multi-Step Admin Creation Flow (1: الاسم والوظيفة, 2: الدخول, 3: النطاق والصلاحيات, 4: تأكيد)
  const [adminCreateStep, setAdminCreateStep] = useState<1 | 2 | 3 | 4>(1);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminJobTitle, setNewAdminJobTitle] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminGrants, setNewAdminGrants] = useState<AdminPermissionGrant[]>([]);
  const [adminCreateError, setAdminCreateError] = useState('');
  const [isSavingNewAdmin, setIsSavingNewAdmin] = useState(false);

  // Gate Code Setting in General Settings
  const [newGateCode, setNewGateCode] = useState('');
  const [confirmGateCode, setConfirmGateCode] = useState('');
  const [isSavingGateCode, setIsSavingGateCode] = useState(false);

  // Current Admin Account Edit State
  const [myUsername, setMyUsername] = useState('');
  const [myJobTitle, setMyJobTitle] = useState('');
  const [myNewPassword, setMyNewPassword] = useState('');
  const [myConfirmPassword, setMyConfirmPassword] = useState('');
  const [isSavingMyAccount, setIsSavingMyAccount] = useState(false);

  // طلبات الدخول (Access Requests) Filter & Group Scope
  const [selectedStudentForReview, setSelectedStudentForReview] =
    useState<StudentProfile | null>(null);
  const [studentReviewStep, setStudentReviewStep] = useState<1 | 2 | 3>(1);
  const [showAccessRejectionForm, setShowAccessRejectionForm] = useState(false);
  const [accessRejectionReason, setAccessRejectionReason] = useState('');
  const [requestsFilter, setRequestsFilter] = useState<
    'pending_approval' | 'all' | 'approved' | 'rejected'
  >('pending_approval');
  const [reqViewMode, setReqViewMode] = useState<'list' | 'select_group'>('list');
  const [reqSelectedGroup, setReqSelectedGroup] = useState<HierarchySelection | null>(null);
  const [confirmDeleteReqId, setConfirmDeleteReqId] = useState<string | null>(null);

  // طلبات وإعدادات الدفع (Payment Requests & Payment Settings)
  const [paymentSubTab, setPaymentSubTab] = useState<'requests' | 'settings'>('requests');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('pending');
  const [payViewMode, setPayViewMode] = useState<'list' | 'select_group'>('list');
  const [paySelectedGroup, setPaySelectedGroup] = useState<HierarchySelection | null>(null);
  const [focusedPaymentStudentId, setFocusedPaymentStudentId] = useState<string | null>(null);
  const [confirmDeletePayId, setConfirmDeletePayId] = useState<string | null>(null);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [paymentDecisionTarget, setPaymentDecisionTarget] = useState<string | null>(null);
  const [paymentDecisionReason, setPaymentDecisionReason] = useState('');
  const [payFee, setPayFee] = useState<string>('200');
  const [payMode, setPayMode] = useState<'always' | 'disabled' | 'scheduled'>('always');
  const [payTarget, setPayTarget] = useState<'all' | 'online_only'>('all');
  const [payStartDate, setPayStartDate] = useState<string>('');
  const [payEndDate, setPayEndDate] = useState<string>('');
  const [payMessage, setPayMessage] = useState<string>(
    'أهلًا بك يا بطل في منصة النبراس! لتفعيل حسابك ومتابعة أقوى شروحات وتدريبات اللغة العربية مع مستر حمادة معتوق، يرجى سداد رسوم تشغيل المنصة وإدخال رقم التحويل أو المرجع لإتمام التأكيد الفوري.'
  );
  const [payVodafoneNumber, setPayVodafoneNumber] = useState<string>('01114711585');
  const [payInstapayHandle, setPayInstapayHandle] = useState<string>('hamada-moatouk@instapay');
  const [payPreviewKey, setPayPreviewKey] = useState<number>(0);
  const [isSavingPaySettings, setIsSavingPaySettings] = useState<boolean>(false);



  // التدريبات (Trainings) State — Separated & 3-step Wizard Flow
  const [trViewMode, setTrViewMode] = useState<'list' | 'select_group' | 'form'>('list');
  const [trStageId, setTrStageId] = useState<string>('secondary');
  const [trGradeId, setTrGradeId] = useState<string>('sec-3');
  const [trGroupId, setTrGroupId] = useState<string>('');
  const [trOrderIndex, setTrOrderIndex] = useState<number>(1);
  const [trTitle, setTrTitle] = useState<string>('');
  const [trSubtitle, setTrSubtitle] = useState<string>('');
  const [trBranch, setTrBranch] = useState<string>('النحو');
  const [trQuestions, setTrQuestions] = useState<DraftQuestion[]>([
    {
      id: 'tq-1',
      question: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
    },
  ]);

  // الاختبارات (Exams) State — Dedicated Section & 3-step Wizard Flow
  const [examViewMode, setExamViewMode] = useState<'list' | 'select_group' | 'form'>('list');
  const [examStageId, setExamStageId] = useState<string>('secondary');
  const [examGradeId, setExamGradeId] = useState<string>('sec-3');
  const [examGroupId, setExamGroupId] = useState<string>('');
  const [examTitle, setExamTitle] = useState<string>('');
  const [examBranch, setExamBranch] = useState<string>('شامل');
  const [examIsCumulative, setExamIsCumulative] = useState<boolean>(false);
  const [examDuration, setExamDuration] = useState<number>(30);
  const [examScheduledDate, setExamScheduledDate] = useState<string>('متاح الآن');
  const [examStatus, setExamStatus] = useState<'available' | 'upcoming'>('available');
  const [examQuestions, setExamQuestions] = useState<DraftQuestion[]>([
    {
      id: 'eq-1',
      question: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
    },
  ]);

  // المنتدى (Forum) Moderation State
  const [forumPosts, setForumPosts] = useState<any[]>([]);
  const [forumComments, setForumComments] = useState<any[]>([]);
  const [forumFilterGrade, setForumFilterGrade] = useState<string>('all');
  const [forumSearchQuery, setForumSearchQuery] = useState<string>('');
  const [confirmDeleteForumPostId, setConfirmDeleteForumPostId] = useState<string | null>(null);

  // الإعدادات (Settings) State
  const [subscriptionMonthlyFee, setSubscriptionMonthlyFee] = useState<string>('200');
  const [externalAiAssistantUrl, setExternalAiAssistantUrl] = useState<string>('https://gemini.google.com/app');
  const [tutorialVideoUrl, setTutorialVideoUrl] = useState<string>('https://www.youtube.com/embed/dQw4w9WgXcQ');


  // Audit Log State
  const [auditLogEntries, setAuditLogEntries] = useState<Array<{ id: string; adminId: string; adminName: string; action: string; targetType: string | null; targetId: string | null; details: string | null; createdAt: string }>>([]);
  const [showAuditLog, setShowAuditLog] = useState(false);
  const [isLoadingAuditLog, setIsLoadingAuditLog] = useState(false);

  const allGrades = platformConfig.stages.flatMap((s) => s.grades);

  const showToast = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => {
      setActionNotice('');
    }, 3000);
  };

  // Lockout Countdown Timer
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      if (gateLockUntil > now) {
        setGateRemainingSeconds(Math.ceil((gateLockUntil - now) / 1000));
      } else {
        setGateRemainingSeconds(0);
      }
      if (adminLockUntil > now) {
        setAdminRemainingSeconds(Math.ceil((adminLockUntil - now) / 1000));
      } else {
        setAdminRemainingSeconds(0);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [gateLockUntil, adminLockUntil]);

  // Resolve scoped permissions per delegable section
  const sessionsScope = useMemo(
    () =>
      resolveAdminSectionScope(
        currentAdmin,
        'sessions',
        platformConfig.stages,
        bundle?.groups || []
      ),
    [currentAdmin, platformConfig.stages, bundle?.groups]
  );
  const assignmentsScope = useMemo(
    () =>
      resolveAdminSectionScope(
        currentAdmin,
        'assignments',
        platformConfig.stages,
        bundle?.groups || []
      ),
    [currentAdmin, platformConfig.stages, bundle?.groups]
  );
  const trainingsScope = useMemo(
    () =>
      resolveAdminSectionScope(
        currentAdmin,
        'trainings',
        platformConfig.stages,
        bundle?.groups || []
      ),
    [currentAdmin, platformConfig.stages, bundle?.groups]
  );
  const examsScope = useMemo(
    () =>
      resolveAdminSectionScope(
        currentAdmin,
        'exams',
        platformConfig.stages,
        bundle?.groups || []
      ),
    [currentAdmin, platformConfig.stages, bundle?.groups]
  );
  const attendanceScope = useMemo(
    () =>
      resolveAdminSectionScope(
        currentAdmin,
        'attendance',
        platformConfig.stages,
        bundle?.groups || []
      ),
    [currentAdmin, platformConfig.stages, bundle?.groups]
  );
  const accessPaymentsScope = useMemo(
    () =>
      resolveAdminSectionScope(
        currentAdmin,
        'access_and_payments',
        platformConfig.stages,
        bundle?.groups || []
      ),
    [currentAdmin, platformConfig.stages, bundle?.groups]
  );

  // Check permission helper
  const hasPermission = (perm: AdminPermission): boolean => {
    if (!currentAdmin) return false;
    if (currentAdmin.isSuperAdmin) return true;
    // Super-admin-only exclusives: NEVER delegated to custom admins
    if (perm === 'settings' || perm === 'admins' || perm === 'groups') {
      return false;
    }
    if (perm === 'sessions') return sessionsScope.hasAccess;
    if (perm === 'assignments') return assignmentsScope.hasAccess;
    if (perm === 'trainings') return trainingsScope.hasAccess;
    if (perm === 'exams') return examsScope.hasAccess;
    if (perm === 'attendance') return attendanceScope.hasAccess;
    if (perm === 'access_requests' || perm === 'payment_requests') {
      return accessPaymentsScope.hasAccess;
    }
    return false;
  };

  const loadAdminBundle = async () => {
    setIsLoadingBundle(true);
    try {
      const data = await fetchTeacherAdminBundle();
      setBundle(data);
      if (data.settingsMap) {
        if (data.settingsMap.subscription_default_fee) {
          setSubscriptionMonthlyFee(data.settingsMap.subscription_default_fee);
        }
        if (data.settingsMap.payment_fee) {
          setPayFee(data.settingsMap.payment_fee);
        }
        if (data.settingsMap.payment_mode) {
          setPayMode(data.settingsMap.payment_mode as any);
        }
        if (data.settingsMap.payment_target) {
          setPayTarget(data.settingsMap.payment_target as any);
        }
        if (data.settingsMap.payment_start_date) {
          setPayStartDate(data.settingsMap.payment_start_date);
        }
        if (data.settingsMap.payment_end_date) {
          setPayEndDate(data.settingsMap.payment_end_date);
        }
        if (data.settingsMap.payment_custom_message) {
          setPayMessage(data.settingsMap.payment_custom_message);
        }
        if (data.settingsMap.payment_vodafone) {
          setPayVodafoneNumber(data.settingsMap.payment_vodafone);
        }
        if (data.settingsMap.payment_instapay) {
          setPayInstapayHandle(data.settingsMap.payment_instapay);
        }
        if (data.settingsMap.external_ai_assistant_url) {
          setExternalAiAssistantUrl(data.settingsMap.external_ai_assistant_url);
        }
        if (data.settingsMap.tutorial_video_url) {
          setTutorialVideoUrl(data.settingsMap.tutorial_video_url);
        }
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingBundle(false);
    }
  };

  const loadAdmins = async () => {
    setIsLoadingAdmins(true);
    try {
      const list = await fetchAdminAccounts();
      setAdminsList(list);
    } catch {
      // ignore
    } finally {
      setIsLoadingAdmins(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadAdminBundle();
      loadAdmins();
    }
  }, [isAuthenticated]);

  // Handle Layer 1: Gate Security Code Submit
  const handleGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gateRemainingSeconds > 0) return;
    setGateError('');
    const clean = gateCodeInput.trim();
    if (!clean) {
      setGateError('يرجى إدخال رمز المرور');
      return;
    }

    setIsVerifyingGate(true);
    try {
      const valid = await verifyGateSecurityCode(clean);
      if (!valid) {
        const nextCount = gateFailedAttempts + 1;
        setGateFailedAttempts(nextCount);
        if (nextCount >= 3) {
          const delaySec = 30 * Math.pow(2, nextCount - 3);
          setGateLockUntil(Date.now() + delaySec * 1000);
          setGateError(`رمز المرور غير صحيح. تم حظر المحاولات مؤقتًا لمدة ${delaySec} ثانية.`);
        } else {
          setGateError(`رمز المرور غير صحيح (${nextCount}/3)`);
        }
      } else {
        setGateFailedAttempts(0);
        setGateCodeInput('');
        setGateError('');
        setAuthPhase('login');
      }
    } catch {
      setGateError('تعذر التحقق من قاعدة البيانات، حاول مرة أخرى');
    } finally {
      setIsVerifyingGate(false);
    }
  };

  // Handle Layer 2: Admin Login Submit
  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminRemainingSeconds > 0) return;
    setAdminLoginError('');
    const u = adminUsername.trim();
    const p = adminPassword.trim();
    if (!u || !p) {
      setAdminLoginError('يرجى إدخال اسم المستخدم وكلمة المرور');
      return;
    }

    setIsLoggingInAdmin(true);
    try {
      const account = await loginAdminAccount(u, p);
      if (!account) {
        const nextCount = adminFailedAttempts + 1;
        setAdminFailedAttempts(nextCount);
        if (nextCount >= 3) {
          const delaySec = 30 * Math.pow(2, nextCount - 3);
          setAdminLockUntil(Date.now() + delaySec * 1000);
          setAdminLoginError(`بيانات الدخول غير صحيحة. تم حظر المحاولات مؤقتًا لمدة ${delaySec} ثانية.`);
        } else {
          setAdminLoginError(`اسم المستخدم أو كلمة المرور غير صحيحة (${nextCount}/3)`);
        }
      } else {
        setAdminFailedAttempts(0);
        setAdminUsername('');
        setAdminPassword('');
        setAdminLoginError('');
        setCurrentAdmin(account);
        setMyUsername(account.username);
        setMyJobTitle(account.jobTitle);
        setIsAuthenticated(true);
        if (!account.isSuperAdmin) {
          const allowedNonSuperPerms = (account.permissions || []).filter(
            (pr) => pr !== 'settings' && pr !== 'admins' && pr !== 'groups'
          );
          if (allowedNonSuperPerms.length === 1) {
            const permToSection: Record<AdminPermission, AdminSectionId> = {
              attendance: 'attendance',
              sessions: 'session',
              assignments: 'assignments',
              trainings: 'trainings',
              exams: 'exams',
              groups: 'home',
              access_requests: 'access_requests',
              payment_requests: 'payment_requests',
              settings: 'home',
              admins: 'home',
            };
            setActiveSection(permToSection[allowedNonSuperPerms[0]] || 'home');
          } else {
            setActiveSection('home');
          }
        } else {
          setActiveSection('home');
        }
      }
    } catch {
      setAdminLoginError('تعذر التحقق من الحساب، حاول مجددًا');
    } finally {
      setIsLoggingInAdmin(false);
    }
  };

  const getGradeTitle = (gradeId: string) => {
    return allGrades.find((g) => g.id === gradeId)?.title || gradeId;
  };

  const getStageTitle = (stageId: string) => {
    return (
      platformConfig.stages.find((s) => s.id === stageId)?.title || stageId
    );
  };

  const getGroupName = (groupId?: string) => {
    if (!groupId) return undefined;
    return bundle?.groups?.find((g) => g.id === groupId)?.name;
  };

  const copyReviewText = async (text: string, label = 'تم نسخ البيانات') => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast('تعذر النسخ من هذا المتصفح');
    }
  };

  const allStudents = bundle?.students || [];
  const scopedAccessPaymentStudents = useMemo(
    () =>
      allStudents.filter(({ student }) =>
        isItemAllowedInScope(
          accessPaymentsScope,
          student.gradeId,
          student.groupId || student.sessionSlotId
        )
      ),
    [allStudents, accessPaymentsScope]
  );
  const pendingStudents = scopedAccessPaymentStudents.filter(
    (s) => s.student.accountStatus === 'pending_approval'
  );

  const scopedSessionsList = useMemo(
    () =>
      (bundle?.sessions || []).filter((s) =>
        isItemAllowedInScope(sessionsScope, s.gradeId, s.groupId)
      ),
    [bundle?.sessions, sessionsScope]
  );
  const scopedAssignmentsList = useMemo(
    () =>
      (bundle?.assignments || []).filter((a) =>
        isItemAllowedInScope(assignmentsScope, a.gradeId, a.groupId)
      ),
    [bundle?.assignments, assignmentsScope]
  );
  const scopedTrainingsList = useMemo(
    () =>
      (bundle?.trainings || []).filter((tr) =>
        isItemAllowedInScope(trainingsScope, tr.gradeId, tr.groupId)
      ),
    [bundle?.trainings, trainingsScope]
  );
  const scopedExamsList = useMemo(
    () =>
      (bundle?.exams || []).filter((ex) =>
        isItemAllowedInScope(examsScope, ex.gradeId, ex.groupId)
      ),
    [bundle?.exams, examsScope]
  );

  const HOME_CARDS = useMemo(() => {
    const isSuper = !!currentAdmin?.isSuperAdmin;
    const delegableCount = [
      sessionsScope.hasAccess,
      assignmentsScope.hasAccess,
      trainingsScope.hasAccess,
      examsScope.hasAccess,
      attendanceScope.hasAccess,
      accessPaymentsScope.hasAccess,
    ].filter(Boolean).length;
    const isSingleRole = !isSuper && delegableCount === 1 && !accessPaymentsScope.hasAccess;

    const cards = [
      ...(isSuper
        ? [
            {
              id: 'settings' as const,
              title: 'الإعدادات العامة',
              icon: Settings,
              isPrimary: true,
            },
            {
              id: 'admins' as const,
              title: 'المسؤولون',
              icon: Users,
              countBadge: adminsList.length,
            },
            {
              id: 'groups' as const,
              title: 'المجموعات',
              icon: Layers,
              countBadge: bundle?.groups?.length || 0,
            },
          ]
        : []),
      ...(isSuper || sessionsScope.hasAccess
        ? [
            {
              id: 'session' as const,
              title: 'الحصص',
              icon: BookOpen,
              countBadge: scopedSessionsList.length,
              isPrimary: isSingleRole && sessionsScope.hasAccess,
            },
          ]
        : []),
      ...(isSuper || assignmentsScope.hasAccess
        ? [
            {
              id: 'assignments' as const,
              title: 'الواجبات',
              icon: ClipboardList,
              countBadge: scopedAssignmentsList.length,
              isPrimary: isSingleRole && assignmentsScope.hasAccess,
            },
          ]
        : []),
      ...(isSuper || trainingsScope.hasAccess
        ? [
            {
              id: 'trainings' as const,
              title: 'التدريبات',
              icon: Layers,
              countBadge: scopedTrainingsList.length,
              isPrimary: isSingleRole && trainingsScope.hasAccess,
            },
          ]
        : []),
      ...(isSuper || examsScope.hasAccess
        ? [
            {
              id: 'exams' as const,
              title: 'الاختبارات',
              icon: FileCheck2,
              countBadge: scopedExamsList.length,
              isPrimary: isSingleRole && examsScope.hasAccess,
            },
          ]
        : []),
      ...(isSuper || attendanceScope.hasAccess
        ? [
            {
              id: 'attendance' as const,
              title: 'الحضور والغياب',
              icon: CheckCircle2,
              countBadge: bundle?.attendance.length || 0,
              isPrimary: isSingleRole && attendanceScope.hasAccess,
            },
          ]
        : []),
      ...(isSuper || accessPaymentsScope.hasAccess
        ? [
            {
              id: 'access_requests' as const,
              title: 'طلبات الدخول',
              icon: UserCheck,
              countBadge: pendingStudents.length > 0 ? pendingStudents.length : 0,
            },
            {
              id: 'payment_requests' as const,
              title: 'طلبات الدفع',
              icon: CreditCard,
            },
            {
              id: 'forum' as const,
              title: 'المنتدى',
              icon: MessageSquare,
            },
          ]
        : []),
    ];
    return cards;
  }, [
    currentAdmin,
    adminsList.length,
    bundle?.groups?.length,
    bundle?.attendance.length,
    scopedSessionsList.length,
    scopedAssignmentsList.length,
    scopedTrainingsList.length,
    scopedExamsList.length,
    pendingStudents.length,
    sessionsScope.hasAccess,
    assignmentsScope.hasAccess,
    trainingsScope.hasAccess,
    examsScope.hasAccess,
    attendanceScope.hasAccess,
    accessPaymentsScope.hasAccess,
  ]);

  // Strict Permission Check: redirect restricted admins away from unauthorized sections & super-admin exclusives
  useEffect(() => {
    if (!currentAdmin || currentAdmin.isSuperAdmin) return;
    if (
      activeSection === 'settings' ||
      activeSection === 'admins' ||
      activeSection === 'groups'
    ) {
      setActiveSection(HOME_CARDS[0]?.id || 'home');
      return;
    }
    const sectionAccess: Partial<Record<AdminSectionId, boolean>> = {
      session: sessionsScope.hasAccess,
      attendance: attendanceScope.hasAccess,
      trainings: trainingsScope.hasAccess,
      exams: examsScope.hasAccess,
      assignments: assignmentsScope.hasAccess,
      access_requests: accessPaymentsScope.hasAccess,
      payment_requests: accessPaymentsScope.hasAccess,
    };
    const allowed = sectionAccess[activeSection];
    if (allowed === false) {
      setActiveSection(HOME_CARDS[0]?.id || 'home');
    }
  }, [
    currentAdmin,
    activeSection,
    HOME_CARDS,
    sessionsScope.hasAccess,
    attendanceScope.hasAccess,
    trainingsScope.hasAccess,
    examsScope.hasAccess,
    assignmentsScope.hasAccess,
    accessPaymentsScope.hasAccess,
  ]);

  // ==========================================
  // 1. Dual-Layer Security Gateway Screen (Ultra minimal & quiet)
  // ==========================================
  if (!isAuthenticated) {
    return (
      <div
        dir="rtl"
        className="min-h-dvh w-full flex flex-col justify-between bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none"
      >
        <header className="w-full max-w-4xl mx-auto px-5 sm:px-8 pt-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" />
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              لوحة التحكم
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="h-8 px-3 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                خروج من لوحة التحكم
              </button>
            )}
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        <main className="flex-1 flex flex-col justify-center px-5 sm:px-8 py-6 max-w-sm mx-auto w-full">
          <div className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5 text-right">
            <div className="flex items-center justify-center">
              <BrandLogo size="md" />
            </div>

            {authPhase === 'gate' ? (
              <form onSubmit={handleGateSubmit} className="space-y-4">
                <div className="text-center space-y-1">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    رمز المرور
                  </h1>
                </div>

                {gateRemainingSeconds > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 font-semibold text-center">
                    يرجى الانتظار {gateRemainingSeconds} ثانية قبل المحاولة
                  </div>
                )}

                <div>
                  <div className="relative">
                    <input
                      type={showGateCode ? 'text' : 'password'}
                      value={gateCodeInput}
                      onChange={(e) => setGateCodeInput(e.target.value)}
                      placeholder="أدخل رمز المرور..."
                      disabled={gateRemainingSeconds > 0 || isVerifyingGate}
                      autoFocus
                      className="w-full h-11 pr-4 pl-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGateCode((prev) => !prev)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                    >
                      {showGateCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {gateError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 text-center">
                    {gateError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={gateRemainingSeconds > 0 || isVerifyingGate}
                  className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isVerifyingGate ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري التحقق...</span>
                    </>
                  ) : (
                    <span>متابعة</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
                <div className="text-center space-y-1">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    تسجيل الدخول
                  </h1>
                </div>

                {adminRemainingSeconds > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 font-semibold text-center">
                    يرجى الانتظار {adminRemainingSeconds} ثانية قبل المحاولة
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      اسم المستخدم
                    </label>
                    <input
                      type="text"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="اسم المستخدم..."
                      disabled={adminRemainingSeconds > 0 || isLoggingInAdmin}
                      autoFocus
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      كلمة المرور
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="••••••••"
                        disabled={adminRemainingSeconds > 0 || isLoggingInAdmin}
                        className="w-full h-11 pr-3.5 pl-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((prev) => !prev)}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                      >
                        {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {adminLoginError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 text-center">
                    {adminLoginError}
                  </p>
                )}

                <div className="space-y-2 pt-1">
                  <button
                    type="submit"
                    disabled={adminRemainingSeconds > 0 || isLoggingInAdmin}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isLoggingInAdmin ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري التحقق...</span>
                      </>
                    ) : (
                      <span>دخول لوحة التحكم</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAuthPhase('gate');
                      setAdminLoginError('');
                    }}
                    className="w-full h-9 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    رجوع
                  </button>
                </div>
              </form>
            )}
          </div>
        </main>

        <footer className="pb-5 text-center text-xs text-slate-400">
          لوحة التحكم
        </footer>
      </div>
    );
  }

  // ==========================================
  // 2. Authenticated Teacher Platform
  // ==========================================


  // Interactive Question Builder Helper
  const renderQuestionsEditor = (
    questions: DraftQuestion[],
    setQuestions: React.Dispatch<React.SetStateAction<DraftQuestion[]>>
  ) => (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
          الأسئلة ({questions.length})
        </span>
        <button
          type="button"
          onClick={() =>
            setQuestions((prev) => [
              ...prev,
              {
                id: `q-${Date.now()}-${prev.length + 1}`,
                question: '',
                options: ['', '', '', ''],
                correctIndex: 0,
                explanation: '',
              },
            ])
          }
          className="h-8 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>إضافة سؤال</span>
        </button>
      </div>

      {questions.map((q, qIdx) => (
        <div
          key={q.id}
          className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              سؤال #{qIdx + 1}
            </span>
            {questions.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setQuestions((prev) => prev.filter((item) => item.id !== q.id))
                }
                className="text-xs text-rose-600 hover:underline cursor-pointer"
              >
                حذف السؤال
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
                  item.id === q.id ? { ...item, question: val } : item
                )
              );
            }}
            placeholder="نص السؤال..."
            className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {q.options.map((opt, optIdx) => (
              <div key={optIdx} className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name={`correct-${q.id}`}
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

          <input
            type="text"
            value={q.explanation}
            onChange={(e) => {
              const val = e.target.value;
              setQuestions((prev) =>
                prev.map((item) =>
                  item.id === q.id ? { ...item, explanation: val } : item
                )
              );
            }}
            placeholder="توضيح الإجابة الصحيحة..."
            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
          />
        </div>
      ))}
    </div>
  );


  // Standalone Independent Page for Sessions Management & 5-Step Creation Flow
  if (activeSection === 'session') {
    return (
      <TeacherSessionsManager
        stages={platformConfig.stages}
        allGrades={allGrades}
        groups={bundle?.groups || []}
        sessions={bundle?.sessions || []}
        slots={bundle?.slots || []}
        students={bundle?.students || []}
        assignments={bundle?.assignments || []}
        trainings={bundle?.trainings || []}
        externalAssistantUrl={externalAiAssistantUrl}
        tutorialVideoUrl={tutorialVideoUrl}
        scope={sessionsScope}
        onBackToAdminHome={() =>
          setActiveSection(
            HOME_CARDS.length > 1 || currentAdmin?.isSuperAdmin ? 'home' : 'session'
          )
        }
        onRefreshBundle={loadAdminBundle}
      />
    );
  }

  // Standalone Full-Page Experience for Attendance & Homework System
  if (activeSection === 'attendance') {
    return (
      <TeacherAttendanceManager
        stages={platformConfig.stages}
        allGrades={allGrades}
        groups={bundle?.groups || []}
        slots={bundle?.slots || []}
        students={bundle?.students || []}
        attendanceRecords={bundle?.attendance || []}
        currentAdminName={currentAdmin?.name}
        scope={attendanceScope}
        onBackToAdminHome={() =>
          setActiveSection(
            HOME_CARDS.length > 1 || currentAdmin?.isSuperAdmin ? 'home' : 'attendance'
          )
        }
        onRefreshBundle={loadAdminBundle}
      />
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row"
    >
      {/* Mobile Drawer Overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Independent Teacher Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 right-0 z-50 w-72 lg:w-64 bg-white dark:bg-slate-900 border-l border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          mobileSidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" />
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-white">
                  لوحة التحكم
                </h1>
                <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold truncate max-w-[140px]">
                  {currentAdmin?.name || 'مستر حمادة معتوق'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-xs space-y-0.5">
            <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
              {currentAdmin?.name || 'مستر حمادة معتوق'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>{currentAdmin?.jobTitle || 'المسؤول العام'}</span>
              {currentAdmin?.isSuperAdmin && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold">
                  مسؤول عام
                </span>
              )}
            </div>
          </div>

          <nav className="flex flex-col gap-1 overflow-y-auto max-h-[calc(100vh-280px)] no-scrollbar">
            {(!currentAdmin || currentAdmin.isSuperAdmin || HOME_CARDS.length > 1) && (
              <button
                type="button"
                onClick={() => {
                  setActiveSection('home');
                  setMobileSidebarOpen(false);
                }}
                className={`min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2.5 cursor-pointer ${
                  activeSection === 'home'
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>الرئيسية</span>
              </button>
            )}

            {HOME_CARDS.map((card) => {
              const Icon = card.icon;
              const isActive = activeSection === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(card.id as AdminSectionId);
                    setMobileSidebarOpen(false);
                  }}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                    isActive
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{card.title}</span>
                  </div>
                  {card.id === 'access_requests' && pendingStudents.length > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        isActive ? 'bg-white text-teal-800' : 'bg-amber-500 text-white'
                      }`}
                    >
                      {pendingStudents.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setActiveSection('account_edit');
              setMobileSidebarOpen(false);
            }}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
              activeSection === 'account_edit'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>تعديل بيانات الحساب</span>
          </button>

          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-slate-500">المظهر</span>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>

          <button
            type="button"
            onClick={() => {
              if (onExit) {
                onExit();
              } else {
                setIsAuthenticated(false);
                setAuthPhase('gate');
                setCurrentAdmin(null);
              }
            }}
            className="min-h-[38px] w-full rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج من لوحة التحكم</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:mr-64 flex flex-col min-h-dvh">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-14 px-4 sm:px-8 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {activeSection !== 'home' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStudentForReview(null);
                  setActiveSection('home');
                }}
                className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                title="العودة للرئيسية"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {activeSection === 'home'
                ? 'الرئيسية'
                : activeSection === 'account_edit'
                ? 'تعديل بيانات الحساب'
                : activeSection === 'admins'
                ? 'المسؤولون'
                : HOME_CARDS.find((c) => c.id === activeSection)?.title}
            </span>

            {actionNotice && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                {actionNotice}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadAdminBundle();
                loadAdmins();
              }}
              disabled={isLoadingBundle || isLoadingAdmins}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isLoadingBundle || isLoadingAdmins ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">تحديث</span>
            </button>

            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6">
          {/* ==========================================
              1. الصفحة الرئيسية داخل لوحة التحكم
             ========================================== */}
          {activeSection === 'home' && (
            <div className="space-y-6">
              {/* Clean Greeting */}
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  أهلاً بك، {currentAdmin?.name || 'مستر حمادة معتوق'}
                </h2>
              </div>

              {/* Professional Search Bar (Compact on mobile, expanded on desktop) */}
              <div className="w-full sm:max-w-lg">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="بحث في أقسام لوحة التحكم..."
                    className="w-full h-10 sm:h-11 pr-10 pl-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-600 shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                    >
                      مسح
                    </button>
                  )}
                </div>
              </div>

              {/* Live Statistics Overview (Stat chips on Mobile, Chart expanded on Desktop) */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                      إجمالي الطلاب
                    </span>
                    <span className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {bundle?.students.length || 0}
                    </span>
                  </div>

                  {(currentAdmin?.isSuperAdmin || hasPermission('access_requests')) && (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                        قيد الانتظار
                      </span>
                      <span className="text-lg sm:text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        {pendingStudents.length}
                      </span>
                    </div>
                  )}

                  {(currentAdmin?.isSuperAdmin || hasPermission('sessions')) && (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                        الحصص
                      </span>
                      <span className="text-lg sm:text-xl font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                        {scopedSessionsList.length}
                      </span>
                    </div>
                  )}

                  {(currentAdmin?.isSuperAdmin || hasPermission('assignments')) && (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                        الواجبات
                      </span>
                      <span className="text-lg sm:text-xl font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                        {scopedAssignmentsList.length}
                      </span>
                    </div>
                  )}

                  {(currentAdmin?.isSuperAdmin || hasPermission('attendance')) && (
                    <div className="col-span-2 sm:col-span-1 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                        الحضور المسجل
                      </span>
                      <span className="text-lg sm:text-xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                        {bundle?.attendance.length || 0}
                      </span>
                    </div>
                  )}
                </div>

                {/* Desktop-only Activity Chart (Only for Super Admin or Multi-role) */}
                {(currentAdmin?.isSuperAdmin || HOME_CARDS.length > 1) && (
                  <div className="hidden sm:block p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                      <span>معدل النشاط الأسبوعي</span>
                      <span className="text-slate-400 font-normal">محدث تلقائيًا</span>
                    </div>
                    <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
                      {[
                        { day: 'السبت', val: 65 },
                        { day: 'الأحد', val: 80 },
                        { day: 'الإثنين', val: 45 },
                        { day: 'الثلاثاء', val: 90 },
                        { day: 'الأربعاء', val: 70 },
                        { day: 'الخميس', val: 85 },
                        { day: 'الجمعة', val: 40 },
                      ].map((item, idx) => (
                        <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end">
                          <div
                            className="w-full bg-teal-600/80 hover:bg-teal-600 rounded-lg transition-all"
                            style={{ height: `${item.val}%` }}
                          />
                          <span className="text-[10px] text-slate-400 font-medium">
                            {item.day}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Notifications / Recent Updates Section (Only for Super Admin or Access Requests Role) */}
              {(currentAdmin?.isSuperAdmin || hasPermission('access_requests')) && (
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      التحديثات والإشعارات
                    </h3>
                    {pendingStudents.length > 0 && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 font-bold">
                        {pendingStudents.length} طلبات جديدة
                      </span>
                    )}
                  </div>

                <div className="space-y-2 text-xs">
                  {pendingStudents.slice(0, 3).map((st) => (
                    <div
                      key={st.student.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {st.student.fullName}
                        </span>
                        <span className="text-slate-400 mx-1.5">•</span>
                        <span className="text-slate-500">طلب تسجيل حساب جديد</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudentForReview(st.student);
                          setStudentReviewStep(1);
                          setActiveSection('access_requests');
                        }}
                        className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                      >
                        مراجعة
                      </button>
                    </div>
                  ))}

                  {pendingStudents.length === 0 && (
                    <p className="text-slate-400 text-xs py-1">
                      لا توجد تنبيهات عاجلة في الوقت الحالي.
                    </p>
                  )}
                </div>
              </div>
            )}

              {/* Dashboard Sections */}
              <div>
                {/* Mobile View: Icon Grid */}
                <div className="grid grid-cols-3 sm:hidden gap-2.5">
                  {HOME_CARDS.filter((c) =>
                    c.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
                  ).map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setActiveSection(card.id as AdminSectionId)}
                        className={`p-3 rounded-2xl bg-white dark:bg-slate-900 border text-center flex flex-col items-center justify-center gap-2 cursor-pointer shadow-2xs relative ${
                          (card as any).isPrimary
                            ? 'border-teal-500/60 dark:border-teal-500/40'
                            : 'border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        {card.countBadge !== undefined && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                            {card.countBadge}
                          </span>
                        )}
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                            (card as any).isPrimary
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 leading-tight">
                          {card.title}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop View: Sleek Cards Grid (First card is General Settings, Second is Admins) */}
                <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {HOME_CARDS.filter((c) =>
                    c.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
                  ).map((card) => {
                    const Icon = card.icon;
                    const isPrimary = (card as any).isPrimary;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setActiveSection(card.id as AdminSectionId)}
                        className={`p-5 rounded-2xl bg-white dark:bg-slate-900 border text-right transition-all flex flex-col justify-between gap-4 cursor-pointer group shadow-2xs ${
                          isPrimary
                            ? 'border-teal-600/70 dark:border-teal-500/60 sm:col-span-2 lg:col-span-1 ring-1 ring-teal-500/20'
                            : 'border-slate-200/80 dark:border-slate-800 hover:border-teal-600/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                              isPrimary
                                ? 'bg-teal-700 text-white'
                                : 'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400'
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>

                          {card.countBadge !== undefined && (
                            <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                              {card.countBadge}
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                            {card.title}
                          </h3>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 w-full flex items-center justify-between text-xs font-bold text-teal-700 dark:text-teal-400">
                          <span>دخول</span>
                          <ArrowLeft className="w-4 h-4" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}



          {/* ==========================================
              3. التدريبات (منفصلة بالكامل عن الاختبارات — تدفق 3 خطوات)
             ========================================== */}
          {activeSection === 'trainings' && (
            <div className="space-y-5">
              {trViewMode === 'select_group' && (
                <HierarchySelectorWizard
                  title="إضافة تدريب"
                  stages={platformConfig.stages}
                  groups={bundle?.groups || []}
                  students={bundle?.students || []}
                  scope={trainingsScope}
                  initialSelection={{ stageId: trStageId, gradeId: trGradeId, groupId: trGroupId }}
                  onCancel={() => setTrViewMode('list')}
                  onComplete={({ stageId, gradeId, groupId }) => {
                    setTrStageId(stageId);
                    setTrGradeId(gradeId);
                    setTrGroupId(groupId);
                    setTrViewMode('form');
                  }}
                />
              )}

              {trViewMode === 'form' && (
                <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4 max-w-2xl mx-auto">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setTrViewMode('select_group')}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
                        title="تغيير المجموعة"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          تفاصيل التدريب
                        </h2>
                        <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                          {getStageTitle(trStageId)} · {getGradeTitle(trGradeId)} · {getGroupName(trGroupId)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTrViewMode('list')}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={trTitle}
                      onChange={(e) => setTrTitle(e.target.value)}
                      placeholder="عنوان التدريب"
                      className="sm:col-span-2 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />

                    <select
                      value={trBranch}
                      onChange={(e) => setTrBranch(e.target.value)}
                      className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      <option value="النحو">النحو</option>
                      <option value="البلاغة">البلاغة</option>
                      <option value="القراءة">القراءة</option>
                      <option value="الإملاء والقصّة">الإملاء والقصّة</option>
                      <option value="شامل">شامل</option>
                    </select>

                    <input
                      type="text"
                      value={trSubtitle}
                      onChange={(e) => setTrSubtitle(e.target.value)}
                      placeholder="وصف مختصر (اختياري)"
                      className="sm:col-span-2 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />

                    <input
                      type="number"
                      min={1}
                      value={trOrderIndex}
                      onChange={(e) => setTrOrderIndex(Number(e.target.value) || 1)}
                      placeholder="الترتيب"
                      className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>

                  {renderQuestionsEditor(trQuestions, setTrQuestions)}

                  <button
                    type="button"
                    onClick={async () => {
                      if (!trTitle.trim()) {
                        showToast('يرجى إدخال عنوان التدريب');
                        return;
                      }
                      const validQuestions = trQuestions
                        .filter((q) => q.question.trim())
                        .map((q) => ({
                          id: q.id,
                          question: q.question.trim(),
                          options: q.options.map(
                            (o, idx) => o.trim() || `اختيار ${idx + 1}`
                          ),
                          correctIndex: q.correctIndex,
                          explanation: q.explanation.trim() || 'إجابة صحيحة',
                        }));
                      await createTrainingNodeByTeacher({
                        gradeId: trGradeId,
                        groupId: trGroupId || undefined,
                        orderIndex: trOrderIndex,
                        nodeType: 'lesson',
                        title: trTitle.trim(),
                        subtitle: trSubtitle.trim() || trBranch,
                        branch: trBranch,
                        questionsCount: validQuestions.length,
                        questions: validQuestions,
                      });
                      setTrTitle('');
                      setTrSubtitle('');
                      setTrOrderIndex((prev) => prev + 1);
                      setTrQuestions([
                        {
                          id: `tq-${Date.now()}`,
                          question: '',
                          options: ['', '', '', ''],
                          correctIndex: 0,
                          explanation: '',
                        },
                      ]);
                      showToast('تم حفظ التدريب بنجاح');
                      setTrViewMode('list');
                      await loadAdminBundle();
                    }}
                    className="h-11 w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    حفظ التدريب
                  </button>
                </div>
              )}

              {trViewMode === 'list' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      التدريبات ({scopedTrainingsList.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTrViewMode('select_group')}
                      className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة تدريب</span>
                    </button>
                  </div>

                  {scopedTrainingsList.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500">
                      لا توجد تدريبات مضافة.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {scopedTrainingsList.map((tr) => {
                        const grpName = getGroupName(tr.groupId);
                        return (
                          <div
                            key={tr.id}
                            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold text-sm text-slate-900 dark:text-white">
                                  #{tr.orderIndex} — {tr.title}
                                </p>
                                {grpName && (
                                  <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 text-[11px] font-bold">
                                    {grpName}
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-500">
                                {getGradeTitle(tr.gradeId)} · {tr.branch} · {tr.sampleQuestions.length} سؤال
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTrainingNodeByTeacher(tr.id);
                                showToast('تم حذف التدريب');
                                await loadAdminBundle();
                              }}
                              className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ==========================================
              3.5 الاختبارات (منفصلة بالكامل عن التدريبات — تدفق 3 خطوات)
             ========================================== */}
          {activeSection === 'exams' && (
            <div className="space-y-5">
              {examViewMode === 'select_group' && (
                <HierarchySelectorWizard
                  title="إضافة اختبار"
                  stages={platformConfig.stages}
                  groups={bundle?.groups || []}
                  students={bundle?.students || []}
                  scope={examsScope}
                  initialSelection={{
                    stageId: examStageId,
                    gradeId: examGradeId,
                    groupId: examGroupId,
                  }}
                  onCancel={() => setExamViewMode('list')}
                  onComplete={({ stageId, gradeId, groupId }) => {
                    setExamStageId(stageId);
                    setExamGradeId(gradeId);
                    setExamGroupId(groupId);
                    setExamViewMode('form');
                  }}
                />
              )}

              {examViewMode === 'form' && (
                <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4 max-w-2xl mx-auto">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setExamViewMode('select_group')}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
                        title="تغيير المجموعة"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          تفاصيل الاختبار
                        </h2>
                        <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                          {getStageTitle(examStageId)} · {getGradeTitle(examGradeId)} · {getGroupName(examGroupId)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExamViewMode('list')}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      placeholder="عنوان الاختبار"
                      className="sm:col-span-2 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />

                    <select
                      value={examBranch}
                      onChange={(e) => setExamBranch(e.target.value)}
                      className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      <option value="شامل">شامل</option>
                      <option value="النحو">النحو</option>
                      <option value="البلاغة">البلاغة</option>
                      <option value="القراءة">القراءة</option>
                      <option value="الأدب والنصوص">الأدب والنصوص</option>
                    </select>

                    <select
                      value={examIsCumulative ? 'cumulative' : 'lesson'}
                      onChange={(e) => setExamIsCumulative(e.target.value === 'cumulative')}
                      className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      <option value="lesson">اختبار حصة / عادي</option>
                      <option value="cumulative">اختبار تراكمي</option>
                    </select>

                    <input
                      type="number"
                      min={5}
                      value={examDuration}
                      onChange={(e) => setExamDuration(Number(e.target.value) || 30)}
                      placeholder="المدة (دقيقة)"
                      className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />

                    <select
                      value={examStatus}
                      onChange={(e) => setExamStatus(e.target.value as 'available' | 'upcoming')}
                      className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      <option value="available">متاح الآن</option>
                      <option value="upcoming">مجدول قريبًا</option>
                    </select>
                  </div>

                  {examStatus === 'upcoming' && (
                    <input
                      type="text"
                      value={examScheduledDate}
                      onChange={(e) => setExamScheduledDate(e.target.value)}
                      placeholder="موعد الاختبار (مثال: الجمعة ٨ مساءً)"
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  )}

                  {renderQuestionsEditor(examQuestions, setExamQuestions)}

                  <button
                    type="button"
                    onClick={async () => {
                      if (!examTitle.trim()) {
                        showToast('يرجى إدخال عنوان الاختبار');
                        return;
                      }
                      const validQuestions = examQuestions
                        .filter((q) => q.question.trim())
                        .map((q) => ({
                          id: q.id,
                          question: q.question.trim(),
                          options: q.options.map(
                            (o, idx) => o.trim() || `اختيار ${idx + 1}`
                          ),
                          correctIndex: q.correctIndex,
                          explanation: q.explanation.trim() || 'إجابة صحيحة',
                        }));
                      await createExamByTeacher({
                        gradeId: examGradeId,
                        groupId: examGroupId || undefined,
                        title: examTitle.trim(),
                        branch: examBranch,
                        isCumulative: examIsCumulative,
                        durationMinutes: examDuration,
                        scheduledDate:
                          examStatus === 'available'
                            ? 'متاح الآن'
                            : examScheduledDate.trim() || 'قريبًا',
                        status: examStatus,
                        questions: validQuestions,
                      });
                      setExamTitle('');
                      setExamQuestions([
                        {
                          id: `eq-${Date.now()}`,
                          question: '',
                          options: ['', '', '', ''],
                          correctIndex: 0,
                          explanation: '',
                        },
                      ]);
                      showToast('تم حفظ الاختبار بنجاح');
                      setExamViewMode('list');
                      await loadAdminBundle();
                    }}
                    className="h-11 w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    حفظ الاختبار
                  </button>
                </div>
              )}

              {examViewMode === 'list' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      الاختبارات ({scopedExamsList.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setExamViewMode('select_group')}
                      className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة اختبار</span>
                    </button>
                  </div>

                  {scopedExamsList.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500">
                      لا توجد اختبارات مضافة.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {scopedExamsList.map((ex) => {
                        const grpName = getGroupName(ex.groupId);
                        return (
                          <div
                            key={ex.id}
                            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold text-sm text-slate-900 dark:text-white">
                                  {ex.title}
                                </p>
                                {grpName && (
                                  <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 text-[11px] font-bold">
                                    {grpName}
                                  </span>
                                )}
                                {ex.isCumulative && (
                                  <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                                    تراكمي
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-500">
                                {getGradeTitle(ex.gradeId)} · {ex.branch} · {ex.durationMinutes} دقيقة · {ex.sampleQuestions.length} سؤال
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteExamByTeacher(ex.id);
                                showToast('تم حذف الاختبار');
                                await loadAdminBundle();
                              }}
                              className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ==========================================
              4. الواجبات (لوحة الواجبات الموحدة: ناقص / جاهز / تم التسليم)
             ========================================== */}
          {activeSection === 'assignments' && (
            <TeacherAssignmentsManager
              stages={platformConfig.stages}
              allGrades={allGrades}
              groups={bundle?.groups || []}
              sessions={bundle?.sessions || []}
              assignments={bundle?.assignments || []}
              students={bundle?.students || []}
              scope={assignmentsScope}
              onRefreshBundle={loadAdminBundle}
              showToast={showToast}
            />
          )}

          {/* ==========================================
              5. المجموعات والمواعيد (Section 18 — Groups & Schedules Manager — Super Admin Only)
             ========================================== */}
          {activeSection === 'groups' && currentAdmin?.isSuperAdmin && (
            <TeacherGroupsManager
              platformConfig={platformConfig}
              bundle={bundle}
              onRefreshBundle={loadAdminBundle}
              showToast={showToast}
              onBackToAdminHome={() => setActiveSection('home')}
            />
          )}

          {/* ==========================================
              6. طلبات الدخول (الدفع أولاً + حسب المجموعة)
             ========================================== */}
          {activeSection === 'access_requests' && (
            <div className="space-y-5">
              {reqViewMode === 'select_group' ? (
                <HierarchySelectorWizard
                  title="طلبات الدخول (حسب المجموعة)"
                  stages={platformConfig.stages}
                  groups={bundle?.groups || []}
                  students={scopedAccessPaymentStudents}
                  scope={accessPaymentsScope}
                  initialSelection={reqSelectedGroup || undefined}
                  onCancel={() => setReqViewMode('list')}
                  onComplete={(sel) => {
                    setReqSelectedGroup(sel);
                    setReqViewMode('list');
                  }}
                />
              ) : selectedStudentForReview ? (
                /* Detailed Student Review View (Password is NEVER shown) */
                <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 max-w-2xl mx-auto">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStudentForReview(null);
                        setConfirmDeleteReqId(null);
                      }}
                      className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowRight className="w-4 h-4" />
                      <span>رجوع للقائمة</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold ${
                          selectedStudentForReview.subscriptionPaid
                            ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {selectedStudentForReview.subscriptionPaid ? 'مدفوع ومؤكد' : 'بانتظار تأكيد الدفع'}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-xl text-xs font-bold ${
                          selectedStudentForReview.accountStatus === 'approved'
                            ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                            : selectedStudentForReview.accountStatus === 'rejected'
                            ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {selectedStudentForReview.accountStatus === 'approved'
                          ? 'مقبول'
                          : selectedStudentForReview.accountStatus === 'rejected'
                          ? 'مرفوض'
                          : 'قيد الانتظار'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                      {selectedStudentForReview.avatarUrl ? (
                        <img
                          src={selectedStudentForReview.avatarUrl}
                          alt={selectedStudentForReview.fullName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <User className="w-7 h-7 text-slate-400" />
                      )}
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {selectedStudentForReview.fullName}
                      </h2>
                      <p className="text-xs text-teal-700 dark:text-teal-400 font-semibold mt-0.5">
                        {selectedStudentForReview.attendanceType === 'in_person'
                          ? 'حضوري مع المدرس'
                          : 'أونلاين'}
                        {' · '}
                        {getGroupName(selectedStudentForReview.groupId || selectedStudentForReview.sessionSlotId) || 'غير مسجل بمجموعة'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2" aria-label="خطوات مراجعة بيانات الطالب">
                    {(['بيانات التواصل', 'المجموعة والدراسة', 'قرار الطلب'] as const).map((label, index) => {
                      const number = (index + 1) as 1 | 2 | 3;
                      return (
                        <button key={label} type="button" onClick={() => setStudentReviewStep(number)} className={`min-h-11 rounded-xl px-2 text-[11px] sm:text-xs font-bold transition ${studentReviewStep === number ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'}`}>
                          <span className="me-1 opacity-70">{number}.</span>{label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => copyReviewText([
                      `اسم الطالب: ${selectedStudentForReview.fullName}`,
                      `هاتف الطالب: ${selectedStudentForReview.phone}`,
                      `هاتف ولي الأمر: ${selectedStudentForReview.parentPhone}`,
                      `المرحلة والصف: ${getStageTitle(selectedStudentForReview.stageId)} — ${getGradeTitle(selectedStudentForReview.gradeId)}`,
                      `المجموعة: ${getGroupName(selectedStudentForReview.groupId || selectedStudentForReview.sessionSlotId) || 'غير مسجل'}`,
                      `الحضور: ${selectedStudentForReview.attendanceType === 'in_person' ? 'حضوري' : 'أونلاين'}`,
                    ].join('\n'), 'تم نسخ بيانات الطالب كاملة')}
                    className="min-h-10 w-full rounded-xl border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-200 text-xs font-bold inline-flex items-center justify-center gap-2"
                  >
                    <Copy className="h-4 w-4" /> نسخ بيانات الطالب كاملة
                  </button>

                  {studentReviewStep === 1 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                        <span className="text-slate-400">رقم موبايل الطالب</span>
                        <div className="flex items-center justify-between gap-2">
                          <p dir="ltr" className="font-mono font-bold text-sm text-right text-slate-900 dark:text-white">{selectedStudentForReview.phone}</p>
                          <button type="button" onClick={() => copyReviewText(selectedStudentForReview.phone, 'تم نسخ رقم الطالب')} className="p-2 rounded-lg bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300"><Copy className="w-4 h-4" /></button>
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                        <span className="text-slate-400">رقم موبايل ولي الأمر</span>
                        <div className="flex items-center justify-between gap-2">
                          <p dir="ltr" className="font-mono font-bold text-sm text-right text-slate-900 dark:text-white">{selectedStudentForReview.parentPhone}</p>
                          <button type="button" onClick={() => copyReviewText(selectedStudentForReview.parentPhone, 'تم نسخ رقم ولي الأمر')} className="p-2 rounded-lg bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300"><Copy className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </div>
                  )}

                  {studentReviewStep === 2 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1"><span className="text-slate-400">المرحلة والصف</span><p className="font-bold text-slate-900 dark:text-white">{getStageTitle(selectedStudentForReview.stageId)} — {getGradeTitle(selectedStudentForReview.gradeId)}</p></div>
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1"><span className="text-slate-400">المجموعة</span><p className="font-bold text-indigo-700 dark:text-indigo-400">{getGroupName(selectedStudentForReview.groupId || selectedStudentForReview.sessionSlotId) || 'غير مسجل'}</p></div>
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1"><span className="text-slate-400">النوع</span><p className="font-bold text-slate-900 dark:text-white">{selectedStudentForReview.gender === 'female' ? 'أنثى' : 'ذكر'}</p></div>
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1"><span className="text-slate-400">تاريخ التسجيل</span><p className="font-bold text-slate-900 dark:text-white">{selectedStudentForReview.joinedAt}</p></div>
                    </div>
                  )}

                  {studentReviewStep === 2 && selectedStudentForReview.bio && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                      <span className="text-slate-400">النبذة الشخصية</span>
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                        {selectedStudentForReview.bio}
                      </p>
                    </div>
                  )}

                  {studentReviewStep === 3 && showAccessRejectionForm && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900 dark:bg-rose-950/30 space-y-3">
                      <label className="block text-sm font-bold text-rose-900 dark:text-rose-200">سبب رفض طلب الدخول</label>
                      <textarea value={accessRejectionReason} onChange={(event) => setAccessRejectionReason(event.target.value)} rows={3} maxLength={500} placeholder="اكتب سببًا واضحًا يظهر للطالب عند التحقق من حالة الحساب" className="w-full rounded-xl border border-rose-200 bg-white p-3 text-sm dark:border-rose-800 dark:bg-slate-900" />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowAccessRejectionForm(false)} className="min-h-10 rounded-xl bg-white px-4 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-200">إلغاء</button>
                        <button type="button" disabled={!accessRejectionReason.trim()} onClick={async () => {
                          await updateStudentStatusByTeacher(selectedStudentForReview.id, 'rejected', accessRejectionReason.trim());
                          setSelectedStudentForReview({ ...selectedStudentForReview, accountStatus: 'rejected', rejectionReason: accessRejectionReason.trim() });
                          setShowAccessRejectionForm(false);
                          showToast(`تم رفض حساب ${selectedStudentForReview.fullName} مع توضيح السبب`);
                          await loadAdminBundle();
                        }} className="min-h-10 rounded-xl bg-rose-700 px-4 text-xs font-bold text-white disabled:opacity-50">تأكيد الرفض</button>
                      </div>
                    </div>
                  )}

                  {studentReviewStep < 3 ? (
                    <div className="flex justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                      {studentReviewStep === 2 && <button type="button" onClick={() => setStudentReviewStep(1)} className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-600 dark:text-slate-200">السابق</button>}
                      <button type="button" onClick={() => setStudentReviewStep((studentReviewStep + 1) as 2 | 3)} className="min-h-11 ms-auto rounded-xl bg-teal-700 px-6 text-sm font-bold text-white">{studentReviewStep === 1 ? 'التالي: المجموعة والدراسة' : 'التالي: قرار الطلب'}</button>
                    </div>
                  ) : (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateStudentStatusByTeacher(
                          selectedStudentForReview.id,
                          'approved'
                        );
                        setSelectedStudentForReview({
                          ...selectedStudentForReview,
                          accountStatus: 'approved',
                        });
                        showToast(`تمت الموافقة على حساب ${selectedStudentForReview.fullName}`);
                        await loadAdminBundle();
                      }}
                      className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        موافقة على الحساب
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        setShowAccessRejectionForm(true);
                        setAccessRejectionReason('');
                      }}
                      className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>رفض الطلب</span>
                    </button>

                    {confirmDeleteReqId === selectedStudentForReview.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteStudentByTeacher(selectedStudentForReview.id);
                          setSelectedStudentForReview(null);
                          setConfirmDeleteReqId(null);
                          showToast(`تم حذف حساب ${selectedStudentForReview.fullName} نهائيًا`);
                          await loadAdminBundle();
                        }}
                        className="h-11 rounded-xl bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>تأكيد الحذف النهائي</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReqId(selectedStudentForReview.id)}
                        className="h-11 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/50 text-slate-700 hover:text-rose-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4 text-rose-600" />
                        <span>حذف نهائي</span>
                      </button>
                    )}
                  </div>
                  )}
                </div>
              ) : (
                /* List of Student Access Requests */
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        طلبات الدخول ({pendingStudents.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setReqViewMode('select_group')}
                        className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>طلبات الدخول (حسب المجموعة)</span>
                      </button>
                      {reqSelectedGroup && (
                        <button
                          type="button"
                          onClick={() => setReqSelectedGroup(null)}
                          className="h-9 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{getGroupName(reqSelectedGroup.groupId) || 'مجموعة محددة'}</span>
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      {[
                        {
                          id: 'pending_approval',
                          label: `قيد الانتظار (${pendingStudents.length})`,
                        },
                        { id: 'approved', label: 'المقبولون' },
                        { id: 'rejected', label: 'المرفوضون' },
                        { id: 'all', label: 'الكل' },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setRequestsFilter(tab.id as any)}
                          className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            requestsFilter === tab.id
                              ? 'bg-teal-700 text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(() => {
                    const filteredRequests = scopedAccessPaymentStudents.filter(({ student }) => {
                      const matchesStatus =
                        requestsFilter === 'all'
                          ? true
                          : student.accountStatus === requestsFilter;
                      const matchesGroup = reqSelectedGroup
                        ? (student.groupId || student.sessionSlotId) === reqSelectedGroup.groupId
                        : true;
                      return matchesStatus && matchesGroup;
                    });

                    if (filteredRequests.length === 0) {
                      return (
                        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500">
                          لا توجد طلبات مطابقة حاليًا.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-3">
                        {filteredRequests.map(({ student }) => {
                          const grpName = getGroupName(student.groupId || student.sessionSlotId);
                          return (
                            <div
                              key={student.id}
                              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                              <div
                                onClick={() => { setSelectedStudentForReview(student); setStudentReviewStep(1); }}
                                className="flex items-start gap-3 cursor-pointer flex-1"
                              >
                                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                                  {student.avatarUrl ? (
                                    <img
                                      src={student.avatarUrl}
                                      alt={student.fullName}
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                    />
                                  ) : (
                                    <User className="w-5 h-5 text-slate-400" />
                                  )}
                                </div>

                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-400">
                                      {student.fullName}
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                                      {grpName || 'غير مسجل بمجموعة'}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                        student.subscriptionPaid
                                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                      }`}
                                    >
                                      {student.subscriptionPaid ? 'مدفوع' : 'بانتظار الدفع'}
                                    </span>
                                  </div>

                                  <p className="text-xs text-teal-700 dark:text-teal-400 font-semibold">
                                    {getStageTitle(student.stageId)} — {getGradeTitle(student.gradeId)}
                                  </p>

                                  <p className="text-xs text-slate-500">
                                    هاتف الطالب:{' '}
                                    <span dir="ltr" className="font-mono font-bold">
                                      {student.phone}
                                    </span>{' '}
                                    · ولي الأمر:{' '}
                                    <span dir="ltr" className="font-mono font-bold">
                                      {student.parentPhone}
                                    </span>
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => { setSelectedStudentForReview(student); setStudentReviewStep(1); }}
                                  className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  عرض
                                </button>

                                {!student.subscriptionPaid && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFocusedPaymentStudentId(student.id);
                                      setPaySelectedGroup(null);
                                      setPaymentSubTab('requests');
                                      setPaymentFilter('all');
                                      setActiveSection('payment_requests');
                                    }}
                                    className="h-9 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold cursor-pointer"
                                  >
                                    تأكيد الدفع أولاً
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!student.subscriptionPaid) {
                                      setFocusedPaymentStudentId(student.id);
                                      setPaySelectedGroup(null);
                                      setPaymentSubTab('requests');
                                      setPaymentFilter('all');
                                      setActiveSection('payment_requests');
                                      showToast('تم توجيهك لطلب الدفع لمراجعته وتأكيده أولاً');
                                      return;
                                    }
                                    await updateStudentStatusByTeacher(student.id, 'approved');
                                    showToast(`تمت الموافقة على ${student.fullName}`);
                                    await loadAdminBundle();
                                  }}
                                  className={`h-9 px-3 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                    student.subscriptionPaid
                                      ? 'bg-emerald-600 hover:bg-emerald-700'
                                      : 'bg-amber-600 hover:bg-amber-700'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{student.subscriptionPaid ? 'موافقة' : 'مراجعة الدفع'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={async () => {
                                    await updateStudentStatusByTeacher(student.id, 'rejected');
                                    showToast(`تم رفض وحظر ${student.fullName}`);
                                    await loadAdminBundle();
                                  }}
                                  className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>رفض</span>
                                </button>

                                {confirmDeleteReqId === student.id ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteStudentByTeacher(student.id);
                                      setConfirmDeleteReqId(null);
                                      showToast(`تم حذف حساب ${student.fullName} نهائيًا`);
                                      await loadAdminBundle();
                                    }}
                                    className="h-9 px-2.5 rounded-xl bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>تأكيد الحذف</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteReqId(student.id)}
                                    className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 dark:bg-slate-800 dark:hover:bg-rose-950/40 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    title="حذف الحساب نهائيًا"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                    <span>حذف</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          )}

          {/* ==========================================
              7. طلبات وإعدادات الدفع (صور الإيصالات + حسب المجموعة + حذف)
             ========================================== */}
          {activeSection === 'payment_requests' && (
            <div className="space-y-6">
              {payViewMode === 'select_group' ? (
                <HierarchySelectorWizard
                  title="إدارة المدفوعات (حسب المجموعة)"
                  stages={platformConfig.stages}
                  groups={bundle?.groups || []}
                  students={scopedAccessPaymentStudents}
                  scope={accessPaymentsScope}
                  initialSelection={paySelectedGroup || undefined}
                  onCancel={() => setPayViewMode('list')}
                  onComplete={(sel) => {
                    setPaySelectedGroup(sel);
                    setPayViewMode('list');
                  }}
                />
              ) : (
                <>
                  {/* Header with Sub-tabs */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <CreditCard className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                        <span>إدارة المدفوعات والاشتراكات</span>
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {paymentSubTab === 'requests' && (
                        <button
                          type="button"
                          onClick={() => setPayViewMode('select_group')}
                          className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>إدارة المدفوعات (حسب المجموعة)</span>
                        </button>
                      )}

                      <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => setPaymentSubTab('requests')}
                          className={`h-9 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                            paymentSubTab === 'requests'
                              ? 'bg-teal-700 text-white shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Wallet className="w-4 h-4" />
                          <span>طلبات الدفع</span>
                          {scopedAccessPaymentStudents.filter((s) => (s.student.paymentMethod || s.student.paymentReference) && !s.student.subscriptionPaid).length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                              {scopedAccessPaymentStudents.filter((s) => (s.student.paymentMethod || s.student.paymentReference) && !s.student.subscriptionPaid).length}
                            </span>
                          )}
                        </button>

                        {currentAdmin?.isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => setPaymentSubTab('settings')}
                            className={`h-9 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                              paymentSubTab === 'settings'
                                ? 'bg-teal-700 text-white shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <Settings className="w-4 h-4" />
                            <span>إعدادات الدفع</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* TAB 1: طلبات الدفع (Payment Requests List) */}
                  {(paymentSubTab === 'requests' || !currentAdmin?.isSuperAdmin) && (
                    <div className="space-y-4">
                      {focusedPaymentStudentId && (
                        <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-teal-800 dark:text-teal-200">
                            طلب الدفع المحول من طلبات الدخول — قم بمراجعة الإيصال وتأكيد الدفع ثم ارجع لطلبات الدخول
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedPaymentStudentId(null);
                                setActiveSection('access_requests');
                              }}
                              className="h-8 px-3 rounded-lg bg-teal-700 text-white font-bold cursor-pointer"
                            >
                              رجوع لطلبات الدخول
                            </button>
                            <button
                              type="button"
                              onClick={() => setFocusedPaymentStudentId(null)}
                              className="h-8 px-2 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              إغلاق
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Filters Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            تصفية الطلبات:
                          </span>
                          {paySelectedGroup && (
                            <button
                              type="button"
                              onClick={() => setPaySelectedGroup(null)}
                              className="h-8 px-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <span>{getGroupName(paySelectedGroup.groupId) || 'مجموعة محددة'}</span>
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                          {[
                            { id: 'pending', label: 'في انتظار التأكيد' },
                            { id: 'paid', label: 'تم الدفع' },
                            { id: 'rejected', label: 'المرفوضون' },
                            { id: 'all', label: 'الكل' },
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setPaymentFilter(f.id as any)}
                              className={`h-7.5 px-3 rounded-lg font-semibold transition-all cursor-pointer ${
                                paymentFilter === f.id
                                  ? 'bg-teal-700 text-white'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Payment Requests Cards */}
                      {(() => {
                        const filtered = scopedAccessPaymentStudents
                          .filter(({ student }) => {
                            if (focusedPaymentStudentId && student.id === focusedPaymentStudentId) {
                              return true;
                            }
                            if (
                              paySelectedGroup &&
                              (student.groupId || student.sessionSlotId) !== paySelectedGroup.groupId
                            ) {
                              return false;
                            }
                            const request = (bundle?.paymentRequests || []).find((item) => item.studentId === student.id);
                            if (paymentFilter === 'pending') {
                              return request
                                ? request.status === 'pending_review' || request.status === 'resubmit_needed'
                                : Boolean((student.paymentMethod || student.paymentReference) && !student.subscriptionPaid);
                            }
                            if (paymentFilter === 'paid') {
                              return request ? request.status === 'approved' : Boolean(student.subscriptionPaid);
                            }
                            if (paymentFilter === 'rejected') {
                              return request ? request.status === 'rejected' : student.accountStatus === 'rejected';
                            }
                            return Boolean(
                              student.paymentMethod || student.paymentReference || student.subscriptionPaid
                            );
                          })
                          .sort((a, b) => {
                            if (focusedPaymentStudentId) {
                              if (a.student.id === focusedPaymentStudentId) return -1;
                              if (b.student.id === focusedPaymentStudentId) return 1;
                            }
                            return 0;
                          });

                        if (filtered.length === 0) {
                          return (
                            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center space-y-3">
                              <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
                                <Wallet className="w-6 h-6" />
                              </div>
                              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                لا توجد طلبات دفع مطابقة حاليًا
                              </p>
                            </div>
                          );
                        }

                        return (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filtered.map(({ student }) => {
                              const isPaid = Boolean(student.subscriptionPaid);
                              const isFocused = focusedPaymentStudentId === student.id;
                              const grpName = getGroupName(student.groupId || student.sessionSlotId);
                              const payReq = (bundle?.paymentRequests || []).find(
                                (pr) => pr.studentId === student.id
                              );
                              const isRejected = payReq ? payReq.status === 'rejected' : student.accountStatus === 'rejected';
                              const isReceiptExpanded = expandedReceiptId === student.id;

                              return (
                                <div
                                  key={student.id}
                                  className={`p-5 rounded-2xl bg-white dark:bg-slate-900 border space-y-3.5 relative overflow-hidden ${
                                    isFocused
                                      ? 'border-teal-600 ring-2 ring-teal-500/30'
                                      : 'border-slate-200/80 dark:border-slate-800'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                      <div className="w-11 h-11 rounded-full bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 font-bold flex items-center justify-center text-sm border border-teal-200/60 dark:border-teal-800/60 shrink-0">
                                        {student.fullName.slice(0, 1)}
                                      </div>
                                      <div>
                                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                          {student.fullName}
                                        </h3>
                                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                          <span className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                                            {getGradeTitle(student.gradeId)}
                                          </span>
                                          {grpName && (
                                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                              {grpName}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <span
                                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold shrink-0 ${
                                        isPaid
                                          ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                          : isRejected
                                          ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                          : 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                      }`}
                                    >
                                      {payReq?.status === 'resubmit_needed'
                                        ? 'مطلوب إثبات جديد'
                                        : isPaid
                                        ? 'الدفع مقبول'
                                        : isRejected
                                        ? 'الدفع مرفوض'
                                        : 'قيد مراجعة الدفع'}
                                    </span>
                                  </div>

                                  {/* Details Grid */}
                                  <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                                    <div>
                                      <span className="text-slate-500 block">وسيلة الدفع:</span>
                                      <span className="font-bold text-slate-800 dark:text-slate-200">
                                        {student.paymentMethod === 'vodafone'
                                          ? 'فودافون كاش'
                                          : student.paymentMethod === 'instapay'
                                          ? 'إنستا باي'
                                          : student.paymentMethod === 'code'
                                          ? 'كود شحن / سنتر'
                                          : student.paymentMethod || 'تحويل نقدي'}
                                      </span>
                                    </div>

                                    <div>
                                      <span className="text-slate-500 block">رقم التحويل / المرجع:</span>
                                      <span dir="ltr" className="font-mono font-bold text-teal-700 dark:text-teal-400 text-right block">
                                        {payReq?.senderNumber || student.paymentReference || 'غير مسجل'}
                                      </span>
                                    </div>

                                    <div>
                                      <span className="text-slate-500 block">موبايل الطالب:</span>
                                      <span dir="ltr" className="font-mono font-bold text-right block">
                                        {student.phone}
                                      </span>
                                    </div>

                                    <div>
                                      <span className="text-slate-500 block">موبايل ولي الأمر:</span>
                                      <span dir="ltr" className="font-mono font-bold text-right block">
                                        {student.parentPhone}
                                      </span>
                                    </div>

                                    {payReq && payReq.amount > 0 && (
                                      <div className="col-span-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between">
                                        <span className="text-slate-500">المبلغ المرسل:</span>
                                        <span className="font-bold text-teal-700 dark:text-teal-400">
                                          {payReq.amount} ج.م
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  {/* Transfer Receipt Image */}
                                  {payReq?.proofImageUrl && (
                                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                                          <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                                          <span>صورة إيصال التحويل</span>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedReceiptId(isReceiptExpanded ? null : student.id)
                                          }
                                          className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                                        >
                                          {isReceiptExpanded ? 'تصغير' : 'تكبير الإيصال'}
                                        </button>
                                      </div>
                                      <img
                                        src={payReq.proofImageUrl}
                                        alt="إيصال التحويل"
                                        onClick={() =>
                                          setExpandedReceiptId(isReceiptExpanded ? null : student.id)
                                        }
                                        className={`w-full rounded-lg object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer transition-all ${
                                          isReceiptExpanded ? 'max-h-[460px]' : 'max-h-40 object-cover'
                                        }`}
                                      />
                                    </div>
                                  )}

                                  {/* Action Buttons */}
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {!isPaid && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          if (payReq) {
                                            await updatePaymentRequestStatusByTeacher({ requestId: payReq.id, studentId: student.id, status: 'approved' });
                                          } else {
                                            await updateStudentPaymentStatusByTeacher(student.id, true);
                                          }
                                          showToast(`تم اعتماد دفع ${student.fullName}؛ حالة قبول الحساب مستقلة`);
                                          await loadAdminBundle();
                                        }}
                                        className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                      >
                                        <CheckCircle2 className="w-4 h-4" />
                                        <span>تأكيد الدفع</span>
                                      </button>
                                    )}

                                    {isPaid && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await updateStudentPaymentStatusByTeacher(student.id, false);
                                          showToast(`تم إلغاء تأكيد دفع ${student.fullName}`);
                                          await loadAdminBundle();
                                        }}
                                        className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                                      >
                                        إلغاء التأكيد
                                      </button>
                                    )}

                                    {!isRejected && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPaymentDecisionTarget(student.id);
                                          setPaymentDecisionReason('');
                                        }}
                                        className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>رفض / إثبات جديد</span>
                                      </button>
                                    )}

                                    {payReq && (
                                      <button type="button" onClick={async () => {
                                        const note = 'تم تمديد مهلة انتظار مراجعة الدفع.';
                                        await updatePaymentRequestStatusByTeacher({ requestId: payReq.id, studentId: student.id, status: 'pending_review', rejectionReason: note });
                                        showToast(`تم مد مهلة الانتظار لـ ${student.fullName}`);
                                        await loadAdminBundle();
                                      }} className="h-9 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-semibold cursor-pointer">
                                        مد مهلة الانتظار
                                      </button>
                                    )}

                                    <a
                                      href={`https://wa.me/20${student.phone.replace(/^0+/, '')}?text=${encodeURIComponent(
                                        `السلام عليكم يا ${student.fullName}، بخصوص طلب اشتراكك على منصة النبراس مع مستر حمادة معتوق...`
                                      )}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                                    >
                                      <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>واتساب</span>
                                    </a>

                                    {confirmDeletePayId === student.id ? (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await deleteStudentByTeacher(student.id);
                                          setConfirmDeletePayId(null);
                                          showToast(`تم حذف ${student.fullName} نهائيًا`);
                                          await loadAdminBundle();
                                        }}
                                        className="h-9 px-3 rounded-xl bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>تأكيد الحذف</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeletePayId(student.id)}
                                        className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-rose-600 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                        title="حذف الحساب نهائيًا"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>حذف</span>
                                      </button>
                                    )}
                                  </div>
                                  {paymentDecisionTarget === student.id && payReq && (
                                    <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3 dark:border-rose-900 dark:bg-rose-950/30 space-y-2.5">
                                      <label className="block text-xs font-bold text-rose-800 dark:text-rose-200">سبب القرار الذي سيظهر للطالب</label>
                                      <textarea value={paymentDecisionReason} onChange={(event) => setPaymentDecisionReason(event.target.value)} rows={2} maxLength={500} placeholder="مثال: صورة الإيصال غير واضحة أو المبلغ غير مطابق" className="w-full rounded-lg border border-rose-200 bg-white p-2.5 text-xs dark:border-rose-800 dark:bg-slate-900" />
                                      <div className="flex flex-wrap gap-2">
                                        <button type="button" disabled={!paymentDecisionReason.trim()} onClick={async () => {
                                          await updatePaymentRequestStatusByTeacher({ requestId: payReq.id, studentId: student.id, status: 'rejected', rejectionReason: paymentDecisionReason.trim() });
                                          setPaymentDecisionTarget(null);
                                          showToast('تم رفض إثبات الدفع مع توضيح السبب');
                                          await loadAdminBundle();
                                        }} className="min-h-9 rounded-lg bg-rose-700 px-3 text-xs font-bold text-white disabled:opacity-50">رفض الدفع</button>
                                        <button type="button" disabled={!paymentDecisionReason.trim()} onClick={async () => {
                                          await updatePaymentRequestStatusByTeacher({ requestId: payReq.id, studentId: student.id, status: 'resubmit_needed', rejectionReason: paymentDecisionReason.trim() });
                                          setPaymentDecisionTarget(null);
                                          showToast('تم طلب إثبات دفع جديد');
                                          await loadAdminBundle();
                                        }} className="min-h-9 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white disabled:opacity-50">طلب إثبات جديد</button>
                                        <button type="button" onClick={() => setPaymentDecisionTarget(null)} className="min-h-9 rounded-lg bg-white px-3 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-200">إلغاء</button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </>
              )}

              {/* TAB 2: إعدادات الدفع والواجهة ومعاينة البريفيو (Payment Settings & Live Preview) */}
              {payViewMode !== 'select_group' && paymentSubTab === 'settings' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left Column (Settings Controls): 7 cols */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* 1. إعداد الواجهة */}
                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center justify-center">
                          ١
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          إعداد الواجهة والرسوم
                        </h3>
                      </div>

                      {/* رسوم تشغيل المنصة */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          رسوم تشغيل المنصة أو الاشتراك (ج.م)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            value={payFee}
                            onChange={(e) => setPayFee(e.target.value)}
                            placeholder="200"
                            className="w-full h-11 px-4 pr-12 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-teal-700 dark:text-teal-400 focus:outline-none"
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                            ج.م
                          </span>
                        </div>
                      </div>

                      {/* رسالة المستر للطلاب */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            رسالة المستر للطلاب في واجهة الدفع (تُعرض بتأثير الكتابة الحية)
                          </label>
                          <span className="text-[11px] text-teal-700 dark:text-teal-400 font-medium">
                            تفاعلية
                          </span>
                        </div>

                        <textarea
                          rows={3}
                          value={payMessage}
                          onChange={(e) => setPayMessage(e.target.value)}
                          placeholder="اكتب الرسالة التوجيهية للطلاب..."
                          className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none resize-none"
                        />

                        {/* Quick Message Templates */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                          <span className="text-[11px] text-slate-500 font-medium">نماذج سريعة:</span>
                          <button
                            type="button"
                            onClick={() => {
                              setPayMessage(
                                'أهلًا بك يا بطل في منصة النبراس! لتفعيل حسابك ومتابعة أقوى شروحات وتدريبات اللغة العربية مع مستر حمادة معتوق، يرجى تحويل رسوم الاشتراك عبر فودافون كاش على الرقم 01114711585 ثم إدخال رقم العملية للتأكيد.'
                              );
                              setPayPreviewKey((k) => k + 1);
                            }}
                            className="h-6.5 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-200 cursor-pointer"
                          >
                            فودافون كاش
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPayMessage(
                                'مرحبًا بك! لتفعيل حسابك وبدء الحصص، يمكنك سداد رسوم تشغيل المنصة عبر إنستا باي إلى hamada-moatouk@instapay أو زيارة مقر السنتر لاستلام كود الشحن المباشر.'
                              );
                              setPayPreviewKey((k) => k + 1);
                            }}
                            className="h-6.5 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-200 cursor-pointer"
                          >
                            إنستا باي / السنتر
                          </button>
                        </div>
                      </div>

                      {/* أرقام الحسابات */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            رقم محفظة فودافون كاش
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={payVodafoneNumber}
                            onChange={(e) => setPayVodafoneNumber(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            معرف إنستا باي (InstaPay)
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={payInstapayHandle}
                            onChange={(e) => setPayInstapayHandle(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 2. تشغيلها ومواعيد العمل */}
                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center justify-center">
                          ٢
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          تشغيل الواجهة ومواعيد العمل
                        </h3>
                      </div>

                      {/* Mode selector */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                          حالة تشغيل واجهة الدفع عند تسجيل الطالب
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'always', label: 'مفعلة دائمًا' },
                            { id: 'scheduled', label: 'مجدولة بوقت' },
                            { id: 'disabled', label: 'متوقفة حاليًا' },
                          ].map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setPayMode(mode.id as any)}
                              className={`h-10 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                payMode === mode.id
                                  ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Scheduled inputs */}
                      {payMode === 'scheduled' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-800/60">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              تاريخ ووقت بدء التشغيل
                            </label>
                            <input
                              type="datetime-local"
                              value={payStartDate}
                              onChange={(e) => setPayStartDate(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              تاريخ ووقت إيقاف التشغيل
                            </label>
                            <input
                              type="datetime-local"
                              value={payEndDate}
                              onChange={(e) => setPayEndDate(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            />
                          </div>
                        </div>
                      )}

                      {/* Target student type */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                          الفئة المستهدفة بالدفع
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setPayTarget('all')}
                            className={`h-9.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                              payTarget === 'all'
                                ? 'bg-teal-50 dark:bg-teal-950/80 border-teal-600 text-teal-800 dark:text-teal-200 font-bold'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            جميع الطلاب (حضوري وأونلاين)
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayTarget('online_only')}
                            className={`h-9.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                              payTarget === 'online_only'
                                ? 'bg-teal-50 dark:bg-teal-950/80 border-teal-600 text-teal-800 dark:text-teal-200 font-bold'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            طلاب الأونلاين فقط (المجربون)
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Save Button */}
                    <button
                      type="button"
                      disabled={isSavingPaySettings}
                      onClick={async () => {
                        setIsSavingPaySettings(true);
                        try {
                          await Promise.all([
                            savePlatformSettingInDb('payment_fee', payFee.trim() || '200'),
                            savePlatformSettingInDb('payment_mode', payMode),
                            savePlatformSettingInDb('payment_target', payTarget),
                            savePlatformSettingInDb('payment_start_date', payStartDate),
                            savePlatformSettingInDb('payment_end_date', payEndDate),
                            savePlatformSettingInDb('payment_custom_message', payMessage.trim()),
                            savePlatformSettingInDb('payment_vodafone', payVodafoneNumber.trim()),
                            savePlatformSettingInDb('payment_instapay', payInstapayHandle.trim()),
                            savePlatformSettingInDb('subscription_default_fee', payFee.trim() || '200'),
                            savePlatformSettingInDb('future_payment_enabled', payMode === 'always' ? 'true' : 'false'),
                          ]);
                          showToast('تم حفظ كافة إعدادات الدفع بنجاح في قاعدة البيانات');
                          setPayPreviewKey((k) => k + 1);
                          await loadAdminBundle();
                        } catch {
                          showToast('حدث خطأ أثناء حفظ الإعدادات');
                        } finally {
                          setIsSavingPaySettings(false);
                        }
                      }}
                      className="min-h-[48px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isSavingPaySettings ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جاري الحفظ في قاعدة البيانات...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>حفظ إعدادات الدفع في قاعدة البيانات</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Right Column (Live Preview with Typewriter Effect): 5 cols */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        <span>معاينة حية لواجهة الطالب (Live Preview)</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPayPreviewKey((k) => k + 1)}
                        className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-teal-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        title="إعادة تشغيل تأثير الكتابة"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>إعادة الكتابة</span>
                      </button>
                    </div>

                    {/* Simulated Student Device / Modal Card */}
                    <div
                      key={payPreviewKey}
                      className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-500/40 dark:border-teal-500/30 shadow-lg space-y-4 text-right"
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 text-[11px] font-bold border border-teal-200 dark:border-teal-800">
                          باقة اللغة العربية — مستر حمادة معتوق
                        </span>
                        <span className="text-xs font-bold text-slate-400">
                          خطوة التفعيل
                        </span>
                      </div>

                      <div>
                        <h4 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                          رسوم تشغيل المنصة
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          تفعيل العضوية والوصول لجميع أدوات المنصة
                        </p>
                      </div>

                      {/* Typewriter message bubble */}
                      <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-100 font-medium min-h-[70px]">
                        <div className="flex items-center gap-1.5 text-teal-800 dark:text-teal-300 font-bold mb-1">
                          <span className="w-2 h-2 rounded-full bg-teal-600 animate-ping inline-block" />
                          <span>رسالة من مستر حمادة معتوق:</span>
                        </div>
                        <TypewriterText text={payMessage || 'أهلًا بك يا بطل في منصة النبراس!'} speed={20} />
                      </div>

                      {/* Price box */}
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                        <div>
                          <span className="text-xs text-slate-500 block">المبلغ المطلوب:</span>
                          <span className="text-2xl font-black text-teal-700 dark:text-teal-400">
                            {payFee || '200'} ج.م
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                          اشتراك شهري شامل
                        </span>
                      </div>

                      {/* Platform features preview */}
                      <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">
                          المميزات المفتوحة للطالب:
                        </span>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                            ✓ حصص الشرح وملفات PDF
                          </span>
                          <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                            ✓ بنك أسئلة النحو والبلاغة
                          </span>
                          <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                            ✓ المساعد الذكي التفاعلي
                          </span>
                          <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                            ✓ تصحيح الواجبات التلقائي
                          </span>
                        </div>
                      </div>

                      {/* Simulated payment buttons */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="p-2 rounded-xl border border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-center text-xs font-bold text-teal-800 dark:text-teal-200">
                          فودافون كاش
                        </div>
                        <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-xs font-medium text-slate-600 dark:text-slate-400">
                          إنستا باي
                        </div>
                        <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-xs font-medium text-slate-600 dark:text-slate-400">
                          كود تفعيل
                        </div>
                      </div>

                      {/* Simulated continue button */}
                      <div className="h-11 rounded-2xl bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xs cursor-default">
                        <span>أكمل وتأكيد الحساب</span>
                        <ArrowLeft className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==========================================
              7.5. إدارة المنتدى
             ========================================== */}
          {activeSection === 'forum' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    إدارة المنتدى
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مراقبة وإدارة منشورات وتعليقات الطلاب
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (bundle) {
                      setForumPosts(bundle.forumPosts || []);
                      const comments = await queryRows('SELECT * FROM forum_comments ORDER BY rowid ASC');
                      setForumComments(comments);
                    }
                  }}
                  className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>تحديث</span>
                </button>
              </div>

              {/* Filters */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      المرحلة الدراسية
                    </label>
                    <select
                      value={forumFilterGrade}
                      onChange={(e) => setForumFilterGrade(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none"
                    >
                      <option value="all">جميع المراحل</option>
                      {platformConfig.stages.map((stage) =>
                        stage.grades.map((grade) => (
                          <option key={grade.id} value={grade.id}>
                            {grade.shortTitle}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      بحث
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={forumSearchQuery}
                        onChange={(e) => setForumSearchQuery(e.target.value)}
                        placeholder="ابحث في المنشورات..."
                        className="w-full h-10 pr-9 pl-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Posts List */}
              <div className="space-y-3">
                {(() => {
                  let posts = bundle?.forumPosts || [];
                  if (forumFilterGrade !== 'all') {
                    posts = posts.filter((p) => p.gradeId === forumFilterGrade);
                  }
                  if (forumSearchQuery.trim()) {
                    const q = forumSearchQuery.trim();
                    posts = posts.filter(
                      (p) =>
                        p.title?.includes(q) ||
                        p.content?.includes(q) ||
                        p.authorName?.includes(q)
                    );
                  }

                  if (posts.length === 0) {
                    return (
                      <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center">
                        <p className="text-sm text-slate-500">لا توجد منشورات</p>
                      </div>
                    );
                  }

                  return posts.map((post) => {
                    const postComments = forumComments.filter((c) => c.post_id === post.id);
                    const isConfirmingDelete = confirmDeleteForumPostId === post.id;

                    return (
                      <div
                        key={post.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {post.isAnonymous ? 'طالب مجهول' : post.authorName}
                              </span>
                              {post.isPinned && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                  <Pin className="w-3 h-3" />
                                  <span>مثبت</span>
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400">
                                {post.createdAt}
                              </span>
                            </div>
                            {post.title && (
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                                {post.title}
                              </h3>
                            )}
                            <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 line-clamp-2">
                              {post.content}
                            </p>
                            <div className="flex items-center gap-3 mt-2 text-[10px] text-slate-500">
                              <span>{post.likesCount} إعجاب</span>
                              <span>{postComments.length} تعليق</span>
                              <span>{post.visibilityScope === 'public' ? 'عام' : 'مخصص'}</span>
                            </div>
                          </div>

                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await pinForumPost(post.id, !post.isPinned);
                                showToast(post.isPinned ? 'تم إلغاء التثبيت' : 'تم تثبيت المنشور');
                                if (bundle) {
                                  const updatedPosts = await queryRows('SELECT * FROM forum_posts ORDER BY is_pinned DESC, rowid DESC');
                                  setForumPosts(updatedPosts);
                                }
                              }}
                              className="h-8 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pin className="w-3.5 h-3.5" />
                              <span>{post.isPinned ? 'إلغاء التثبيت' : 'تثبيت'}</span>
                            </button>

                            {isConfirmingDelete ? (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteForumCommentsByPost(post.id);
                                    await deleteForumPost(post.id);
                                    setConfirmDeleteForumPostId(null);
                                    showToast('تم حذف المنشور وجميع تعليقاته');
                                    if (bundle) {
                                      const updatedPosts = await queryRows('SELECT * FROM forum_posts ORDER BY is_pinned DESC, rowid DESC');
                                      const updatedComments = await queryRows('SELECT * FROM forum_comments ORDER BY rowid ASC');
                                      setForumPosts(updatedPosts);
                                      setForumComments(updatedComments);
                                    }
                                  }}
                                  className="h-8 px-2.5 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  تأكيد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteForumPostId(null)}
                                  className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteForumPostId(post.id)}
                                className="h-8 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>حذف</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Comments */}
                        {postComments.length > 0 && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                            {postComments.map((comment) => (
                              <div
                                key={comment.id}
                                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-start justify-between gap-2"
                              >
                                <div className="flex-1 min-w-0">
                                  <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                                    {comment.is_anonymous ? 'مجهول' : comment.author_name}
                                  </span>
                                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                                    {comment.content}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteForumComment(comment.id);
                                    showToast('تم حذف التعليق');
                                    if (bundle) {
                                      const updatedComments = await queryRows('SELECT * FROM forum_comments ORDER BY rowid ASC');
                                      setForumComments(updatedComments);
                                    }
                                  }}
                                  className="h-7 px-2 rounded-lg bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[10px] font-semibold cursor-pointer shrink-0"
                                >
                                  حذف
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          {/* ==========================================
              8. الإعدادات العامة
             ========================================== */}
          {activeSection === 'settings' && (
            <div className="space-y-5">
              {/* Audit Log Card */}
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">سجل الإجراءات</h3>
                      <p className="text-[11px] text-slate-500">مراجعة جميع الإجراءات الإدارية</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (showAuditLog) { setShowAuditLog(false); return; }
                      setIsLoadingAuditLog(true);
                      try {
                        const entries = await fetchAuditLog();
                        setAuditLogEntries(entries);
                        setShowAuditLog(true);
                      } catch { showToast('فشل تحميل سجل الإجراءات'); }
                      setIsLoadingAuditLog(false);
                    }}
                    className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {isLoadingAuditLog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showAuditLog ? 'إخفاء' : 'عرض'}</span>
                  </button>
                </div>
                {showAuditLog && (
                  <div className="mt-3 max-h-96 overflow-y-auto space-y-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                    {auditLogEntries.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-4">لا توجد إجراءات</p>
                    ) : (
                      auditLogEntries.map((entry) => (
                        <div key={entry.id} className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-700">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{entry.action}</span>
                            <span className="text-[10px] text-slate-400">{new Date(entry.createdAt).toLocaleString('ar-EG')}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">بواسطة: {entry.adminName}</div>
                          {entry.details && <p className="text-[11px] text-slate-500 mt-0.5">{entry.details}</p>}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. تغيير رمز حماية البوابة الأولى */}
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    رمز حماية البوابة الأولى
                  </h3>
                  <input
                    type="password"
                    value={newGateCode}
                    onChange={(e) => setNewGateCode(e.target.value)}
                    placeholder="رمز المرور الجديد"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                  />
                  <input
                    type="password"
                    value={confirmGateCode}
                    onChange={(e) => setConfirmGateCode(e.target.value)}
                    placeholder="تأكيد رمز المرور الجديد"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isSavingGateCode}
                    onClick={async () => {
                      if (!newGateCode.trim()) {
                        showToast('يرجى إدخال الرمز الجديد');
                        return;
                      }
                      if (newGateCode !== confirmGateCode) {
                        showToast('الرمز وتأكيده غير متطابقين');
                        return;
                      }
                      setIsSavingGateCode(true);
                      try {
                        await updateGateSecurityCode(newGateCode.trim());
                        setNewGateCode('');
                        setConfirmGateCode('');
                        showToast('تم حفظ رمز حماية البوابة في قاعدة البيانات');
                      } catch {
                        showToast('حدث خطأ أثناء حفظ الرمز');
                      } finally {
                        setIsSavingGateCode(false);
                      }
                    }}
                    className="h-10 w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    حفظ رمز المرور
                  </button>
                </div>

                {/* 2. رسوم الاشتراك والتحويل */}
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    رسوم الاشتراك وأرقام الدفع
                  </h3>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      قيمة الاشتراك الشهري (ج.م)
                    </label>
                    <input
                      type="number"
                      value={subscriptionMonthlyFee}
                      onChange={(e) => setSubscriptionMonthlyFee(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      رقم محفظة فودافون كاش
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={payVodafoneNumber}
                      onChange={(e) => setPayVodafoneNumber(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      معرف إنستا باي (InstaPay)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={payInstapayHandle}
                      onChange={(e) => setPayInstapayHandle(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await Promise.all([
                        savePlatformSettingInDb('subscription_default_fee', subscriptionMonthlyFee),
                        savePlatformSettingInDb('payment_vodafone', payVodafoneNumber.trim()),
                        savePlatformSettingInDb('payment_instapay', payInstapayHandle.trim()),
                      ]);
                      showToast('تم حفظ إعدادات الدفع بنجاح');
                    }}
                    className="h-10 w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    حفظ إعدادات الدفع
                  </button>
                </div>

                {/* 3. إعدادات المساعد الخارجي وفيديو الشرح */}
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    المساعد الخارجي وفيديو استحضار الشرح
                  </h3>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      رابط المساعد الخارجي (الافتراضي: Google Gemini)
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={externalAiAssistantUrl}
                      onChange={(e) => setExternalAiAssistantUrl(e.target.value)}
                      placeholder="https://gemini.google.com/app"
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      رابط الفيديو الإرشادي لاستحضار الشرح
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={tutorialVideoUrl}
                      onChange={(e) => setTutorialVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/embed/..."
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await savePlatformSettingInDb('external_ai_assistant_url', externalAiAssistantUrl.trim());
                        await savePlatformSettingInDb('tutorial_video_url', tutorialVideoUrl.trim());
                        showToast('تم حفظ إعدادات المساعد الخارجي وفيديو الشرح بنجاح');
                      } catch {
                        showToast('حدث خطأ أثناء حفظ الإعدادات');
                      }
                    }}
                    className="h-10 w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    حفظ إعدادات المساعد والفيديو
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==========================================
              9. قسم المسؤولون (Admins Management — Super Admin Only)
             ========================================== */}
          {activeSection === 'admins' && currentAdmin?.isSuperAdmin && (
            <div className="space-y-5">
              {/* VIEW 1: قائمة المسؤولين */}
              {adminSubView === 'list' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        إدارة المسؤولين
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        إجمالي المسؤولين: {adminsList.length}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAdminCreateStep(1);
                        setNewAdminName('');
                        setNewAdminJobTitle('');
                        setNewAdminUsername('');
                        setNewAdminPassword('');
                        setNewAdminGrants([]);
                        setAdminCreateError('');
                        setAdminSubView('create');
                      }}
                      className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة مسؤول جديد</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {adminsList.map((adm) => {
                      const grants = adm.permissionGrants || [];
                      return (
                        <div
                          key={adm.id}
                          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3 flex flex-col justify-between"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 font-bold text-xs flex items-center justify-center">
                                  {adm.name.slice(0, 1)}
                                </div>
                                <div>
                                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                                    {adm.name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {adm.jobTitle}
                                  </div>
                                </div>
                              </div>

                              {adm.isSuperAdmin ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                                  المسؤول العام
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                  مسؤول مخصص
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1">
                              <span className="text-slate-400">اسم المستخدم:</span>
                              <span className="font-mono font-semibold">{adm.username}</span>
                            </div>

                            {!adm.isSuperAdmin && (
                              <div className="space-y-1.5">
                                {grants.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {grants.map((gr) => (
                                      <span
                                        key={gr.id}
                                        className="px-2 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/60 text-[11px] font-semibold text-teal-800 dark:text-teal-200"
                                      >
                                        {getSectionLabelArabic(gr.section)}:{' '}
                                        {formatGrantScopeText(
                                          gr,
                                          platformConfig.stages,
                                          bundle?.groups || []
                                        )}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    {adm.permissions.length} صلاحية عامة
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {!adm.isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAdminForEdit(adm);
                                    setAdminSubView('add_permission');
                                  }}
                                  className="h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>إضافة صلاحية</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAdminForEdit(adm);
                                  setSelectedAdminNewPassword('');
                                  setAdminSubView('details');
                                }}
                                className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                التفاصيل
                              </button>
                            </div>

                            {!adm.isSuperAdmin &&
                              (confirmDeleteAdminId === adm.id ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteAdminAccount(adm.id);
                                    setConfirmDeleteAdminId(null);
                                    await loadAdmins();
                                    showToast('تم حذف المسؤول بنجاح');
                                  }}
                                  className="h-8 px-2.5 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  تأكيد الحذف
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteAdminId(adm.id)}
                                  className="h-8 px-2.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold cursor-pointer"
                                >
                                  حذف
                                </button>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* VIEW 2: إضافة مسؤول جديد */}
              {adminSubView === 'create' && (
                adminCreateStep === 3 ? (
                  <AdminScopeWizard
                    mode="create"
                    adminName={newAdminName.trim()}
                    stages={platformConfig.stages}
                    groups={bundle?.groups || []}
                    onBack={() => setAdminCreateStep(2)}
                    onCancel={() => setAdminSubView('list')}
                    onComplete={(grants) => {
                      setNewAdminGrants(grants);
                      setAdminCreateStep(4);
                    }}
                  />
                ) : (
                  <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 max-w-lg mx-auto space-y-6">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          إضافة مسؤول جديد
                        </h3>
                        <p className="text-xs text-slate-500">
                          الخطوة {adminCreateStep} من ٤
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setAdminSubView('list')}
                        className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>

                    {/* Step 1: الاسم والمسمى الوظيفي */}
                    {adminCreateStep === 1 && (
                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            الاسم الكامل
                          </label>
                          <input
                            type="text"
                            value={newAdminName}
                            onChange={(e) => setNewAdminName(e.target.value)}
                            placeholder="مثال: أحمد محمود"
                            autoFocus
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            المسمى الوظيفي
                          </label>
                          <input
                            type="text"
                            value={newAdminJobTitle}
                            onChange={(e) => setNewAdminJobTitle(e.target.value)}
                            placeholder="مثال: مشرف مجموعة ٢ ثانوي"
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none"
                          />
                        </div>

                        <div className="pt-2">
                          <button
                            type="button"
                            disabled={!newAdminName.trim() || !newAdminJobTitle.trim()}
                            onClick={() => {
                              setAdminCreateError('');
                              setAdminCreateStep(2);
                            }}
                            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                          >
                            التالي
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Step 2: بيانات الدخول */}
                    {adminCreateStep === 2 && (
                      <div className="space-y-4">
                        {adminCreateError && (
                          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                            {adminCreateError}
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            اسم المستخدم
                          </label>
                          <input
                            type="text"
                            value={newAdminUsername}
                            onChange={(e) => {
                              setAdminCreateError('');
                              setNewAdminUsername(e.target.value);
                            }}
                            placeholder="مثال: ahmed_admin"
                            autoFocus
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            كلمة المرور
                          </label>
                          <input
                            type="password"
                            value={newAdminPassword}
                            onChange={(e) => setNewAdminPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none"
                          />
                        </div>

                        <div className="pt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAdminCreateStep(1)}
                            className="w-1/3 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            السابق
                          </button>
                          <button
                            type="button"
                            disabled={!newAdminUsername.trim() || !newAdminPassword.trim()}
                            onClick={() => {
                              const cleanUser = newAdminUsername.trim().toLowerCase();
                              const duplicate = adminsList.some(
                                (a) => a.username.toLowerCase() === cleanUser
                              );
                              if (duplicate) {
                                setAdminCreateError('اسم المستخدم مستخدم بالفعل، اختر اسمًا آخر');
                                return;
                              }
                              setAdminCreateError('');
                              setAdminCreateStep(3);
                            }}
                            className="w-2/3 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                          >
                            التالي
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Step 4: مراجعة وتأكيد وحفظ */}
                    {adminCreateStep === 4 && (
                      <div className="space-y-4">
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-400">الاسم:</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{newAdminName}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">المسمى الوظيفي:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{newAdminJobTitle}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">اسم المستخدم:</span>
                            <span className="font-mono font-semibold">{newAdminUsername.trim().toLowerCase()}</span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                            الصلاحيات والنطاق المحدد:
                          </span>
                          <div className="space-y-1.5">
                            {newAdminGrants.map((gr) => (
                              <div
                                key={gr.id}
                                className="p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/60 text-xs flex items-center justify-between gap-2"
                              >
                                <span className="font-bold text-teal-800 dark:text-teal-200">
                                  {getSectionLabelArabic(gr.section)}
                                </span>
                                <span className="text-slate-600 dark:text-slate-300 truncate max-w-[65%]">
                                  {formatGrantScopeText(
                                    gr,
                                    platformConfig.stages,
                                    bundle?.groups || []
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="pt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAdminCreateStep(3)}
                            className="w-1/3 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            السابق
                          </button>
                          <button
                            type="button"
                            disabled={isSavingNewAdmin}
                            onClick={async () => {
                              setIsSavingNewAdmin(true);
                              try {
                                const newAdmin: AdminAccount = {
                                  id: `admin-${Date.now()}`,
                                  name: newAdminName.trim(),
                                  jobTitle: newAdminJobTitle.trim(),
                                  username: newAdminUsername.trim().toLowerCase(),
                                  password: newAdminPassword.trim(),
                                  isSuperAdmin: false,
                                  permissions: grantsToLegacyPermissions(newAdminGrants),
                                  permissionGrants: newAdminGrants,
                                  createdAt: new Date().toISOString(),
                                };
                                await saveAdminAccount(newAdmin);
                                await loadAdmins();
                                showToast('تمت إضافة المسؤول بنجاح');
                                setAdminSubView('list');
                              } catch {
                                showToast('حدث خطأ أثناء حفظ المسؤول');
                              } finally {
                                setIsSavingNewAdmin(false);
                              }
                            }}
                            className="w-2/3 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                          >
                            {isSavingNewAdmin ? 'جاري الحفظ...' : 'حفظ المسؤول'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}

              {/* VIEW 3: إضافة صلاحية لمسؤول موجود */}
              {adminSubView === 'add_permission' && selectedAdminForEdit && (
                <AdminScopeWizard
                  mode="add_permission"
                  adminName={selectedAdminForEdit.name}
                  stages={platformConfig.stages}
                  groups={bundle?.groups || []}
                  existingGrants={selectedAdminForEdit.permissionGrants || []}
                  onCancel={() => setAdminSubView('list')}
                  onComplete={async (newGrants) => {
                    const mergedGrants = [
                      ...(selectedAdminForEdit.permissionGrants || []),
                      ...newGrants,
                    ];
                    const updated: AdminAccount = {
                      ...selectedAdminForEdit,
                      permissionGrants: mergedGrants,
                      permissions: grantsToLegacyPermissions(mergedGrants),
                    };
                    await saveAdminAccount(updated);
                    await loadAdmins();
                    showToast('تمت إضافة الصلاحية بنجاح');
                    setAdminSubView('list');
                  }}
                />
              )}

              {/* VIEW 4: تفاصيل وتعديل مسؤول محدد */}
              {adminSubView === 'details' && selectedAdminForEdit && (
                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 max-w-lg mx-auto space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      بيانات المسؤول: {selectedAdminForEdit.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAdminSubView('list')}
                      className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      رجوع للقائمة
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        المسمى الوظيفي
                      </label>
                      <input
                        type="text"
                        value={selectedAdminForEdit.jobTitle}
                        onChange={(e) =>
                          setSelectedAdminForEdit((prev) =>
                            prev ? { ...prev, jobTitle: e.target.value } : null
                          )
                        }
                        className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        اسم المستخدم
                      </label>
                      <input
                        type="text"
                        value={selectedAdminForEdit.username}
                        onChange={(e) =>
                          setSelectedAdminForEdit((prev) =>
                            prev ? { ...prev, username: e.target.value } : null
                          )
                        }
                        className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        كلمة المرور الجديدة (اختياري للتغيير)
                      </label>
                      <input
                        type="password"
                        value={selectedAdminNewPassword}
                        onChange={(e) => setSelectedAdminNewPassword(e.target.value)}
                        placeholder="اترك فارغًا إذا لم ترغب في التغيير"
                        className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>

                    {!selectedAdminForEdit.isSuperAdmin && (
                      <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            الصلاحيات والنطاقات الممنوحة
                          </label>
                          <button
                            type="button"
                            onClick={() => setAdminSubView('add_permission')}
                            className="h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة صلاحية</span>
                          </button>
                        </div>

                        {(!selectedAdminForEdit.permissionGrants ||
                          selectedAdminForEdit.permissionGrants.length === 0) ? (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                            لا توجد صلاحيات مقيدة مضافة حاليًا. اضغط على «إضافة صلاحية» لتحديد مرحلة أو سنة أو مجموعة.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {selectedAdminForEdit.permissionGrants.map((grant) => (
                              <div
                                key={grant.id}
                                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <p className="font-bold text-teal-700 dark:text-teal-300">
                                    {getSectionLabelArabic(grant.section)}
                                  </p>
                                  <p className="text-slate-600 dark:text-slate-400 truncate">
                                    {formatGrantScopeText(
                                      grant,
                                      platformConfig.stages,
                                      bundle?.groups || []
                                    )}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAdminForEdit((prev) => {
                                      if (!prev) return null;
                                      const nextGrants = (
                                        prev.permissionGrants || []
                                      ).filter((g) => g.id !== grant.id);
                                      return {
                                        ...prev,
                                        permissionGrants: nextGrants,
                                        permissions: grantsToLegacyPermissions(nextGrants),
                                      };
                                    });
                                  }}
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                                  title="إزالة الصلاحية"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAdminSubView('list')}
                        className="w-1/3 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const updatedAdmin: AdminAccount = {
                            ...selectedAdminForEdit,
                            username: selectedAdminForEdit.username.trim().toLowerCase(),
                            ...(selectedAdminNewPassword.trim()
                              ? { password: selectedAdminNewPassword.trim() }
                              : {}),
                          };
                          await saveAdminAccount(updatedAdmin);
                          await loadAdmins();
                          showToast('تم حفظ التعديلات بنجاح');
                          setAdminSubView('list');
                        }}
                        className="w-2/3 h-10 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs cursor-pointer"
                      >
                        حفظ التعديلات
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==========================================
              10. تعديل بيانات الحساب (المسؤول الحالي)
             ========================================== */}
          {activeSection === 'account_edit' && currentAdmin && (
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 max-w-md mx-auto space-y-5">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  تعديل بيانات الحساب
                </h3>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الاسم
                  </label>
                  <input
                    type="text"
                    disabled
                    value={currentAdmin.name}
                    className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المسمى الوظيفي
                  </label>
                  <input
                    type="text"
                    value={myJobTitle}
                    onChange={(e) => setMyJobTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    اسم المستخدم
                  </label>
                  <input
                    type="text"
                    value={myUsername}
                    onChange={(e) => setMyUsername(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    كلمة المرور الجديدة (اختياري)
                  </label>
                  <input
                    type="password"
                    value={myNewPassword}
                    onChange={(e) => setMyNewPassword(e.target.value)}
                    placeholder="اترك فارغًا إذا لم ترغب في التغيير"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                {myNewPassword.trim() && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      تأكيد كلمة المرور الجديدة
                    </label>
                    <input
                      type="password"
                      value={myConfirmPassword}
                      onChange={(e) => setMyConfirmPassword(e.target.value)}
                      placeholder="تأكيد كلمة المرور"
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={isSavingMyAccount}
                    onClick={async () => {
                      if (myNewPassword && myNewPassword !== myConfirmPassword) {
                        showToast('كلمة المرور وتأكيدها غير متطابقين');
                        return;
                      }
                      setIsSavingMyAccount(true);
                      try {
                        await updateAdminCredentials(
                          currentAdmin.id,
                          myUsername.trim() || undefined,
                          myNewPassword.trim() || undefined,
                          myJobTitle.trim() || undefined
                        );
                        setCurrentAdmin((prev) =>
                          prev
                            ? {
                                ...prev,
                                username: myUsername.trim() || prev.username,
                                jobTitle: myJobTitle.trim() || prev.jobTitle,
                              }
                            : null
                        );
                        showToast('تم حفظ تعديلات الحساب بنجاح');
                        setMyNewPassword('');
                        setMyConfirmPassword('');
                        setActiveSection('home');
                      } catch {
                        showToast('حدث خطأ أثناء حفظ التعديلات');
                      } finally {
                        setIsSavingMyAccount(false);
                      }
                    }}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                  >
                    {isSavingMyAccount ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
