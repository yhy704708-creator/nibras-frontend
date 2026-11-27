import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Layers,
  LogOut,
  MapPin,
  Moon,
  Phone,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Sun,
  Target,
  User,
} from 'lucide-react';
import {
  AssignmentItem,
  AttendanceRecordItem,
  AttendanceType,
  ClassSessionRecord,
  CurriculumMapNode,
  ExamItem,
  Gender,
  GradeConfig,
  LessonItem,
  MainTabId,
  PlatformConfig,
  StudentPlan,
  StudentProfile,
  ThemeMode,
  TrainingProgressSummary,
} from '../../../types/platform';
import { usePWAInstall } from '../../../hooks/usePWAInstall';
import { uploadMediaFile } from '../../../services/storage';
import { updateStudentPasswordInDb } from '../../../services/db';
import { generateNibrasWeeklySchedule } from '../../../utils/nibrasEngine';
import { DeveloperGatewayModal } from '../DeveloperGatewayModal';

interface AccountTabProps {
  student: StudentProfile;
  studentPlan?: StudentPlan;
  platformConfig: PlatformConfig;
  gradeConfig?: GradeConfig;
  sessions?: ClassSessionRecord[];
  lessons?: LessonItem[];
  assignments?: AssignmentItem[];
  exams?: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  attendanceRecords?: AttendanceRecordItem[];
  trainingProgress?: TrainingProgressSummary;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdateProfile: (updated: Partial<StudentProfile>) => void;
  onUpdateStudentPlan?: (plan: StudentPlan) => void;
  onOpenNibrasPlanWizard: () => void;
  onNavigateTab?: (tab: MainTabId) => void;
  onOpenSchedule?: () => void;
  onOpenSessions?: () => void;
  onOpenAssignments?: () => void;
  onOpenExams?: () => void;
  onOpenAiWorkspace?: (initialPrompt?: string) => void;
  onSwitchToPendingState?: () => void;
  onReplayOnboarding: () => void;
  onLogout: () => void;
}

type AccountStepId = 1 | 2 | 3 | 4 | 5;

const ACCOUNT_STEPS: {
  id: AccountStepId;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 1,
    title: 'البيانات الشخصية',
    subtitle: 'الاسم الثلاثي، النوع، النبذة، والصورة',
    icon: User,
  },
  {
    id: 2,
    title: 'أرقام التواصل',
    subtitle: 'رقم هاتف الطالب ورقم ولي الأمر',
    icon: Phone,
  },
  {
    id: 3,
    title: 'الدراسة والحضور',
    subtitle: 'المرحلة، الصف الدراسي، ونظام الحضور',
    icon: GraduationCap,
  },
  {
    id: 4,
    title: 'مواعيدي وخطة الأسبوع',
    subtitle: 'مواعيد الحصص الأسبوعية و Nibras Plan',
    icon: Calendar,
  },
  {
    id: 5,
    title: 'الأمان والخصوصية',
    subtitle: 'كلمة المرور، الخصوصية، والمظهر',
    icon: KeyRound,
  },
];

export const AccountTab: React.FC<AccountTabProps> = ({
  student,
  studentPlan,
  platformConfig,
  gradeConfig,
  sessions = [],
  lessons = [],
  assignments = [],
  exams = [],
  curriculumNodes = [],
  attendanceRecords = [],
  theme,
  onToggleTheme,
  onUpdateProfile,
  onUpdateStudentPlan,
  onOpenNibrasPlanWizard,
  onNavigateTab,
  onOpenSchedule,
  onOpenSessions,
  onOpenAssignments,
  onOpenExams,
  onOpenAiWorkspace,
  onSwitchToPendingState,
  onReplayOnboarding,
  onLogout,
}) => {
  // Active step in the Step-by-Step Account Manager
  const [activeStep, setActiveStep] = useState<AccountStepId>(1);
  const [isStepWizardExpanded, setIsStepWizardExpanded] = useState<boolean>(true);
  const [isDevGatewayOpen, setIsDevGatewayOpen] = useState(false);

  // Step 1: Personal Info State
  const [editedName, setEditedName] = useState(student.fullName);
  const [editedGender, setEditedGender] = useState<Gender>(student.gender);
  const [editedBio, setEditedBio] = useState(student.bio || '');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Step 2: Phones State
  const [editedPhone, setEditedPhone] = useState(student.phone);
  const [editedParentPhone, setEditedParentPhone] = useState(student.parentPhone);

  // Step 3: Stage, Grade & Attendance State
  const [editedStageId, setEditedStageId] = useState(student.stageId || 'secondary');
  const [editedGradeId, setEditedGradeId] = useState(student.gradeId);
  const [editedAttendance, setEditedAttendance] = useState<AttendanceType>(
    student.attendanceType
  );

  // Step 4: Weekly Slots & Plan State
  const [weeklySessionsCount, setWeeklySessionsCount] = useState<1 | 2>(
    studentPlan?.weeklySessionsCount || 2
  );
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>(
    studentPlan?.selectedSlotIds || []
  );

  // Step 5: Password Change State
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Feedback Toasts & Notices
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pwaNotice, setPwaNotice] = useState<string>('');
  const [showFullAttendanceLog, setShowFullAttendanceLog] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Sync local form states when student prop updates
  useEffect(() => {
    setEditedName(student.fullName);
    setEditedGender(student.gender);
    setEditedBio(student.bio || '');
    setEditedPhone(student.phone);
    setEditedParentPhone(student.parentPhone);
    setEditedStageId(student.stageId || 'secondary');
    setEditedGradeId(student.gradeId);
    setEditedAttendance(student.attendanceType);
  }, [student]);

  useEffect(() => {
    if (studentPlan) {
      setWeeklySessionsCount(studentPlan.weeklySessionsCount || 2);
      setSelectedSlotIds(studentPlan.selectedSlotIds || []);
    }
  }, [studentPlan]);

  const showFeedback = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedbackBanner({ type, message });
    setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  };

  const activeStages = platformConfig.stages.filter((s) => s.isActive);
  const allGrades = activeStages.flatMap((s) => s.grades.filter((g) => g.isActive));
  const selectedStageObj =
    activeStages.find((s) => s.id === editedStageId) || activeStages[0];
  const stageGrades =
    selectedStageObj?.grades.filter((g) => g.isActive) || allGrades;

  const currentStageObj = activeStages.find((s) => s.id === student.stageId);
  const availableSlots = gradeConfig?.availableSessionSlots || [];

  const accountShareUrl = `${window.location.origin}/?student=${encodeURIComponent(
    student.id
  )}`;

  // Academic & Attendance Metrics (Computed from real DB records)
  const completedSessionsCount = sessions.filter((s) => s.isCompleted).length;
  const sessionsPercent =
    sessions.length > 0
      ? Math.round((completedSessionsCount / sessions.length) * 100)
      : 0;

  const completedAssignmentsCount = assignments.filter(
    (a) => a.status === 'completed'
  ).length;
  const assignmentsPercent =
    assignments.length > 0
      ? Math.round((completedAssignmentsCount / assignments.length) * 100)
      : 0;

  const completedExams = exams.filter((e) => e.status === 'completed');
  const examsAveragePercent =
    completedExams.length > 0
      ? Math.round(
          completedExams.reduce((sum, e) => sum + (e.scorePercent || 0), 0) /
            completedExams.length
        )
      : 0;

  const completedNodesCount = curriculumNodes.filter(
    (n) => n.status === 'completed'
  ).length;
  const inProgressNodesCount = curriculumNodes.filter(
    (n) => n.status === 'in_progress'
  ).length;
  const trainingsPercent =
    curriculumNodes.length > 0
      ? Math.min(
          100,
          Math.round(
            ((completedNodesCount + inProgressNodesCount * 0.5) /
              curriculumNodes.length) *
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
  const totalAttendance = attendedCount + absentCount;
  const attendancePercent =
    totalAttendance > 0
      ? Math.round((attendedCount / totalAttendance) * 100)
      : 0;

  // Handlers
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    try {
      const meta = await uploadMediaFile(file);
      onUpdateProfile({
        avatarUrl: meta.storage_url,
        avatarMeta: JSON.stringify(meta),
      });
      showFeedback('تم تحديث الصورة الشخصية بنجاح');
    } catch {
      showFeedback('تعذر رفع الصورة، حاول مرة أخرى', 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = editedName.trim();
    if (cleanName.split(/\s+/).filter(Boolean).length < 2) {
      showFeedback('يرجى كتابة الاسم بشكل صحيح', 'error');
      return;
    }
    onUpdateProfile({
      fullName: cleanName,
      gender: editedGender,
      bio: editedBio.trim() || undefined,
    });
    showFeedback('تم حفظ البيانات الشخصية بنجاح');
  };

  const handleSaveStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = editedPhone.replace(/[^\d]/g, '').trim();
    const cleanParent = editedParentPhone.replace(/[^\d]/g, '').trim();
    if (cleanPhone.length < 10) {
      showFeedback('يرجى إدخال رقم هاتف الطالب بشكل صحيح', 'error');
      return;
    }
    if (cleanParent.length < 10) {
      showFeedback('يرجى إدخال رقم هاتف ولي الأمر بشكل صحيح', 'error');
      return;
    }
    if (cleanPhone === cleanParent) {
      showFeedback('يرجى إدخال رقم ولي أمر مختلف عن رقم الطالب', 'error');
      return;
    }
    onUpdateProfile({
      phone: cleanPhone,
      parentPhone: cleanParent,
    });
    showFeedback('تم تحديث أرقام التواصل بنجاح');
  };

  const handleSaveStep3 = (e: React.FormEvent) => {
    e.preventDefault();
    const targetGrade =
      allGrades.find((g) => g.id === editedGradeId) || stageGrades[0];
    if (!targetGrade) return;
    onUpdateProfile({
      stageId: targetGrade.stageId,
      gradeId: targetGrade.id,
      attendanceType: editedAttendance,
    });
    showFeedback('تم تحديث المرحلة والصف الدراسي ونظام الحضور');
  };

  const handleToggleSlot = (slotId: string) => {
    if (selectedSlotIds.includes(slotId)) {
      setSelectedSlotIds((prev) => prev.filter((id) => id !== slotId));
      return;
    }
    if (selectedSlotIds.length >= weeklySessionsCount) {
      showFeedback(
        weeklySessionsCount === 1
          ? 'اخترت نظام حصة واحدة أسبوعيًا؛ يمكنك تحديد موعد واحد فقط'
          : 'الحد الأقصى هو موعدان أسبوعيًا',
        'error'
      );
      return;
    }
    setSelectedSlotIds((prev) => [...prev, slotId]);
  };

  const handleSaveStep4 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateStudentPlan || !gradeConfig) {
      onOpenNibrasPlanWizard();
      return;
    }
    const nextSchedule = generateNibrasWeeklySchedule({
      student: { ...student, attendanceType: editedAttendance },
      gradeConfig,
      platformConfig,
      selectedSlotIds,
      weeklySessionsCount,
      lessons,
      assignments,
    });
    onUpdateStudentPlan({
      ...(studentPlan || { isCompleted: true }),
      isCompleted: true,
      weeklySessionsCount,
      selectedSlotIds,
      generatedAt: new Date().toISOString(),
      weeklySchedule: nextSchedule,
    });
    showFeedback('تم تحديث مواعيد الحصص وخطة الأسبوع بنجاح');
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 6) {
      showFeedback('كلمة المرور الجديدة يجب ألا تقل عن ٦ أحرف أو أرقام', 'error');
      return;
    }
    if (newPassword.trim() !== confirmNewPassword.trim()) {
      showFeedback('كلمة المرور وتأكيدها غير متطابقين', 'error');
      return;
    }
    setIsSavingPassword(true);
    try {
      await updateStudentPasswordInDb(student.id, newPassword.trim());
      setNewPassword('');
      setConfirmNewPassword('');
      showFeedback('تم تحديث كلمة المرور بنجاح');
    } catch {
      showFeedback('تعذر تحديث كلمة المرور، حاول مرة أخرى', 'error');
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleTogglePrivacy = (
    key: keyof StudentProfile['privacySettings']
  ) => {
    onUpdateProfile({
      privacySettings: {
        ...student.privacySettings,
        [key]: !student.privacySettings[key],
      },
    });
    showFeedback('تم تحديث إعدادات الخصوصية');
  };

  const handleCopyAccountLink = async () => {
    try {
      await navigator.clipboard.writeText(accountShareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handlePwaAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setPwaNotice('في متصفح سفاري: اضغط مشاركة ثم «إضافة للشاشة الرئيسية»');
      return;
    }
    setPwaNotice('من قائمة المتصفح العلوية اختر «تثبيت التطبيق»');
  };

  const chosenSlotsObjects = availableSlots.filter((sl) =>
    (studentPlan?.selectedSlotIds || []).includes(sl.id)
  );

  return (
    <div className="space-y-5 pb-10 max-w-3xl mx-auto">
      {/* Page Title + Session Persistence Badge */}
      <div className="flex items-center justify-between gap-2.5 px-0.5">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            <span className="sm:hidden">حسابي</span>
            <span className="hidden sm:inline">حسابي وملفي الدراسي</span>
          </h1>
          <p className="text-[11px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            <span className="sm:hidden">بياناتك وسجلك ومواعيدك الدراسية</span>
            <span className="hidden sm:inline">إدارة بياناتك الشخصية، مواعيدك، سجلك الأكاديمي، وإعدادات المنصة</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* زر إدارة المطور الجديد */}
          <button
            type="button"
            onClick={() => setIsDevGatewayOpen(true)}
            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            title="بوابة إدارة المطور"
          >
            <Sliders className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>إدارة</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:border-teal-600/50 transition-colors"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">الوضع الفاتح</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-teal-700" />
                <span className="hidden sm:inline">الوضع الداكن</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Feedback Toast Banner */}
      {feedbackBanner && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-all ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/70 border-rose-200 dark:border-rose-800/80 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* 1. STUDENT DIGITAL IDENTITY CARD */}
      <section className="p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="relative shrink-0">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-teal-600/30 dark:border-teal-500/30 flex items-center justify-center overflow-hidden">
                {student.avatarUrl ? (
                  <img
                    src={student.avatarUrl}
                    alt={student.fullName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User className="w-7 h-7 sm:w-8 sm:h-8 text-slate-400" />
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingAvatar}
                aria-label="تحديث الصورة الشخصية"
                className="absolute -bottom-1 -left-1 w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-teal-700 hover:bg-teal-600 text-white flex items-center justify-center shadow-xs cursor-pointer transition-colors"
              >
                <Camera className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>

            <div className="min-w-0 space-y-0.5 sm:space-y-1">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="text-sm sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                  {student.fullName}
                </h2>
                <span className="text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  · {student.accountStatus === 'approved' ? 'حساب مفعّل' : 'قيد المراجعة'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1 text-[11px] sm:text-sm text-slate-600 dark:text-slate-300 font-medium">
                <span>{currentStageObj?.title || 'المرحلة الثانوية'}</span>
                <span aria-hidden="true">·</span>
                <span className="text-teal-700 dark:text-teal-400 font-semibold">
                  {gradeConfig?.title || 'الصف الثالث الثانوي'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {student.attendanceType === 'in_person'
                    ? 'سنتر'
                    : 'أونلاين'}
                </span>
              </div>

              {student.bio ? (
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 line-clamp-1 sm:line-clamp-2 pt-0.5">
                  {student.bio}
                </p>
              ) : (
                <p className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-500">
                  كود الطالب:{' '}
                  <span dir="ltr" className="font-mono tabular-nums">
                    {student.id}
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Quick Share & Install Actions */}
          <div className="flex sm:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyAccountLink}
              className="flex-1 sm:flex-initial h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span className="sm:hidden">نسخ الرابط</span>
                  <span className="hidden sm:inline">نسخ رابط حسابي</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePwaAction}
              className="flex-1 sm:flex-initial h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span className="sm:hidden">{isInstalled ? 'مثبّت' : 'تثبيت'}</span>
              <span className="hidden sm:inline">{isInstalled ? 'التطبيق مثبّت' : 'تثبيت التطبيق'}</span>
            </button>
          </div>
        </div>

        {pwaNotice && (
          <p className="text-xs text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/40 p-2 sm:p-2.5 rounded-xl text-center">
            {pwaNotice}
          </p>
        )}

        {/* Quick Info Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[10px] sm:text-[11px] text-slate-400 block">
              <span className="sm:hidden">هاتفي</span>
              <span className="hidden sm:inline">رقم هاتفي</span>
            </span>
            <span
              dir="ltr"
              className="text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums block text-right truncate"
            >
              {student.phone || '—'}
            </span>
          </div>

          <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[10px] sm:text-[11px] text-slate-400 block">
              <span className="sm:hidden">ولي الأمر</span>
              <span className="hidden sm:inline">رقم ولي الأمر</span>
            </span>
            <span
              dir="ltr"
              className="text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums block text-right truncate"
            >
              {student.parentPhone || '—'}
            </span>
          </div>

          <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[10px] sm:text-[11px] text-slate-400 block">
              <span className="sm:hidden">الحصص</span>
              <span className="hidden sm:inline">نظام الحصص</span>
            </span>
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block truncate">
              {studentPlan?.weeklySessionsCount === 1
                ? 'حصة أسبوعيًا'
                : 'حصتان أسبوعيًا'}
            </span>
          </div>

          <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[10px] sm:text-[11px] text-slate-400 block">
              <span className="sm:hidden">الجلسة</span>
              <span className="hidden sm:inline">حالة الدخول</span>
            </span>
            <span className="text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-400 block truncate">
              <span className="sm:hidden">محفوظة</span>
              <span className="hidden sm:inline">محفوظ تلقائيًا</span>
            </span>
          </div>
        </div>
      </section>

      {/* 2. STEP-BY-STEP ACCOUNT SETUP & PROFILE WIZARD (خطوات بيانات الحساب) */}
      <section className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="p-3 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5">
          <div>
            <h2 className="text-xs sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5 sm:gap-2">
              <Edit3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="sm:hidden">بيانات الحساب</span>
              <span className="hidden sm:inline">خطوات إعداد وتعديل بيانات حسابك</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <span className="sm:hidden">تعديل واستعراض بياناتك خطوة بخطوة</span>
              <span className="hidden sm:inline">تصفّح خطوات بياناتك خطوة بخطوة وعدّل أي معلومة في أي وقت</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsStepWizardExpanded((prev) => !prev)}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg sm:rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            {isStepWizardExpanded ? 'طي الخطوات' : 'فتح الخطوات'}
          </button>
        </div>

        {isStepWizardExpanded && (
          <div className="p-4 sm:p-5 space-y-5">
            {/* Stepper Navigation Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {ACCOUNT_STEPS.map((st) => {
                const Icon = st.icon;
                const isCurrent = activeStep === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveStep(st.id)}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                      isCurrent
                        ? 'bg-teal-700 border-teal-700 text-white shadow-xs'
                        : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          isCurrent
                            ? 'text-teal-100'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        خطوة {st.id}
                      </span>
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isCurrent
                            ? 'text-white'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                    </div>
                    <span className="text-xs font-bold leading-snug truncate">
                      {st.title}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Step Body */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800/90">
              {/* STEP 1: PERSONAL INFO */}
              {activeStep === 1 && (
                <form onSubmit={handleSaveStep1} className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <div>
                      <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                        الخطوة ١ من ٥
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        البيانات الشخصية والصورة
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>تغيير الصورة</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        الاسم الثلاثي للطالب
                      </label>
                      <input
                        type="text"
                        value={editedName}
                        onChange={(e) => setEditedName(e.target.value)}
                        placeholder="اكتب اسمك الثلاثي كاملًا"
                        className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        النوع
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditedGender('male')}
                          className={`h-11 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            editedGender === 'male'
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          طالب (ذكر)
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditedGender('female')}
                          className={`h-11 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            editedGender === 'female'
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          طالبة (أنثى)
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      نبذة مختصرة أو هدفك الدراسي (اختياري)
                    </label>
                    <input
                      type="text"
                      value={editedBio}
                      onChange={(e) => setEditedBio(e.target.value)}
                      placeholder="مثال: أسعى للتفوق والحصول على الدرجة النهائية في اللغة العربية..."
                      className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="submit"
                      className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>حفظ البيانات الشخصية</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveStep(2)}
                      className="h-10 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>الخطوة التالية</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: PHONE NUMBERS */}
              {activeStep === 2 && (
                <form onSubmit={handleSaveStep2} className="space-y-4">
                  <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                      الخطوة ٢ من ٥
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      أرقام التواصل (الطالب وولي الأمر)
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        رقم موبايل الطالب (المستخدم في تسجيل الدخول)
                      </label>
                      <input
                        type="tel"
                        inputMode="numeric"
                        dir="ltr"
                        value={editedPhone}
                        onChange={(e) =>
                          setEditedPhone(
                            e.target.value.replace(/[^\d]/g, '').slice(0, 11)
                          )
                        }
                        placeholder="01012345678"
                        className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        رقم موبايل ولي الأمر (للمتابعة والتقارير)
                      </label>
                      <input
                        type="tel"
                        inputMode="numeric"
                        dir="ltr"
                        value={editedParentPhone}
                        onChange={(e) =>
                          setEditedParentPhone(
                            e.target.value.replace(/[^\d]/g, '').slice(0, 11)
                          )
                        }
                        placeholder="01098765432"
                        className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveStep(1)}
                        className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>السابق</span>
                      </button>
                      <button
                        type="submit"
                        className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>حفظ أرقام التواصل</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveStep(3)}
                      className="h-10 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>الخطوة التالية</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: STAGE, GRADE & ATTENDANCE */}
              {activeStep === 3 && (
                <form onSubmit={handleSaveStep3} className="space-y-4">
                  <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                      الخطوة ٣ من ٥
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      المرحلة الدراسية والصف ونظام الحضور
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        المرحلة الدراسية
                      </label>
                      <select
                        value={editedStageId}
                        onChange={(e) => {
                          const nextStageId = e.target.value;
                          setEditedStageId(nextStageId);
                          const stObj = activeStages.find(
                            (s) => s.id === nextStageId
                          );
                          const firstGrade = stObj?.grades.find((g) => g.isActive);
                          if (firstGrade) {
                            setEditedGradeId(firstGrade.id);
                          }
                        }}
                        className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      >
                        {activeStages.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        الصف الدراسي
                      </label>
                      <select
                        value={editedGradeId}
                        onChange={(e) => setEditedGradeId(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      >
                        {stageGrades.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        نظام الحضور
                      </label>
                      <select
                        value={editedAttendance}
                        onChange={(e) =>
                          setEditedAttendance(e.target.value as AttendanceType)
                        }
                        className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      >
                        <option value="in_person">حضوري في السنتر + المنصة</option>
                        <option value="online_only">أونلاين عبر المنصة فقط</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveStep(2)}
                        className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>السابق</span>
                      </button>
                      <button
                        type="submit"
                        className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>حفظ بيانات الدراسة</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveStep(4)}
                      className="h-10 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>الخطوة التالية</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 4: WEEKLY SCHEDULE SLOTS & NIBRAS PLAN */}
              {activeStep === 4 && (
                <form onSubmit={handleSaveStep4} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <div>
                      <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                        الخطوة ٤ من ٥
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        مواعيد الحصص الأسبوعية وخطة Nibras Plan
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      {onOpenSchedule && (
                        <button
                          type="button"
                          onClick={onOpenSchedule}
                          className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5 text-teal-600" />
                          <span>فتح الجدول الشبكي</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenNibrasPlanWizard}
                        className="h-9 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>معالج الخطة الكامل</span>
                      </button>
                    </div>
                  </div>

                  {/* Weekly Sessions Count Selector */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      عدد الحصص الأسبوعية
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setWeeklySessionsCount(1);
                          setSelectedSlotIds((prev) => prev.slice(0, 1));
                        }}
                        className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                          weeklySessionsCount === 1
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <span className="text-xs sm:text-sm font-bold block">
                          حصة واحدة في الأسبوع
                        </span>
                        <span
                          className={`text-[11px] ${
                            weeklySessionsCount === 1
                              ? 'text-teal-100'
                              : 'text-slate-400'
                          }`}
                        >
                          اختيار موعد أسبوعي واحد
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWeeklySessionsCount(2)}
                        className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                          weeklySessionsCount === 2
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <span className="text-xs sm:text-sm font-bold block">
                          حصتان في الأسبوع
                        </span>
                        <span
                          className={`text-[11px] ${
                            weeklySessionsCount === 2
                              ? 'text-teal-100'
                              : 'text-slate-400'
                          }`}
                        >
                          اختيار موعدين أسبوعيًا
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Available Slots for Student's Grade */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      المواعيد المتاحة لـ {gradeConfig?.title || 'صفك الدراسي'} (اختر{' '}
                      {weeklySessionsCount === 1 ? 'موعدًا واحدًا' : 'موعدين'})
                    </label>

                    {availableSlots.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                        لا توجد مواعيد مجموعات مضافة حاليًا لهذا الصف.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {availableSlots.map((slot) => {
                          const isSelected = selectedSlotIds.includes(slot.id);
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              onClick={() => handleToggleSlot(slot.id)}
                              className={`p-3.5 rounded-2xl border text-right transition-all flex items-start justify-between gap-2 cursor-pointer ${
                                isSelected
                                  ? 'bg-teal-50/90 dark:bg-teal-950/70 border-teal-600 text-slate-900 dark:text-white'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-600/40'
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                  {slot.dayLabel} — {slot.timeLabel}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                                  <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                                  <span>{slot.locationLabel || 'المقر الرئيسي'}</span>
                                  {slot.sessionTitle ? ` · ${slot.sessionTitle}` : ''}
                                </p>
                              </div>

                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                  isSelected
                                    ? 'bg-teal-600 text-white'
                                    : 'border border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveStep(3)}
                        className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>السابق</span>
                      </button>
                      <button
                        type="submit"
                        className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>حفظ المواعيد وتحديث الخطة</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveStep(5)}
                      className="h-10 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>الخطوة التالية</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 5: PASSWORD SECURITY & PRIVACY */}
              {activeStep === 5 && (
                <div className="space-y-5">
                  <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                      الخطوة ٥ من ٥
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      الأمان وتغيير كلمة المرور والخصوصية
                    </h3>
                  </div>

                  {/* Change Password Form */}
                  <form onSubmit={handleSavePassword} className="space-y-3.5">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      تعيين كلمة مرور جديدة للحساب
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="كلمة المرور الجديدة (٦ أحرف فأكثر)"
                          className="w-full h-11 pr-3.5 pl-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="تأكيد كلمة المرور الجديدة"
                        className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveStep(4)}
                        className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>السابق</span>
                      </button>

                      <button
                        type="submit"
                        disabled={isSavingPassword}
                        className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>
                          {isSavingPassword
                            ? 'جاري تحديث كلمة المرور...'
                            : 'حفظ كلمة المرور الجديدة'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {/* Privacy Toggles */}
                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      إعدادات الخصوصية في المنصة والمنتدى
                    </h4>

                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white block">
                            إظهار الإنجازات في المنتدى
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            مشاركة تفوقك وإتمامك للاختبارات مع زملائك في دفعتك
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={
                            student.privacySettings.showAutoAchievementsInForum
                          }
                          onClick={() =>
                            handleTogglePrivacy('showAutoAchievementsInForum')
                          }
                          className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 flex items-center ${
                            student.privacySettings.showAutoAchievementsInForum
                              ? 'bg-teal-600 justify-start'
                              : 'bg-slate-300 dark:bg-slate-700 justify-end'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-2xs" />
                        </button>
                      </div>

                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white block">
                            النشر والتعليق كمجهول افتراضيًا
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            إخفاء اسمك عند طرح الأسئلة في المنتدى أو التعليقات
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={
                            student.privacySettings.postAnonymouslyByDefault
                          }
                          onClick={() =>
                            handleTogglePrivacy('postAnonymouslyByDefault')
                          }
                          className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 flex items-center ${
                            student.privacySettings.postAnonymouslyByDefault
                              ? 'bg-teal-600 justify-start'
                              : 'bg-slate-300 dark:bg-slate-700 justify-end'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-2xs" />
                        </button>
                      </div>

                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white block">
                            إخفاء رقم الهاتف في الرابط العام
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            حماية خصوصية رقم هاتفك عند مشاركة ملفك الدراسي
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={
                            student.privacySettings.hidePhoneInPublicLink
                          }
                          onClick={() =>
                            handleTogglePrivacy('hidePhoneInPublicLink')
                          }
                          className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 flex items-center ${
                            student.privacySettings.hidePhoneInPublicLink
                              ? 'bg-teal-600 justify-start'
                              : 'bg-slate-300 dark:bg-slate-700 justify-end'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-2xs" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3. ACADEMIC SUMMARY & QUICK SHORTCUTS (ملخص مستواي وسجلي الدراسي) */}
      <section className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5 sm:space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs sm:text-base font-bold text-slate-900 dark:text-white">
              <span className="sm:hidden">سجلي الدراسي</span>
              <span className="hidden sm:inline">ملخص مستواي وسجلي الدراسي</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              <span className="sm:hidden">الحصص والواجبات والاختبارات</span>
              <span className="hidden sm:inline">إحصائياتك الحقيقية في الحصص، الواجبات، الاختبارات، والتدريبات</span>
            </p>
          </div>

          {onOpenAiWorkspace && (
            <button
              type="button"
              onClick={() =>
                onOpenAiWorkspace('حلل مستواي الدراسي الحالي واقترح خطة مراجعة')
              }
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg sm:rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[11px] sm:text-xs font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="sm:hidden">تحليل ذكي</span>
              <span className="hidden sm:inline">تحليل مستواي بالذكاء الاصطناعي</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              if (onOpenSessions) onOpenSessions();
              else onNavigateTab?.('learning');
            }}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 dark:bg-slate-800/50 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-800 text-right space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>الحصص</span>
              <BookOpen className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {completedSessionsCount} / {sessions.length}
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              نسبة الإتمام {sessionsPercent}%
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenAssignments) onOpenAssignments();
              else onNavigateTab?.('learning');
            }}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 dark:bg-slate-800/50 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-800 text-right space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>الواجبات</span>
              <ClipboardCheck className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {completedAssignmentsCount} / {assignments.length}
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              نسبة التسليم {assignmentsPercent}%
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenExams) onOpenExams();
              else onNavigateTab?.('learning');
            }}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 dark:bg-slate-800/50 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-800 text-right space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>الاختبارات</span>
              <Layers className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {examsAveragePercent}%
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              {completedExams.length} اختبار مكتمل
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('trainings')}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 dark:bg-slate-800/50 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-800 text-right space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>التدريبات</span>
              <Target className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {trainingsPercent}%
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              {completedNodesCount} وحدة مكتملة
            </p>
          </button>
        </div>

        {/* Chosen Weekly Slots & Attendance Log Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {/* Student's Selected Group Slots */}
          <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-teal-600" />
                <span>مواعيد حضوري المختارة</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsStepWizardExpanded(true);
                  setActiveStep(4);
                }}
                className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                تعديل المواعيد
              </button>
            </div>

            {chosenSlotsObjects.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {student.attendanceType === 'online_only'
                  ? 'أنت مسجل بنظام المتابعة أونلاين عبر المنصة.'
                  : 'لم تقم بتحديد مواعيد المجموعة بعد.'}
              </p>
            ) : (
              <div className="space-y-1.5">
                {chosenSlotsObjects.map((sl) => (
                  <div
                    key={sl.id}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {sl.dayLabel} — {sl.timeLabel}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {sl.locationLabel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Student's Attendance Record Summary */}
          <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-teal-600" />
                <span>سجل الحضور والغياب</span>
              </span>
              {attendanceRecords.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowFullAttendanceLog((prev) => !prev)}
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {showFullAttendanceLog ? 'إخفاء السجل' : 'عرض السجل الكامل'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block">حضرت</span>
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {attendedCount}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block">غبت</span>
                <span className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  {absentCount}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block">الالتزام</span>
                <span className="text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  {attendancePercent}%
                </span>
              </div>
            </div>

            {showFullAttendanceLog && attendanceRecords.length > 0 && (
              <div className="pt-2 space-y-1.5 max-h-44 overflow-y-auto">
                {attendanceRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {rec.sessionTitle}
                    </span>
                    <span
                      className={`font-bold shrink-0 ${
                        rec.status === 'present'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {rec.status === 'present' ? 'حاضر' : 'غائب'} · {rec.dateText}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. ACCOUNT SESSION CONTROLS & LOGOUT (تم إزالة زر معاينة وضع المراجعة نهائيًا) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onReplayOnboarding}
          className="h-10 sm:h-11 px-3 sm:px-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4 text-slate-500" />
          <span>إعادة الجولة التعريفية</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="h-10 sm:h-11 px-3 sm:px-4 rounded-xl sm:rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-rose-100/70 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>تسجيل الخروج من الحساب</span>
        </button>
      </section>

      {/* بوابة المطور - إدارة */}
      <DeveloperGatewayModal
        isOpen={isDevGatewayOpen}
        onClose={() => setIsDevGatewayOpen(false)}
      />
    </div>
  );
};
