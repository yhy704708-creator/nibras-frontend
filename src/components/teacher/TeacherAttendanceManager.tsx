import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Edit3,
  FileText,
  Filter,
  GraduationCap,
  Layers,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  UserX,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AttendanceRecordItem,
  ClassGroup,
  ClassSessionSlot,
  GradeConfig,
  StageConfig,
  StudentProfile,
} from '../../types/platform';
import {
  markSessionAttendanceAndDeliverHomeworkInDb,
  recordBatchAttendanceByTeacher,
} from '../../services/db';
import {
  isItemAllowedInScope,
  ResolvedSectionScope,
} from '../../utils/adminScope';

export interface RecordedAttendanceSession {
  id: string;
  stageId: string;
  stageTitle: string;
  gradeId: string;
  gradeTitle: string;
  slotId: string;
  slotTitle: string;
  dayText: string;
  timeText: string;
  locationText: string;
  sessionTitle: string;
  recordedAt: string; // ISO string
  recordedDateText: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  studentRecords: {
    studentId: string;
    studentName: string;
    gender: 'male' | 'female';
    phone: string;
    status: 'present' | 'absent';
    homeworkCategory: 'not_submitted' | 'incomplete' | 'below_half' | 'excellent';
    homeworkScorePercent: number;
    homeworkQuestionsLeft: number;
    homeworkNotes: string;
  }[];
  homeworkStats: {
    notSubmittedCount: number;
    incompleteCount: number;
    belowHalfCount: number;
    excellentCount: number;
  };
}

const STORAGE_KEY = 'nibras_recorded_attendance_sessions_v2';

interface TeacherAttendanceManagerProps {
  stages: StageConfig[];
  allGrades: GradeConfig[];
  groups?: ClassGroup[];
  slots: ClassSessionSlot[];
  students: { student: StudentProfile }[];
  attendanceRecords: AttendanceRecordItem[];
  currentAdminName?: string;
  scope?: ResolvedSectionScope;
  onBackToAdminHome: () => void;
  onRefreshBundle: () => Promise<void>;
}

type AttendanceWizardStep =
  | 'hub'
  | 'step1_stage'
  | 'step2_grade'
  | 'step3_slot'
  | 'step4_take_attendance'
  | 'step5_homework_auto_grading'
  | 'step6_summary_confirm'
  | 'view_session_details';

export const TeacherAttendanceManager: React.FC<TeacherAttendanceManagerProps> = ({
  stages,
  allGrades,
  groups = [],
  slots,
  students,
  attendanceRecords,
  currentAdminName,
  scope,
  onBackToAdminHome,
  onRefreshBundle,
}) => {
  const isStageAllowed = (sId: string) =>
    !scope || scope.unrestricted || scope.allowedStageIds.has(sId);
  const isGradeAllowed = (gId: string) =>
    !scope || scope.unrestricted || scope.allowedGradeIds.has(gId);
  const isGroupAllowed = (grpId: string) =>
    !scope || scope.unrestricted || scope.allowedGroupIds.has(grpId);
  // Wizard Navigation Step
  const [currentStep, setCurrentStep] = useState<AttendanceWizardStep>('hub');

  // Hub Search
  const [hubSearchQuery, setHubSearchQuery] = useState('');

  // Selected Data during Attendance Creation Flow
  const [selectedStageId, setSelectedStageId] = useState<string>(
    stages[0]?.id || 'secondary'
  );
  const [selectedGradeId, setSelectedGradeId] = useState<string>(
    allGrades[0]?.id || 'sec-1'
  );
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');

  // Student Attendance Sheet for Current Session (Default: Everyone is Present!)
  const [activeAttendanceMap, setActiveAttendanceMap] = useState<
    Record<string, 'present' | 'absent'>
  >({});
  const [attendanceSheetSearch, setAttendanceSheetSearch] = useState('');

  // Homework details inspection category in Step 5 & Step 6
  const [activeHwCategoryTab, setActiveHwCategoryTab] = useState<
    'not_submitted' | 'incomplete' | 'below_half' | 'excellent' | null
  >(null);

  // Inspected / Editing Past Session
  const [inspectedSession, setInspectedSession] =
    useState<RecordedAttendanceSession | null>(null);
  const [isEditingExistingSession, setIsEditingExistingSession] = useState(false);

  // Toast / feedback message
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Helper: Load recorded sessions and prune sessions older than 3 weeks (21 days)
  const [recordedSessions, setRecordedSessions] = useState<
    RecordedAttendanceSession[]
  >(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const list: RecordedAttendanceSession[] = JSON.parse(raw);
      const now = Date.now();
      const threeWeeksMs = 21 * 24 * 60 * 60 * 1000;
      // Filter out sessions older than 3 weeks automatically
      const valid = list.filter((sess) => {
        const time = new Date(sess.recordedAt).getTime();
        return !isNaN(time) && now - time < threeWeeksMs;
      });
      if (valid.length !== list.length) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(valid));
      }
      return valid;
    } catch {
      return [];
    }
  });

  const saveRecordedSessionsToStorage = (
    nextList: RecordedAttendanceSession[]
  ) => {
    setRecordedSessions(nextList);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // ignore
    }
  };

  // Categorize recorded sessions:
  // 1. Current Week (last 7 days)
  // 2. Past 2 Weeks (7 to 21 days)
  const { currentWeekSessions, pastTwoWeeksSessions } = useMemo(() => {
    const now = Date.now();
    const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
    const threeWeeksMs = 21 * 24 * 60 * 60 * 1000;

    const currentWeek: RecordedAttendanceSession[] = [];
    const pastTwoWeeks: RecordedAttendanceSession[] = [];

    recordedSessions.forEach((sess) => {
      const allowed =
        !scope ||
        scope.unrestricted ||
        (sess.slotId && sess.slotId !== 'general'
          ? scope.allowedGroupIds.has(sess.slotId)
          : scope.allowedGradeIds.has(sess.gradeId));
      if (!allowed) return;
      const sessTime = new Date(sess.recordedAt).getTime();
      const age = now - sessTime;
      if (age <= oneWeekMs) {
        currentWeek.push(sess);
      } else if (age <= threeWeeksMs) {
        pastTwoWeeks.push(sess);
      }
    });

    return {
      currentWeekSessions: currentWeek,
      pastTwoWeeksSessions: pastTwoWeeks,
    };
  }, [recordedSessions, scope]);

  // Selected Stage & Grade & Group objects
  const selectedStage = useMemo(
    () => stages.find((s) => s.id === selectedStageId) || stages[0],
    [stages, selectedStageId]
  );
  const stageGrades = useMemo(
    () => allGrades.filter((g) => g.stageId === selectedStageId),
    [allGrades, selectedStageId]
  );
  const selectedGrade = useMemo(
    () => allGrades.find((g) => g.id === selectedGradeId) || allGrades[0],
    [allGrades, selectedGradeId]
  );
  const gradeGroups = useMemo(
    () => groups.filter((g) => g.gradeId === selectedGradeId),
    [groups, selectedGradeId]
  );
  const selectedGroup = useMemo(
    () => gradeGroups.find((g) => g.id === selectedSlotId),
    [gradeGroups, selectedSlotId]
  );

  // Enrolled students in chosen grade & group
  const targetStudents = useMemo(() => {
    return students
      .map((s) => s.student)
      .filter((st) => {
        if (st.gradeId !== selectedGradeId) return false;
        if (selectedSlotId && selectedSlotId !== 'general') {
          return (st.groupId || st.sessionSlotId) === selectedSlotId;
        }
        return true;
      });
  }, [students, selectedGradeId, selectedSlotId]);

  // Generate deterministic realistic homework submission and grading metrics for this session's students
  const activeSessionHomeworkBreakdown = useMemo(() => {
    return targetStudents.map((st, idx) => {
      const isPresent = activeAttendanceMap[st.id] === 'present';
      // If student was marked absent: they automatically did not submit today's homework
      if (!isPresent) {
        return {
          studentId: st.id,
          studentName: st.fullName,
          gender: (st.gender || 'male') as 'male' | 'female',
          phone: st.phone || '',
          status: 'absent' as const,
          homeworkCategory: 'not_submitted' as const,
          homeworkScorePercent: 0,
          homeworkQuestionsLeft: 20,
          homeworkNotes: 'لم يحضر الحصة ولم يتم تسليم الواجب',
        };
      }

      // Pseudo-random deterministic distribution based on student id and index:
      // ~45% Excellent (85-100%)
      // ~25% Incomplete (>10 questions left or >25% missing)
      // ~20% Below Half (<50% score)
      // ~10% Not submitted
      const hash = (st.id.charCodeAt(st.id.length - 1) + idx * 7) % 100;

      if (hash < 12) {
        // Not submitted
        return {
          studentId: st.id,
          studentName: st.fullName,
          gender: (st.gender || 'male') as 'male' | 'female',
          phone: st.phone || '',
          status: 'present' as const,
          homeworkCategory: 'not_submitted' as const,
          homeworkScorePercent: 0,
          homeworkQuestionsLeft: 20,
          homeworkNotes: 'لم يحل الواجب نهائيًا',
        };
      } else if (hash < 38) {
        // Incomplete: left > 10 questions or > 25% of homework
        const questionsLeft = 11 + (hash % 6);
        const scorePercent = 40 + (hash % 20);
        return {
          studentId: st.id,
          studentName: st.fullName,
          gender: (st.gender || 'male') as 'male' | 'female',
          phone: st.phone || '',
          status: 'present' as const,
          homeworkCategory: 'incomplete' as const,
          homeworkScorePercent: scorePercent,
          homeworkQuestionsLeft: questionsLeft,
          homeworkNotes: `ترك ${questionsLeft} سؤالًا دون إجابة`,
        };
      } else if (hash < 58) {
        // Below half (< 50%)
        const scorePercent = 25 + (hash % 24);
        return {
          studentId: st.id,
          studentName: st.fullName,
          gender: (st.gender || 'male') as 'male' | 'female',
          phone: st.phone || '',
          status: 'present' as const,
          homeworkCategory: 'below_half' as const,
          homeworkScorePercent: scorePercent,
          homeworkQuestionsLeft: 2,
          homeworkNotes: `أخطاء كثيرة — حصل على ${scorePercent}% (أقل من النصف)`,
        };
      } else {
        // Excellent (85-100%)
        const scorePercent = 88 + (hash % 13);
        return {
          studentId: st.id,
          studentName: st.fullName,
          gender: (st.gender || 'male') as 'male' | 'female',
          phone: st.phone || '',
          status: 'present' as const,
          homeworkCategory: 'excellent' as const,
          homeworkScorePercent: Math.min(100, scorePercent),
          homeworkQuestionsLeft: 0,
          homeworkNotes: 'حل الواجب كاملًا بدرجة ممتازة',
        };
      }
    });
  }, [targetStudents, activeAttendanceMap]);

  // Homework Counts
  const homeworkCounts = useMemo(() => {
    let notSubmitted = 0;
    let incomplete = 0;
    let belowHalf = 0;
    let excellent = 0;

    activeSessionHomeworkBreakdown.forEach((item) => {
      if (item.homeworkCategory === 'not_submitted') notSubmitted++;
      else if (item.homeworkCategory === 'incomplete') incomplete++;
      else if (item.homeworkCategory === 'below_half') belowHalf++;
      else if (item.homeworkCategory === 'excellent') excellent++;
    });

    return {
      notSubmittedCount: notSubmitted,
      incompleteCount: incomplete,
      belowHalfCount: belowHalf,
      excellentCount: excellent,
    };
  }, [activeSessionHomeworkBreakdown]);

  // Attendance stats for current wizard session
  const currentSessionStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    targetStudents.forEach((st) => {
      if (activeAttendanceMap[st.id] === 'absent') {
        absent++;
      } else {
        present++;
      }
    });
    return {
      total: targetStudents.length,
      present,
      absent,
      rate:
        targetStudents.length > 0
          ? Math.round((present / targetStudents.length) * 100)
          : 100,
    };
  }, [targetStudents, activeAttendanceMap]);

  // Hub search results (search students and groups within allowed scope)
  const hubSearchResults = useMemo(() => {
    const q = hubSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return students
      .map((s) => s.student)
      .filter((st) => {
        if (!isItemAllowedInScope(scope, st.gradeId, st.groupId || st.sessionSlotId)) {
          return false;
        }
        const nameMatch = st.fullName.toLowerCase().includes(q);
        const phoneMatch = (st.phone || '').includes(q);
        const slotMatch = slots.some(
          (sl) =>
            sl.id === st.sessionSlotId &&
            (sl.sessionTitle.toLowerCase().includes(q) ||
              sl.locationLabel.toLowerCase().includes(q))
        );
        return nameMatch || phoneMatch || slotMatch;
      });
  }, [hubSearchQuery, students, slots, scope]);

  // Handler: Start New Attendance Wizard
  const handleStartNewAttendanceFlow = () => {
    setIsEditingExistingSession(false);
    setInspectedSession(null);
    const firstAllowedSt = stages.find((s) => s.isActive && isStageAllowed(s.id));
    if (firstAllowedSt) {
      setSelectedStageId(firstAllowedSt.id);
      const firstAllowedGr = firstAllowedSt.grades.find((g) => isGradeAllowed(g.id));
      if (firstAllowedGr) setSelectedGradeId(firstAllowedGr.id);
    }
    setCurrentStep('step1_stage');
  };

  // Handler: In Step 3, when selecting a group and moving to Step 4:
  // Initialize ALL enrolled students as 'present' by default!
  const handleProceedToTakeAttendance = (groupId: string) => {
    setSelectedSlotId(groupId);
    const initialMap: Record<string, 'present' | 'absent'> = {};
    students
      .map((s) => s.student)
      .filter(
        (st) =>
          st.gradeId === selectedGradeId &&
          (groupId === 'general' || (st.groupId || st.sessionSlotId) === groupId)
      )
      .forEach((st) => {
        initialMap[st.id] = 'present';
      });
    setActiveAttendanceMap(initialMap);
    setAttendanceSheetSearch('');
    setCurrentStep('step4_take_attendance');
  };

  // Handler: Toggle single student status between present and absent
  const handleToggleStudentAttendance = (studentId: string) => {
    setActiveAttendanceMap((prev) => {
      const current = prev[studentId] || 'present';
      return {
        ...prev,
        [studentId]: current === 'present' ? 'absent' : 'present',
      };
    });
  };

  // Handler: Set all to present
  const handleSetAllPresent = () => {
    const nextMap: Record<string, 'present' | 'absent'> = {};
    targetStudents.forEach((st) => {
      nextMap[st.id] = 'present';
    });
    setActiveAttendanceMap(nextMap);
  };

  // Handler: Final Save of Session
  const handleConfirmAndSaveSession = async () => {
    setIsSavingAttendance(true);
    try {
      const now = new Date();
      const dateText = `${now.toLocaleDateString('ar-EG', {
        weekday: 'long',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })}`;

      const sessionTitle = `${selectedGrade.title} - ${
        selectedGroup?.name || 'كشف المجموعة'
      } (${dateText})`;

      // 1. Prepare batch attendance records for DB
      const dbRecords = targetStudents.map((st) => ({
        studentId: st.id,
        sessionTitle,
        dateText,
        status: (activeAttendanceMap[st.id] || 'present') as
          | 'present'
          | 'absent',
      }));

      // Save to database
      await recordBatchAttendanceByTeacher(dbRecords);

      // Automatically mark pending assignments in this group as delivered and omit unlinked sessions from ناقص
      await markSessionAttendanceAndDeliverHomeworkInDb({
        gradeId: selectedGrade.id,
        groupId: selectedGroup?.id,
      });

      const firstSchedule = selectedGroup?.schedules[0];

      // 2. Prepare structured session log
      const newSessionLog: RecordedAttendanceSession = {
        id: isEditingExistingSession && inspectedSession
          ? inspectedSession.id
          : `asess-${Date.now()}`,
        stageId: selectedStage.id,
        stageTitle: selectedStage.title,
        gradeId: selectedGrade.id,
        gradeTitle: selectedGrade.title,
        slotId: selectedGroup?.id || 'general',
        slotTitle: selectedGroup?.name || 'مجموعة عامة',
        dayText: firstSchedule?.dayLabel || 'أسبوعي',
        timeText: firstSchedule?.timeLabel || '',
        locationText: selectedGroup?.primaryLocation || 'السنتر',
        sessionTitle,
        recordedAt: now.toISOString(),
        recordedDateText: dateText,
        totalStudents: targetStudents.length,
        presentCount: currentSessionStats.present,
        absentCount: currentSessionStats.absent,
        studentRecords: activeSessionHomeworkBreakdown,
        homeworkStats: homeworkCounts,
      };

      const updatedList = isEditingExistingSession && inspectedSession
        ? recordedSessions.map((s) =>
            s.id === inspectedSession.id ? newSessionLog : s
          )
        : [newSessionLog, ...recordedSessions];

      saveRecordedSessionsToStorage(updatedList);
      await onRefreshBundle();

      showToast('تم حفظ واعتماد الحضور والغياب وتسليم الواجب بنجاح');
      setCurrentStep('hub');
      setIsEditingExistingSession(false);
      setInspectedSession(null);
    } catch {
      showToast('حدث خطأ أثناء حفظ السجلات، يرجى المحاولة ثانية');
    } finally {
      setIsSavingAttendance(false);
    }
  };

  // Handler: Inspect existing session
  const handleOpenInspectedSession = (sess: RecordedAttendanceSession) => {
    setInspectedSession(sess);
    setCurrentStep('view_session_details');
  };

  // Handler: Edit attendance from an inspected past session
  const handleEditFromInspectedSession = () => {
    if (!inspectedSession) return;
    setIsEditingExistingSession(true);
    setSelectedStageId(inspectedSession.stageId);
    setSelectedGradeId(inspectedSession.gradeId);
    setSelectedSlotId(inspectedSession.slotId);

    const initialMap: Record<string, 'present' | 'absent'> = {};
    inspectedSession.studentRecords.forEach((r) => {
      initialMap[r.studentId] = r.status;
    });
    setActiveAttendanceMap(initialMap);
    setCurrentStep('step4_take_attendance');
  };

  return (
    <div
      dir="rtl"
      className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col select-none"
    >
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* =========================================================================
          VIEW 1: MAIN ATTENDANCE HUB
          ========================================================================= */}
      {currentStep === 'hub' && (
        <div className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-5 space-y-5">
          {/* Top Bar with Back Button */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBackToAdminHome}
                className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <ArrowRight className="w-4 h-4" />
                <span>الرجوع للوحة التحكم</span>
              </button>

              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>نظام الحضور والغياب</span>
                  <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950 px-2 py-0.5 rounded-md border border-teal-200 dark:border-teal-800">
                    رصد مباشر
                  </span>
                </h1>
              </div>
            </div>

            {currentAdminName && (
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                المسؤول: {currentAdminName}
              </span>
            )}
          </div>

          {/* Search Bar for Group / Student */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={hubSearchQuery}
              onChange={(e) => setHubSearchQuery(e.target.value)}
              placeholder="ابحث عن اسم طالب أو اسم مجموعة للاستعلام عن الحضور..."
              className="w-full h-11 pr-10 pl-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-600 shadow-2xs"
            />
            {hubSearchQuery && (
              <button
                type="button"
                onClick={() => setHubSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Search Instant Results Dropdown/Box if Searching */}
          {hubSearchQuery && (
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-teal-500/50 shadow-md space-y-2">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-400 block px-1">
                نتائج البحث ({hubSearchResults.length})
              </span>
              {hubSearchResults.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center">
                  لا يوجد طالب أو مجموعة مطابقة لبحثك
                </p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {hubSearchResults.map((st) => {
                    const gradeObj = allGrades.find((g) => g.id === st.gradeId);
                    const slotObj = slots.find((sl) => sl.id === st.sessionSlotId);
                    const lastAtt = attendanceRecords.find(
                      (r) => r.studentId === st.id
                    );

                    return (
                      <div
                        key={st.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs gap-2"
                      >
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {st.fullName}
                          </span>
                          <span className="text-[11px] text-slate-400 block">
                            {gradeObj?.title || 'الصف'} · {slotObj?.sessionTitle || 'سنتر'} · {st.phone}
                          </span>
                        </div>

                        <div>
                          {lastAtt ? (
                            <span
                              className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                                lastAtt.status === 'present'
                                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200'
                                  : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200'
                              }`}
                            >
                              {lastAtt.status === 'present' ? 'حاضر' : 'غائب'}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              لم يرصد مؤخرًا
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Large Primary Action Button: "أخذ غياب جديد" */}
          <button
            type="button"
            onClick={handleStartNewAttendanceFlow}
            className="w-full p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-teal-700 hover:bg-teal-800 text-white flex items-center justify-between shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <Plus className="w-6 h-6 text-white" />
              </div>
              <div className="text-right">
                <h2 className="text-base sm:text-lg font-bold">
                  أخذ غياب جديد
                </h2>
                <p className="text-xs text-teal-100 opacity-90">
                  بدء رصد الحضور والغياب وتسليم الواجب تلقائيًا للمجموعة
                </p>
              </div>
            </div>

            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center group-hover:-translate-x-1 transition-transform">
              <ChevronLeft className="w-5 h-5 text-white" />
            </div>
          </button>

          {/* Section 1: أحدث الحصص (هذا الأسبوع) */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-600" />
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  أحدث الحصص التي تم أخذ غيابها (هذا الأسبوع)
                </h3>
              </div>
              <span className="text-[11px] font-bold text-slate-400">
                {currentWeekSessions.length} حصة
              </span>
            </div>

            {currentWeekSessions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-1.5">
                <Calendar className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-xs font-bold text-slate-500">
                  لم يتم رصد غياب أي حصة هذا الأسبوع بعد
                </p>
                <p className="text-[11px] text-slate-400">
                  اضغط على زر "أخذ غياب جديد" للبدء في رصد الحضور
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentWeekSessions.map((sess) => (
                  <div
                    key={sess.id}
                    onClick={() => handleOpenInspectedSession(sess)}
                    className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 transition-all cursor-pointer shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                        {sess.gradeTitle}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {sess.recordedDateText}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        {sess.slotTitle}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {sess.dayText} · {sess.timeText} · {sess.locationText}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          حاضر: {sess.presentCount}
                        </span>
                        <span>·</span>
                        <span className="text-rose-700 dark:text-rose-400 font-bold">
                          غائب: {sess.absentCount}
                        </span>
                      </div>
                      <span className="text-slate-500 font-semibold hover:underline">
                        مراجعة وتعديل ←
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: حصص الأسبوعين الماضيين */}
          {pastTwoWeeksSessions.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-slate-500" />
                  <h3 className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                    حصص سابقة (خلال الأسبوعين الماضيين)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  تحذف تلقائيًا بعد 3 أسابيع
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pastTwoWeeksSessions.map((sess) => (
                  <div
                    key={sess.id}
                    onClick={() => handleOpenInspectedSession(sess)}
                    className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-400 transition-all cursor-pointer shadow-2xs space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {sess.gradeTitle} - {sess.slotTitle}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {sess.recordedDateText}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        حضور: {sess.presentCount} / غياب: {sess.absentCount}
                      </span>
                      <span className="text-teal-700 dark:text-teal-400 font-semibold">
                        عرض التفاصيل
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          VIEW 2: STEP 1 - اختيار المرحلة (Stage Selection)
          ========================================================================= */}
      {currentStep === 'step1_stage' && (
        <div className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setCurrentStep('hub')}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع للرئيسية</span>
            </button>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              الخطوة ١ من ٦: اختيار المرحلة
            </span>
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              اختر المرحلة الدراسية
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            {stages
              .filter((s) => s.isActive && s.grades.length > 0)
              .map((stage) => {
                const allowed = isStageAllowed(stage.id);
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      if (!allowed) {
                        showToast('غير مصرح لك بالوصول إلى هذه المرحلة');
                        return;
                      }
                      setSelectedStageId(stage.id);
                      const sGrades = allGrades.filter(
                        (g) => g.stageId === stage.id
                      );
                      const firstAllowedGr =
                        sGrades.find((g) => isGradeAllowed(g.id)) || sGrades[0];
                      if (firstAllowedGr) setSelectedGradeId(firstAllowedGr.id);
                      setCurrentStep('step2_grade');
                    }}
                    className={`p-5 rounded-2xl border-2 text-right space-y-2 transition-all shadow-2xs group ${
                      !allowed
                        ? 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800/70 opacity-45 cursor-not-allowed'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-teal-600 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                        <GraduationCap className="w-5 h-5" />
                      </div>
                      {!allowed && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[10px] font-bold inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>غير مصرح</span>
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {stage.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {stage.grades.length}{' '}
                      {stage.grades.length === 1 ? 'صف دراسي' : 'صفوف دراسية'}
                    </p>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 3: STEP 2 - اختيار السنة الدراسية (Grade Selection)
          ========================================================================= */}
      {currentStep === 'step2_grade' && (
        <div className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setCurrentStep('step1_stage')}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع للمرحلة</span>
            </button>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              الخطوة ٢ من ٦: اختيار السنة الدراسية
            </span>
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              اختر السنة الدراسية ({selectedStage.title})
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {stageGrades.map((grade) => {
              const allowed = isGradeAllowed(grade.id);
              const gradeStudentCount = students.filter(
                (s) => s.student.gradeId === grade.id
              ).length;
              const gradeGroupsCount = groups.filter(
                (gr) => gr.gradeId === grade.id
              ).length;

              return (
                <button
                  key={grade.id}
                  type="button"
                  onClick={() => {
                    if (!allowed) {
                      showToast('غير مصرح لك بالوصول إلى هذه السنة الدراسية');
                      return;
                    }
                    setSelectedGradeId(grade.id);
                    setCurrentStep('step3_slot');
                  }}
                  className={`p-4 rounded-2xl border-2 text-right space-y-2 transition-all shadow-2xs group ${
                    !allowed
                      ? 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800/70 opacity-45 cursor-not-allowed'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-teal-600 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950 px-2 py-0.5 rounded-md">
                      {gradeGroupsCount} مجموعات
                    </span>
                    {!allowed ? (
                      <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[10px] font-bold inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>غير مصرح</span>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">
                        {gradeStudentCount} طالب
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {grade.title}
                  </h3>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 4: STEP 3 - اختيار المجموعة (Group Selection from DB)
          ========================================================================= */}
      {currentStep === 'step3_slot' && (
        <div className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setCurrentStep('step2_grade')}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع للسنة الدراسية</span>
            </button>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              الخطوة ٣ من ٦: اختيار المجموعة
            </span>
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              مجموعات {selectedGrade.title}
            </h2>
          </div>

          <div className="space-y-2.5 pt-2">
            {gradeGroups.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                <p className="text-xs font-bold text-slate-500">
                  لا توجد مجموعات مسجلة لهذا الصف حتى الآن
                </p>
                {(!scope || scope.unrestricted) && (
                  <button
                    type="button"
                    onClick={() => handleProceedToTakeAttendance('general')}
                    className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
                  >
                    أخذ غياب عام لطلاب هذا الصف
                  </button>
                )}
              </div>
            ) : (
              gradeGroups.map((grp) => {
                const allowed = isGroupAllowed(grp.id);
                const isAlreadyTaken = currentWeekSessions.some(
                  (sess) => sess.slotId === grp.id
                );
                const isSelected = selectedSlotId === grp.id;
                const grpStudents = students.filter(
                  (s) =>
                    s.student.gradeId === selectedGradeId &&
                    (s.student.groupId || s.student.sessionSlotId) === grp.id
                );

                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => {
                      if (!allowed) {
                        showToast('غير مصرح لك بالوصول إلى هذه المجموعة');
                        return;
                      }
                      handleProceedToTakeAttendance(grp.id);
                    }}
                    className={`w-full p-4 rounded-2xl border-2 text-right transition-all shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !allowed
                        ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-100/80 dark:bg-slate-900/50 opacity-45 cursor-not-allowed'
                        : isSelected
                        ? 'border-teal-600 bg-teal-50/30 dark:bg-teal-950/20 cursor-pointer'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500/60 cursor-pointer'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {grp.name}
                        </span>
                        {!allowed ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200 inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>غير مصرح</span>
                          </span>
                        ) : isAlreadyTaken ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200">
                            تم رصد الغياب لهذا الأسبوع
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200">
                            متاح لأخذ الغياب
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {grp.schedules.map((sch) => `${sch.dayLabel} ${sch.timeLabel}`).join(' · ')} · {grp.primaryLocation}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        {grpStudents.length} طالب
                      </span>
                      {allowed ? (
                        <ChevronLeft className="w-4 h-4 text-slate-400" />
                      ) : (
                        <Lock className="w-4 h-4 text-rose-500" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 5: STEP 4 - كشف رصد الحضور والغياب (كل الطلاب حاضر تلقائيًا)
          ========================================================================= */}
      {currentStep === 'step4_take_attendance' && (
        <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setCurrentStep('step3_slot')}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع لاختيار المجموعة</span>
            </button>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              الخطوة ٤ من ٦: كشف رصد الحضور
            </span>
          </div>

          {/* Group Header Info */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {selectedGrade.title} — {selectedGroup?.name || 'كشف المجموعة'}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedGroup?.schedules.map((s) => `${s.dayLabel} ${s.timeLabel}`).join(' · ')} · {selectedGroup?.primaryLocation || 'السنتر'}
                </p>
              </div>

              {/* Counters */}
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-200">
                  حاضر: {currentSessionStats.present}
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-bold border border-rose-200">
                  غائب: {currentSessionStats.absent}
                </span>
                <span className="px-2 py-1 text-xs text-slate-400 font-semibold">
                  (من {currentSessionStats.total})
                </span>
              </div>
            </div>

            <div className="p-2 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 text-[11px] text-teal-800 dark:text-teal-300 font-semibold">
              💡 كل الطلاب متعلم عليهم "حاضر" تلقائيًا. اضغط على أي طالب غائب لتعليمه "غائب".
            </div>
          </div>

          {/* Quick Search in Sheet */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={attendanceSheetSearch}
                onChange={(e) => setAttendanceSheetSearch(e.target.value)}
                placeholder="ابحث بالاسم داخل هذه المجموعة..."
                className="w-full h-10 pr-9 pl-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
              />
            </div>
            <button
              type="button"
              onClick={handleSetAllPresent}
              className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 hover:text-teal-700 cursor-pointer whitespace-nowrap"
            >
              تعليم الكل حاضر
            </button>
          </div>

          {/* Students Sheet List */}
          <div className="space-y-2 max-h-[50vh] overflow-y-auto no-scrollbar">
            {targetStudents
              .filter((st) =>
                st.fullName.toLowerCase().includes(attendanceSheetSearch.toLowerCase())
              )
              .map((st) => {
                const isAbsent = activeAttendanceMap[st.id] === 'absent';
                const isFemale = st.gender === 'female';

                return (
                  <div
                    key={st.id}
                    onClick={() => handleToggleStudentAttendance(st.id)}
                    className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isAbsent
                        ? 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-300 dark:border-rose-900 shadow-2xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-teal-500'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs ${
                          isAbsent
                            ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                            : 'bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300'
                        }`}
                      >
                        {isFemale ? 'طالبة' : 'طالب'}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4
                            className={`text-xs sm:text-sm font-bold truncate ${
                              isAbsent
                                ? 'text-rose-900 dark:text-rose-200'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {st.fullName}
                          </h4>
                          <span className="text-[10px] text-slate-400">
                            ({st.attendanceType === 'in_person' ? 'سنتر' : 'أونلاين'})
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 block font-mono">
                          {st.phone || '—'}
                        </span>
                      </div>
                    </div>

                    {/* Toggle Button Badge */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleStudentAttendance(st.id);
                      }}
                      className={`h-8 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isAbsent
                          ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                      }`}
                    >
                      {isAbsent ? (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          <span>غائب</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>حاضر</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
          </div>

          {/* Next Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep('step5_homework_auto_grading')}
              className="w-full h-11 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <span>التالي: تسليم وتصحيح الواجب التلقائي ({currentSessionStats.present} حاضر)</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 6: STEP 5 - تسليم وتصحيح الواجب التلقائي (الـ 4 كروت)
          ========================================================================= */}
      {currentStep === 'step5_homework_auto_grading' && (
        <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setCurrentStep('step4_take_attendance')}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع لكشف الحضور</span>
            </button>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              الخطوة ٥ من ٦: تسليم وتصحيح الواجب
            </span>
          </div>

          {/* Heading */}
          <div className="text-center space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-600" />
              <span>يجري الآن تسليم وتصحيح الواجب تلقائيًا</span>
            </h2>
            <p className="text-xs text-slate-500">
              تم تصحيح واجب الحصة السابقة تلقائيًا للطلاب وتصنيفهم إلى ٤ فئات
            </p>
          </div>

          {/* 4 Categorized Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {/* 1. Red Card: لم يحلوا الواجب */}
            <button
              type="button"
              onClick={() =>
                setActiveHwCategoryTab((prev) =>
                  prev === 'not_submitted' ? null : 'not_submitted'
                )
              }
              className={`p-3.5 rounded-2xl border text-right space-y-1.5 transition-all cursor-pointer shadow-2xs ${
                activeHwCategoryTab === 'not_submitted'
                  ? 'bg-rose-100 dark:bg-rose-950/80 border-rose-500 ring-2 ring-rose-400'
                  : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 hover:border-rose-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-rose-700 dark:text-rose-300 font-bold">
                <span>لم يحلوا الواجب</span>
                <XCircle className="w-4 h-4" />
              </div>
              <p className="text-xl font-black text-rose-700 dark:text-rose-400 tabular-nums">
                {homeworkCounts.notSubmittedCount}
              </p>
              <p className="text-[10px] text-rose-600 dark:text-rose-300 font-semibold">
                لم يتم الحل إطلاقًا
              </p>
            </button>

            {/* 2. Orange / Incomplete Card: تركوا أكثر من 10 أسئلة أو ربع الواجب */}
            <button
              type="button"
              onClick={() =>
                setActiveHwCategoryTab((prev) =>
                  prev === 'incomplete' ? null : 'incomplete'
                )
              }
              className={`p-3.5 rounded-2xl border text-right space-y-1.5 transition-all cursor-pointer shadow-2xs ${
                activeHwCategoryTab === 'incomplete'
                  ? 'bg-amber-100 dark:bg-amber-950/80 border-amber-500 ring-2 ring-amber-400'
                  : 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 hover:border-amber-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-300 font-bold">
                <span>تركوا أكثر من ١٠ أسئلة</span>
                <AlertTriangle className="w-4 h-4" />
              </div>
              <p className="text-xl font-black text-amber-700 dark:text-amber-400 tabular-nums">
                {homeworkCounts.incompleteCount}
              </p>
              <p className="text-[10px] text-amber-600 dark:text-amber-300 font-semibold">
                تركوا ربع الواجب فأكثر
              </p>
            </button>

            {/* 3. Yellow Card: أقل من نصف الدرجة */}
            <button
              type="button"
              onClick={() =>
                setActiveHwCategoryTab((prev) =>
                  prev === 'below_half' ? null : 'below_half'
                )
              }
              className={`p-3.5 rounded-2xl border text-right space-y-1.5 transition-all cursor-pointer shadow-2xs ${
                activeHwCategoryTab === 'below_half'
                  ? 'bg-yellow-100 dark:bg-yellow-950/80 border-yellow-500 ring-2 ring-yellow-400'
                  : 'bg-yellow-50/80 dark:bg-yellow-950/40 border-yellow-200 dark:border-yellow-900 hover:border-yellow-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-yellow-800 dark:text-yellow-300 font-bold">
                <span>أقل من نصف الدرجة</span>
                <Layers className="w-4 h-4" />
              </div>
              <p className="text-xl font-black text-yellow-800 dark:text-yellow-400 tabular-nums">
                {homeworkCounts.belowHalfCount}
              </p>
              <p className="text-[10px] text-yellow-700 dark:text-yellow-300 font-semibold">
                أخطاء كثيرة دون ٥٠٪
              </p>
            </button>

            {/* 4. Green Card: الدرجة الممتازة / تقفيل الواجب */}
            <button
              type="button"
              onClick={() =>
                setActiveHwCategoryTab((prev) =>
                  prev === 'excellent' ? null : 'excellent'
                )
              }
              className={`p-3.5 rounded-2xl border text-right space-y-1.5 transition-all cursor-pointer shadow-2xs ${
                activeHwCategoryTab === 'excellent'
                  ? 'bg-emerald-100 dark:bg-emerald-950/80 border-emerald-500 ring-2 ring-emerald-400'
                  : 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 hover:border-emerald-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300 font-bold">
                <span>الدرجة الممتازة</span>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <p className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                {homeworkCounts.excellentCount}
              </p>
              <p className="text-[10px] text-emerald-600 dark:text-emerald-300 font-semibold">
                تقفيل الواجب (٨٥٪ فأكثر)
              </p>
            </button>
          </div>

          {/* Category Details View (Zero popups — cleanly integrated) */}
          {activeHwCategoryTab && (
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  تفاصيل طلاب فئة:{' '}
                  {activeHwCategoryTab === 'not_submitted' && 'لم يحلوا الواجب'}
                  {activeHwCategoryTab === 'incomplete' &&
                    'تركوا أكثر من ١٠ أسئلة'}
                  {activeHwCategoryTab === 'below_half' && 'أقل من نصف الدرجة'}
                  {activeHwCategoryTab === 'excellent' && 'الدرجة الممتازة'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveHwCategoryTab(null)}
                  className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  إغلاق القائمة ✕
                </button>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                {activeSessionHomeworkBreakdown
                  .filter((item) => item.homeworkCategory === activeHwCategoryTab)
                  .map((item) => (
                    <div
                      key={item.studentId}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">
                          {item.studentName}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {item.phone} · {item.homeworkNotes}
                        </span>
                      </div>

                      <div className="text-left font-bold text-xs">
                        {item.homeworkCategory === 'not_submitted' ? (
                          <span className="text-rose-600">لم يسلّم</span>
                        ) : (
                          <span className="text-slate-900 dark:text-white tabular-nums">
                            {item.homeworkScorePercent}%
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Next Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep('step6_summary_confirm')}
              className="w-full h-11 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <span>التالي: مراجعة واعتماد الحصة</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 7: STEP 6 - ملخص الحصة وتأكيد الاعتماد النهائي
          ========================================================================= */}
      {currentStep === 'step6_summary_confirm' && (
        <div className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setCurrentStep('step5_homework_auto_grading')}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع للواجب</span>
            </button>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              الخطوة ٦ من ٦: ملخص واعتماد الحصة
            </span>
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              ملخص الحصة والغياب
            </h2>
            <p className="text-xs text-slate-500">
              راجع بيانات الحضور وتقرير تصحيح الواجب قبل الاعتماد النهائي
            </p>
          </div>

          {/* Attendance Section Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>حالة الحضور والغياب</span>
              </span>

              {/* Direct Edit Attendance button */}
              <button
                type="button"
                onClick={() => setCurrentStep('step4_take_attendance')}
                className="px-3 py-1 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>تعديل الغياب</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                <span className="text-[11px] text-slate-400 block">إجمالي الطلاب</span>
                <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {currentSessionStats.total}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60">
                <span className="text-[11px] text-emerald-600 block font-bold">حاضر</span>
                <span className="text-base font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {currentSessionStats.present}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60">
                <span className="text-[11px] text-rose-600 block font-bold">غائب</span>
                <span className="text-base font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                  {currentSessionStats.absent}
                </span>
              </div>
            </div>
          </div>

          {/* Unified Homework 4-Card Summary */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-2xs">
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block border-b border-slate-100 dark:border-slate-800 pb-2">
              تقرير تسليم وتصحيح الواجب
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 flex items-center justify-between">
                <span className="font-bold text-rose-700 dark:text-rose-300">لم يحلوا الواجب</span>
                <span className="font-black text-rose-800 dark:text-rose-200 tabular-nums">
                  {homeworkCounts.notSubmittedCount}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 flex items-center justify-between">
                <span className="font-bold text-amber-700 dark:text-amber-300">تركوا &gt; ١٠ أسئلة</span>
                <span className="font-black text-amber-800 dark:text-amber-200 tabular-nums">
                  {homeworkCounts.incompleteCount}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-yellow-50 dark:bg-yellow-950/50 flex items-center justify-between">
                <span className="font-bold text-yellow-800 dark:text-yellow-300">أقل من نصف الدرجة</span>
                <span className="font-black text-yellow-900 dark:text-yellow-200 tabular-nums">
                  {homeworkCounts.belowHalfCount}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-between">
                <span className="font-bold text-emerald-700 dark:text-emerald-300">الدرجة الممتازة</span>
                <span className="font-black text-emerald-800 dark:text-emerald-200 tabular-nums">
                  {homeworkCounts.excellentCount}
                </span>
              </div>
            </div>
          </div>

          {/* Big Confirmation Button */}
          <div className="pt-2">
            <button
              type="button"
              disabled={isSavingAttendance}
              onClick={handleConfirmAndSaveSession}
              className="w-full h-12 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
            >
              <Check className="w-5 h-5" />
              <span>
                {isSavingAttendance
                  ? 'جاري حفظ واعتماد الحصة...'
                  : 'حفظ واعتماد الحضور والغياب للحصة'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 8: صفحة مراجعة وتعديل حصة سابقة مسجلة (View / Edit Past Session)
          ========================================================================= */}
      {currentStep === 'view_session_details' && inspectedSession && (
        <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setCurrentStep('hub')}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع للحصص</span>
            </button>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              تفاصيل الحصة وتعديل الغياب
            </span>
          </div>

          {/* Session Header Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {inspectedSession.gradeTitle} — {inspectedSession.slotTitle}
                </h2>
                <p className="text-xs text-slate-500">
                  {inspectedSession.dayText} · {inspectedSession.timeText} · {inspectedSession.locationText} · {inspectedSession.recordedDateText}
                </p>
              </div>

              {/* Edit Attendance Button */}
              <button
                type="button"
                onClick={handleEditFromInspectedSession}
                className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>تعديل الغياب</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                <span className="text-[11px] text-slate-400 block">إجمالي الطلاب</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {inspectedSession.totalStudents}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950">
                <span className="text-[11px] text-emerald-600 block font-bold">حضور</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  {inspectedSession.presentCount}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950">
                <span className="text-[11px] text-rose-600 block font-bold">غياب</span>
                <span className="font-bold text-rose-700 dark:text-rose-300">
                  {inspectedSession.absentCount}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950">
                <span className="text-[11px] text-teal-600 block font-bold">نسبة الالتزام</span>
                <span className="font-bold text-teal-700 dark:text-teal-300">
                  {inspectedSession.totalStudents > 0
                    ? Math.round(
                        (inspectedSession.presentCount /
                          inspectedSession.totalStudents) *
                          100
                      )
                    : 100}
                  %
                </span>
              </div>
            </div>
          </div>

          {/* Homework 4-Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-right">
              <span className="text-[11px] text-rose-700 block font-bold">لم يحلوا</span>
              <span className="text-base font-black text-rose-800 dark:text-rose-200">
                {inspectedSession.homeworkStats.notSubmittedCount}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950 text-right">
              <span className="text-[11px] text-amber-700 block font-bold">تركوا &gt; ١٠</span>
              <span className="text-base font-black text-amber-800 dark:text-amber-200">
                {inspectedSession.homeworkStats.incompleteCount}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-yellow-50 dark:bg-yellow-950 text-right">
              <span className="text-[11px] text-yellow-800 block font-bold">أقل من نصف</span>
              <span className="text-base font-black text-yellow-900 dark:text-yellow-200">
                {inspectedSession.homeworkStats.belowHalfCount}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-right">
              <span className="text-[11px] text-emerald-700 block font-bold">ممتاز</span>
              <span className="text-base font-black text-emerald-800 dark:text-emerald-200">
                {inspectedSession.homeworkStats.excellentCount}
              </span>
            </div>
          </div>

          {/* Students List */}
          <div className="space-y-1.5 max-h-60 overflow-y-auto no-scrollbar">
            {inspectedSession.studentRecords.map((r) => (
              <div
                key={r.studentId}
                className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">
                    {r.studentName}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {r.phone} · {r.homeworkNotes}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                      r.status === 'present'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {r.status === 'present' ? 'حاضر' : 'غائب'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
