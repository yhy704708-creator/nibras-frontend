import React, { useEffect, useState } from 'react';
import {
  MoreVertical,
  Share,
  PlusSquare,
  Download,
  CheckCircle2,
  Smartphone,
  Monitor,
  Globe,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';

type DeviceType = 'android' | 'iphone' | 'desktop';

export const InstallAppAnimation: React.FC = () => {
  const [device, setDevice] = useState<DeviceType>('android');
  const [step, setStep] = useState<number>(0);

  // Detect user device on mount
  useEffect(() => {
    const ua = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) {
      setDevice('iphone');
    } else if (/android/.test(ua)) {
      setDevice('android');
    } else if (window.innerWidth >= 1024) {
      setDevice('desktop');
    } else {
      setDevice('android');
    }
  }, []);

  // Auto-advance animation steps smoothly
  useEffect(() => {
    const timer = setInterval(() => {
      setStep((prev) => (prev + 1) % 4);
    }, 2200);
    return () => clearInterval(timer);
  }, [device]);

  const handleDeviceChange = (newDevice: DeviceType) => {
    setDevice(newDevice);
    setStep(0);
  };

  return (
    <div className="w-full max-w-md mx-auto flex flex-col items-center">
      {/* Subtle Device Switcher */}
      <div
        role="tablist"
        aria-label="نوع الجهاز"
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 mb-5"
      >
        <button
          type="button"
          onClick={() => handleDeviceChange('android')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            device === 'android'
              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>أندرويد</span>
        </button>
        <button
          type="button"
          onClick={() => handleDeviceChange('iphone')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            device === 'iphone'
              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>آيفون</span>
        </button>
        <button
          type="button"
          onClick={() => handleDeviceChange('desktop')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            device === 'desktop'
              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Monitor className="w-3.5 h-3.5" />
          <span>الكمبيوتر</span>
        </button>
      </div>

      {/* Animated Interactive Device Frame */}
      <div className="relative w-full aspect-[4/3] max-h-[290px] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col justify-between p-4 sm:p-5">
        {/* Top Browser Bar Simulation */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-700/60">
          {/* Action Icon on Left in RTL */}
          <div className="flex items-center gap-1.5">
            {device === 'android' && (
              <div
                className={`relative p-1.5 rounded-lg transition-all duration-300 ${
                  step === 1
                    ? 'bg-teal-600 text-white scale-110 ring-4 ring-teal-500/25'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
                {step === 1 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                )}
              </div>
            )}

            {device === 'desktop' && (
              <div
                className={`relative px-2 py-1 rounded-lg flex items-center gap-1 text-xs font-medium transition-all duration-300 ${
                  step === 1
                    ? 'bg-teal-600 text-white scale-105 ring-4 ring-teal-500/25'
                    : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>تثبيت</span>
              </div>
            )}

            {device === 'iphone' && (
              <div className="w-6 h-6 flex items-center justify-center text-slate-400">
                <Globe className="w-3.5 h-3.5" />
              </div>
            )}
          </div>

          {/* Address URL Pill */}
          <div
            dir="ltr"
            className="flex-1 text-center text-xs font-mono text-slate-500 dark:text-slate-400 truncate px-2"
          >
            alnibras.edu.eg
          </div>

          {/* Window Controls / Brand Mini Icon */}
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-500/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" />
          </div>
        </div>

        {/* Center Stage Body */}
        <div className="relative flex-1 flex items-center justify-center my-2 overflow-hidden">
          {/* Step 0: Browser View */}
          {step === 0 && (
            <div className="flex flex-col items-center text-center animate-fadeIn transition-all duration-300">
              <BrandLogo size="md" />
              <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                منصة النبراس التعليمية
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                افتح المنصة من متصفحك المفضل
              </p>
            </div>
          )}

          {/* Step 1: Tap Menu / Share / Install */}
          {step === 1 && (
            <div className="flex flex-col items-center text-center transition-all duration-300">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 mb-2.5 shadow-xs">
                {device === 'android' && <MoreVertical className="w-7 h-7" />}
                {device === 'iphone' && <Share className="w-7 h-7" />}
                {device === 'desktop' && <Download className="w-7 h-7" />}
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {device === 'android' && 'اضغط على القائمة (الثلاث نقاط)'}
                {device === 'iphone' && 'اضغط على زر المشاركة بالأسفل'}
                {device === 'desktop' && 'اضغط على أيقونة التثبيت بشريط العنوان'}
              </p>
            </div>
          )}

          {/* Step 2: Select Add to Home Screen / Install Prompt */}
          {step === 2 && (
            <div className="w-full max-w-[260px] rounded-2xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-3 shadow-md transition-all duration-300">
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mb-2 px-1">
                {device === 'desktop' ? 'تثبيت تطبيق النبراس؟' : 'خيارات المتصفح'}
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-teal-600 text-white font-medium text-xs shadow-xs ring-4 ring-teal-500/20">
                <div className="flex items-center gap-2">
                  <PlusSquare className="w-4 h-4 shrink-0" />
                  <span>
                    {device === 'desktop'
                      ? 'تثبيت التطبيق الآن'
                      : 'الإضافة إلى الشاشة الرئيسية'}
                  </span>
                </div>
                <span className="w-2 h-2 rounded-full bg-amber-300 animate-ping" />
              </div>
            </div>
          )}

          {/* Step 3: Installed on Home Screen / Standalone Window */}
          {step === 3 && (
            <div className="flex flex-col items-center text-center transition-all duration-300">
              <div className="relative">
                <BrandLogo size="lg" className="scale-105 transition-transform" />
                <span className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <span className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                النبراس
              </span>
              <span className="text-xs text-teal-700 dark:text-teal-400 mt-0.5 font-medium">
                {device === 'desktop'
                  ? 'يعمل الآن كتطبيق مستقل على جهازك'
                  : 'أصبح جاهزًا على شاشتك الرئيسية'}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Safari Bar for iPhone OR Step Selector Pills */}
        {device === 'iphone' && step === 1 ? (
          <div className="flex items-center justify-around py-1.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
            <span className="w-4 h-4 rounded-full bg-slate-300 dark:bg-slate-600" />
            <div className="p-1.5 rounded-lg bg-teal-600 text-white scale-110 ring-4 ring-teal-500/25">
              <Share className="w-4 h-4" />
            </div>
            <span className="w-4 h-4 rounded-full bg-slate-300 dark:bg-slate-600" />
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {[
              '١. المتصفح',
              device === 'iphone' ? '٢. مشاركة' : device === 'desktop' ? '٢. الأيقونة' : '٢. القائمة',
              '٣. إضافة',
              '٤. جاهز',
            ].map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx)}
                className={`py-1.5 px-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer truncate ${
                  step === idx
                    ? 'bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800'
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
