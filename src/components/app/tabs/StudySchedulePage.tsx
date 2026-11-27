import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Edit3,
  Grid3X3,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssignmentItem,
  ClassGroup,
  ClassSessionRecord,
  CurriculumMapNode,
  DayOfWeekId,
  ExamItem,
  GradeConfig,
  LessonItem,
  PlatformConfig,
  StudentPlan,
  StudentProfile,
  WeeklyDayPlan,
  WeeklyTaskItem,
} from '../../../types/platform';
import {
  formatHour24ToArabicLabel,
  hydrateEffectiveWeeklySchedule,
  JS_DAY_TO_DAY_ID,
  parseArabicTimeTo24h,
} from '../../../utils/nibrasEngine';

interface StudySchedulePageProps {
  student: StudentProfile;
  studentPlan: StudentPlan;
  studentGroup?: ClassGroup | null;
  platformConfig: PlatformConfig;
  gradeConfig?: GradeConfig;
  sessions?: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams?: ExamItem[];
  curriculumNodes?: CurriculumMapNode[];
  initialViewMode?: 'day' | 'grid';
  embeddedPreviewMode?: boolean;
  onUpdateStudentPlan: (nextPlan: StudentPlan) => void;
  onOpenAiAssistant?: (initialPrompt?: string) => void;
  onOpenReplanWizard?: () => void;
  onBack: () => void;
}

const ORDERED_DAYS: { id: DayOfWeekId; label: string; shortLabel: string }[] = [
  { id: 'saturday', label: 'السبت', shortLabel: 'سبت' },
  { id: 'sunday', label: 'الأحد', shortLabel: 'أحد' },
  { id: 'monday', label: 'الاثنين', shortLabel: 'اثنين' },
  { id: 'tuesday', label: 'الثلاثاء', shortLabel: 'ثلاثاء' },
  { id: 'wednesday', label: 'الأربعاء', shortLabel: 'أربعاء' },
  { id: 'thursday', label: 'الخميس', shortLabel: 'خميس' },
  { id: 'friday', label: 'الجمعة', shortLabel: 'جمعة' },
];

const TASK_TYPE_META: Record<
  WeeklyTaskItem['type'],
  { label: string; badge: string; dot: string }
> = {
  lesson: {
    label: 'حصة عربي',
    badge:
      'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    dot: 'bg-teal-600',
  },
  review: {
    label: 'مراجعة',
    badge:
      'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    dot: 'bg-sky-600',
  },
  prep: {
    label: 'تحضير',
    badge:
      'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    dot: 'bg-amber-500',
  },
  assignment: {
    label: 'واجب',
    badge:
      'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    dot: 'bg-rose-500',
  },
  practice: {
    label: 'تدريب',
    badge:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    dot: 'bg-emerald-500',
  },
  tutoring: {
    label: 'درس خصوصي',
    badge:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    dot: 'bg-indigo-500',
  },
  exam: {
    label: 'اختبار',
    badge:
      'bg-amber-100 dark:bg-amber-950/90 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
    dot: 'bg-amber-600',
  },
};

interface GridPeriod {
  id: 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';
  title: string;
  timeRange: string;
}

const GRID_PERIODS: GridPeriod[] = [
  { id: 'morning', title: 'صباحًا', timeRange: '٠٦:٠٠ ص – ١٢:٠٠ ظ' },
  { id: 'noon', title: 'ظهرًا', timeRange: '١٢:٠٠ ظ – ٠٣:٣٠ م' },
  { id: 'afternoon', title: 'عصرًا', timeRange: '٠٣:٣٠ م – ٠٦:٠٠ م' },
  { id: 'evening', title: 'مساءً', timeRange: '٠٦:٠٠ م – ٠٩:٠٠ م' },
  { id: 'night', title: 'ليلاً', timeRange: '٠٩:٠٠ م – ١٢:٠٠ ص' },
];

function classifyTaskToPeriod(task: WeeklyTaskItem, index: number): GridPeriod['id'] {
  if (typeof task.startHour24 === 'number') {
    const h = task.startHour24;
    if (h < 12) return 'morning';
    if (h < 15) return 'noon';
    if (h < 18) return 'afternoon';
    if (h < 21) return 'evening';
    return 'night';
  }

  const parsed = parseArabicTimeTo24h(task.timeLabel);
  if (task.timeLabel) {
    if (parsed.hour24 < 12) return 'morning';
    if (parsed.hour24 < 15) return 'noon';
    if (parsed.hour24 < 18) return 'afternoon';
    if (parsed.hour24 < 21) return 'evening';
    return 'night';
  }

  const fallback: GridPeriod['id'][] = ['afternoon', 'evening', 'night', 'morning', 'noon'];
  return fallback[index % fallback.length];
}

export const StudySchedulePage: React.FC<StudySchedulePageProps> = ({
  student,
  studentPlan,
  studentGroup,
  platformConfig,
  gradeConfig,
  sessions = [],
  lessons,
  assignments,
  exams = [],
  curriculumNodes = [],
  initialViewMode,
  embeddedPreviewMode = false,
  onUpdateStudentPlan,
  onOpenReplanWizard,
  onBack,
}) => {
  const todayJs = new Date().getDay();
  const todayDayId = JS_DAY_TO_DAY_ID[todayJs] || 'saturday';

  const [selectedDayId, setSelectedDayId] = useState<DayOfWeekId>(todayDayId);
  const [viewMode, setViewMode] = useState<'day' | 'grid'>(() => {
    if (initialViewMode) return initialViewMode;
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return 'day';
    }
    return 'grid';
  });

  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');

  // Task Modal state (Add / Edit)
  const [activeTaskModal, setActiveTaskModal] = useState<{
    mode: 'add' | 'edit';
    dayId: DayOfWeekId;
    task?: WeeklyTaskItem;
  } | null>(null);

  const [taskFormTitle, setTaskFormTitle] = useState('');
  const [taskFormSubject, setTaskFormSubject] = useState('اللغة العربية');
  const [taskFormType, setTaskFormType] = useState<WeeklyTaskItem['type']>('review');
  const [taskFormTime, setTaskFormTime] = useState('٠٦:٠٠ مساءً');
  const [taskFormDuration, setTaskFormDuration] = useState(60);
  const [taskFormReminder, setTaskFormReminder] = useState(true);

  // Hydrated Effective Schedule (includes yesterday carry-over & DB exams)
  const effectiveSchedule = useMemo<WeeklyDayPlan[]>(() => {
    return hydrateEffectiveWeeklySchedule({
      student,
      studentPlan,
      studentGroup,
      gradeConfig,
      platformConfig,
      sessions,
      lessons,
      assignments,
      exams,
      curriculumNodes,
    });
  }, [
    student,
    studentPlan,
    studentGroup,
    gradeConfig,
    platformConfig,
    sessions,
    lessons,
    assignments,
    exams,
    curriculumNodes,
  ]);

  // Subjects in Schedule
  const allSubjects = useMemo(() => {
    const set = new Set<string>();
    set.add('اللغة العربية');
    effectiveSchedule.forEach((d) => {
      d.tasks.forEach((t) => {
        if (t.subject) set.add(t.subject);
      });
    });
    return Array.from(set);
  }, [effectiveSchedule]);

  // Selected Day Plan
  const todayDayPlan = useMemo(() => {
    return (
      effectiveSchedule.find((d) => d.dayId === todayDayId) || {
        dayId: todayDayId,
        dayLabel: 'اليوم',
        isSessionDay: false,
        totalSuggestedMinutes: 0,
        tasks: [],
      }
    );
  }, [effectiveSchedule, todayDayId]);

  const selectedDayPlan = useMemo(() => {
    return effectiveSchedule.find((d) => d.dayId === selectedDayId) || todayDayPlan;
  }, [effectiveSchedule, selectedDayId, todayDayPlan]);

  // Summary Metrics
  const totalTasks = effectiveSchedule.reduce((sum, d) => sum + d.tasks.length, 0);
  const completedTasks = effectiveSchedule.reduce(
    (sum, d) => sum + d.tasks.filter((t) => t.isCompleted).length,
    0
  );
  const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Save Schedule Helper (strips transient isCarriedOver tag before persisting)
  const commitSchedule = (updatedSchedule: WeeklyDayPlan[]) => {
    const cleaned = updatedSchedule.map((day) => ({
      ...day,
      tasks: day.tasks.map(({ isCarriedOver: _c, carriedFromDayLabel: _cf, ...rest }) => rest),
    }));
    onUpdateStudentPlan({
      ...studentPlan,
      weeklySchedule: cleaned,
      isCompleted: embeddedPreviewMode ? studentPlan.isCompleted : true,
    });
  };

  // Toggle Task Completion (also toggles original task if carried over from yesterday)
  const handleToggleTask = (dayId: DayOfWeekId, taskId: string) => {
    const baseSchedule =
      studentPlan?.weeklySchedule && studentPlan.weeklySchedule.length > 0
        ? studentPlan.weeklySchedule
        : effectiveSchedule;

    const updated = baseSchedule.map((day) => {
      if (day.dayId !== dayId && !day.tasks.some((t) => t.id === taskId)) {
        return day;
      }
      return {
        ...day,
        tasks: day.tasks.map((task) =>
          task.id === taskId ? { ...task, isCompleted: !task.isCompleted } : task
        ),
      };
    });
    commitSchedule(updated);
  };

  // Delete Task
  const handleDeleteTask = (dayId: DayOfWeekId, taskId: string) => {
    const baseSchedule =
      studentPlan?.weeklySchedule && studentPlan.weeklySchedule.length > 0
        ? studentPlan.weeklySchedule
        : effectiveSchedule;

    const updated = baseSchedule.map((day) => {
      if (day.dayId !== dayId) return day;
      return {
        ...day,
        tasks: day.tasks.filter((task) => task.id !== taskId),
      };
    });
    commitSchedule(updated);
    if (activeTaskModal) setActiveTaskModal(null);
  };

  // Open Add Task Modal
  const handleOpenAddModal = (dayId?: DayOfWeekId) => {
    const targetDay = dayId || selectedDayId;
    setActiveTaskModal({ mode: 'add', dayId: targetDay });
    setTaskFormTitle('');
    setTaskFormSubject('اللغة العربية');
    setTaskFormType('review');
    setTaskFormTime('٠٦:٠٠ مساءً');
    setTaskFormDuration(60);
    setTaskFormReminder(true);
  };

  // Open Edit Task Modal
  const handleOpenEditModal = (dayId: DayOfWeekId, task: WeeklyTaskItem) => {
    setActiveTaskModal({ mode: 'edit', dayId, task });
    setTaskFormTitle(task.title);
    setTaskFormSubject(task.subject || 'اللغة العربية');
    setTaskFormType(task.type || 'review');
    setTaskFormTime(task.timeLabel || '٠٦:٠٠ مساءً');
    setTaskFormDuration(task.durationMinutes || 60);
    setTaskFormReminder(Boolean(task.reminderEnabled));
  };

  // Save Task Form
  const handleSaveTaskForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskFormTitle.trim() || !activeTaskModal) return;

    const targetDayId = activeTaskModal.dayId;
    const isEdit = activeTaskModal.mode === 'edit' && activeTaskModal.task;
    const parsedTime = parseArabicTimeTo24h(taskFormTime);

    const taskData: WeeklyTaskItem = {
      id: isEdit ? activeTaskModal.task!.id : `task-${Date.now()}`,
      title: taskFormTitle.trim(),
      subject: taskFormSubject.trim() || 'اللغة العربية',
      type: taskFormType,
      timeLabel:
        taskFormTime.trim() ||
        formatHour24ToArabicLabel(parsedTime.hour24, parsedTime.minute),
      startHour24: parsedTime.hour24,
      startMinute: parsedTime.minute,
      durationMinutes: taskFormDuration,
      isPrivateLesson: taskFormType === 'tutoring',
      reminderEnabled: taskFormReminder,
      isCompleted: isEdit ? activeTaskModal.task!.isCompleted : false,
      targetTab: taskFormType === 'tutoring' ? 'home' : 'learning',
    };

    const baseSchedule =
      studentPlan?.weeklySchedule && studentPlan.weeklySchedule.length > 0
        ? studentPlan.weeklySchedule
        : effectiveSchedule;

    const updated = baseSchedule.map((day) => {
      if (day.dayId !== targetDayId) return day;
      if (isEdit) {
        return {
          ...day,
          tasks: day.tasks.map((t) => (t.id === taskData.id ? taskData : t)),
        };
      }
      return {
        ...day,
        tasks: [...day.tasks, taskData],
      };
    });

    commitSchedule(updated);
    setActiveTaskModal(null);
  };

  return (
    <div
      className={`w-full max-w-5xl mx-auto space-y-4 ${
        embeddedPreviewMode ? 'pb-4' : 'pb-12 px-2 sm:px-4'
      }`}
    >
      {/* 1. Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        {!embeddedPreviewMode ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="رجوع"
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>الجدول الدراسي</span>
                <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                  {progressPercent}٪ مكتمل
                </span>
              </h1>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-white">معاينة جدولك الأسبوعي</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* View Switcher */}
          <div className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'day'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>يومي</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">أسبوعي</span>
              <span className="sm:hidden">شبكي</span>
            </button>
          </div>

          {onOpenReplanWizard && !embeddedPreviewMode && (
            <button
              type="button"
              onClick={onOpenReplanWizard}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 text-xs font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">إعادة التنظيم بالذكاء الاصطناعي</span>
              <span className="sm:hidden">تنظيم ذكي</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleOpenAddModal()}
            className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة</span>
          </button>
        </div>
      </div>

      {/* 2. Compact Subject Filter Bar */}
      {allSubjects.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
          <button
            type="button"
            onClick={() => setSelectedSubjectFilter('all')}
            className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              selectedSubjectFilter === 'all'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            كل المواد ({totalTasks})
          </button>
          {allSubjects.map((sub) => {
            const count = effectiveSchedule.reduce(
              (sum, d) => sum + d.tasks.filter((t) => t.subject === sub).length,
              0
            );
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubjectFilter(sub)}
                className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedSubjectFilter === sub
                    ? 'bg-teal-700 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {sub} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* 3. VIEW MODE A: DAY VIEW */}
      {viewMode === 'day' && (
        <div className="space-y-3">
          {/* Day Selector */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {ORDERED_DAYS.map((day) => {
              const plan = effectiveSchedule.find((d) => d.dayId === day.id);
              const dayTasks = plan?.tasks || [];
              const isSelected = selectedDayId === day.id;
              const isToday = todayDayId === day.id;

              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedDayId(day.id)}
                  className={`py-2 px-1 rounded-xl text-center flex flex-col items-center justify-between gap-1 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-teal-700 text-white shadow-xs ring-2 ring-teal-500/40'
                      : isToday
                      ? 'bg-teal-50 dark:bg-teal-950/50 border border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="text-[11px] sm:text-xs font-bold">{day.shortLabel}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 rounded-full tabular-nums ${
                      isSelected
                        ? 'bg-teal-800 text-teal-100'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {dayTasks.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Day Task List */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  جدول يوم {selectedDayPlan.dayLabel}
                </span>
                {selectedDayId === todayDayId && (
                  <span className="text-[10px] font-bold text-teal-700 dark:text-teal-400">
                    · اليوم
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleOpenAddModal(selectedDayId)}
                className="text-xs font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة موعد لليوم</span>
              </button>
            </div>

            {selectedDayPlan.tasks.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Clock className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-xs font-bold text-slate-500">
                  لا توجد مهام أو دروس مسجلة ليوم {selectedDayPlan.dayLabel}
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenAddModal(selectedDayId)}
                  className="px-3.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة موعد الآن</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedDayPlan.tasks
                  .filter(
                    (t) =>
                      selectedSubjectFilter === 'all' ||
                      t.subject === selectedSubjectFilter
                  )
                  .map((task) => {
                    const meta = TASK_TYPE_META[task.type] || TASK_TYPE_META.review;
                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                          task.isCompleted
                            ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 text-slate-400'
                            : task.type === 'tutoring'
                            ? 'bg-indigo-50/40 dark:bg-indigo-950/25 border-indigo-200/80 dark:border-indigo-900/70 text-slate-800 dark:text-slate-100'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 shadow-2xs'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(selectedDayId, task.id)}
                            aria-label="تحديد كمكتمل"
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                              task.isCompleted
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-700 hover:border-teal-600'
                            }`}
                          >
                            {task.isCompleted && <Check className="w-3.5 h-3.5" />}
                          </button>

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-xs font-bold ${
                                  task.isCompleted ? 'line-through text-slate-400' : ''
                                }`}
                              >
                                {task.title}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${meta.badge}`}
                              >
                                {meta.label}
                              </span>
                              {task.isCarriedOver && (
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                  · مرحل من {task.carriedFromDayLabel}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                              <span>{task.subject}</span>
                              {task.timeLabel && (
                                <>
                                  <span>·</span>
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                                    {task.timeLabel}
                                  </span>
                                </>
                              )}
                              <span>·</span>
                              <span>{task.durationMinutes} دقيقة</span>
                            </div>

                            {task.notes && (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                {task.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(selectedDayId, task)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 cursor-pointer"
                            title="تعديل"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(selectedDayId, task.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. VIEW MODE B: DESKTOP PERIODS GRID */}
      {viewMode === 'grid' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto shadow-2xs">
          <table className="w-full text-right border-collapse min-w-[740px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                <th className="p-2.5 text-xs font-bold text-slate-500 w-24 text-center">
                  الفترة
                </th>
                {ORDERED_DAYS.map((day) => {
                  const isToday = todayDayId === day.id;
                  return (
                    <th
                      key={day.id}
                      className={`p-2.5 text-xs font-bold text-center border-r border-slate-200 dark:border-slate-800 ${
                        isToday
                          ? 'bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span>{day.label}</span>
                      {isToday && (
                        <span className="block text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                          اليوم
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {GRID_PERIODS.map((period) => (
                <tr key={period.id}>
                  <td className="p-2 text-center bg-slate-50/50 dark:bg-slate-800/30 border-l border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      {period.title}
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {period.timeRange}
                    </span>
                  </td>

                  {ORDERED_DAYS.map((day) => {
                    const dayPlan = effectiveSchedule.find((d) => d.dayId === day.id);
                    const tasksInPeriod = (dayPlan?.tasks || []).filter((task, idx) => {
                      const periodMatch = classifyTaskToPeriod(task, idx) === period.id;
                      const subjectMatch =
                        selectedSubjectFilter === 'all' ||
                        task.subject === selectedSubjectFilter;
                      return periodMatch && subjectMatch;
                    });

                    return (
                      <td
                        key={day.id}
                        className="p-1.5 align-top border-r border-slate-100 dark:border-slate-800 min-h-[64px]"
                      >
                        <div className="space-y-1">
                          {tasksInPeriod.map((task) => {
                            const meta =
                              TASK_TYPE_META[task.type] || TASK_TYPE_META.review;
                            return (
                              <div
                                key={task.id}
                                className={`p-1.5 rounded-lg border text-[11px] group relative transition-colors ${
                                  task.isCompleted
                                    ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 line-through'
                                    : task.type === 'tutoring'
                                    ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900 text-slate-800 dark:text-slate-100'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 shadow-2xs'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span className="font-bold leading-snug">
                                    {task.title}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleTask(day.id, task.id)}
                                    className={`w-3.5 h-3.5 rounded border shrink-0 mt-0.5 flex items-center justify-center cursor-pointer ${
                                      task.isCompleted
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600'
                                    }`}
                                  >
                                    {task.isCompleted && (
                                      <Check className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 gap-1">
                                  <span className="truncate">
                                    {task.timeLabel || meta.label}
                                  </span>
                                  <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditModal(day.id, task)}
                                      className="hover:text-teal-600 cursor-pointer"
                                    >
                                      <Edit3 className="w-2.5 h-2.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteTask(day.id, task.id)}
                                      className="hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => handleOpenAddModal(day.id)}
                            className="w-full py-1 text-center rounded text-[10px] font-semibold text-slate-400 hover:text-teal-700 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                          >
                            + إضافة
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. ADD / EDIT TASK MODAL */}
      {activeTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-4 space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {activeTaskModal.mode === 'edit' ? 'تعديل موعد' : 'إضافة موعد جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveTaskModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTaskForm} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  عنوان الموعد
                </label>
                <input
                  type="text"
                  required
                  value={taskFormTitle}
                  onChange={(e) => setTaskFormTitle(e.target.value)}
                  placeholder="مثال: مراجعة النحو وحل الواجب"
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    المادة
                  </label>
                  <input
                    type="text"
                    value={taskFormSubject}
                    onChange={(e) => setTaskFormSubject(e.target.value)}
                    placeholder="اللغة العربية"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    النوع
                  </label>
                  <select
                    value={taskFormType}
                    onChange={(e) =>
                      setTaskFormType(e.target.value as WeeklyTaskItem['type'])
                    }
                    className="w-full h-9 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="review">مراجعة</option>
                    <option value="lesson">حصة عربي</option>
                    <option value="assignment">واجب</option>
                    <option value="practice">تدريب</option>
                    <option value="prep">تحضير</option>
                    <option value="tutoring">درس خصوصي</option>
                    <option value="exam">اختبار</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    الميعاد
                  </label>
                  <input
                    type="text"
                    value={taskFormTime}
                    onChange={(e) => setTaskFormTime(e.target.value)}
                    placeholder="٠٦:٠٠ مساءً"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    المدة (دقيقة)
                  </label>
                  <input
                    type="number"
                    min={15}
                    step={15}
                    value={taskFormDuration}
                    onChange={(e) =>
                      setTaskFormDuration(parseInt(e.target.value, 10) || 60)
                    }
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taskFormReminder}
                    onChange={(e) => setTaskFormReminder(e.target.checked)}
                    className="accent-teal-600 rounded"
                  />
                  <span>تفعيل التنبيه</span>
                </label>

                {activeTaskModal.mode === 'edit' && activeTaskModal.task && (
                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteTask(
                        activeTaskModal.dayId,
                        activeTaskModal.task!.id
                      )
                    }
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    حذف الموعد
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTaskModal(null)}
                  className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
                >
                  حفظ الموعد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
