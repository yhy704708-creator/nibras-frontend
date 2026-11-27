import {
  ClassGroup,
  ClassSessionRecord,
  ClassSessionSlot,
  DayOfWeekId,
  GroupMeetingSchedule,
  StudentPlan,
  StudentProfile,
} from '../types/platform';

const JS_DAY_BY_ID: Record<DayOfWeekId, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const ID_BY_JS_DAY: Record<number, DayOfWeekId> = {
  0: 'sunday',
  1: 'monday',
  2: 'tuesday',
  3: 'wednesday',
  4: 'thursday',
  5: 'friday',
  6: 'saturday',
};

const ARABIC_DAY_MAP: { match: string; dayId: DayOfWeekId; jsDay: number }[] = [
  { match: 'الأحد', dayId: 'sunday', jsDay: 0 },
  { match: 'الاحد', dayId: 'sunday', jsDay: 0 },
  { match: 'الإثنين', dayId: 'monday', jsDay: 1 },
  { match: 'الاثنين', dayId: 'monday', jsDay: 1 },
  { match: 'الثلاثاء', dayId: 'tuesday', jsDay: 2 },
  { match: 'الأربعاء', dayId: 'wednesday', jsDay: 3 },
  { match: 'الاربعاء', dayId: 'wednesday', jsDay: 3 },
  { match: 'الخميس', dayId: 'thursday', jsDay: 4 },
  { match: 'الجمعة', dayId: 'friday', jsDay: 5 },
  { match: 'السبت', dayId: 'saturday', jsDay: 6 },
];

/**
 * Normalizes Arabic-Indic digits (٠-٩) to standard Western digits (0-9).
 */
function normalizeDigits(str: string): string {
  return str.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

/**
 * Parses hour (0-23) and minute (0-59) from an Arabic time string like "4:00 عصرًا" or "6:30 مساءً".
 */
export function parseArabicTimeLabel(timeStr: string): {
  hour24: number;
  minute: number;
} | null {
  const normalized = normalizeDigits(timeStr || '');
  const timeMatch = normalized.match(/(\d{1,2})(?::(\d{2}))?/);
  if (!timeMatch) return null;

  let hour = parseInt(timeMatch[1], 10);
  const minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
  if (isNaN(hour) || hour < 0 || hour > 23) return null;

  const isPm =
    normalized.includes('مساء') ||
    normalized.includes('عصر') ||
    normalized.includes('ظهر') ||
    normalized.toLowerCase().includes('pm') ||
    normalized.includes('م');
  const isAm =
    normalized.includes('صباح') ||
    normalized.toLowerCase().includes('am') ||
    normalized.includes('ص');

  if (isPm && hour < 12) {
    hour += 12;
  } else if (isAm && hour === 12) {
    hour = 0;
  } else if (!isAm && !isPm && hour >= 1 && hour <= 8) {
    hour += 12;
  }

  return { hour24: hour, minute };
}

/**
 * Computes the next ISO occurrence date/time for a weekly ClassSessionSlot.
 */
export function computeNextSlotOccurrenceIso(
  slot: ClassSessionSlot,
  fromDate: Date = new Date()
): string {
  const targetDay = JS_DAY_BY_ID[slot.dayId] ?? 6;
  const parsedTime = parseArabicTimeLabel(slot.timeLabel) || {
    hour24: 16,
    minute: 0,
  };

  const result = new Date(fromDate);
  result.setSeconds(0, 0);
  result.setHours(parsedTime.hour24, parsedTime.minute, 0, 0);

  let diffDays = (targetDay - fromDate.getDay() + 7) % 7;
  if (diffDays === 0 && result.getTime() <= fromDate.getTime()) {
    diffDays = 7;
  }
  result.setDate(fromDate.getDate() + diffDays);
  return result.toISOString();
}

/**
 * Formats an ISO date/time string in clear Arabic format.
 */
export function formatScheduledDateTimeArabic(isoStr?: string): string {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (isNaN(dt.getTime())) return '';
  try {
    return dt.toLocaleString('ar-EG', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return isoStr;
  }
}

export function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatArabicDateOnly(ymd: string): string {
  if (!ymd) return '';
  const dt = new Date(`${ymd}T12:00:00`);
  if (isNaN(dt.getTime())) return ymd;
  try {
    return dt.toLocaleDateString('ar-EG', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return ymd;
  }
}

export interface MatchedGroupDateInfo {
  schedule: GroupMeetingSchedule;
  ymd: string;
  scheduledAtIso: string;
  locationLabel: string;
  dayAndTimeText: string;
  arabicDateLabel: string;
}

/**
 * Validates whether a YYYY-MM-DD date falls on one of the group's 1 or 2 fixed schedules.
 * If matched, binds time & location automatically from the schedule.
 */
export function matchGroupScheduleForDate(
  group: ClassGroup | null | undefined,
  ymd: string
): MatchedGroupDateInfo | null {
  if (!group || !ymd || !group.schedules || group.schedules.length === 0) {
    return null;
  }
  const probe = new Date(`${ymd}T12:00:00`);
  if (isNaN(probe.getTime())) return null;
  const dayId = ID_BY_JS_DAY[probe.getDay()];
  const matched = group.schedules.find((s) => s.dayId === dayId);
  if (!matched) return null;

  const parsedTime = parseArabicTimeLabel(matched.timeLabel) || {
    hour24: 16,
    minute: 0,
  };
  const [yr, mo, dy] = ymd.split('-').map(Number);
  const fullDate = new Date(yr, (mo || 1) - 1, dy || 1, parsedTime.hour24, parsedTime.minute, 0, 0);
  const locationLabel = matched.locationLabel || group.primaryLocation || 'السنتر الرئيسي';

  return {
    schedule: matched,
    ymd,
    scheduledAtIso: fullDate.toISOString(),
    locationLabel,
    dayAndTimeText: `${matched.dayLabel} — ${matched.timeLabel}`,
    arabicDateLabel: formatArabicDateOnly(ymd),
  };
}

/**
 * Returns the upcoming YYYY-MM-DD occurrences for each schedule of a group (default today+upcoming).
 */
export function getUpcomingDatesForGroup(
  group: ClassGroup | null | undefined,
  weeksAhead = 2
): MatchedGroupDateInfo[] {
  if (!group || !group.schedules || group.schedules.length === 0) return [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const totalDays = weeksAhead * 7 + 1;
  const results: MatchedGroupDateInfo[] = [];

  for (let offset = 0; offset < totalDays; offset++) {
    const candidate = new Date(today);
    candidate.setDate(today.getDate() + offset);
    const ymd = toLocalYmd(candidate);
    const match = matchGroupScheduleForDate(group, ymd);
    if (match) {
      results.push(match);
    }
  }
  return results;
}

/**
 * Computes the automatic homework delivery text = the group's VERY NEXT session date after the reference session date.
 */
export function computeNextSessionDeliveryDisplay(
  group: ClassGroup | null | undefined,
  referenceIsoOrYmd?: string
): string {
  if (!group || !group.schedules || group.schedules.length === 0) {
    return 'الحصة القادمة تلقائيًا';
  }
  const refDate = referenceIsoOrYmd
    ? new Date(
        referenceIsoOrYmd.length === 10
          ? `${referenceIsoOrYmd}T12:00:00`
          : referenceIsoOrYmd
      )
    : new Date();
  const baseDate = isNaN(refDate.getTime()) ? new Date() : refDate;
  baseDate.setHours(0, 0, 0, 0);

  for (let offset = 1; offset <= 14; offset++) {
    const candidate = new Date(baseDate);
    candidate.setDate(baseDate.getDate() + offset);
    const ymd = toLocalYmd(candidate);
    const match = matchGroupScheduleForDate(group, ymd);
    if (match) {
      return `الحصة القادمة: ${match.arabicDateLabel} (${match.schedule.timeLabel})`;
    }
  }
  const firstSch = group.schedules[0];
  return `الحصة القادمة: ${firstSch.dayLabel} (${firstSch.timeLabel})`;
}

export interface SessionAutoScheduleStatusResult {
  isEnded: boolean;
  isUpcoming: boolean;
  isActive: boolean;
  status: 'ended' | 'active' | 'upcoming';
  statusLabel: string;
  badgeLabel: string;
  scheduledDisplay: string;
}

/**
 * Automatically determines whether a session has ended according to its scheduled appointment
 * (`النظام يحدد انتهاء الحصة تلقائيًا حسب موعدها`).
 * Supports both `getSessionAutoScheduleStatus(session, slots)` and `getSessionAutoScheduleStatus({ session, allGradeSessions, slots, now })`.
 */
export function getSessionAutoScheduleStatus(
  arg1:
    | ClassSessionRecord
    | {
        session: ClassSessionRecord;
        allGradeSessions?: ClassSessionRecord[];
        slots?: ClassSessionSlot[];
        now?: Date;
      },
  arg2?: ClassSessionSlot[]
): SessionAutoScheduleStatusResult {
  const isDirectRecord = 'id' in arg1 && 'gradeId' in arg1 && 'title' in arg1;
  const session: ClassSessionRecord = isDirectRecord
    ? (arg1 as ClassSessionRecord)
    : (
        arg1 as {
          session: ClassSessionRecord;
          allGradeSessions?: ClassSessionRecord[];
          slots?: ClassSessionSlot[];
          now?: Date;
        }
      ).session;
  const allGradeSessions: ClassSessionRecord[] = isDirectRecord
    ? []
    : (arg1 as { allGradeSessions?: ClassSessionRecord[] }).allGradeSessions ||
      [];
  const slots: ClassSessionSlot[] = isDirectRecord
    ? arg2 || []
    : (arg1 as { slots?: ClassSessionSlot[] }).slots || arg2 || [];
  const now: Date = isDirectRecord
    ? new Date()
    : (arg1 as { now?: Date }).now || new Date();

  const linkedSlot = session.slotId
    ? slots.find((s) => s.id === session.slotId)
    : undefined;

  const scheduledDisplay =
    (session.dayAndTimeText && session.dayAndTimeText.trim()) ||
    (linkedSlot
      ? `${linkedSlot.dayLabel} — ${linkedSlot.timeLabel}`
      : '') ||
    formatScheduledDateTimeArabic(session.scheduledAtIso) ||
    session.dateText ||
    'حسب موعد المجموعة';

  const makeResult = (
    status: 'ended' | 'active' | 'upcoming',
    label: string
  ): SessionAutoScheduleStatusResult => ({
    isEnded: status === 'ended',
    isUpcoming: status === 'upcoming',
    isActive: status === 'active',
    status,
    statusLabel: label,
    badgeLabel: label === 'انتهت' ? 'انتهت الحصة' : label,
    scheduledDisplay,
  });

  // 1. Check explicit ISO scheduled date/time if saved on the session
  if (session.scheduledAtIso) {
    const startMs = new Date(session.scheduledAtIso).getTime();
    if (!isNaN(startMs)) {
      const durationMs = 90 * 60 * 1000; // 90 minutes standard session duration
      const endMs = startMs + durationMs;
      const nowMs = now.getTime();

      if (nowMs >= endMs) {
        return makeResult('ended', 'انتهت');
      }
      if (nowMs < startMs) {
        return makeResult('upcoming', 'لم تبدأ بعد');
      }
      return makeResult('active', 'جارية الآن');
    }
  }

  // 2. Check linked slot or dayAndTimeText + sequence order
  const sorted = [...allGradeSessions].sort(
    (a, b) => a.orderNumber - b.orderNumber
  );
  const maxOrder =
    sorted.length > 0 ? sorted[sorted.length - 1].orderNumber : session.orderNumber;

  const combinedText = `${session.dayAndTimeText || ''} ${
    session.dateText || ''
  }`.trim();

  if (session.sessionState === 'old') {
    return makeResult('ended', 'انتهت');
  }

  if (
    session.sessionState === 'upcoming' ||
    combinedText.includes('لم تبدأ') ||
    combinedText.includes('قريب')
  ) {
    return makeResult('upcoming', 'لم تبدأ بعد');
  }

  const newerActiveExists = sorted.some(
    (other) =>
      other.id !== session.id &&
      other.orderNumber > session.orderNumber &&
      other.sessionState !== 'upcoming' &&
      !(other.dateText || '').includes('لم تبدأ') &&
      !(other.dateText || '').includes('قريب')
  );

  if (newerActiveExists) {
    return makeResult('ended', 'انتهت');
  }

  const daySource = linkedSlot ? linkedSlot.dayLabel : combinedText;
  const timeSource = linkedSlot ? linkedSlot.timeLabel : combinedText;

  const matchedDay = linkedSlot
    ? { jsDay: JS_DAY_BY_ID[linkedSlot.dayId] }
    : ARABIC_DAY_MAP.find((d) => daySource.includes(d.match));
  const parsedTime = parseArabicTimeLabel(timeSource);

  if (matchedDay !== undefined && parsedTime) {
    const todayJs = now.getDay();
    if (todayJs === matchedDay.jsDay) {
      const startMinutesOfDay = parsedTime.hour24 * 60 + parsedTime.minute;
      const endMinutesOfDay = startMinutesOfDay + 90;
      const currentMinutesOfDay = now.getHours() * 60 + now.getMinutes();
      if (currentMinutesOfDay >= endMinutesOfDay) {
        return makeResult('ended', 'انتهت');
      }
      if (
        currentMinutesOfDay >= startMinutesOfDay &&
        currentMinutesOfDay < endMinutesOfDay
      ) {
        return makeResult('active', 'جارية الآن');
      }
    }
  }

  return makeResult('active', 'حسب الموعد');
}

/**
 * Finds all students linked to a given grade and optional groupId/slotId.
 */
export function getStudentsLinkedToSessionSlot(params: {
  gradeId: string;
  groupId?: string;
  slotId?: string;
  allStudents: { student: StudentProfile; plan: StudentPlan }[];
}): StudentProfile[] {
  const { gradeId, groupId, slotId, allStudents } = params;
  const gradeStudents = allStudents.filter(
    (entry) => entry.student.gradeId === gradeId
  );

  if (groupId) {
    const groupStudents = gradeStudents.filter(
      (entry) => (entry.student.groupId || entry.student.sessionSlotId) === groupId
    );
    return groupStudents.map((e) => e.student);
  }

  if (!slotId) {
    return gradeStudents.map((e) => e.student);
  }

  const slotStudents = gradeStudents.filter(
    (entry) =>
      entry.student.groupId === slotId ||
      entry.student.sessionSlotId === slotId ||
      entry.plan?.selectedSlotIds?.includes(slotId)
  );

  return (slotStudents.length > 0 ? slotStudents : gradeStudents).map(
    (e) => e.student
  );
}

/**
 * Convenience wrapper used by TeacherSessionsManager to get students linked to a session or draft.
 */
export function getStudentsLinkedToSession(
  sessionOrDraft: { gradeId: string; groupId?: string; slotId?: string },
  allStudents: { student: StudentProfile; plan: StudentPlan }[]
): StudentProfile[] {
  return getStudentsLinkedToSessionSlot({
    gradeId: sessionOrDraft.gradeId,
    groupId: sessionOrDraft.groupId,
    slotId: sessionOrDraft.slotId,
    allStudents,
  });
}
