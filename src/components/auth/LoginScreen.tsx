import React, { useMemo, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, CheckCircle2 } from 'lucide-react';
import { PlatformConfig, StudentPlan, StudentProfile, ThemeMode } from '../../types/platform';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeToggle } from '../common/ThemeToggle';
import { loginStudentFromDb } from '../../services/db';

interface LoginScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBack: () => void;
  onLoginSuccess: (student: StudentProfile, plan: StudentPlan) => void;
  onGoToRegister: () => void;
  platformConfig?: PlatformConfig;
  initialForgotMode?: boolean;
  onOpenTeacherPortal?: () => void;
}

const AVAILABLE_GRADES_RESET = [
  'الصف الثالث الإعدادي',
  'الصف الأول الثانوي',
  'الصف الثاني الثانوي',
  'الصف الثالث الثانوي',
];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  theme,
  onToggleTheme,
  onBack,
  onLoginSuccess,
  onGoToRegister,
  platformConfig,
  initialForgotMode = false,
  onOpenTeacherPortal,
}) => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(initialForgotMode);
  const [resetSent, setResetSent] = useState(false);

  // Forgot password form fields
  const [resetName, setResetName] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [resetGrade, setResetGrade] = useState('الصف الثالث الثانوي');
  const [resetGender, setResetGender] = useState<'male' | 'female'>('male');
  const [generatedWhatsappUrl, setGeneratedWhatsappUrl] = useState('');

  const gradeOptions = useMemo(() => {
    if (platformConfig?.stages) {
      const activeGrs: string[] = [];
      platformConfig.stages
        .filter((s) => s.isActive)
        .forEach((s) => {
          s.grades
            .filter((g) => g.isActive)
            .forEach((g) => {
              activeGrs.push(g.title);
            });
        });
      if (activeGrs.length > 0) return activeGrs;
    }
    return AVAILABLE_GRADES_RESET;
  }, [platformConfig]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPhone = phone.trim();
    if (!cleanPhone || cleanPhone.length < 10) {
      setError('يرجى إدخال رقم هاتف صحيح مكون من ١١ رقمًا');
      return;
    }
    if (!password || password.length < 4) {
      setError('يرجى إدخال كلمة المرور');
      return;
    }

    setIsLoading(true);
    try {
      const { student, plan } = await loginStudentFromDb(cleanPhone, password);
      onLoginSuccess(student, plan);
    } catch (err: any) {
      setError(err?.message || 'تعذر تسجيل الدخول، تأكد من رقم الهاتف وكلمة المرور');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = resetName.trim();
    if (!cleanName || cleanName.length < 3) {
      setError('يرجى إدخال اسمك ثلاثيًا كاملًا');
      return;
    }

    const cleanPhone = resetPhone.trim();
    if (!cleanPhone || cleanPhone.length < 10) {
      setError('يرجى إدخال رقم الموبايل المسجل المكون من ١١ رقمًا');
      return;
    }

    if (!resetGrade) {
      setError('يرجى اختيار سنتك الدراسية');
      return;
    }

    const genderText = resetGender === 'male' ? 'طالب (ذكر)' : 'طالبة (أنثى)';
    const message = `السلام عليكم يا مستر حمادة معتوق،
لقد نسيت كلمة المرور الخاصة بحسابي على منصة النبراس وأرغب في استعادتها.

• الاسم: ${cleanName}
• رقم الموبايل: ${cleanPhone}
• السنة الدراسية: ${resetGrade}
• النوع: ${genderText}`;

    const whatsappUrl = `https://wa.me/201114711585?text=${encodeURIComponent(message)}`;
    setGeneratedWhatsappUrl(whatsappUrl);
    setResetSent(true);

    try {
      window.location.href = whatsappUrl;
    } catch {
      // browser blocked navigation
    }
  };

  return (
    <div className="min-h-dvh w-full flex flex-col justify-between bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="w-full max-w-4xl mx-auto px-5 sm:px-8 pt-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            if (forgotMode) {
              setForgotMode(false);
              setResetSent(false);
              setError('');
            } else {
              onBack();
            }
          }}
          aria-label="رجوع"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </header>

      {/* Main Form Container */}
      <main className="flex-1 flex flex-col justify-center px-5 sm:px-8 py-6 max-w-md mx-auto w-full">
        <div className="mb-6 flex flex-col items-start">
          <BrandLogo size="md" />
          <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {forgotMode ? 'استعادة كلمة المرور' : 'تسجيل الدخول'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {forgotMode
              ? 'أدخل بياناتك للتواصل المباشر مع مستر حمادة معتوق عبر واتساب واستعادة حسابك'
              : 'أدخل بيانات حسابك في منصة النبراس للمتابعة'}
          </p>
        </div>

        {forgotMode ? (
          <form onSubmit={handleResetRequest} className="space-y-4">
            {resetSent ? (
              <div className="p-5 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/80 text-right space-y-3">
                <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>تم تجهيز طلب استعادة كلمة المرور</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  تم توجيهك إلى واتساب مستر حمادة معتوق على الرقم <span className="font-mono font-bold dir-ltr">01114711585</span> بالبيانات المدخلة لمراجعتها وإرسال كلمة المرور لك فورًا.
                </p>
                {generatedWhatsappUrl && (
                  <a
                    href={generatedWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>فتح محادثة واتساب الآن</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setResetSent(false);
                  }}
                  className="min-h-[44px] w-full rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-300 transition-colors cursor-pointer"
                >
                  العودة لتسجيل الدخول
                </button>
              </div>
            ) : (
              <>
                {/* 1. اسم المستخدم / اسم الطالب */}
                <div>
                  <label
                    htmlFor="reset-name"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    الاسم بالكامل (اسم المستخدم)
                  </label>
                  <input
                    id="reset-name"
                    type="text"
                    value={resetName}
                    onChange={(e) => setResetName(e.target.value)}
                    placeholder="اكتب اسمك الثلاثي كما سجلته"
                    className="w-full h-12 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                  />
                </div>

                {/* 2. رقم الموبايل */}
                <div>
                  <label
                    htmlFor="reset-phone"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    رقم الموبايل
                  </label>
                  <input
                    id="reset-phone"
                    type="tel"
                    inputMode="numeric"
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 11))}
                    placeholder="01012345678"
                    className="w-full h-12 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-right font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                  />
                </div>

                {/* 3. السنة الدراسية */}
                <div>
                  <label
                    htmlFor="reset-grade"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    السنة الدراسية
                  </label>
                  <select
                    id="reset-grade"
                    value={resetGrade}
                    onChange={(e) => setResetGrade(e.target.value)}
                    className="w-full h-12 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 transition-all"
                  >
                    {gradeOptions.map((gr) => (
                      <option key={gr} value={gr}>
                        {gr}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. النوع: طالب (ذكر) أو طالبة (أنثى) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    النوع
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setResetGender('male')}
                      className={`h-11 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        resetGender === 'male'
                          ? 'bg-teal-50 dark:bg-teal-950/80 border-teal-600 text-teal-800 dark:text-teal-200 shadow-2xs'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      طالب (ذكر)
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetGender('female')}
                      className={`h-11 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        resetGender === 'female'
                          ? 'bg-teal-50 dark:bg-teal-950/80 border-teal-600 text-teal-800 dark:text-teal-200 shadow-2xs'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      طالبة (أنثى)
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="min-h-[48px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-sm transition-all cursor-pointer shadow-xs"
                >
                  إرسال طلب الاستعادة عبر واتساب
                </button>
              </>
            )}
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="login-phone"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                رقم الهاتف
              </label>
              <input
                id="login-phone"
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
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  كلمة المرور
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setError('');
                  }}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  نسيت كلمة المرور؟
                </button>
              </div>

              <div className="relative">
                <input
                  id="login-password"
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
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 text-white font-semibold text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جاري تسجيل الدخول...</span>
                </>
              ) : (
                <span>تسجيل الدخول</span>
              )}
            </button>
          </form>
        )}

        {/* Quiet Switch to Create Account */}
        <div className="mt-8 pt-6 border-t border-slate-200/70 dark:border-slate-800/80 text-center space-y-2">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ليس لديك حساب بعد؟{' '}
            <button
              type="button"
              onClick={onGoToRegister}
              className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              إنشاء حساب جديد
            </button>
          </p>
          {onOpenTeacherPortal && (
            <button
              type="button"
              onClick={onOpenTeacherPortal}
              className="text-xs text-slate-400 dark:text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer hover:underline"
            >
              الدخول إلى لوحة تحكم المعلم
            </button>
          )}
        </div>
      </main>

      <div className="pb-4" />
    </div>
  );
};
