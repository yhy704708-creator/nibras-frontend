import {
  AssignmentItem,
  ClassGroup,
  ClassSessionRecord,
  ClassSessionSlot,
  CurriculumMapNode,
  DayOfWeekId,
  ExamItem,
  GradeConfig,
  GroupMeetingSchedule,
  LessonItem,
  MainTabId,
  PlatformConfig,
  PrivateTutoringLesson,
  StudentPlan,
  StudentProfile,
  TrainingProgressSummary,
  WeeklyDayPlan,
  WeeklyTaskItem,
} from '../types/platform';

export const ORDERED_DAYS: { id: DayOfWeekId; label: string }[] = [
  { id: 'friday', label: 'الجمعة' },
  { id: 'saturday', label: 'السبت' },
  { id: 'sunday', label: 'الأحد' },
  { id: 'monday', label: 'الاثنين' },
  { id: 'tuesday', label: 'الثلاثاء' },
  { id: 'wednesday', label: 'الأربعاء' },
  { id: 'thursday', label: 'الخميس' },
];

export const JS_DAY_TO_DAY_ID: Record<number, DayOfWeekId> = {
  0: 'sunday',
  1: 'monday',
  2: 'tuesday',
  3: 'wednesday',
  4: 'thursday',
  5: 'friday',
  6: 'saturday',
};

export const JS_DAY_INDEX_BY_ID: Record<DayOfWeekId, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export function formatMinutesArabic(minutes: number): string {
  if (minutes <= 0) return 'لا يوجد وقت محدد';
  if (minutes === 30) return 'نصف ساعة (٣٠ د)';
  if (minutes === 45) return '٤٥ دقيقة';
  if (minutes === 60) return 'ساعة واحدة (٦٠ د)';
  if (minutes === 90) return 'ساعة ونصف (٩٠ د)';
  if (minutes === 120) return 'ساعتان (١٢٠ د)';
  if (minutes === 150) return 'ساعتان ونصف (١٥٠ د)';
  if (minutes === 180) return '٣ ساعات';
  return `${minutes} دقيقة`;
}

export function formatHour24ToArabicLabel(hour24: number, minute = 0): string {
  const normalizedH = ((Math.floor(hour24) % 24) + 24) % 24;
  const h12 = normalizedH % 12 === 0 ? 12 : normalizedH % 12;
  const minStr = String(minute).padStart(2, '0');
  const period =
    normalizedH < 12
      ? 'صباحًا'
      : normalizedH < 16
      ? 'ظهرًا'
      : normalizedH < 18
      ? 'عصرًا'
      : 'مساءً';
  return `${String(h12).padStart(2, '0')}:${minStr} ${period}`;
}

/**
 * Parses an Arabic time label (e.g. "٠٩:٠٠ صباحًا", "٠٦:٠٠ مساءً", "8:30 ص", "1:00 ظهرًا")
 * into 24-hour components { hour24, minute }.
 */
export function parseArabicTimeTo24h(timeLabel?: string): {
  hour24: number;
  minute: number;
} {
  if (!timeLabel) return { hour24: 17, minute: 0 };
  const normalized = timeLabel
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim();

  const match = normalized.match(/(\d{1,2})(?::(\d{1,2}))?/);
  if (!match) return { hour24: 17, minute: 0 };

  let h = parseInt(match[1], 10);
  const m = match[2] ? parseInt(match[2], 10) : 0;

  const isMorning =
    normalized.includes('صباح') ||
    normalized.includes('فجر') ||
    /\bص\b/.test(normalized) ||
    normalized.endsWith('ص') ||
    normalized.toLowerCase().includes('am');

  const isAfternoonOrNight =
    normalized.includes('مساء') ||
    normalized.includes('عصر') ||
    normalized.includes('ظهر') ||
    normalized.includes('ليل') ||
    /\bم\b/.test(normalized) ||
    normalized.endsWith('م') ||
    normalized.toLowerCase().includes('pm');

  if (isAfternoonOrNight) {
    if (h < 12) h += 12;
  } else if (isMorning) {
    if (h === 12) h = 0;
  } else {
    // Ambiguous 1..6 usually afternoon; 7..11 could be morning
    if (h >= 1 && h <= 6) h += 12;
  }

  return {
    hour24: Math.min(23, Math.max(0, h)),
    minute: Math.min(59, Math.max(0, m)),
  };
}

/**
 * Resolves the student's actual Arabic group schedules from `studentGroup`,
 * or matching slots in `gradeConfig`, or grade default online days.
 */
export function resolveStudentGroupSchedules(params: {
  student: StudentProfile;
  studentGroup?: ClassGroup | null;
  gradeConfig?: GradeConfig;
  selectedSlotIds?: string[];
}): GroupMeetingSchedule[] {
  const { student, studentGroup, gradeConfig, selectedSlotIds = [] } = params;

  if (studentGroup && studentGroup.schedules && studentGroup.schedules.length > 0) {
    return studentGroup.schedules;
  }

  const allSlots = gradeConfig?.availableSessionSlots || [];
  const rawId = String(student.groupId || student.sessionSlotId || selectedSlotIds[0] || '').split('#')[0];

  const matchingGroupSlots = allSlots.filter(
    (s) =>
      (rawId && s.id.startsWith(rawId)) ||
      selectedSlotIds.includes(s.id)
  );

  if (matchingGroupSlots.length > 0) {
    return matchingGroupSlots.map((s, idx) => ({
      id: s.id || `m-${idx + 1}`,
      dayId: s.dayId,
      dayLabel: s.dayLabel,
      timeLabel: s.timeLabel,
      locationLabel: s.locationLabel,
    }));
  }

  const defaultDays = gradeConfig?.defaultOnlineSessionDays || ['friday'];
  return defaultDays.slice(0, 1).map((dayId, idx) => {
    const dayObj = ORDERED_DAYS.find((d) => d.id === dayId) || ORDERED_DAYS[0];
    return {
      id: `auto-${dayId}-${idx + 1}`,
      dayId: dayObj.id,
      dayLabel: dayObj.label,
      timeLabel: student.attendanceType === 'online_only' ? '٠٩:٠٠ صباحًا' : '٠٨:٠٠ صباحًا',
      locationLabel:
        student.attendanceType === 'online_only' ? 'منصة النبراس (أونلاين)' : 'السنتر التعليمي',
    };
  });
}

export interface GeminiStudyWindowSuggestion {
  dayId: DayOfWeekId;
  preferredHour24: number;
  preferredMinute?: number;
  secondaryHour24?: number;
  secondaryMinute?: number;
  note?: string;
}

export interface GeminiScheduleResponse {
  aiReply: string;
  parsedPrivateLessons: {
    subject: string;
    dayId: DayOfWeekId;
    dayLabel: string;
    startHour24: number;
    startMinute: number;
    startTimeLabel: string;
  }[];
  studyWindowsByDay: GeminiStudyWindowSuggestion[];
}

export async function requestGeminiScheduleBuild(payload: {
  studentName: string;
  gradeTitle: string;
  attendanceType: 'in_person' | 'online_only';
  groupName?: string;
  groupSchedules: GroupMeetingSchedule[];
  activeAssignmentTitle?: string;
  activeAssignmentQuestionsCount: number;
  activeDrillsCount: number;
  upcomingExams: { id: string; title: string; scheduledDate: string }[];
  privateLessonsText: string;
}): Promise<GeminiScheduleResponse> {
  const response = await fetch('/api/gemini/build-schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      data?.error || 'تعذر الاتصال بالذكاء الاصطناعي لضبط الجدول، يرجى المحاولة مرة أخرى.'
    );
  }
  return data as GeminiScheduleResponse;
}

interface BlockedRange {
  startMin: number;
  endMin: number;
}

function isRangeConflicting(
  startMin: number,
  durationMin: number,
  blocked: BlockedRange[]
): boolean {
  const endMin = startMin + durationMin;
  return blocked.some((b) => startMin < b.endMin && endMin > b.startMin);
}

/**
 * Finds a safe study window [startMin, startMin + durationMin] that NEVER touches
 * any private lesson buffer (1h before + 2h lesson + 1h after) or Arabic class session.
 */
function pickConflictFreeSlot(params: {
  preferredHour24?: number;
  preferredMinute?: number;
  minAllowedMinuteOfDay?: number;
  durationMinutes: number;
  blocked: BlockedRange[];
}): { hour24: number; minute: number; timeLabel: string } {
  const {
    preferredHour24,
    preferredMinute = 0,
    minAllowedMinuteOfDay = 8 * 60,
    durationMinutes,
    blocked,
  } = params;

  const candidateHours: { h: number; m: number }[] = [];
  if (
    typeof preferredHour24 === 'number' &&
    preferredHour24 >= 7 &&
    preferredHour24 <= 22
  ) {
    candidateHours.push({ h: preferredHour24, m: preferredMinute });
  }

  // Balanced daily fallback slots avoiding late night/early dawn
  const standardCandidates = [
    11, 13, 15, 17, 19, 20, 21, 9, 10, 12, 14, 16, 18, 22,
  ];
  standardCandidates.forEach((h) => {
    candidateHours.push({ h, m: 0 });
  });

  for (const cand of candidateHours) {
    const startMin = cand.h * 60 + cand.m;
    if (startMin < minAllowedMinuteOfDay) continue;
    if (startMin + durationMinutes > 23 * 60 + 30) continue;
    if (!isRangeConflicting(startMin, durationMinutes, blocked)) {
      return {
        hour24: cand.h,
        minute: cand.m,
        timeLabel: formatHour24ToArabicLabel(cand.h, cand.m),
      };
    }
  }

  const fallbackHour = Math.min(21, Math.max(10, Math.ceil(minAllowedMinuteOfDay / 60)));
  return {
    hour24: fallbackHour,
    minute: 0,
    timeLabel: formatHour24ToArabicLabel(fallbackHour, 0),
  };
}

function getActiveQuestionQuotas(params: {
  gradeConfig?: GradeConfig;
  assignments: AssignmentItem[];
  sessions: ClassSessionRecord[];
  curriculumNodes?: CurriculumMapNode[];
}): {
  hwQ: number;
  drillsQ: number;
  halfHw: number;
  quarterHw: number;
  quarterDrills: number;
  restDrills: number;
  activeHomeworkTitle: string;
} {
  const { gradeConfig, assignments, sessions, curriculumNodes = [] } = params;
  const activeAssignment =
    assignments.find((a) => a.status !== 'completed') || assignments[0];

  const hwQ =
    (activeAssignment && activeAssignment.questionsCount > 0
      ? activeAssignment.questionsCount
      : gradeConfig?.defaultQuestionsPerLesson) || 60;

  const currentSessionDrills =
    sessions.find((s) => !s.isCompleted && (s.electronicDrillsCount || 0) > 0)
      ?.electronicDrillsCount ||
    sessions.reduce((max, s) => Math.max(max, s.electronicDrillsCount || 0), 0) ||
    curriculumNodes.find((n) => n.status !== 'completed')?.questionsCount ||
    60;

  const drillsQ = currentSessionDrills > 0 ? currentSessionDrills : 60;
  const halfHw = Math.ceil(hwQ / 2);
  const quarterHw = Math.max(1, Math.round(hwQ / 4));
  const quarterDrills = Math.max(1, Math.round(drillsQ / 4));
  const restDrills = Math.max(1, drillsQ - quarterDrills * 2);

  return {
    hwQ,
    drillsQ,
    halfHw,
    quarterHw,
    quarterDrills,
    restDrills,
    activeHomeworkTitle: activeAssignment?.title || 'واجب الحصة',
  };
}

/**
 * Generates the intelligent 7-day Nibras Plan weekly schedule honoring:
 * - Student's real registered ClassGroup (1 or 2 sessions/week)
 * - All private tutoring lessons + 4-hour protection window [start-1h, start+3h]
 * - Automatic 1/2 HW + 1/4 drills calculation from real DB counts
 * - Automatic inclusion of scheduled exams from DB
 */
export function generateSmartNibrasSchedule(params: {
  student: StudentProfile;
  studentGroup?: ClassGroup | null;
  gradeConfig?: GradeConfig;
  platformConfig: PlatformConfig;
  sessions: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams?: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  geminiResult?: GeminiScheduleResponse | null;
}): WeeklyDayPlan[] {
  const {
    student,
    studentGroup,
    gradeConfig,
    sessions,
    assignments,
    exams = [],
    curriculumNodes = [],
    geminiResult,
  } = params;

  const groupSchedules = resolveStudentGroupSchedules({
    student,
    studentGroup,
    gradeConfig,
  });

  const primaryDayId = groupSchedules[0]?.dayId || 'friday';
  const primaryIdx = ORDERED_DAYS.findIndex((d) => d.id === primaryDayId);
  const rotatedDays =
    primaryIdx >= 0
      ? [...ORDERED_DAYS.slice(primaryIdx), ...ORDERED_DAYS.slice(0, primaryIdx)]
      : ORDERED_DAYS;

  const { hwQ, drillsQ, halfHw, quarterHw, quarterDrills, restDrills } =
    getActiveQuestionQuotas({
      gradeConfig,
      assignments,
      sessions,
      curriculumNodes,
    });

  const privateLessons: PrivateTutoringLesson[] = (
    geminiResult?.parsedPrivateLessons || []
  ).map((pl, idx) => ({
    id: `priv-${pl.dayId}-${idx}`,
    subject: pl.subject,
    dayId: pl.dayId,
    dayLabel: pl.dayLabel,
    startTimeLabel: pl.startTimeLabel,
    startHour24: Number(pl.startHour24),
    startMinute: Number(pl.startMinute || 0),
  }));

  const aiWindowByDay = new Map<DayOfWeekId, GeminiStudyWindowSuggestion>();
  (geminiResult?.studyWindowsByDay || []).forEach((w) => {
    aiWindowByDay.set(w.dayId, w);
  });

  const sessionIndicesInWeek = groupSchedules
    .map((sch) => rotatedDays.findIndex((d) => d.id === sch.dayId))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);

  const isTwoSessions = sessionIndicesInWeek.length >= 2;
  const secondSessionIdx = isTwoSessions ? sessionIndicesInWeek[1] : -1;

  return rotatedDays.map((dayObj, idxInWeek) => {
    const meeting = groupSchedules.find((s) => s.dayId === dayObj.id);
    const isSessionDay = Boolean(meeting);
    const dayPrivateLessons = privateLessons.filter((pl) => pl.dayId === dayObj.id);

    // Build strict conflict blocks for this day:
    // 1) Each private lesson blocks [start - 60m, start + 180m] (1h before + 2h lesson + 1h after)
    const blocked: BlockedRange[] = dayPrivateLessons.map((pl) => {
      const startMin = pl.startHour24 * 60 + pl.startMinute;
      return {
        startMin: startMin - 60,
        endMin: startMin + 180,
      };
    });

    // 2) Group Arabic session blocks [classStart - 30m, classStart + 150m]
    let sessionStartMin = 8 * 60;
    if (meeting) {
      const parsedSession = parseArabicTimeTo24h(meeting.timeLabel);
      sessionStartMin = parsedSession.hour24 * 60 + parsedSession.minute;
      blocked.push({
        startMin: sessionStartMin - 30,
        endMin: sessionStartMin + 150,
      });
    }

    const tasks: WeeklyTaskItem[] = [];

    // Add student's private tutoring lessons clearly on their day
    dayPrivateLessons.forEach((pl) => {
      tasks.push({
        id: pl.id,
        title: `درس ${pl.subject} الخصوصي`,
        subject: pl.subject,
        type: 'tutoring',
        timeLabel: pl.startTimeLabel,
        startHour24: pl.startHour24,
        startMinute: pl.startMinute,
        durationMinutes: 120,
        notes: 'تجنب مذاكرة العربي قبل الدرس بساعة أو بعده بساعة',
        isPrivateLesson: true,
        reminderEnabled: true,
        targetTab: 'home',
      });
    });

    const aiWin = aiWindowByDay.get(dayObj.id);

    if (isSessionDay && meeting) {
      const parsedSession = parseArabicTimeTo24h(meeting.timeLabel);
      const isOnline = student.attendanceType === 'online_only';

      tasks.push({
        id: `${dayObj.id}-arabic-session`,
        title: isOnline
          ? 'مشاهدة الحصة الجديدة على المنصة'
          : 'الحصة الحضوري (تسليم الواجب ونزول الحصة الجديدة)',
        subject: 'اللغة العربية',
        type: 'lesson',
        timeLabel: meeting.timeLabel,
        startHour24: parsedSession.hour24,
        startMinute: parsedSession.minute,
        durationMinutes: 120,
        notes: meeting.locationLabel || undefined,
        reminderEnabled: true,
        targetTab: 'learning',
      });

      // Review ~2h after session finishes (session is 120m, gap +120m => sessionStart + 240m)
      const afterGapMin = sessionStartMin + 240;
      const reviewSlot = pickConflictFreeSlot({
        preferredHour24: aiWin?.preferredHour24 ?? Math.floor(afterGapMin / 60),
        preferredMinute: aiWin?.preferredMinute ?? 0,
        minAllowedMinuteOfDay: Math.min(20 * 60, sessionStartMin + 180),
        durationMinutes: 45,
        blocked,
      });
      blocked.push({
        startMin: reviewSlot.hour24 * 60 + reviewSlot.minute,
        endMin: reviewSlot.hour24 * 60 + reviewSlot.minute + 60,
      });

      tasks.push({
        id: `${dayObj.id}-arabic-post-review`,
        title: 'مراجعة الحصة الجديدة',
        subject: 'اللغة العربية',
        type: 'review',
        timeLabel: reviewSlot.timeLabel,
        startHour24: reviewSlot.hour24,
        startMinute: reviewSlot.minute,
        durationMinutes: 45,
        notes: 'مراجعة فورية وتثبيت قواعد الحصة بعد انتهائها',
        reminderEnabled: true,
        targetTab: 'learning',
      });

      // Same session day: Solve half HW + quarter drills
      const hwSlot = pickConflictFreeSlot({
        preferredHour24:
          aiWin?.secondaryHour24 ?? Math.min(21, reviewSlot.hour24 + 2),
        preferredMinute: aiWin?.secondaryMinute ?? 0,
        minAllowedMinuteOfDay: reviewSlot.hour24 * 60 + 90,
        durationMinutes: 60,
        blocked,
      });
      blocked.push({
        startMin: hwSlot.hour24 * 60 + hwSlot.minute,
        endMin: hwSlot.hour24 * 60 + hwSlot.minute + 60,
      });

      tasks.push({
        id: `${dayObj.id}-arabic-half-hw`,
        title: `حل نصف الواجب (${halfHw} من ${hwQ} س) وربع التدريبات (${quarterDrills} من ${drillsQ} س)`,
        subject: 'اللغة العربية',
        type: 'assignment',
        timeLabel: hwSlot.timeLabel,
        startHour24: hwSlot.hour24,
        startMinute: hwSlot.minute,
        durationMinutes: 60,
        questionsQuotaLabel: `${halfHw} واجب + ${quarterDrills} تدريب`,
        reminderEnabled: true,
        targetTab: 'learning',
      });
    } else if (!isTwoSessions) {
      // Single-Session Weekly Cadence (7 days starting on primary session day)
      if (idxInWeek === 1) {
        const slot1 = pickConflictFreeSlot({
          preferredHour24: aiWin?.preferredHour24,
          preferredMinute: aiWin?.preferredMinute,
          durationMinutes: 60,
          blocked,
        });
        tasks.push({
          id: `${dayObj.id}-arabic-rev-quarter`,
          title: `مراجعة الحصة مرة أخرى + حل ربع الواجب (${quarterHw} س) وربع التدريبات (${quarterDrills} س)`,
          subject: 'اللغة العربية',
          type: 'review',
          timeLabel: slot1.timeLabel,
          startHour24: slot1.hour24,
          startMinute: slot1.minute,
          durationMinutes: 60,
          questionsQuotaLabel: `${quarterHw} واجب + ${quarterDrills} تدريب`,
          reminderEnabled: true,
          targetTab: 'learning',
        });
      } else if (idxInWeek === 4) {
        const slot4 = pickConflictFreeSlot({
          preferredHour24: aiWin?.preferredHour24,
          preferredMinute: aiWin?.preferredMinute,
          durationMinutes: 60,
          blocked,
        });
        tasks.push({
          id: `${dayObj.id}-arabic-midweek-rest`,
          title: `مراجعة الحصة + حل بقية التدريبات (${restDrills} س) وبقية الواجب`,
          subject: 'اللغة العربية',
          type: 'practice',
          timeLabel: slot4.timeLabel,
          startHour24: slot4.hour24,
          startMinute: slot4.minute,
          durationMinutes: 60,
          questionsQuotaLabel: `${restDrills} تدريب + باقي الواجب`,
          reminderEnabled: true,
          targetTab: 'trainings',
        });
      } else if (idxInWeek === 6) {
        const slot6 = pickConflictFreeSlot({
          preferredHour24: aiWin?.preferredHour24,
          preferredMinute: aiWin?.preferredMinute,
          durationMinutes: 45,
          blocked,
        });
        tasks.push({
          id: `${dayObj.id}-arabic-prep-next`,
          title: 'التحضير للحصة الجديدة (من ملزمتك أو مذكرتك)',
          subject: 'اللغة العربية',
          type: 'prep',
          timeLabel: slot6.timeLabel,
          startHour24: slot6.hour24,
          startMinute: slot6.minute,
          durationMinutes: 45,
          notes: 'قراءة سريعة ومراجعة نقاط الدرس القادم',
          reminderEnabled: true,
          targetTab: 'learning',
        });
      }
      // idxInWeek === 2, 3, 5: NO Arabic tasks (free of Arabic, only private tutoring shown if any)
    } else {
      // Two-Session Weekly Cadence (Session 1 at idx 0, Session 2 at secondSessionIdx)
      const dayAfterS1 = 1;
      const dayBeforeS2 = (secondSessionIdx - 1 + 7) % 7;
      const dayAfterS2 = (secondSessionIdx + 1) % 7;
      const dayBeforeS1 = 6;

      if (idxInWeek === dayAfterS1 && idxInWeek !== secondSessionIdx) {
        const s = pickConflictFreeSlot({
          preferredHour24: aiWin?.preferredHour24,
          preferredMinute: aiWin?.preferredMinute,
          durationMinutes: 60,
          blocked,
        });
        tasks.push({
          id: `${dayObj.id}-arabic-rev-s1`,
          title: `مراجعة الحصة + حل ربع الواجب (${quarterHw} س) وربع التدريبات (${quarterDrills} س)`,
          subject: 'اللغة العربية',
          type: 'review',
          timeLabel: s.timeLabel,
          startHour24: s.hour24,
          startMinute: s.minute,
          durationMinutes: 60,
          questionsQuotaLabel: `${quarterHw} واجب + ${quarterDrills} تدريب`,
          reminderEnabled: true,
          targetTab: 'learning',
        });
      } else if (
        idxInWeek === dayBeforeS2 &&
        idxInWeek !== 0 &&
        idxInWeek !== secondSessionIdx
      ) {
        const s = pickConflictFreeSlot({
          preferredHour24: aiWin?.preferredHour24,
          preferredMinute: aiWin?.preferredMinute,
          durationMinutes: 45,
          blocked,
        });
        tasks.push({
          id: `${dayObj.id}-arabic-prep-s2`,
          title: 'التحضير للحصة القادمة (من ملزمتك) + إنهاء التدريبات',
          subject: 'اللغة العربية',
          type: 'prep',
          timeLabel: s.timeLabel,
          startHour24: s.hour24,
          startMinute: s.minute,
          durationMinutes: 45,
          reminderEnabled: true,
          targetTab: 'trainings',
        });
      } else if (
        idxInWeek === dayAfterS2 &&
        idxInWeek !== 0 &&
        idxInWeek !== secondSessionIdx
      ) {
        const s = pickConflictFreeSlot({
          preferredHour24: aiWin?.preferredHour24,
          preferredMinute: aiWin?.preferredMinute,
          durationMinutes: 60,
          blocked,
        });
        tasks.push({
          id: `${dayObj.id}-arabic-rev-s2`,
          title: `مراجعة الحصة الثانية + حل بقية التدريبات (${restDrills} س) والواجب`,
          subject: 'اللغة العربية',
          type: 'practice',
          timeLabel: s.timeLabel,
          startHour24: s.hour24,
          startMinute: s.minute,
          durationMinutes: 60,
          questionsQuotaLabel: `${restDrills} تدريب + باقي الواجب`,
          reminderEnabled: true,
          targetTab: 'trainings',
        });
      } else if (
        idxInWeek === dayBeforeS1 &&
        idxInWeek !== secondSessionIdx
      ) {
        const s = pickConflictFreeSlot({
          preferredHour24: aiWin?.preferredHour24,
          preferredMinute: aiWin?.preferredMinute,
          durationMinutes: 45,
          blocked,
        });
        tasks.push({
          id: `${dayObj.id}-arabic-prep-s1`,
          title: 'التحضير للحصة الجديدة (من ملزمتك أو مذكرتك)',
          subject: 'اللغة العربية',
          type: 'prep',
          timeLabel: s.timeLabel,
          startHour24: s.hour24,
          startMinute: s.minute,
          durationMinutes: 45,
          reminderEnabled: true,
          targetTab: 'learning',
        });
      }
    }

    // Auto-inject matching DB exams scheduled for this Arabic day
    const matchingExams = exams.filter((ex) => {
      if (ex.status === 'completed') return false;
      return ex.scheduledDate && ex.scheduledDate.includes(dayObj.label);
    });
    matchingExams.forEach((ex) => {
      tasks.push({
        id: `exam-auto-${ex.id}-${dayObj.id}`,
        title: `اختبار: ${ex.title}`,
        subject: 'اللغة العربية',
        type: 'exam',
        timeLabel: 'حسب موعد المنصة',
        startHour24: 19,
        startMinute: 0,
        durationMinutes: ex.durationMinutes || 30,
        linkedExamId: ex.id,
        reminderEnabled: true,
        targetTab: 'learning',
      });
    });

    // Sort day tasks chronologically
    tasks.sort((a, b) => {
      const aMin =
        (a.startHour24 ?? parseArabicTimeTo24h(a.timeLabel).hour24) * 60 +
        (a.startMinute ?? parseArabicTimeTo24h(a.timeLabel).minute);
      const bMin =
        (b.startHour24 ?? parseArabicTimeTo24h(b.timeLabel).hour24) * 60 +
        (b.startMinute ?? parseArabicTimeTo24h(b.timeLabel).minute);
      return aMin - bMin;
    });

    const totalSuggestedMinutes = tasks
      .filter((t) => !t.isPrivateLesson)
      .reduce((sum, item) => sum + item.durationMinutes, 0);

    const sessionSlot: ClassSessionSlot | undefined = meeting
      ? {
          id: meeting.id,
          gradeId: student.gradeId,
          dayId: dayObj.id,
          dayLabel: dayObj.label,
          timeLabel: meeting.timeLabel,
          locationLabel: meeting.locationLabel,
          sessionTitle: studentGroup?.name || 'حصة اللغة العربية',
        }
      : undefined;

    return {
      dayId: dayObj.id,
      dayLabel: dayObj.label,
      isSessionDay,
      sessionSlot,
      tasks,
      totalSuggestedMinutes,
    };
  });
}

/**
 * Hydrates a saved StudentPlan with live DB updates:
 * 1) Injects uncompleted Arabic tasks from YESTERDAY into TODAY (Automatic Carry-Over)
 * 2) Injects any uncompleted teacher exams scheduled in DB (matching day label or today if available now)
 * 3) Preserves manual edits, completions, and private tutoring entries
 */
export function hydrateEffectiveWeeklySchedule(params: {
  student: StudentProfile;
  studentPlan: StudentPlan;
  studentGroup?: ClassGroup | null;
  gradeConfig?: GradeConfig;
  platformConfig: PlatformConfig;
  sessions: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  now?: Date;
}): WeeklyDayPlan[] {
  const {
    student,
    studentPlan,
    studentGroup,
    gradeConfig,
    platformConfig,
    sessions,
    lessons,
    assignments,
    exams,
    curriculumNodes = [],
    now = new Date(),
  } = params;

  const baseSchedule: WeeklyDayPlan[] =
    studentPlan?.weeklySchedule && studentPlan.weeklySchedule.length > 0
      ? studentPlan.weeklySchedule.map((d) => ({
          ...d,
          tasks: [...d.tasks],
        }))
      : generateSmartNibrasSchedule({
          student,
          studentGroup,
          gradeConfig,
          platformConfig,
          sessions,
          lessons,
          assignments,
          exams,
          curriculumNodes,
        });

  const todayJs = now.getDay();
  const yesterdayJs = (todayJs + 6) % 7;
  const todayDayId = JS_DAY_TO_DAY_ID[todayJs] || 'friday';
  const yesterdayDayId = JS_DAY_TO_DAY_ID[yesterdayJs] || 'thursday';

  const yesterdayPlan = baseSchedule.find((d) => d.dayId === yesterdayDayId);
  const todayPlan = baseSchedule.find((d) => d.dayId === todayDayId);

  // Automatic Carry-Over: Uncompleted non-private Arabic study tasks from yesterday appear in today
  if (yesterdayPlan && todayPlan) {
    const existingIdsToday = new Set(todayPlan.tasks.map((t) => t.id));
    const carriedTasks: WeeklyTaskItem[] = yesterdayPlan.tasks
      .filter(
        (t) =>
          !t.isCompleted &&
          !t.isPrivateLesson &&
          t.type !== 'tutoring' &&
          t.type !== 'lesson' &&
          !existingIdsToday.has(t.id) &&
          !existingIdsToday.has(`carry-${t.id}`)
      )
      .map((t) => ({
        ...t,
        id: t.id, // keep same underlying ID so toggling completes the original task cleanly
        isCarriedOver: true,
        carriedFromDayLabel: yesterdayPlan.dayLabel,
      }));

    if (carriedTasks.length > 0) {
      todayPlan.tasks = [...carriedTasks, ...todayPlan.tasks];
    }
  }

  // Auto-inject live uncompleted exams that aren't already represented in the schedule
  const existingExamIds = new Set<string>();
  baseSchedule.forEach((d) => {
    d.tasks.forEach((t) => {
      if (t.linkedExamId) existingExamIds.add(t.linkedExamId);
    });
  });

  exams
    .filter((ex) => ex.status !== 'completed' && !existingExamIds.has(ex.id))
    .forEach((ex) => {
      const targetDay =
        baseSchedule.find(
          (d) => ex.scheduledDate && ex.scheduledDate.includes(d.dayLabel)
        ) || todayPlan;
      if (targetDay) {
        targetDay.tasks.push({
          id: `exam-live-${ex.id}`,
          title: `اختبار: ${ex.title}`,
          subject: 'اللغة العربية',
          type: 'exam',
          timeLabel: ex.status === 'available' ? 'متاح الآن' : ex.scheduledDate,
          startHour24: 18,
          startMinute: 0,
          durationMinutes: ex.durationMinutes || 30,
          linkedExamId: ex.id,
          targetTab: 'learning',
        });
      }
    });

  return baseSchedule.map((day) => ({
    ...day,
    totalSuggestedMinutes: day.tasks
      .filter((t) => !t.isPrivateLesson)
      .reduce((sum, t) => sum + (t.durationMinutes || 0), 0),
  }));
}

/**
 * Legacy helper kept compatible for existing callers while using real Group / Slots logic.
 */
export function generateNibrasWeeklySchedule(params: {
  student: StudentProfile;
  gradeConfig: GradeConfig;
  platformConfig: PlatformConfig;
  selectedSlotIds: string[];
  weeklySessionsCount: 1 | 2;
  lessons: LessonItem[];
  assignments: AssignmentItem[];
}): WeeklyDayPlan[] {
  return generateSmartNibrasSchedule({
    student: params.student,
    gradeConfig: params.gradeConfig,
    platformConfig: params.platformConfig,
    sessions: [],
    lessons: params.lessons,
    assignments: params.assignments,
  });
}

export interface DailyActionableTask {
  id: string;
  title: string;
  subtitle: string;
  suggestedDurationMinutes: number;
  isOverdue: boolean;
  targetTab: MainTabId;
  category: 'overdue_assignment' | 'review_lesson' | 'solve_assignment' | 'practice_drill' | 'exam';
}

export interface StudentRuleBasedEvaluation {
  nearestSession: ClassSessionSlot | null;
  dailyTasks: DailyActionableTask[];
  metrics: {
    avgExamsPercent: number;
    avgAssignmentsPercent: number;
    completedExamsCount: number;
    totalExamsCount: number;
    completedAssignmentsCount: number;
    totalAssignmentsCount: number;
    cumulativeExamsCount: number;
    commitmentRatePercent: number;
    weeklyCompletedCount: number;
    weeklyPostponedCount: number;
    weeklyCompletionPercent: number;
  };
  smartSuggestion: {
    id: string;
    text: string;
    actionLabel: string;
    targetTab: MainTabId;
  } | null;
}

export function evaluateStudentStatus(params: {
  student: StudentProfile;
  studentPlan: StudentPlan;
  gradeConfig?: GradeConfig;
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  trainingProgress: TrainingProgressSummary;
  forceEmptyDailyTasks?: boolean;
}): StudentRuleBasedEvaluation {
  const {
    student,
    studentPlan,
    gradeConfig,
    lessons,
    assignments,
    exams,
    trainingProgress,
    forceEmptyDailyTasks = false,
  } = params;

  let nearestSession: ClassSessionSlot | null = null;
  if (gradeConfig) {
    const selectedSlots = gradeConfig.availableSessionSlots.filter((s) =>
      studentPlan.selectedSlotIds.includes(s.id)
    );
    nearestSession = selectedSlots[0] || gradeConfig.availableSessionSlots[0] || null;
  }

  const dailyTasks: DailyActionableTask[] = [];

  if (!forceEmptyDailyTasks) {
    const overdueAssignments = assignments.filter((a) => a.status === 'overdue');
    overdueAssignments.forEach((hw) => {
      dailyTasks.push({
        id: `task-overdue-${hw.id}`,
        title: hw.title,
        subtitle: `واجب متأخر · ${hw.lessonTitle}`,
        suggestedDurationMinutes: hw.suggestedDurationMinutes || 30,
        isOverdue: true,
        targetTab: 'learning',
        category: 'overdue_assignment',
      });
    });

    const lessonToReview =
      lessons.find((l) => l.needsReview || !l.isCompleted) || lessons[0];
    if (lessonToReview) {
      dailyTasks.push({
        id: `task-lesson-${lessonToReview.id}`,
        title: `مراجعة درس: ${lessonToReview.title}`,
        subtitle: `${lessonToReview.branch} · ${lessonToReview.unitTitle}`,
        suggestedDurationMinutes: 60,
        isOverdue: false,
        targetTab: 'learning',
        category: 'review_lesson',
      });
    }

    const newAssignment = assignments.find((a) => a.status === 'new');
    if (newAssignment) {
      dailyTasks.push({
        id: `task-hw-${newAssignment.id}`,
        title: `حل واجب: ${newAssignment.lessonTitle}`,
        subtitle: `${newAssignment.questionsCount} أسئلة · ${newAssignment.dueDateText}`,
        suggestedDurationMinutes: newAssignment.suggestedDurationMinutes || 30,
        isOverdue: false,
        targetTab: 'learning',
        category: 'solve_assignment',
      });
    }

    if (lessonToReview) {
      dailyTasks.push({
        id: `task-practice-${lessonToReview.id}`,
        title: `تدريب تطبيقي على «${lessonToReview.title}»`,
        subtitle: 'بنك التدريبات وخريطة المنهج',
        suggestedDurationMinutes: 30,
        isOverdue: false,
        targetTab: 'trainings',
        category: 'practice_drill',
      });
    }
  }

  const completedExams = exams.filter((e) => e.status === 'completed');
  const avgExamsPercent =
    completedExams.length > 0
      ? Math.round(
          completedExams.reduce((sum, e) => sum + (e.scorePercent || 0), 0) /
            completedExams.length
        )
      : 0;

  const completedAssignments = assignments.filter((a) => a.status === 'completed');
  const avgAssignmentsPercent =
    completedAssignments.length > 0
      ? Math.round(
          completedAssignments.reduce((sum, a) => sum + (a.scorePercent || 0), 0) /
            completedAssignments.length
        )
      : 0;

  const cumulativeExamsCount = exams.filter((e) => e.isCumulative).length;

  let smartSuggestion: StudentRuleBasedEvaluation['smartSuggestion'] = null;
  const uncompletedLesson = lessons.find((l) => !l.isCompleted);
  const overdueHw = assignments.find((a) => a.status === 'overdue');

  if (overdueHw) {
    smartSuggestion = {
      id: `sug-overdue-${overdueHw.id}`,
      text: `لديك واجب متأخر في درس «${overdueHw.lessonTitle}»، يُنصح بإنجازه اليوم قبل تراكم المهام.`,
      actionLabel: 'الانتقال إلى الواجبات',
      targetTab: 'learning',
    };
  } else if (uncompletedLesson && nearestSession) {
    smartSuggestion = {
      id: `sug-rev-${uncompletedLesson.id}`,
      text: `عليك استكمال مراجعة درس «${uncompletedLesson.title}» قبل حصة يوم ${nearestSession.dayLabel}.`,
      actionLabel: 'مراجعة الدرس الآن',
      targetTab: 'learning',
    };
  } else if (uncompletedLesson && uncompletedLesson.progressPercent >= 60) {
    smartSuggestion = {
      id: `sug-unit-${uncompletedLesson.id}`,
      text: `أنت قريب جدًا من إكمال «${uncompletedLesson.unitTitle}» (${uncompletedLesson.progressPercent}٪).`,
      actionLabel: 'إكمال المسار',
      targetTab: 'trainings',
    };
  }

  return {
    nearestSession,
    dailyTasks,
    metrics: {
      avgExamsPercent,
      avgAssignmentsPercent,
      completedExamsCount: completedExams.length,
      totalExamsCount: exams.length,
      completedAssignmentsCount: completedAssignments.length,
      totalAssignmentsCount: assignments.length,
      cumulativeExamsCount,
      commitmentRatePercent: trainingProgress.commitmentRatePercent,
      weeklyCompletedCount: trainingProgress.weeklyCompletedCount,
      weeklyPostponedCount: trainingProgress.weeklyPostponedCount,
      weeklyCompletionPercent: trainingProgress.weeklyCompletionPercent,
    },
    smartSuggestion,
  };
}

export const REAL_NIBRAS_AI_ENDPOINT =
  'https://fragrant-mouse-e9f8.de8l9av9l.workers.dev';
export const REAL_NIBRAS_AI_MODEL = '@cf/qwen/qwen3-30b-a3b-fp8';

function cleanQwenReply(rawText: string): string {
  return rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export async function queryBrowserAiAssistant(
  params:
    | string
    | {
        prompt: string;
        endpointUrl?: string;
        model?: string;
        studentName?: string;
        gradeTitle?: string;
        dailyTasks?: DailyActionableTask[];
        conversationHistory?: { role: 'user' | 'assistant'; content: string }[];
      }
): Promise<string> {
  const isString = typeof params === 'string';
  const prompt = isString ? params : params.prompt;
  const endpointUrl = isString ? undefined : params.endpointUrl;
  const studentName = isString
    ? 'المستخدم'
    : params.studentName || 'المستخدم';
  const gradeTitle = isString
    ? 'المرحلة الدراسية'
    : params.gradeTitle || 'المرحلة الدراسية';
  const conversationHistory = isString ? [] : params.conversationHistory || [];

  const targetUrl =
    endpointUrl && endpointUrl.startsWith('http')
      ? endpointUrl
      : REAL_NIBRAS_AI_ENDPOINT;

  const historySnippet =
    conversationHistory.length > 0
      ? `\nسياق المحادثة السابقة:\n` +
        conversationHistory
          .slice(-6)
          .map(
            (m) =>
              `${m.role === 'user' ? 'الطالب' : 'النبراس AI'}: ${m.content}`
          )
          .join('\n') +
        '\n'
      : '';

  const contextualPrompt = `أنت "النبراس AI"، المساعد الذكي داخل منصة النبراس التعليمية لمستر حمادة معتوق.
معلومات الطالب المسجل حاليًا:
- اسم الطالب: ${studentName}
- الصف الدراسي المسجل فيه: ${gradeTitle}
تعامل مع الطالب بود واحترافية مستخدمًا اسمه ومراعيًا صفه الدراسي، ونظّم إجابتك باللغة العربية الفصحى الواضحة مع استخدام العناوين والفقرات والقوائم المرتبة عند الحاجة.${historySnippet}
رسالة الطالب الحالية: ${prompt}`;

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: contextualPrompt,
      }),
    });

    if (response.ok) {
      const data = await response.json();
      const text =
        data?.reply ||
        data?.response ||
        data?.result?.response ||
        data?.choices?.[0]?.message?.content ||
        data?.text ||
        data?.output;
      if (typeof text === 'string' && text.trim().length > 0) {
        const cleaned = cleanQwenReply(text);
        if (cleaned.length > 0) return cleaned;
      }
    }
  } catch {
    // Proceed to GET fallback on the same worker
  }

  try {
    const getUrl = `${targetUrl}?prompt=${encodeURIComponent(contextualPrompt)}`;
    const response = await fetch(getUrl, { method: 'GET' });
    if (response.ok) {
      const data = await response.json();
      const text =
        data?.reply ||
        data?.response ||
        data?.result?.response ||
        data?.text;
      if (typeof text === 'string' && text.trim().length > 0) {
        const cleaned = cleanQwenReply(text);
        if (cleaned.length > 0) return cleaned;
      }
    }
  } catch {
    // Fallback if offline
  }

  const firstName = studentName.split(' ')[0] || 'صديقي';
  return `أهلًا بك يا ${firstName} (${gradeTitle}). تعذر الاتصال بالسيرفر في هذه اللحظة، يرجى المحاولة مرة أخرى.`;
}
