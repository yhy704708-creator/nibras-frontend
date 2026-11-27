import { useCallback, useEffect, useState } from 'react';
import {
  formatRemainingCooldownArabic,
  getRefreshCooldownSnapshot,
  recordStatusRefreshCooldown,
} from '../utils/cooldownStorage';

export interface StatusCheckOutcome {
  ok?: boolean;
  message?: string;
}

export function useStatusRefreshCooldown(
  studentId: string,
  onCheckStatus: () => Promise<StatusCheckOutcome | void> | StatusCheckOutcome | void
) {
  const [secondsRemaining, setSecondsRemaining] = useState<number>(() =>
    getRefreshCooldownSnapshot(studentId).secondsRemaining
  );
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [statusFeedback, setStatusFeedback] = useState<string>('');

  // Keep synced when studentId changes
  useEffect(() => {
    setSecondsRemaining(getRefreshCooldownSnapshot(studentId).secondsRemaining);
  }, [studentId]);

  // Tick down every second while locked
  useEffect(() => {
    if (secondsRemaining <= 0) return;
    const timer = setInterval(() => {
      const next = getRefreshCooldownSnapshot(studentId).secondsRemaining;
      setSecondsRemaining(next);
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsRemaining, studentId]);

  const handleRefreshClick = useCallback(async () => {
    if (isRefreshing) return;
    const snap = getRefreshCooldownSnapshot(studentId);
    if (snap.secondsRemaining > 0) {
      setSecondsRemaining(snap.secondsRemaining);
      return;
    }

    setIsRefreshing(true);
    setStatusFeedback('');
    try {
      const result = await onCheckStatus();
      const recorded = recordStatusRefreshCooldown(studentId);
      setSecondsRemaining(recorded.secondsRemaining);
      if (result && typeof result === 'object' && result.message) {
        setStatusFeedback(result.message);
      } else {
        setStatusFeedback('تم تحديث حالة الحساب.');
      }
    } catch {
      const recorded = recordStatusRefreshCooldown(studentId);
      setSecondsRemaining(recorded.secondsRemaining);
      setStatusFeedback('تعذر التحقق من الحالة حاليًا، حاول بعد انتهاء العد.');
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, onCheckStatus, studentId]);

  return {
    secondsRemaining,
    cooldownLabel: formatRemainingCooldownArabic(secondsRemaining),
    isRefreshing,
    statusFeedback,
    setStatusFeedback,
    handleRefreshClick,
  };
}
