import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, CreditCard, Info, XCircle } from 'lucide-react';
import { StudentProfile } from '../../types/platform';

interface SubscriptionPaymentPageProps {
  student: StudentProfile;
  onUpdateStudent: (updated: StudentProfile) => void;
}

interface SubscriptionStatus {
  isActive: boolean;
  daysRemaining: number;
  expiresAt: string | null;
  startsAt: string | null;
  status: 'active' | 'expired' | 'not_started' | 'never_paid';
}

const calculateSubscriptionStatus = (student: StudentProfile): SubscriptionStatus => {
  // If never paid
  if (!student.subscriptionPaid && !student.subscriptionExpiresAt) {
    return {
      isActive: false,
      daysRemaining: 0,
      expiresAt: null,
      startsAt: null,
      status: 'never_paid',
    };
  }

  // If has expiry date from server
  if (student.subscriptionExpiresAt) {
    const now = new Date();
    const expiresAt = new Date(student.subscriptionExpiresAt);
    const diffMs = expiresAt.getTime() - now.getTime();
    const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (daysRemaining > 0) {
      return {
        isActive: true,
        daysRemaining,
        expiresAt: student.subscriptionExpiresAt,
        startsAt: student.subscriptionStartsAt || null,
        status: 'active',
      };
    } else {
      return {
        isActive: false,
        daysRemaining: 0,
        expiresAt: student.subscriptionExpiresAt,
        startsAt: student.subscriptionStartsAt || null,
        status: 'expired',
      };
    }
  }

  // Legacy: paid but no expiry (backward compatibility)
  if (student.subscriptionPaid) {
    return {
      isActive: true,
      daysRemaining: 999, // Unknown
      expiresAt: null,
      startsAt: null,
      status: 'active',
    };
  }

  return {
    isActive: false,
    daysRemaining: 0,
    expiresAt: null,
    startsAt: null,
    status: 'never_paid',
  };
};

export const SubscriptionPaymentPage: React.FC<SubscriptionPaymentPageProps> = ({
  student,
  onUpdateStudent,
}) => {
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus>(
    calculateSubscriptionStatus(student)
  );

  useEffect(() => {
    setSubscriptionStatus(calculateSubscriptionStatus(student));
  }, [student]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          حالة الاشتراك والدفع
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          متابعة حالة اشتراكك ومدى صلاحيته
        </p>
      </div>

      {/* Subscription Status Card */}
      {subscriptionStatus.status === 'active' && (
        <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-emerald-900 dark:text-emerald-200">
                اشتراكك نشط
              </h2>
              <p className="text-xs text-emerald-800 dark:text-emerald-300/90">
                يمكنك الوصول لجميع المحتويات والتدريبات
              </p>
            </div>
          </div>

          {subscriptionStatus.expiresAt && (
            <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-900/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  تاريخ البدء:
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  {subscriptionStatus.startsAt ? formatDate(subscriptionStatus.startsAt) : 'غير محدد'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  تاريخ الانتهاء:
                </span>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {formatDate(subscriptionStatus.expiresAt)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-emerald-200 dark:border-emerald-800">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  الأيام المتبقية:
                </span>
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {subscriptionStatus.daysRemaining} يوم
                </span>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-100/50 dark:bg-emerald-900/30">
            <Info className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
              اشتراكك صالح لمدة 30 يوم من تاريخ تأكيد الدفع. يمكنك الوصول لجميع الدروس والاختبارات والتدريبات خلال هذه الفترة.
            </p>
          </div>
        </div>
      )}

      {subscriptionStatus.status === 'expired' && (
        <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-600 text-white flex items-center justify-center">
              <Clock className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-amber-900 dark:text-amber-200">
                اشتراكك منتهي الصلاحية
              </h2>
              <p className="text-xs text-amber-800 dark:text-amber-300/90">
                يرجى تجديد الاشتراك للوصول للمحتويات
              </p>
            </div>
          </div>

          {subscriptionStatus.expiresAt && (
            <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-amber-200 dark:border-amber-900/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  تاريخ الانتهاء:
                </span>
                <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                  {formatDate(subscriptionStatus.expiresAt)}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-100/50 dark:bg-amber-900/30">
            <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              لقد انتهت صلاحية اشتراكك. يرجى التواصل مع مستر حمادة معتوق لتجديد الاشتراك والدفع مرة أخرى.
            </p>
          </div>
        </div>
      )}

      {subscriptionStatus.status === 'never_paid' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
              <CreditCard className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                لم تقم بالدفع بعد
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                يرجى إتمام عملية الدفع لتفعيل اشتراكك
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-2">
            <h3 className="text-sm font-bold text-blue-900 dark:text-blue-200">
              خطوات الدفع:
            </h3>
            <ol className="space-y-1.5 text-xs text-blue-800 dark:text-blue-300 list-decimal list-inside">
              <li>تواصل مع مستر حمادة معتوق للحصول على بيانات الحساب البنكي</li>
              <li>قم بالتحويل على الحساب المحدد</li>
              <li>ارفع صورة إيصال التحويل</li>
              <li>سيتم مراجعة الدفع وتأكيد اشتراكك خلال 24 ساعة</li>
            </ol>
          </div>

          <div className="flex items-start gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
            <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              بعد تأكيد الدفع، سيتم تفعيل اشتراكك لمدة 30 يوم من تاريخ التأكيد.
            </p>
          </div>
        </div>
      )}

      {/* Payment Instructions */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-teal-600" />
          <span>بيانات الدفع</span>
        </h3>

        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                رسوم الاشتراك الشهري:
              </span>
              <span className="text-sm font-bold text-teal-700 dark:text-teal-400">
                200 ج.م
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                مدة الاشتراك:
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                30 يوم
              </span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            للحصول على بيانات الدفع والتحويل، يرجى التواصل مع مستر حمادة معتوق عبر الواتساب أو الاتصال المباشر.
          </p>
        </div>
      </div>

      {/* Important Notes */}
      <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-3">
        <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <Info className="w-4 h-4" />
          <span>ملاحظات مهمة</span>
        </h3>
        <ul className="space-y-2 text-xs text-amber-800 dark:text-amber-300">
          <li className="flex items-start gap-2">
            <span className="text-amber-600 dark:text-amber-400 mt-0.5">•</span>
            <span>يتم حساب مدة الاشتراك 30 يوم من تاريخ تأكيد الدفع وليس من تاريخ التحويل</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-amber-600 dark:text-amber-400 mt-0.5">•</span>
            <span>يرجى الاحتفاظ بإيصال التحويل حتى يتم تأكيد الدفع</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-amber-600 dark:text-amber-400 mt-0.5">•</span>
            <span>عند انتهاء الاشتراك، لن تتمكن من الوصول للدروس والاختبارات حتى التجديد</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-amber-600 dark:text-amber-400 mt-0.5">•</span>
            <span>يمكنك تجديد الاشتراك في أي وقت قبل أو بعد انتهاء الصلاحية</span>
          </li>
        </ul>
      </div>
    </div>
  );
};
