/**
 * Session persistence helper using browser cookies + localStorage backup.
 * Ensures the student stays logged in across page refreshes, tab closures,
 * and device re-opens without requiring re-authentication, while all platform
 * profile data remains firmly anchored in the persistent database.
 */

const COOKIE_NAME = 'nibras_session_student_id';
const COOKIE_MAX_AGE_DAYS = 365;

export function setSessionCookie(studentId: string): void {
  try {
    const maxAgeSeconds = COOKIE_MAX_AGE_DAYS * 24 * 60 * 60;
    // Set cookie with Lax samesite and root path
    document.cookie = `${COOKIE_NAME}=${encodeURIComponent(
      studentId
    )}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
  } catch {
    // ignore cookie write restrictions in restricted environments
  }

  try {
    localStorage.setItem(COOKIE_NAME, studentId);
  } catch {
    // ignore
  }
}

export function getSessionCookie(): string | null {
  try {
    const cookies = document.cookie ? document.cookie.split(';') : [];
    for (const cookie of cookies) {
      const [rawKey, ...rest] = cookie.trim().split('=');
      if (rawKey === COOKIE_NAME) {
        const val = rest.join('=');
        if (val) {
          return decodeURIComponent(val);
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const fromStorage = localStorage.getItem(COOKIE_NAME);
    if (fromStorage) return fromStorage;
  } catch {
    // ignore
  }

  try {
    const fromSessionStorage = sessionStorage.getItem(COOKIE_NAME);
    if (fromSessionStorage) return fromSessionStorage;
  } catch {
    // ignore
  }

  try {
    const cachedProfile = getCachedStudentSession();
    if (cachedProfile?.student?.id) {
      return cachedProfile.student.id;
    }
  } catch {
    // ignore
  }

  return null;
}

export function clearSessionCookie(): void {
  try {
    document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // ignore
  }

  try {
    localStorage.removeItem(COOKIE_NAME);
    sessionStorage.removeItem(COOKIE_NAME);
    // Signing out must also drop the backend token.
    localStorage.removeItem('nibras_auth_token');
  } catch {
    // ignore
  }
}

const PROFILE_STORAGE_KEY = 'nibras_cached_student_profile';

export function saveCachedStudentSession(student: any, plan?: any): void {
  try {
    if (student && student.id) {
      setSessionCookie(student.id);
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify({ student, plan: plan || null })
      );
    }
  } catch {
    // ignore
  }
}

export function getCachedStudentSession(): { student: any; plan?: any } | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.student && parsed.student.id) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function clearCachedStudentSession(): void {
  clearSessionCookie();
  try {
    localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
