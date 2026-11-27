import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  PenTool,
  TrendingUp,
} from 'lucide-react';
import { ThemeMode } from '../../types/platform';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeToggle } from '../common/ThemeToggle';
import { InstallAppAnimation } from './InstallAppAnimation';

interface OnboardingFlowProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSkipToAuthWelcome: () => void;
  onGoToLogin: () => void;
  onGoToRegister: () => void;
}

const FLOATING_ARABIC_ELEMENTS = [
  { char: 'ض', top: '12%', right: '10%', size: 'text-5xl', delay: '0s', reverse: false },
  { char: 'ن', top: '20%', left: '12%', size: 'text-4xl', delay: '1.2s', reverse: true },
  { char: '؟', top: '66%', right: '14%', size: 'text-4xl', delay: '0.6s', reverse: true },
  { char: 'ب', top: '72%', left: '15%', size: 'text-5xl', delay: '1.8s', reverse: false },
  { char: 'ع', top: '38%', right: '6%', size: 'text-3xl', delay: '2.4s', reverse: false },
  { char: 'ق', top: '42%', left: '7%', size: 'text-3xl', delay: '0.9s', reverse: true },
];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  theme,
  onToggleTheme,
  onSkipToAuthWelcome,
  onGoToLogin,
  onGoToRegister,
}) => {
  const [screenIndex, setScreenIndex] = useState<number>(0);

  const handleNext = () => {
    if (screenIndex < 5) {
      setScreenIndex((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (screenIndex > 0) {
      setScreenIndex((prev) => prev - 1);
    }
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col justify-between bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden select-none">
      {/* Calm Floating Background Layer (Enhanced on Screen 1, Subtle on others) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-28 -right-28 w-96 h-96 rounded-full bg-teal-500/10 dark:bg-teal-500/10 blur-3xl animate-pulse-soft" />
        <div className="absolute -bottom-28 -left-28 w-96 h-96 rounded-full bg-amber-500/10 dark:bg-amber-500/10 blur-3xl animate-pulse-soft" />

        {screenIndex === 0 &&
          FLOATING_ARABIC_ELEMENTS.map((item, idx) => (
            <div
              key={idx}
              style={{
                top: item.top,
                right: item.right,
                left: item.left,
                animationDelay: item.delay,
              }}
              className={`absolute font-bold ${item.size} text-teal-700/12 dark:text-teal-400/12 ${
                item.reverse ? 'animate-float-reverse' : 'animate-float-slow'
              }`}
            >
              {item.char}
            </div>
          ))}
      </div>

      {/* Top Navigation Bar: Back (if > 0), Theme Toggle, and Skip (تخطي) */}
      <header className="relative z-20 w-full max-w-4xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {screenIndex > 0 ? (
            <button
              type="button"
              onClick={handleBack}
              aria-label="السابق"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <BrandLogo size="sm" />
          )}
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          {screenIndex < 5 && (
            <button
              type="button"
              onClick={onSkipToAuthWelcome}
              className="min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              تخطي
            </button>
          )}
        </div>
      </header>

      {/* Main Center Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 py-6 max-w-xl mx-auto w-full text-center">
        {/* SCREEN 1: مرحبًا بك في النبراس */}
        {screenIndex === 0 && (
          <div className="w-full flex flex-col items-center">
            <div className="relative mb-8">
              <div className="absolute -inset-4 rounded-full bg-teal-500/15 dark:bg-teal-400/10 blur-xl animate-pulse-soft" />
              <BrandLogo size="xl" />
            </div>

            <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
              style={{ textWrap: 'balance' }}
            >
              مرحبًا بك في النبراس
            </h1>

            <p className="mt-3 text-lg sm:text-xl font-medium text-teal-700 dark:text-teal-400">
              منصة مستر حمادة معتوق
            </p>

            <p className="mt-5 text-xs sm:text-sm font-medium tracking-wide text-slate-500 dark:text-slate-400">
              تعلم • تدرب • اختبر
            </p>
          </div>
        )}

        {/* SCREEN 2: ثبّت التطبيق */}
        {screenIndex === 1 && (
          <div className="w-full flex flex-col items-center">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
              ثبّت التطبيق
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              أضف النبراس إلى شاشتك الرئيسية لوصول أسرع في أي وقت
            </p>
            <InstallAppAnimation />
          </div>
        )}

        {/* SCREEN 3: التعلم */}
        {screenIndex === 2 && (
          <div className="w-full flex flex-col items-center">
            {/* Visual Composition for Structured Arabic Learning */}
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-5 mb-8 shadow-xs text-right">
              <div className="flex items-center justify-between mb-4">
                <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </div>
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  النحو • البلاغة • الأدب
                </span>
              </div>
              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    الدرس الأول • القواعد النحوية
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    إعمال اسم الفاعل وصيغ المبالغة
                  </p>
                </div>
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-300">
                  <span>ملزمة الشرح والأمثلة الإعرابية</span>
                  <span className="text-teal-700 dark:text-teal-400 font-semibold">جاهزة</span>
                </div>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              تعلّم بوضوح وترتيب
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              دروس وملازم منظمة تغطي كل فروع اللغة العربية بأسلوب واضح ومبسط.
            </p>
          </div>
        )}

        {/* SCREEN 4: التدريب */}
        {screenIndex === 3 && (
          <div className="w-full flex flex-col items-center">
            {/* Visual Composition for Interactive Arabic Practice */}
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-5 mb-8 shadow-xs text-right">
              <div className="flex items-center justify-between mb-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <PenTool className="w-5 h-5" />
                </div>
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  تطبيق فوري
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-white mb-3 leading-relaxed">
                «أَمُنْجِزٌ أَخُوكَ وَعْدَهُ؟» — إعراب كلمة (أخوك):
              </p>
              <div className="space-y-2">
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-500/40 text-teal-800 dark:text-teal-200 text-xs font-semibold">
                  <span>فاعل لاسم الفاعل سد مسد الخبر</span>
                  <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-xs">
                  خبر المبتدأ مرفوع بالواو
                </div>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              تدرّب باستمرار
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              تطبيقات وواجبات متدرجة تثبّت القواعد وتنمّي مهارة الإعراب والتذوق.
            </p>
          </div>
        )}

        {/* SCREEN 5: الاختبارات ومتابعة المستوى */}
        {screenIndex === 4 && (
          <div className="w-full flex flex-col items-center">
            {/* Visual Composition for Exams & Progress */}
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-5 mb-8 shadow-xs text-right">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <ClipboardCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      الاختبار التقييمي الشامل
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      متابعة دقيقة لمستواك
                    </p>
                  </div>
                </div>
                <span className="text-lg font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  ٩٥٪
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3">
                <div className="h-full w-[92%] rounded-full bg-teal-600 dark:bg-teal-500" />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <TrendingUp className="w-3.5 h-3.5" />
                  تقدم مستمر في النحو والبلاغة
                </span>
                <span className="tabular-nums">١٩ / ٢٠</span>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              اختبر وتابع مستواك
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              اختبارات دورية وتقييم واضح يساعدك على معرفة نقاط قوتك أولًا بأول.
            </p>
          </div>
        )}

        {/* SCREEN 6: جاهز تبدأ؟ */}
        {screenIndex === 5 && (
          <div className="w-full flex flex-col items-center">
            <div className="mb-7">
              <BrandLogo size="xl" />
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              جاهز تبدأ؟
            </h1>
            <p className="mt-2.5 text-base sm:text-lg text-slate-600 dark:text-slate-400">
              ابدأ رحلتك مع النبراس
            </p>

            {/* Equal-importance Login & Create Account Buttons */}
            <div className="w-full max-w-sm mt-9 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={onGoToLogin}
                className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-base shadow-sm active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center"
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={onGoToRegister}
                className="min-h-[52px] w-full rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-semibold text-base shadow-sm active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center"
              >
                إنشاء حساب جديد
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Action Area for Screens 1 to 5 */}
      <footer className="relative z-20 w-full max-w-md mx-auto px-5 sm:px-8 pb-8 pt-2">
        {screenIndex < 5 && (
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[54px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-base shadow-sm active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>التالي</span>
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
      </footer>
    </div>
  );
};
