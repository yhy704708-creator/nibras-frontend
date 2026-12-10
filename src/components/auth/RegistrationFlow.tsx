import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  User,
} from 'lucide-react';
import {
  AttendanceType,
  ClassGroup,
  Gender,
  PlatformConfig,
  StudentPlan,
  StudentProfile,
  ThemeMode,
} from '../../types/platform';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeToggle } from '../common/ThemeToggle';
import { uploadMediaFile } from '../../services/storage';
import {
  fetchClassGroups,
  registerStudentInDb,
} from '../../services/db';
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

interface RegistrationFlowProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  platformConfig: PlatformConfig;
  onBackToWelcome: () => void;
  onCompleteRegistration: (profile: StudentProfile, plan: StudentPlan) => void;
}

export const RegistrationFlow: React.FC<RegistrationFlowProps> = ({
  theme,
  onToggleTheme,
  platformConfig,
  onBackToWelcome,
  onCompleteRegistration,
}) => {
  // 10 logical steps (1..10)
  const [step, setStep] = useState<number>(1);

  // Form State
  const [fullName, setFullName] = useState<string>('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [phone, setPhone] = useState<string>('');
  const [confirmPhone, setConfirmPhone] = useState<string>('');
  const [parentPhone, setParentPhone] = useState<string>('');
  const [attendanceType, setAttendanceType] = useState<AttendanceType | ''>('');
  const [stageId, setStageId] = useState<string>('');
  const [gradeId, setGradeId] = useState<string>('');
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [avatarMeta, setAvatarMeta] = useState<string>('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState<boolean>(false);
  const [bio, setBio] = useState<string>('');
  
  const [error, setError] = useState<string>('');
  const [isCreating, setIsCreating] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeStages = platformConfig.stages.filter((s) => s.isActive);
  const selectedStageObj = activeStages.find((s) => s.id === stageId);
  const activeGrades = selectedStageObj?.grades.filter((g) => g.isActive) || [];
  const selectedGradeObj = activeGrades.find((g) => g.id === gradeId);

  const [gradeGroups, setGradeGroups] = useState<ClassGroup[]>([]);

  // Load available session slots & groups for chosen grade from DB
  useEffect(() => {
    if (!gradeId) {
      setGradeGroups([]);
      setSelectedSlotId('');
      return;
    }

    let cancelled = false;
    (async () => {
      setIsLoadingSlots(true);
      try {
        const allGroups = await fetchClassGroups().catch(() => []);
        if (cancelled) return;
        const matchingGroups = (allGroups || []).filter((g) => g.gradeId === gradeId);
        setGradeGroups(matchingGroups);
      } catch {
        if (!cancelled) setGradeGroups([]);
      } finally {
        if (!cancelled) {
          setIsLoadingSlots(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [gradeId]);

  const getPasswordStrength = (pwd: string): { score: number; label: string; colorClass: string } => {
    if (!pwd) return { score: 0, label: '', colorClass: 'bg-slate-200 dark:bg-slate-800' };
    let score = 1;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 8 && /[0-9]/.test(pwd)) score++;
    if (pwd.length >= 8 && /[A-Za-z\u0600-\u06FF]/.test(pwd) && /[0-9]/.test(pwd)) score++;

    if (score <= 1) return { score: 1, label: 'ضعيفة', colorClass: 'bg-rose-500' };
    if (score === 2) return { score: 2, label: 'متوسطة', colorClass: 'bg-amber-500' };
    if (score === 3) return { score: 3, label: 'جيدة', colorClass: 'bg-teal-500' };
    return { score: 4, label: 'قوية جدًا', colorClass: 'bg-emerald-500' };
  };

  const pwdStrength = getPasswordStrength(password);

  const handleBack = () => {
    setError('');
    if (step === 1) {
      onBackToWelcome();
    } else if (step === 8 && attendanceType !== 'in_person') {
      setStep(6);
    } else {
      setStep((prev) => prev - 1);
    }
  };

  const validateAndNext = () => {
    setError('');

    if (step === 1) {
      const words = fullName.trim().split(/\s+/).filter(Boolean);
      if (words.length < 3) {
        setError('يرجى كتابة الاسم الثلاثي كاملًا');
        return;
      }
      if (!gender) {
        setError('يرجى اختيار النوع');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (phone.length < 11) {
        setError('يرجى إدخال رقم موبايل صحيح مكون من ١١ رقمًا');
        return;
      }
      if (phone !== confirmPhone) {
        setError('رقم الموبايل وتأكيد الرقم غير متطابقين');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (parentPhone.length < 11) {
        setError('يرجى إدخال رقم موبايل ولي الأمر مكونًا من ١١ رقمًا');
        return;
      }
      if (parentPhone === phone) {
        setError('يرجى إدخال رقم ولي أمر مختلف عن رقمك الشخصي');
        return;
      }
      setStep(4);
      return;
    }

    if (step === 4) {
      if (!attendanceType) {
        setError('يرجى اختيار حالة الحضور للمتابعة');
        return;
      }
      setStep(5);
      return;
    }

    if (step === 5) {
      if (!stageId) {
        setError('يرجى اختيار المرحلة الدراسية');
        return;
      }
      setStep(6);
      return;
    }

    if (step === 6) {
      if (!gradeId) {
        setError('يرجى اختيار الصف الدراسي');
        return;
      }
      setStep(attendanceType === 'in_person' ? 7 : 8);
      return;
    }

    if (step === 7) {
      if (attendanceType === 'in_person' && !gradeGroups.some((group) => group.id === selectedSlotId)) {
        setError(gradeGroups.length
          ? 'يرجى اختيار المجموعة أولًا للمتابعة'
          : 'لا توجد مجموعة متاحة لهذا الصف حاليًا. تواصل مع الإدارة لإضافتها قبل إنشاء الحساب.');
        return;
      }
      setStep(8);
      return;
    }

    if (step === 8) {
      if (password.length < 6) {
        setError('كلمة المرور يجب ألا تقل عن ٦ أحرف أو أرقام');
        return;
      }
      if (password !== confirmPassword) {
        setError('كلمة المرور وتأكيدها غير متطابقين');
        return;
      }
      setStep(9);
      return;
    }

    if (step === 9) {
      if (isUploadingAvatar) {
        setError('يرجى الانتظار حتى يكتمل رفع الصورة');
        return;
      }
      setStep(10);
      return;
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setIsUploadingAvatar(true);
    try {
      const uploadedMeta = await uploadMediaFile(file);
      setAvatarUrl(uploadedMeta.storage_url);
      setAvatarMeta(JSON.stringify(uploadedMeta));
    } catch (err: any) {
      setError(err?.message || 'تعذر رفع الصورة، حاول مرة أخرى');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleFinalSubmit = async () => {
    setError('');
    if (isUploadingAvatar) {
      setError('يرجى الانتظار حتى يكتمل رفع الصورة');
      return;
    }
    if (attendanceType === 'in_person' && !gradeGroups.some((group) => group.id === selectedSlotId)) {
      setError('يجب اختيار مجموعة حضورية قبل إنشاء الحساب');
      setStep(7);
      return;
    }

    setIsCreating(true);
    try {
      const newProfile: StudentProfile = {
        id: `st-${Date.now()}`,
        fullName: fullName.trim(),
        gender: (gender as Gender) || 'male',
        phone,
        parentPhone,
        attendanceType: (attendanceType as AttendanceType) || 'in_person',
        stageId: stageId || 'secondary',
        gradeId: gradeId || 'sec-3',
        avatarUrl: avatarUrl || undefined,
        avatarMeta: avatarMeta || undefined,
        bio: bio.trim() || undefined,
        accountStatus: 'pending_approval',
        groupId: attendanceType === 'in_person' ? selectedSlotId : undefined,
        sessionSlotId: attendanceType === 'in_person' ? selectedSlotId : undefined,
        subscriptionPaid: false,
        joinedAt: 'الآن',
        lastActiveAt: 'الآن',
        privacySettings: {
          postAnonymouslyByDefault: false,
          showAutoAchievementsInForum: true,
          hidePhoneInPublicLink: true,
        },
      };

      const { student: savedStudent, plan: savedPlan } = await registerStudentInDb({
        profile: newProfile,
        password,
        avatarMeta: avatarMeta || undefined,
        selectedSlotId: attendanceType === 'in_person' ? selectedSlotId : undefined,
        groupId: attendanceType === 'in_person' ? selectedSlotId : undefined,
      });

      onCompleteRegistration(savedStudent, savedPlan);
    } catch (err: any) {
      setError(err?.message || 'حدث خطأ أثناء إنشاء الحساب في قاعدة البيانات');
    } finally {
      setIsCreating(false);
    }
  };

  const progressPercentage = Math.round((step / 9) * 100);

  return (
    <div className="min-h-dvh w-full flex flex-col justify-between bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar with Back Button, Subtle Progress Bar, and Theme Toggle */}
      <header className="w-full max-w-2xl mx-auto px-5 sm:px-8 pt-5">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleBack}
            disabled={isCreating}
            aria-label="رجوع"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          {/* Subtle clean progress bar */}
          <div className="flex-1 max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-teal-600 dark:bg-teal-500 transition-all duration-300 rounded-full"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>

          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      {/* Step Content */}
      <main className="flex-1 flex flex-col justify-center px-5 sm:px-8 py-6 max-w-md mx-auto w-full">
        {/* STEP 1: الاسم الثلاثي + النوع */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                إنشاء حساب جديد
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                ابدأ بإدخال اسمك الثلاثي باللغة العربية
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <label
                  htmlFor="reg-fullname"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
                >
                  الاسم الثلاثي
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: أحمد محمد عبد الرحمن"
                  className="w-full h-13 px-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-base focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2.5">
                  النوع
                </span>
                <div className="grid grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setGender('male')}
                    className={`min-h-[56px] rounded-2xl border text-base font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      gender === 'male'
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 text-teal-800 dark:text-teal-200 ring-2 ring-teal-600/15'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <span>ذكر</span>
                    {gender === 'male' && <Check className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setGender('female')}
                    className={`min-h-[56px] rounded-2xl border text-base font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      gender === 'female'
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 text-teal-800 dark:text-teal-200 ring-2 ring-teal-600/15'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <span>أنثى</span>
                    {gender === 'female' && <Check className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: رقم الموبايل + تأكيد رقم الموبايل */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                رقم الموبايل
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                سيتم استخدام هذا الرقم لتسجيل الدخول إلى حسابك
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
                >
                  رقم الموبايل
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 11))}
                  placeholder="01012345678"
                  className="w-full h-13 px-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-right font-mono tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-phone"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
                >
                  تأكيد رقم الموبايل
                </label>
                <input
                  id="reg-confirm-phone"
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  value={confirmPhone}
                  onChange={(e) => setConfirmPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 11))}
                  placeholder="01012345678"
                  className="w-full h-13 px-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-right font-mono tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: رقم موبايل ولي الأمر */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                رقم موبايل ولي الأمر
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                للتواصل والمتابعة الدورية لمستوى الطالب
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-parent-phone"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                رقم موبايل ولي الأمر
              </label>
              <input
                id="reg-parent-phone"
                type="tel"
                inputMode="numeric"
                dir="ltr"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 11))}
                placeholder="01098765432"
                className="w-full h-13 px-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-right font-mono tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
              />
            </div>
          </div>
        )}

        {/* STEP 4: سؤال الحضور (قبل اختيار المرحلة) */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
                style={{ textWrap: 'balance' }}
              >
                هل أنت بتحضر حضوري مع المستر؟
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                اختر نظام متابعتك الحالي
              </p>
            </div>

            <div className="space-y-3.5">
              <button
                type="button"
                onClick={() => setAttendanceType('in_person')}
                className={`w-full p-5 rounded-2xl border text-right transition-all flex items-center justify-between cursor-pointer ${
                  attendanceType === 'in_person'
                    ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 ring-2 ring-teal-600/15'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div>
                  <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    نعم، بحضر حضوري
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    مسجل في مجموعات الحضور مع مستر حمادة معتوق
                  </p>
                </div>
                <div
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                    attendanceType === 'in_person'
                      ? 'bg-teal-600 border-teal-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {attendanceType === 'in_person' && <Check className="w-4 h-4" />}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAttendanceType('online_only')}
                className={`w-full p-5 rounded-2xl border text-right transition-all flex items-center justify-between cursor-pointer ${
                  attendanceType === 'online_only'
                    ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 ring-2 ring-teal-600/15'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div>
                  <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    لا، حابب أجرب المنصة
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    أرغب في الاشتراك والمتابعة أونلاين عبر النبراس
                  </p>
                </div>
                <div
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                    attendanceType === 'online_only'
                      ? 'bg-teal-600 border-teal-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {attendanceType === 'online_only' && <Check className="w-4 h-4" />}
                </div>
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: اختر المرحلة (بصريًا بدون Dropdown) */}
        {step === 5 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                اختر المرحلة
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                حدد مرحلتك الدراسية الحالية
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5">
              {activeStages.map((stage) => {
                const isSelected = stageId === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      setStageId(stage.id);
                      // Reset grade if stage changed
                      if (stageId !== stage.id) {
                        setGradeId('');
                      }
                    }}
                    className={`w-full p-5 rounded-2xl border text-right transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 ring-2 ring-teal-600/15'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <p className="text-xl font-bold text-slate-900 dark:text-white">
                        {stage.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {stage.description}
                      </p>
                    </div>
                    <div
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {isSelected && <Check className="w-4 h-4" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 6: اختيار الصف الدراسي حسب المرحلة المختارة */}
        {step === 6 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                اختر الصف الدراسي
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {selectedStageObj?.subtitle || 'حدد صفك الدراسي'}
              </p>
            </div>

            <div className="space-y-3">
              {activeGrades.map((grade) => {
                const isSelected = gradeId === grade.id;
                return (
                  <button
                    key={grade.id}
                    type="button"
                    onClick={() => setGradeId(grade.id)}
                    className={`w-full p-4.5 rounded-2xl border text-right transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 ring-2 ring-teal-600/15'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        {grade.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {grade.description}
                      </p>
                    </div>
                    <div
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {isSelected && <Check className="w-4 h-4" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 7: اختيار المجموعة أو الموعد المسجل في قواعد البيانات للصف الدراسي */}
        {step === 7 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                اختر مجموعتك
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                المجموعات المتاحة لـ {selectedGradeObj?.title || 'صفك الدراسي'}
              </p>
            </div>

            {isLoadingSlots ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  جاري تحميل المجموعات المتاحة من قاعدة البيانات...
                </p>
              </div>
            ) : gradeGroups.length > 0 ? (
              <div className="space-y-3">
                {gradeGroups.map((group) => {
                  const isSelected = selectedSlotId === group.id;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => setSelectedSlotId(group.id)}
                      className={`w-full p-4.5 rounded-2xl border text-right transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 ring-2 ring-teal-600/15'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-base text-slate-900 dark:text-white">
                            {group.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300">
                            {group.sessionsPerWeek === 2 ? 'حصتان أسبوعياً' : 'حصة واحدة أسبوعياً'}
                          </span>
                        </div>

                        {/* Meetings details */}
                        <div className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-300">
                          {group.schedules.map((sch, sIdx) => (
                            <div key={sch.id || sIdx} className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 font-bold text-teal-700 dark:text-teal-400">
                                <Calendar className="w-3.5 h-3.5" />
                                {sch.dayLabel}:
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                {sch.timeLabel}
                              </span>
                              <span className="inline-flex items-center gap-1 text-slate-400">
                                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                {sch.locationLabel || group.primaryLocation}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="text-[11px] text-slate-400">
                          المقر الرئيسي: {group.primaryLocation}
                        </div>
                      </div>

                      <div
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 self-end sm:self-center ${
                          isSelected
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {isSelected && <Check className="w-4 h-4" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-right space-y-2">
                <p className="font-bold text-amber-900 dark:text-amber-200 text-sm">
                  لا توجد مجموعات محددة حاليًا
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-300/80 leading-relaxed">
                  يقوم المستر بإضافة وتحديث المجموعات من لوحة التحكم، يمكنك المتابعة والضغط على التالي لإنشاء حسابك والدخول للمنصة بشكل طبيعي.
                </p>
              </div>
            )}
          </div>
        )}

        {/* STEP 8: إنشاء كلمة المرور + تأكيدها */}
        {step === 8 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                أنشئ كلمة المرور
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                اختر كلمة مرور قماية لحماية حسابك
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
                >
                  إنشاء كلمة المرور
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-13 pr-4 pl-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-base focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {/* Password Strength Indicator */}
                {password.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    <div className="grid grid-cols-4 gap-1.5 h-1.5">
                      {[1, 2, 3, 4].map((level) => (
                        <div
                          key={level}
                          className={`rounded-full transition-colors ${
                            pwdStrength.score >= level
                              ? pwdStrength.colorClass
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      قوة كلمة المرور:{' '}
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {pwdStrength.label}
                      </span>
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
                >
                  تأكيد كلمة المرور
                </label>
                <input
                  id="reg-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-13 px-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-base focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 9: صورة الحساب والنبذة الشخصية (اختيارية) */}
        {step === 9 && (
          <div className="space-y-6">
            <div className="text-center">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                الصورة الشخصية والنبذة
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                خطوة اختيارية لتمييز ملفك الشخصي في المنصة
              </p>
            </div>

            <div className="flex flex-col items-center py-2">
              <div className="relative w-28 h-28 rounded-full bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center overflow-hidden shadow-xs">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="الصورة الشخصية"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User className="w-12 h-12 text-slate-400 dark:text-slate-500" />
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />

              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 min-h-[44px] px-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isUploadingAvatar ? (
                  <>
                    <Loader2 className="w-4 h-4 text-teal-600 animate-spin" />
                    <span>جاري رفع الصورة...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4 text-teal-600" />
                    <span>{avatarUrl ? 'تغيير الصورة' : 'رفع صورة شخصية'}</span>
                  </>
                )}
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                نبذة عنك (اختيارية)
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="أنا طالب متفوق أطمح للدرجة النهائية في اللغة العربية..."
                className="w-full p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all resize-none"
              />
            </div>
          </div>
        )}

        {/* Validation Error */}
        {error && (
          <p className="mt-4 text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        {/* Steps 1..9 Action Buttons */}
        {step <= 9 && (
          <div className="mt-8 space-y-3">
            <button
              type="button"
              onClick={step === 9 ? handleFinalSubmit : validateAndNext}
              disabled={step === 9 && isCreating}
              className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isCreating ? 'جارٍ إنشاء الحساب...' : step === 9 ? 'إنشاء الحساب' : 'التالي'}</span>
              {step === 9 ? <CheckCircle2 className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
            </button>

          </div>
        )}
      </main>

      <div className="pb-4" />
    </div>
  );
};
