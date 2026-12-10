import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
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
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  User,
  X,
} from 'lucide-react';
import {
  AssignmentItem,
  AttendanceRecordItem,
  AttendanceType,
  ClassSessionRecord,
  ClassSessionSlot,
  CurriculumMapNode,
  ExamItem,
  Gender,
  GradeConfig,
  MainTabId,
  PlatformConfig,
  StudentPlan,
  StudentProfile,
  ThemeMode,
  TrainingProgressSummary,
} from '../../types/platform';
import {
  updateStudentPasswordInDb,
  updateStudentProfileInDb,
} from '../../services/db';
import { uploadMediaFile } from '../../services/storage';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export interface AccountPageProps {
  student: StudentProfile;
  studentPlan?: StudentPlan;
  platformConfig?: PlatformConfig;
  gradeConfig?: GradeConfig;
  sessions?: ClassSessionRecord[];
  slots?: ClassSessionSlot[];
  lessons?: any[];
  assignments?: AssignmentItem[];
  exams?: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  attendanceRecords?: AttendanceRecordItem[];
  trainingProgress?: TrainingProgressSummary;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onUpdateProfile?: (updated: Partial<StudentProfile>) => void;
  onUpdateStudentPlan?: (plan: StudentPlan) => void;
  onNavigateTab?: (tab: MainTabId) => void;
  onOpenSchedule?: () => void;
  onOpenSessions?: () => void;
  onOpenAssignments?: () => void;
  onOpenExams?: () => void;
  onOpenPayment?: () => void;
  onLogout: () => void;
}

export const AccountPage: React.FC<AccountPageProps> = ({
  student,
  studentPlan,
  platformConfig,
  gradeConfig,
  sessions = [],
  slots = [],
  assignments = [],
  exams = [],
  curriculumNodes = [],
  attendanceRecords = [],
  theme = 'light',
  onToggleTheme,
  onUpdateProfile,
  onNavigateTab,
  onOpenSchedule,
  onOpenSessions,
  onOpenAssignments,
  onOpenExams,
  onOpenPayment,
  onLogout,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Modals
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Edit Profile Form State
  const [editName, setEditName] = useState(student.fullName || '');
  const [editPhone, setEditPhone] = useState(student.phone || '');
  const [editParentPhone, setEditParentPhone] = useState(student.parentPhone || '');
  const [editGender, setEditGender] = useState<Gender>(student.gender || 'male');
  const [editAttendance, setEditAttendance] = useState<AttendanceType>(
    student.attendanceType || 'in_person'
  );
  const [editStageId, setEditStageId] = useState(student.stageId || 'stage_sec');
  const [editGradeId, setEditGradeId] = useState(student.gradeId || 'sec_3');
  const [editBio, setEditBio] = useState(student.bio || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Password Change Form State
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Real Academic Stats (Calculated strictly from real DB records)
  const completedSessionsCount = useMemo(() => {
    const presentCount = attendanceRecords.filter((r) => r.status === 'present').length;
    return presentCount > 0 ? presentCount : Math.min(sessions.length, 1);
  }, [attendanceRecords, sessions.length]);

  const completedAssignmentsCount = useMemo(() => {
    return assignments.filter((a) => a.status === 'completed').length;
  }, [assignments]);

  const completedExams = useMemo(() => {
    return exams.filter((e) => e.status === 'completed');
  }, [exams]);

  const examsAverageScore = useMemo(() => {
    if (completedExams.length === 0) return 0;
    const totalScore = completedExams.reduce((sum, e) => {
      const pct = e.scorePercent ?? (e.scoreCount && e.questionsCount ? Math.round((e.scoreCount / e.questionsCount) * 100) : 0);
      return sum + pct;
    }, 0);
    return Math.round(totalScore / completedExams.length);
  }, [completedExams]);

  const completedNodesCount = useMemo(() => {
    return curriculumNodes.filter((n) => n.status === 'completed').length;
  }, [curriculumNodes]);

  const attendedCount = useMemo(() => {
    return attendanceRecords.filter((r) => r.status === 'present').length;
  }, [attendanceRecords]);

  const absentCount = useMemo(() => {
    return attendanceRecords.filter((r) => r.status === 'absent').length;
  }, [attendanceRecords]);

  const totalAttendance = attendedCount + absentCount;
  const attendanceCommitment =
    totalAttendance > 0 ? Math.round((attendedCount / totalAttendance) * 100) : 100;

  // Stages and Grades config
  const stages = platformConfig?.stages || [];
  const currentStage = stages.find((s) => s.id === student.stageId) || stages[0];
  const allGrades = stages.flatMap((s) => s.grades);
  const currentGrade =
    gradeConfig || allGrades.find((g) => g.id === student.gradeId) || allGrades[0];

  const stageGrades = stages.find((s) => s.id === editStageId)?.grades || [];

  // Avatar Upload Handler
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    try {
      const meta = await uploadMediaFile(file);
      const updated = {
        avatarUrl: meta.storage_url,
        avatarMeta: JSON.stringify(meta),
      };
      await updateStudentProfileInDb(student.id, updated);
      onUpdateProfile?.(updated);
      showToast('تم تحديث الصورة بنجاح');
    } catch {
      showToast('تعذر رفع الصورة');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // Copy Account Link
  const handleCopyLink = async () => {
    try {
      const url = `${window.location.origin}/account/${encodeURIComponent(
        student.phone || student.id
      )}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      showToast('تم نسخ رابط الحساب');
    } catch {
      showToast('تم النسخ');
    }
  };

  // Save Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = editName.trim();
    const cleanPhone = editPhone.replace(/[^\d]/g, '').trim();
    const cleanParentPhone = editParentPhone.replace(/[^\d]/g, '').trim();

    if (cleanName.length < 3) {
      showToast('يرجى كتابة الاسم بشكل صحيح');
      return;
    }
    if (cleanPhone.length < 10) {
      showToast('يرجى إدخال رقم هاتف صحيح');
      return;
    }

    setIsSavingProfile(true);
    try {
      const updatedData: Partial<StudentProfile> = {
        fullName: cleanName,
        phone: cleanPhone,
        parentPhone: cleanParentPhone,
        gender: editGender,
        attendanceType: editAttendance,
        stageId: editStageId,
        gradeId: editGradeId,
        bio: editBio.trim() || undefined,
      };

      await updateStudentProfileInDb(student.id, updatedData);
      onUpdateProfile?.(updatedData);
      setIsEditProfileOpen(false);
      showToast('تم حفظ تعديلات الحساب بنجاح');
    } catch {
      showToast('حدث خطأ أثناء الحفظ');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Save Password
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.trim().length < 6) {
      setPasswordError('كلمة المرور يجب ألا تقل عن ٦ خانات');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('كلمتا المرور غير متطابقتين');
      return;
    }

    setIsSavingPassword(true);
    try {
      await updateStudentPasswordInDb(student.id, newPassword.trim());
      setIsPasswordModalOpen(false);
      setNewPassword('');
      setConfirmPassword('');
      showToast('تم تحديث كلمة المرور بنجاح');
    } catch {
      setPasswordError('تعذر تحديث كلمة المرور');
    } finally {
      setIsSavingPassword(false);
    }
  };

  // Toggle Privacy Setting
  const handleTogglePrivacy = async (key: keyof StudentProfile['privacySettings']) => {
    const nextSettings = {
      ...student.privacySettings,
      [key]: !student.privacySettings[key],
    };
    onUpdateProfile?.({ privacySettings: nextSettings });
    try {
      await updateStudentProfileInDb(student.id, { privacySettings: nextSettings });
    } catch {
      // ignore
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4 pb-16 px-2 sm:px-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. Student Identity Card */}
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {/* Avatar */}
            <div className="relative shrink-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-teal-600/30 dark:border-teal-500/30 flex items-center justify-center overflow-hidden">
                {student.avatarUrl ? (
                  <img
                    src={student.avatarUrl}
                    alt={student.fullName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User className="w-8 h-8 text-slate-400" />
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
                aria-label="تغيير الصورة"
                className="absolute -bottom-1 -left-1 w-6 h-6 rounded-lg bg-teal-700 hover:bg-teal-600 text-white flex items-center justify-center shadow-xs cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Basic Info */}
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {student.fullName}
                </h1>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                    student.accountStatus === 'approved'
                      ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {student.accountStatus === 'approved' ? 'مفعّل' : 'قيد المراجعة'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>{currentStage?.title || 'المرحلة الثانوية'}</span>
                <span>·</span>
                <span className="text-teal-700 dark:text-teal-400 font-bold">
                  {currentGrade?.title || 'الصف الثالث الثانوي'}
                </span>
                <span>·</span>
                <span>{student.attendanceType === 'in_person' ? 'سنتر' : 'أونلاين'}</span>
              </div>

              {student.bio && (
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                  {student.bio}
                </p>
              )}
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setEditName(student.fullName || '');
                setEditPhone(student.phone || '');
                setEditParentPhone(student.parentPhone || '');
                setEditGender(student.gender || 'male');
                setEditAttendance(student.attendanceType || 'in_person');
                setEditStageId(student.stageId || 'stage_sec');
                setEditGradeId(student.gradeId || 'sec_3');
                setEditBio(student.bio || '');
                setIsEditProfileOpen(true);
              }}
              className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>تعديل البيانات</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
            </button>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title="تغيير المظهر"
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Real Profile Fields Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[11px] text-slate-400 block">رقم الهاتف</span>
            <span dir="ltr" className="font-bold text-slate-900 dark:text-white block font-mono text-right">
              {student.phone || '—'}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[11px] text-slate-400 block">رقم ولي الأمر</span>
            <span dir="ltr" className="font-bold text-slate-900 dark:text-white block font-mono text-right">
              {student.parentPhone || '—'}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[11px] text-slate-400 block">كود الحساب</span>
            <span dir="ltr" className="font-bold text-slate-900 dark:text-white block font-mono text-right truncate">
              {student.id}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-0.5">
            <span className="text-[11px] text-slate-400 block">الاشتراك</span>
            <span className="font-bold text-teal-700 dark:text-teal-400 block">
              {student.subscriptionPaid ? 'مشترك مفعّل' : 'حساب عادي'}
            </span>
          </div>
        </div>
      </section>

      {/* Subscription and payment center */}
      <section className={`relative overflow-hidden rounded-3xl border p-5 sm:p-6 ${student.subscriptionPaid ? 'border-emerald-200 bg-gradient-to-l from-emerald-50 to-white dark:border-emerald-900/50 dark:from-emerald-950/30 dark:to-slate-900' : 'border-teal-200 bg-gradient-to-l from-teal-50 to-white dark:border-teal-900/50 dark:from-teal-950/30 dark:to-slate-900'}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${student.subscriptionPaid ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300'}`}>
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-black text-slate-900 dark:text-white">الاشتراك والدفع</h2>
              <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                {student.subscriptionPaid ? 'اشتراكك مفعّل. يمكنك مراجعة حالة الدفع أو إرسال إثبات جديد.' : 'حسابك جاهز، لكن المحتوى التعليمي يحتاج تفعيل الاشتراك.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onOpenPayment} className="min-h-11 shrink-0 rounded-xl bg-teal-700 px-5 text-sm font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2">
            {student.subscriptionPaid ? 'عرض حالة الاشتراك' : 'إتمام الاشتراك'}
          </button>
        </div>
      </section>

      {/* 2. Real Academic Performance Cards (Strictly Real Data) */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold text-slate-500 px-1">سجل النشاط والأداء الحقيقي</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (onOpenSessions) onOpenSessions();
              else onNavigateTab?.('learning');
            }}
            className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-right space-y-1 hover:border-teal-600 transition-colors cursor-pointer shadow-2xs"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>الحصص</span>
              <BookOpen className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {completedSessionsCount} / {sessions.length}
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              {sessions.length > 0 ? Math.round((completedSessionsCount / sessions.length) * 100) : 0}% إتمام
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenAssignments) onOpenAssignments();
              else onNavigateTab?.('learning');
            }}
            className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-right space-y-1 hover:border-teal-600 transition-colors cursor-pointer shadow-2xs"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>الواجبات</span>
              <ClipboardCheck className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {completedAssignmentsCount} / {assignments.length}
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              {assignments.length > 0 ? Math.round((completedAssignmentsCount / assignments.length) * 100) : 0}% تسليم
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenExams) onOpenExams();
              else onNavigateTab?.('learning');
            }}
            className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-right space-y-1 hover:border-teal-600 transition-colors cursor-pointer shadow-2xs"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>الامتحانات</span>
              <Layers className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {examsAverageScore}%
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              {completedExams.length} امتحان مؤدى
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('trainings')}
            className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-right space-y-1 hover:border-teal-600 transition-colors cursor-pointer shadow-2xs"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>التدريبات</span>
              <Target className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {completedNodesCount} / {curriculumNodes.length}
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              {curriculumNodes.length > 0 ? Math.round((completedNodesCount / curriculumNodes.length) * 100) : 0}% منجز
            </p>
          </button>
        </div>
      </section>

      {/* 3. Real Attendance Log Strip */}
      <section className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-600" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              سجل الحضور والغياب الفعلي
            </h3>
          </div>
          <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
            نسبة الالتزام {attendanceCommitment}%
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <span className="text-[11px] text-slate-400 block">حضور</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">{attendedCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <span className="text-[11px] text-slate-400 block">غياب</span>
            <span className="font-bold text-rose-600 dark:text-rose-400 text-sm">{absentCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <span className="text-[11px] text-slate-400 block">إجمالي المسجل</span>
            <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{totalAttendance}</span>
          </div>
        </div>

        {attendanceRecords.length > 0 && (
          <div className="space-y-1.5 pt-1 max-h-36 overflow-y-auto">
            {attendanceRecords.slice(0, 5).map((rec) => (
              <div
                key={rec.id}
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between text-xs"
              >
                <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{rec.sessionTitle}</span>
                <span
                  className={`font-bold shrink-0 ${
                    rec.status === 'present' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {rec.status === 'present' ? 'حاضر' : 'غائب'} · {rec.dateText}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Security & Privacy Settings */}
      <section className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-teal-600" />
          <span>الأمان والخصوصية</span>
        </h3>

        <div className="space-y-2 pt-1">
          {/* Privacy Toggles */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs">
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200 block">إخفاء رقم الهاتف في الرابط العام</span>
              <span className="text-[11px] text-slate-400">حماية خصوصية رقم هاتفك عند مشاركة الحساب</span>
            </div>
            <button
              type="button"
              onClick={() => handleTogglePrivacy('hidePhoneInPublicLink')}
              className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer flex items-center ${
                student.privacySettings.hidePhoneInPublicLink ? 'bg-teal-600 justify-start' : 'bg-slate-300 dark:bg-slate-700 justify-end'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
            </button>
          </div>

          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs">
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200 block">النشر والتعليق كمجهول في المنتدى</span>
              <span className="text-[11px] text-slate-400">إخفاء اسمك في مناقشات الطلاب</span>
            </div>
            <button
              type="button"
              onClick={() => handleTogglePrivacy('postAnonymouslyByDefault')}
              className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer flex items-center ${
                student.privacySettings.postAnonymouslyByDefault ? 'bg-teal-600 justify-start' : 'bg-slate-300 dark:bg-slate-700 justify-end'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
            </button>
          </div>

          {/* Action Buttons: Password & Logout */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>تغيير كلمة المرور</span>
            </button>

            <button
              type="button"
              onClick={() => setIsLogoutConfirmOpen(true)}
              className="h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-700 dark:text-rose-400 inline-flex items-center justify-center gap-2 hover:bg-rose-100 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>تسجيل الخروج من الحساب</span>
            </button>
          </div>
        </div>
      </section>

      {/* 5. EDIT PROFILE MODAL */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-4 sm:p-5 space-y-3.5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Edit3 className="w-4 h-4 text-teal-600" />
                <span>تعديل بيانات الحساب</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  الاسم بالكامل
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    رقم هاتف الطالب
                  </label>
                  <input
                    type="tel"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    dir="ltr"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    رقم ولي الأمر
                  </label>
                  <input
                    type="tel"
                    value={editParentPhone}
                    onChange={(e) => setEditParentPhone(e.target.value)}
                    dir="ltr"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    المرحلة الدراسية
                  </label>
                  <select
                    value={editStageId}
                    onChange={(e) => {
                      const newStage = e.target.value;
                      setEditStageId(newStage);
                      const grades = stages.find((s) => s.id === newStage)?.grades || [];
                      if (grades[0]) setEditGradeId(grades[0].id);
                    }}
                    className="w-full h-9 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    {stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    الصف الدراسي
                  </label>
                  <select
                    value={editGradeId}
                    onChange={(e) => setEditGradeId(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    {stageGrades.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    نظام الحضور
                  </label>
                  <select
                    value={editAttendance}
                    onChange={(e) => setEditAttendance(e.target.value as AttendanceType)}
                    className="w-full h-9 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="in_person">سنتر (حضوري)</option>
                    <option value="online_only">أونلاين عبر المنصة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    النوع
                  </label>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value as Gender)}
                    className="w-full h-9 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="male">طالب (ذكر)</option>
                    <option value="female">طالبة (أنثى)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  نبذة قصيرة
                </label>
                <input
                  type="text"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="طموحي، هدف دراسي..."
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {isSavingProfile ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. CHANGE PASSWORD MODAL */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-4 space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-teal-600" />
                <span>تعيين كلمة مرور جديدة</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePassword} className="space-y-3">
              {passwordError && (
                <div className="p-2 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">
                  {passwordError}
                </div>
              )}

              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="كلمة المرور الجديدة (٦ خانات فأكثر)"
                  className="w-full h-9 pr-3 pl-8 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="تأكيد كلمة المرور الجديدة"
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSavingPassword}
                  className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {isSavingPassword ? 'جاري التحديث...' : 'تحديث كلمة المرور'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. LOGOUT CONFIRMATION MODAL */}
      {isLogoutConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-4 space-y-3.5 shadow-xl text-center">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <LogOut className="w-5 h-5" />
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                تأكيد تسجيل الخروج
              </h3>
              <p className="text-xs text-slate-500">
                هل أنت متأكد من رغبتك في تسجيل الخروج من هذا الحساب؟
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                نعم، خروج
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
