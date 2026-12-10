import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileImage,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Upload,
  User,
  XCircle,
} from 'lucide-react';
import {
  GradeConfig,
  PlatformConfig,
  StudentPlan,
  StudentProfile,
  ThemeMode,
} from '../../types/platform';
import { ThemeToggle } from '../common/ThemeToggle';
import { uploadMediaFile } from '../../services/storage';
import {
  createOrUpdatePaymentRequestInDb,
  fetchStudentApprovalSnapshotFromDb,
  fetchStudentPaymentRequestFromDb,
  PaymentRequestRecord,
  PaymentRequestStatus,
} from '../../services/db';
import { useStatusRefreshCooldown } from '../../hooks/useStatusRefreshCooldown';
import {
  EtisalatOfficialLogo,
  InstaPayOfficialLogo,
  OrangeOfficialLogo,
  VodafoneOfficialLogo,
  WeOfficialLogo,
} from '../teacher/TeacherPaymentSettingsManager';

export type PaymentMethodId = 'vodafone' | 'etisalat' | 'orange' | 'instapay' | 'we';

interface PaymentMethodConfig {
  id: PaymentMethodId;
  name: string;
  subName: string;
  brandColor: string;
  accountKey: string;
  defaultAccount: string;
  typeLabel: string;
  Logo: React.FC<{ size?: number; className?: string }>;
}

const PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'etisalat',
    name: 'اتصالات كاش',
    subName: 'Etisalat Cash · e&',
    brandColor: '#00A34D',
    accountKey: 'payment_etisalat',
    defaultAccount: '01114711585',
    typeLabel: 'محفظة إلكترونية',
    Logo: EtisalatOfficialLogo,
  },
  {
    id: 'vodafone',
    name: 'فودافون كاش',
    subName: 'Vodafone Cash',
    brandColor: '#E60000',
    accountKey: 'payment_vodafone',
    defaultAccount: '01114711585',
    typeLabel: 'محفظة إلكترونية',
    Logo: VodafoneOfficialLogo,
  },
  {
    id: 'instapay',
    name: 'إنستا باي',
    subName: 'InstaPay · IPN البنك المركزي',
    brandColor: '#006B70',
    accountKey: 'payment_instapay',
    defaultAccount: '01114711585',
    typeLabel: 'شبكة المدفوعات اللحظية IPN',
    Logo: InstaPayOfficialLogo,
  },
  {
    id: 'orange',
    name: 'أورانج كاش',
    subName: 'Orange Cash · أورانج مصر',
    brandColor: '#FF7900',
    accountKey: 'payment_orange',
    defaultAccount: '01222223344',
    typeLabel: 'محفظة إلكترونية',
    Logo: OrangeOfficialLogo,
  },
  {
    id: 'we',
    name: 'WE كاش',
    subName: 'WE Pay · المصرية للاتصالات',
    brandColor: '#5F259F',
    accountKey: 'payment_we',
    defaultAccount: '01555512345',
    typeLabel: 'محفظة إلكترونية',
    Logo: WeOfficialLogo,
  },
];

export interface StudentPaymentJourneyProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  student: StudentProfile;
  studentPlan?: StudentPlan;
  gradeObj?: GradeConfig;
  platformConfig: PlatformConfig;
  dbSettings: Record<string, string>;
  onBackToRegistration?: () => void;
  onPaymentApprovedAndComplete: (profile: StudentProfile, plan: StudentPlan) => void;
  initialStep?: 1 | 2 | 3 | 4 | 5;
}

export const StudentPaymentJourney: React.FC<StudentPaymentJourneyProps> = ({
  theme,
  onToggleTheme,
  student,
  studentPlan,
  gradeObj,
  platformConfig,
  dbSettings,
  onBackToRegistration,
  onPaymentApprovedAndComplete,
  initialStep = 1,
}) => {
  // Current active step in the 5 sequential screens (1..5)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(initialStep);

  // Selected payment method
  const [selectedMethodId, setSelectedMethodId] = useState<PaymentMethodId>('vodafone');

  // Sender details & proof upload
  const [senderNumber, setSenderNumber] = useState<string>(student.phone || '');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string>('');
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [isSubmittingProof, setIsSubmittingProof] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copiedAccount, setCopiedAccount] = useState<boolean>(false);

  // Live Payment Request Record (loaded for step 5)
  const [activeRequest, setActiveRequest] = useState<PaymentRequestRecord | null>(null);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Dynamic fee calculation: settings > grade fee > fallback 200
  const requiredAmount = useMemo(() => {
    const rawFee = dbSettings.payment_fee || dbSettings.subscription_default_fee;
    if (rawFee && !isNaN(Number(rawFee)) && Number(rawFee) > 0) {
      return Number(rawFee);
    }
    if (gradeObj?.monthlyFeeEGP && gradeObj.monthlyFeeEGP > 0) {
      return gradeObj.monthlyFeeEGP;
    }
    return 200;
  }, [dbSettings, gradeObj]);

  // Filter available payment methods enabled by teacher in portal settings
  const availableMethods = useMemo(() => {
    return PAYMENT_METHODS.filter((m) => {
      const enabledKey = `payment_${m.id}_enabled`;
      const isExplicitlyDisabled = dbSettings[enabledKey] === 'false';
      return !isExplicitlyDisabled;
    });
  }, [dbSettings]);

  // Active method config
  const currentMethodConfig = useMemo(() => {
    return (
      PAYMENT_METHODS.find((m) => m.id === selectedMethodId) || PAYMENT_METHODS[1]
    );
  }, [selectedMethodId]);

  // Resolve target transfer account number for selected method
  const transferTargetAccount = useMemo(() => {
    const fromSettings = dbSettings[currentMethodConfig.accountKey];
    if (fromSettings && fromSettings.trim()) {
      return fromSettings.trim();
    }
    return currentMethodConfig.defaultAccount;
  }, [dbSettings, currentMethodConfig]);

  // Check real DB status from BOTH students and payment_requests
  const checkPaymentAndAccountStatus = async () => {
    if (!student.id) {
      return { ok: false, message: 'يرجى إعادة تسجيل الدخول للتحقق.' };
    }

    const [snapshot, paymentReq] = await Promise.all([
      fetchStudentApprovalSnapshotFromDb(student.id).catch(() => null),
      fetchStudentPaymentRequestFromDb(student.id).catch(() => null),
    ]);

    if (paymentReq) {
      setActiveRequest(paymentReq);
    }

    const isPaymentApproved = paymentReq?.status === 'approved';

    if (isPaymentApproved) {
      const nextStudent: StudentProfile = snapshot?.student
        ? { ...snapshot.student, subscriptionPaid: true }
        : { ...student, subscriptionPaid: true };
      const nextPlan: StudentPlan = snapshot?.plan ||
        studentPlan || {
          isCompleted: false,
          weeklySessionsCount: 2,
          selectedSlotIds: [],
          weeklySchedule: [],
        };
      onPaymentApprovedAndComplete(nextStudent, nextPlan);
      return {
        ok: true,
        message: 'تمت الموافقة وتفعيل حسابك بنجاح!',
      };
    }

    if (paymentReq?.status === 'resubmit_needed') {
      return {
        ok: true,
        message: paymentReq.rejectionReason || 'يرجى رفع إثبات دفع جديد لمتابعة الاشتراك.',
      };
    }

    if (
      snapshot?.student?.accountStatus === 'rejected' ||
      paymentReq?.status === 'rejected'
    ) {
      return {
        ok: false,
        message:
          paymentReq?.rejectionReason ||
          snapshot?.student?.rejectionReason ||
          'تم رفض الطلب، يرجى مراجعة البيانات وإعادة الإرسال.',
      };
    }

    return {
      ok: true,
      message: snapshot?.student?.accountStatus === 'approved'
        ? 'حسابك مقبول. حالة الدفع منفصلة وما زالت قيد المراجعة.'
        : 'حسابك والدفع ما زالا قيد المراجعة من الإدارة.',
    };
  };

  const {
    secondsRemaining: cooldownSeconds,
    cooldownLabel,
    isRefreshing: isCooldownRefreshing,
    statusFeedback,
    handleRefreshClick,
  } = useStatusRefreshCooldown(student.id, checkPaymentAndAccountStatus);

  // Silent initial check when reaching step 5 (does not consume manual click cooldown)
  const loadPaymentRequestSilent = async () => {
    if (!student.id) return;
    setIsRefreshingStatus(true);
    try {
      await checkPaymentAndAccountStatus();
    } catch {
      // ignore
    } finally {
      setIsRefreshingStatus(false);
    }
  };

  useEffect(() => {
    if (step === 5) {
      loadPaymentRequestSilent();
    }
  }, [step]);

  // Copy target transfer account
  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(transferTargetAccount);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2200);
    } catch {
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2200);
    }
  };

  // Proof Image Selection with preview & validation
  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');

    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setErrorMsg('يرجى اختيار صورة صحيحة بصيغة (JPG أو PNG أو WebP)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('حجم الصورة كبير جدًا، يرجى اختيار صورة أقل من ١٠ ميجابايت');
      return;
    }

    setProofFile(file);
    const objectUrl = URL.createObjectURL(file);
    setProofPreviewUrl(objectUrl);
  };

  // Handle final submission of payment proof in Step 4
  const handleSubmitProof = async () => {
    setErrorMsg('');

    if (!senderNumber.trim() || senderNumber.trim().length < 5) {
      setErrorMsg('يرجى إدخال رقم الهاتف أو الحساب الذي قمت بالتحويل منه');
      return;
    }

    if (!proofFile && !proofPreviewUrl) {
      setErrorMsg('يرجى رفع صورة إثبات التحويل (سكرين شوت أو إيصال السداد)');
      return;
    }

    setIsSubmittingProof(true);
    try {
      let finalImageUrl = proofPreviewUrl;
      let finalMetaStr: string | undefined = undefined;

      if (proofFile) {
        const uploadMeta = await uploadMediaFile(proofFile);
        finalImageUrl = uploadMeta.storage_url;
        finalMetaStr = JSON.stringify(uploadMeta);
      }

      const reqRecord = await createOrUpdatePaymentRequestInDb({
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        stageId: student.stageId,
        gradeId: student.gradeId,
        amount: requiredAmount,
        paymentMethod: selectedMethodId,
        senderNumber: senderNumber.trim(),
        proofImageUrl: finalImageUrl,
        proofImageMeta: finalMetaStr,
        notes: paymentNotes.trim() || undefined,
      });

      setActiveRequest(reqRecord);
      setStep(5);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر رفع إثبات الدفع، يرجى التحقق من اتصالك والمحاولة مرة أخرى');
    } finally {
      setIsSubmittingProof(false);
    }
  };

  // Step Navigation Back handler
  const handleGoBack = () => {
    setErrorMsg('');
    if (step === 1) {
      if (onBackToRegistration) onBackToRegistration();
    } else if (step === 5) {
      if (activeRequest?.status === 'rejected' || activeRequest?.status === 'resubmit_needed') {
        setStep(4);
      } else if (onBackToRegistration) {
        onBackToRegistration();
      }
    } else {
      setStep((prev) => (prev - 1) as any);
    }
  };

  return (
    <div className="min-h-dvh w-full flex flex-col justify-between bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Header Bar */}
      <header className="w-full max-w-2xl mx-auto px-5 sm:px-8 pt-5">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleGoBack}
            disabled={isSubmittingProof}
            aria-label="رجوع"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          {/* Stepper Progress Indicator (5 distinct steps) */}
          <div className="flex-1 max-w-xs flex flex-col items-center gap-1.5">
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-teal-600 dark:bg-teal-500 transition-all duration-300 rounded-full"
                style={{ width: `${Math.round((step / 5) * 100)}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              خطوة الدفع {step} من ٥
            </span>
          </div>

          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      {/* Main Form Body */}
      <main className="flex-1 flex flex-col justify-center px-4 sm:px-8 py-6 max-w-lg mx-auto w-full">
        {/* =========================================================================
            الواجهة الأولى: الرسالة والمبلغ بس وزر أكمل (بدون مميزات أو تعقيد)
           ========================================================================= */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                رسوم الاشتراك
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                تفعيل باقة اللغة العربية لـ {gradeObj?.title || 'صفك الدراسي'}
              </p>
            </div>

            {/* Calm intro text without noisy banners */}
            <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/80 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-100 font-medium">
              {dbSettings.payment_intro_message ||
                dbSettings.payment_custom_message ||
                'أهلًا بك يا بطل في منصة النبراس مع مستر حمادة معتوق. لتفعيل حسابك الرسمي والانضمام إلى مجموعتك الدراسية ومتابعة الحصص والتدريبات، سننتقل معًا في خطوات بسيطة وسريعة لإتمام سداد الاشتراك.'}
            </div>

            {/* Dynamic Amount Card */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                  المبلغ المطلوب دفعه:
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-teal-700 dark:text-teal-400 tabular-nums">
                    {requiredAmount}
                  </span>
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                    ج.م (اشتراك شهري شامل)
                  </span>
                </div>
              </div>

              <span className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/80 text-teal-800 dark:text-teal-200 text-xs font-bold border border-teal-200 dark:border-teal-800">
                {gradeObj?.title || 'اللغة العربية'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>أكمل</span>
              <ArrowLeft className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* =========================================================================
            الواجهة الثانية: اختيار طريقة الدفع من الكروت المعتمدة المفعلة
           ========================================================================= */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                اختر طريقة الدفع
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                حدد الطريقة المناسبة لك للمتابعة إلى بيانات التحويل
              </p>
            </div>

            {availableMethods.length > 0 ? (
              <div className="space-y-3">
                {availableMethods.map((method) => {
                  const isSelected = selectedMethodId === method.id;
                  const MethodLogo = method.Logo;

                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => {
                        setSelectedMethodId(method.id);
                        setStep(3);
                      }}
                      className={`w-full p-4 rounded-2xl border text-right transition-all cursor-pointer flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'bg-white dark:bg-slate-900 border-teal-600 dark:border-teal-500 shadow-xs ring-2 ring-teal-500/20'
                          : 'bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="shrink-0">
                          <MethodLogo size={42} />
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                              {method.name}
                            </h3>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {method.typeLabel}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {method.subName}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  لا توجد وسائل دفع مفعّلة حاليًا
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
                  يقوم المدرس بتحديث وسائل الدفع من لوحة التحكم. يمكنك التواصل عبر واتساب لإتمام تفعيل اشتراكك يدويًا.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={availableMethods.length === 0}
              onClick={() => setStep(3)}
              className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>أكمل</span>
              <ArrowLeft className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* =========================================================================
            الواجهة الثالثة: بيانات التحويل ورقم المحفظة والفيديو وزر أكمل وتأكيد الحساب
           ========================================================================= */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                بيانات التحويل
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                حوّل المبلغ المطلوب عبر {currentMethodConfig.name}
              </p>
            </div>

            {/* Account & Amount Card */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  المبلغ المطلوب تحويله:
                </span>
                <span className="text-2xl font-black text-teal-700 dark:text-teal-400 tabular-nums">
                  {requiredAmount} ج.م
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {currentMethodConfig.id === 'instapay'
                    ? 'رقم التحويل أو عنوان الدفع اللحظي (IPA):'
                    : `رقم محفظة ${currentMethodConfig.name}:`}
                </label>

                <div className="flex items-center gap-2">
                  <div className="flex-1 h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center font-mono font-bold text-base text-slate-900 dark:text-white dir-ltr">
                    <span>{transferTargetAccount}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="h-12 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedAccount ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ الرقم</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Video Player or Concise Instructions */}
            {dbSettings.payment_video_url && dbSettings.payment_video_url.trim() ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                  فيديو توضيحي لخطوات التحويل:
                </span>
                <div className="relative rounded-xl overflow-hidden aspect-video bg-black flex items-center justify-center">
                  {dbSettings.payment_video_url.includes('youtube.com') ||
                  dbSettings.payment_video_url.includes('youtu.be') ? (
                    <iframe
                      src={
                        dbSettings.payment_video_url.includes('embed')
                          ? dbSettings.payment_video_url
                          : dbSettings.payment_video_url.replace('watch?v=', 'embed/')
                      }
                      title="طريقة التحويل"
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      controls
                      playsInline
                      src={dbSettings.payment_video_url}
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1.5 leading-relaxed">
                <span className="font-bold text-slate-900 dark:text-white block">
                  خطوات سريعة:
                </span>
                <p>١. افتح تطبيق محفظتك الإلكترونية أو تطبيق إنستا باي على هاتفك.</p>
                <p>٢. حوّل مبلغ ({requiredAmount} ج.م) إلى الرقم الموضح أعلاه.</p>
                <p>٣. التقط لقطة شاشة لإيصال التحويل واضغط الزر أدناه لتأكيد الحساب.</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (!senderNumber && student.phone) setSenderNumber(student.phone);
                setStep(4);
              }}
              className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>أكمل وتأكيد الحساب</span>
              <ArrowLeft className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* =========================================================================
            الواجهة الرابعة: تأكيد الحساب ورفع إثبات التحويل والدخول للمراجعة
           ========================================================================= */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                تأكيد الحساب والدخول للمراجعة
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                أدخل رقم الهاتف الذي قمت بالتحويل منه وارفع صورة إيصال السداد
              </p>
            </div>

            <div className="space-y-4">
              {/* Sender Phone Input */}
              <div>
                <label
                  htmlFor="sender-phone-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  رقم الهاتف أو الحساب المحول منه *
                </label>
                <input
                  id="sender-phone-input"
                  type="text"
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder={student.phone || '010XXXXXXXX أو معرف الحساب'}
                  className="w-full h-12 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              {/* Proof Screenshot Upload */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  صورة إيصال التحويل (سكرين شوت) *
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/jpg"
                  onChange={handleProofFileChange}
                  className="hidden"
                />

                {proofPreviewUrl ? (
                  <div className="relative p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="relative rounded-xl overflow-hidden max-h-56 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      <img
                        src={proofPreviewUrl}
                        alt="إثبات التحويل"
                        className="w-full h-full max-h-56 object-contain"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>تم اختيار الصورة</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                      >
                        تغيير الصورة
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full p-5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 bg-white/60 dark:bg-slate-900/60 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                      <Upload className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      اضغط لاختيار صورة إيصال أو سكرين شوت التحويل
                    </span>
                    <span className="text-[11px] text-slate-500">
                      JPG أو PNG أو WebP (أقل من ١٠ ميجابايت)
                    </span>
                  </button>
                )}
              </div>

              {/* Optional Notes */}
              <div>
                <label
                  htmlFor="payment-notes-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  ملاحظات إضافية (اختيارية)
                </label>
                <input
                  id="payment-notes-input"
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="اسم صاحب الحساب أو توقيت التحويل إن وجد"
                  className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={isSubmittingProof}
              onClick={handleSubmitProof}
              className="min-h-[54px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-75 text-white font-bold text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
            >
              {isSubmittingProof ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جاري تسجيل الطلب وتأكيد الحساب...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5" />
                  <span>أكمل وتأكيد الحساب والدخول للمراجعة</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* =========================================================================
            الواجهة الخامسة: صفحة قيد المراجعة النظيفة
           ========================================================================= */}
        {step === 5 && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                حالة طلب الاشتراك
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                متابعة مراجعة وتأكيد إثبات السداد من قِبل مستر حمادة معتوق
              </p>
            </div>

            {/* Status Card */}
            {(() => {
              const status: PaymentRequestStatus = activeRequest?.status || 'pending_review';

              if (status === 'approved') {
                return (
                  <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-center space-y-4">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-xl font-bold text-emerald-900 dark:text-emerald-200">
                        تم قبول الدفع وتفعيل حسابك بنجاح!
                      </h2>
                      <p className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-300/90 leading-relaxed">
                        أهلًا بك يا {student.fullName}، تم اعتماد سدادك وتفعيل صلاحيات باقة {gradeObj?.title || 'اللغة العربية'}.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onPaymentApprovedAndComplete(
                          { ...student, subscriptionPaid: true },
                          studentPlan || { isCompleted: true, weeklySessionsCount: 2, selectedSlotIds: [], weeklySchedule: [] }
                        )
                      }
                      className="min-h-[50px] w-full rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>الدخول إلى المنصة وبدء التعلم</span>
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  </div>
                );
              }

              if (status === 'rejected' || status === 'resubmit_needed') {
                return (
                  <div className="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-center space-y-4">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-600 text-white flex items-center justify-center">
                      <XCircle className="w-8 h-8" />
                    </div>

                    <div className="space-y-1.5">
                      <h2 className="text-xl font-bold text-rose-900 dark:text-rose-200">
                        تم رفض إثبات الدفع
                      </h2>
                      <p className="text-xs sm:text-sm text-rose-800 dark:text-rose-300/90 leading-relaxed">
                        لم يتم التأكد من صحة التحويل أو لم تصل العملية للحساب المحدد.
                      </p>
                    </div>

                    {activeRequest?.rejectionReason && (
                      <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-900 dark:text-rose-200 text-right">
                        <span className="font-bold block mb-0.5">سبب الرفض من المدرس:</span>
                        <span>{activeRequest.rejectionReason}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setStep(4)}
                      className="min-h-[48px] w-full rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>إعادة تقديم إثبات تحويل جديد</span>
                    </button>
                  </div>
                );
              }

              // Default: pending_review
              return (
                <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-xs">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Clock className="w-8 h-8 animate-pulse" />
                  </div>

                  <div className="space-y-1.5">
                    <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-xs font-bold inline-block">
                      طلبك قيد المراجعة
                    </span>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      تم استلام إثبات الدفع بنجاح
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                      يقوم مستر حمادة معتوق بمطابقة إيصال التحويل الآن، وسيتم تفعيل حسابك مباشرة فور الاعتماد.
                    </p>
                  </div>

                  {/* Summary Card */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 text-xs text-right space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">وسيلة الدفع:</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {currentMethodConfig.name}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">المبلغ:</span>
                      <span className="font-bold text-teal-700 dark:text-teal-400">
                        {requiredAmount} ج.م
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">رقم الحساب المحول منه:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white dir-ltr">
                        {senderNumber}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={
                        isRefreshingStatus ||
                        isCooldownRefreshing ||
                        cooldownSeconds > 0
                      }
                      onClick={handleRefreshClick}
                      className="min-h-[46px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-xs font-bold text-white disabled:text-slate-500 dark:disabled:text-slate-400 transition-colors inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isRefreshingStatus || isCooldownRefreshing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جاري التحقق من قاعدة البيانات...</span>
                        </>
                      ) : cooldownSeconds > 0 ? (
                        <>
                          <Clock className="w-4 h-4" />
                          <span>متاح التحديث بعد {cooldownLabel}</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-4 h-4" />
                          <span>تحديث حالة الحساب</span>
                        </>
                      )}
                    </button>

                    {statusFeedback && (
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {statusFeedback}
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Direct WhatsApp Support */}
            <div className="text-center pt-2">
              <a
                href={`https://wa.me/201114711585?text=${encodeURIComponent(
                  `السلام عليكم يا مستر حمادة معتوق، أنا الطالب ${student.fullName} ورقمي ${student.phone}، قمت بإرسال إثبات الدفع وأرغب في المساعدة بشأن تفعيل الحساب.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>تحتاج لتأكيد فوري أو استفسار؟ تواصل مع المستر مباشرة عبر واتساب</span>
              </a>
            </div>
          </div>
        )}
      </main>

      <div className="pb-4" />
    </div>
  );
};
