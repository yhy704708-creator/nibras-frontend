export interface RefreshCooldownSnapshot {
  clickCount: number;
  cooldownUntilMs: number;
  secondsRemaining: number;
}

const STORAGE_PREFIX = 'nibras_status_refresh_cd_v1_';

function getStorageKey(studentId: string): string {
  return `${STORAGE_PREFIX}${studentId || 'anon'}`;
}

export function getRefreshCooldownSnapshot(studentId: string): RefreshCooldownSnapshot {
  if (!studentId) {
    return { clickCount: 0, cooldownUntilMs: 0, secondsRemaining: 0 };
  }
  try {
    const raw = localStorage.getItem(getStorageKey(studentId));
    if (!raw) {
      return { clickCount: 0, cooldownUntilMs: 0, secondsRemaining: 0 };
    }
    const parsed = JSON.parse(raw) as {
      clickCount?: number;
      cooldownUntilMs?: number;
    };
    const clickCount = Number(parsed.clickCount || 0);
    const cooldownUntilMs = Number(parsed.cooldownUntilMs || 0);
    const diffMs = cooldownUntilMs - Date.now();
    const secondsRemaining = diffMs > 0 ? Math.ceil(diffMs / 1000) : 0;
    return { clickCount, cooldownUntilMs, secondsRemaining };
  } catch {
    return { clickCount: 0, cooldownUntilMs: 0, secondsRemaining: 0 };
  }
}

/**
 * Progressive cooldown schedule per user spec:
 * - 1st click executes immediately, then enforces 30s cooldown.
 * - 2nd click (after 30s) executes, then enforces 60s (1 minute) cooldown.
 * - Subsequent clicks stay capped at 60s max cooldown.
 */
export function recordStatusRefreshCooldown(studentId: string): RefreshCooldownSnapshot {
  const current = getRefreshCooldownSnapshot(studentId);
  const nextClickCount = current.clickCount + 1;
  const durationSeconds = nextClickCount === 1 ? 30 : 60;
  const cooldownUntilMs = Date.now() + durationSeconds * 1000;

  try {
    localStorage.setItem(
      getStorageKey(studentId),
      JSON.stringify({
        clickCount: nextClickCount,
        cooldownUntilMs,
      })
    );
  } catch {
    // ignore storage errors
  }

  return {
    clickCount: nextClickCount,
    cooldownUntilMs,
    secondsRemaining: durationSeconds,
  };
}

export function formatRemainingCooldownArabic(seconds: number): string {
  if (seconds <= 0) return '';
  if (seconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const rem = seconds % 60;
    return rem > 0 ? `${mins} د ${rem} ث` : 'دقيقة واحدة';
  }
  return `${seconds} ثانية`;
}
