import React from 'react';
import { ThemeMode } from '../../types/platform';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeToggle } from '../common/ThemeToggle';

interface AuthWelcomeScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onGoToLogin: () => void;
  onGoToRegister: () => void;
  onReplayOnboarding: () => void;
  onGoToForgotPassword?: () => void;
  onOpenTeacherPortal?: () => void;
}

export const AuthWelcomeScreen: React.FC<AuthWelcomeScreenProps> = ({
  theme,
  onToggleTheme,
  onGoToLogin,
  onGoToRegister,
  onReplayOnboarding,
  onGoToForgotPassword,
  onOpenTeacherPortal,
}) => {
  return (
    <div className="min-h-dvh w-full flex flex-col justify-between bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none">
      {/* Top Bar */}
      <header className="w-full max-w-4xl mx-auto px-5 sm:px-8 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            جولة تعريفية
          </button>
          {onOpenTeacherPortal && (
            <button
              type="button"
              onClick={onOpenTeacherPortal}
              className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
            >
              لوحة التحكم
            </button>
          )}
        </div>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </header>

      {/* Center Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-5 sm:px-8 py-8 max-w-md mx-auto w-full text-center">
        <BrandLogo size="xl" />

        <h1 className="mt-6 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          النبراس
        </h1>

        <p className="mt-2 text-base sm:text-lg text-slate-600 dark:text-slate-400">
          أهلًا بك في النبراس
        </p>

        <div className="w-full mt-10 space-y-3.5">
          <button
            type="button"
            onClick={onGoToLogin}
            className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-base shadow-xs active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center"
          >
            تسجيل الدخول
          </button>

          <button
            type="button"
            onClick={onGoToRegister}
            className="min-h-[52px] w-full rounded-2xl bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 font-semibold text-base active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center"
          >
            إنشاء حساب جديد
          </button>

          <button
            type="button"
            onClick={onGoToForgotPassword || onGoToLogin}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer py-1 block mx-auto hover:underline"
          >
            نسيت كلمة المرور؟
          </button>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="w-full pb-6 text-center text-xs text-slate-400 dark:text-slate-500">
        منصة مستر حمادة معتوق للغة العربية
      </footer>
    </div>
  );
};
