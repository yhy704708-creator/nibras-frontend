import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ClassGroup,
  DayOfWeekId,
  GroupMeetingSchedule,
  PlatformConfig,
} from '../../types/platform';
import {
  createClassGroup,
  deleteClassGroup,
  duplicateClassGroup,
  TeacherAdminDataBundle,
  updateClassGroup,
} from '../../services/db';
import { ORDERED_DAYS } from '../../utils/nibrasEngine';

interface TeacherGroupsManagerProps {
  platformConfig: PlatformConfig;
  bundle: TeacherAdminDataBundle | null;
  onRefreshBundle: () => Promise<void>;
  showToast: (msg: string) => void;
  onBackToAdminHome?: () => void;
}

export const TeacherGroupsManager: React.FC<TeacherGroupsManagerProps> = ({
  platformConfig,
  bundle,
  onRefreshBundle,
  showToast,
  onBackToAdminHome,
}) => {
  // Mode: list view or creation multi-step wizard or viewing enrolled students
  const [mode, setMode] = useState<'list' | 'create' | 'edit' | 'students'>('list');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [viewingGroupStudentsId, setViewingGroupStudentsId] = useState<string | null>(null);

  // Multi-step wizard: Step 1 (Stage), Step 2 (Grade), Step 3 (Details & Schedule)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  // Flat grades list
  const allGrades = useMemo(() => {
    return platformConfig.stages.flatMap((s) =>
      s.grades.map((g) => ({
        ...g,
        stageTitle: s.title,
      }))
    );
  }, [platformConfig]);

  // Active grade filter in list view (Default to first grade, NO "all grades")
  const [selectedGradeId, setSelectedGradeId] = useState<string>(
    allGrades[0]?.id || 'sec-1'
  );

  // Creation / Edit Form State
  const [formStageId, setFormStageId] = useState<string>('secondary');
  const [formGradeId, setFormGradeId] = useState<string>('sec-1');
  const [formName, setFormName] = useState<string>('');
  const [formLocation, setFormLocation] = useState<string>('');
  const [formSessionsCount, setFormSessionsCount] = useState<1 | 2>(2);
  const [formDay1, setFormDay1] = useState<DayOfWeekId>('saturday');
  const [formTime1, setFormTime1] = useState<string>('٠٤:٠٠ عصرًا');
  const [formLoc1, setFormLoc1] = useState<string>('');
  const [formDay2, setFormDay2] = useState<DayOfWeekId>('tuesday');
  const [formTime2, setFormTime2] = useState<string>('٠٤:٠٠ عصرًا');
  const [formLoc2, setFormLoc2] = useState<string>('');

  const [isProcessing, setIsProcessing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');

  // Groups list from bundle
  const groupsList = useMemo(() => {
    return bundle?.groups || [];
  }, [bundle?.groups]);

  // Students list from bundle
  const studentsList = useMemo(() => {
    return bundle?.students || [];
  }, [bundle?.students]);

  // Map of student count per group
  const groupStudentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of studentsList) {
      const gid = item.student.groupId || item.student.sessionSlotId;
      if (gid) {
        map.set(gid, (map.get(gid) || 0) + 1);
      }
    }
    return map;
  }, [studentsList]);

  // Groups belonging to the selected grade
  const gradeGroups = useMemo(() => {
    return groupsList.filter((g) => g.gradeId === selectedGradeId);
  }, [groupsList, selectedGradeId]);

  // Selected stage object in form
  const formStageObj = useMemo(() => {
    return platformConfig.stages.find((s) => s.id === formStageId);
  }, [platformConfig, formStageId]);

  // Available grades for the selected stage in wizard
  const formGradesForStage = useMemo(() => {
    return formStageObj?.grades || [];
  }, [formStageObj]);

  const getGradeTitle = (gId: string) => {
    return allGrades.find((g) => g.id === gId)?.shortTitle || allGrades.find((g) => g.id === gId)?.title || gId;
  };

  // Open Create Wizard (Starts at Step 1)
  const startCreateWizard = () => {
    setEditingGroupId(null);
    setFormStageId('secondary');
    setFormGradeId('sec-1');
    setFormName('');
    setFormLocation('سنتر الأمل');
    setFormSessionsCount(2);
    setFormDay1('saturday');
    setFormTime1('٠٤:٠٠ عصرًا');
    setFormLoc1('سنتر الأمل');
    setFormDay2('tuesday');
    setFormTime2('٠٤:٠٠ عصرًا');
    setFormLoc2('سنتر الأمل');
    setWizardStep(1);
    setMode('create');
  };

  // Open Edit (Goes directly to Step 3 for the existing group)
  const startEditGroup = (g: ClassGroup) => {
    setEditingGroupId(g.id);
    setFormStageId(g.stageId);
    setFormGradeId(g.gradeId);
    setFormName(g.name);
    setFormLocation(g.primaryLocation);
    setFormSessionsCount(g.sessionsPerWeek);
    const m1 = g.schedules[0] || {
      dayId: 'saturday',
      timeLabel: '٠٤:٠٠ عصرًا',
      locationLabel: g.primaryLocation,
    };
    const m2 = g.schedules[1] || {
      dayId: 'tuesday',
      timeLabel: '٠٤:٠٠ عصرًا',
      locationLabel: g.primaryLocation,
    };
    setFormDay1(m1.dayId);
    setFormTime1(m1.timeLabel);
    setFormLoc1(m1.locationLabel || g.primaryLocation);
    setFormDay2(m2.dayId);
    setFormTime2(m2.timeLabel);
    setFormLoc2(m2.locationLabel || g.primaryLocation);
    setWizardStep(3);
    setMode('edit');
  };

  // Save Group Handler
  const handleSaveGroup = async () => {
    if (!formName.trim()) {
      showToast('يرجى كتابة اسم المجموعة');
      return;
    }
    if (!formLocation.trim()) {
      showToast('يرجى كتابة السنتر أو المكان');
      return;
    }

    setIsProcessing(true);
    try {
      const day1 = ORDERED_DAYS.find((d) => d.id === formDay1)?.label || 'السبت';
      const schedules: GroupMeetingSchedule[] = [
        {
          id: 'm1',
          dayId: formDay1,
          dayLabel: day1,
          timeLabel: formTime1.trim() || '٠٤:٠٠ عصرًا',
          locationLabel: formLoc1.trim() || formLocation.trim(),
        },
      ];

      if (formSessionsCount === 2) {
        const day2 = ORDERED_DAYS.find((d) => d.id === formDay2)?.label || 'الثلاثاء';
        schedules.push({
          id: 'm2',
          dayId: formDay2,
          dayLabel: day2,
          timeLabel: formTime2.trim() || '٠٤:٠٠ عصرًا',
          locationLabel: formLoc2.trim() || formLocation.trim(),
        });
      }

      if (mode === 'edit' && editingGroupId) {
        await updateClassGroup(editingGroupId, {
          name: formName.trim(),
          stageId: formStageId,
          gradeId: formGradeId,
          primaryLocation: formLocation.trim(),
          sessionsPerWeek: formSessionsCount,
          schedules,
        });
        showToast('تم تعديل المجموعة بنجاح');
      } else {
        await createClassGroup({
          name: formName.trim(),
          stageId: formStageId,
          gradeId: formGradeId,
          primaryLocation: formLocation.trim(),
          sessionsPerWeek: formSessionsCount,
          schedules,
        });
        showToast('تمت إضافة المجموعة بنجاح');
      }

      await onRefreshBundle();
      setSelectedGradeId(formGradeId);
      setMode('list');
    } catch (err: any) {
      showToast(err?.message || 'حدث خطأ أثناء الحفظ');
    } finally {
      setIsProcessing(false);
    }
  };

  // Delete Group
  const handleDeleteGroup = async (id: string) => {
    setIsProcessing(true);
    try {
      await deleteClassGroup(id);
      showToast('تم حذف المجموعة');
      setDeletingId(null);
      await onRefreshBundle();
    } catch (err: any) {
      showToast(err?.message || 'فشل حذف المجموعة');
    } finally {
      setIsProcessing(false);
    }
  };

  // =========================================================================
  // VIEW: ENROLLED STUDENTS IN GROUP
  // =========================================================================
  if (mode === 'students' && viewingGroupStudentsId) {
    const targetGroup = groupsList.find((g) => g.id === viewingGroupStudentsId);
    const enrolledStudents = studentsList.filter(
      (s) => (s.student.groupId || s.student.sessionSlotId) === viewingGroupStudentsId
    );
    const filteredStudents = enrolledStudents.filter((s) => {
      if (!studentSearchQuery.trim()) return true;
      const q = studentSearchQuery.toLowerCase();
      return (
        s.student.fullName.toLowerCase().includes(q) ||
        s.student.phone.includes(q) ||
        s.student.parentPhone.includes(q)
      );
    });

    return (
      <div className="space-y-4 animate-in fade-in duration-150">
        <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setMode('list');
                setViewingGroupStudentsId(null);
              }}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base font-black text-slate-900 dark:text-white">
                طلاب {targetGroup?.name || 'المجموعة'}
              </h1>
              <p className="text-xs text-slate-500">
                {enrolledStudents.length} طالب مسجل
              </p>
            </div>
          </div>

          <div className="relative w-48 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={studentSearchQuery}
              onChange={(e) => setStudentSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو الهاتف..."
              className="w-full h-9 pr-8 pl-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
            لا يوجد طلاب مطابقين للبحث في هذه المجموعة
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredStudents.map(({ student }) => (
              <div
                key={student.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {student.fullName}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300">
                    {student.attendanceType === 'online_only' ? 'أونلاين' : 'سنتر'}
                  </span>
                </div>
                <div className="space-y-1 text-slate-500">
                  <p>هاتف الطالب: <span className="font-mono text-slate-800 dark:text-slate-200">{student.phone}</span></p>
                  <p>هاتف ولي الأمر: <span className="font-mono text-slate-800 dark:text-slate-200">{student.parentPhone}</span></p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW: CREATION MULTI-STEP WIZARD (NO POPUPS, CLEAN SINGLE-ACTION SCREENS)
  // =========================================================================
  if (mode === 'create' || mode === 'edit') {
    return (
      <div className="max-w-2xl mx-auto space-y-4 animate-in fade-in duration-150">
        {/* Top Header */}
        <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (wizardStep > 1 && mode === 'create') {
                  setWizardStep((prev) => (prev - 1) as 1 | 2);
                } else {
                  setMode('list');
                }
              }}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <h1 className="text-base font-black text-slate-900 dark:text-white">
              {mode === 'edit' ? 'تعديل المجموعة' : `إضافة مجموعة جديدة (${wizardStep}/3)`}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setMode('list')}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* STEP 1: اختيار المرحلة (ثانوي أو إعدادي فقط) */}
        {wizardStep === 1 && (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">
              اختر المرحلة الدراسية
            </h2>

            <div className="grid grid-cols-2 gap-4">
              {platformConfig.stages.map((stage) => {
                const isSelected = formStageId === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      setFormStageId(stage.id);
                      setFormGradeId(stage.grades[0]?.id || 'sec-1');
                    }}
                    className={`h-24 rounded-2xl border text-center transition-all cursor-pointer font-black text-base flex flex-col items-center justify-center gap-2 ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-800 dark:text-teal-300 ring-2 ring-teal-600/20'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span>{stage.title}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setWizardStep(2)}
              className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs cursor-pointer transition-all flex items-center justify-center gap-1.5"
            >
              <span>التالي</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 2: اختيار السنة الدراسية */}
        {wizardStep === 2 && (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">
              اختر السنة الدراسية
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {formGradesForStage.map((grade) => {
                const isSelected = formGradeId === grade.id;
                return (
                  <button
                    key={grade.id}
                    type="button"
                    onClick={() => setFormGradeId(grade.id)}
                    className={`h-16 px-4 rounded-xl border text-center transition-all cursor-pointer font-bold text-xs flex items-center justify-center ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-800 dark:text-teal-300 ring-2 ring-teal-600/20'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span>{grade.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setWizardStep(1)}
                className="w-1/3 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
              >
                السابق
              </button>
              <button
                type="button"
                onClick={() => setWizardStep(3)}
                className="w-2/3 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs cursor-pointer transition-all flex items-center justify-center gap-1.5"
              >
                <span>التالي</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: بيانات المجموعة والمواعيد */}
        {wizardStep === 3 && (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم المجموعة
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: مجموعة (أ) - السبت والثلاثاء"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  السنتر أو المقر
                </label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="مثال: سنتر الأمل - قاعة 1"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  عدد الحصص في الأسبوع
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormSessionsCount(1)}
                    className={`h-10 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                      formSessionsCount === 1
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-800 dark:text-teal-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600'
                    }`}
                  >
                    حصة واحدة
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormSessionsCount(2)}
                    className={`h-10 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                      formSessionsCount === 2
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-800 dark:text-teal-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600'
                    }`}
                  >
                    حصتان
                  </button>
                </div>
              </div>

              {/* الموعد الأول */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  موعد الحصة الأولى
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={formDay1}
                    onChange={(e) => setFormDay1(e.target.value as DayOfWeekId)}
                    className="h-9 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    {ORDERED_DAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={formTime1}
                    onChange={(e) => setFormTime1(e.target.value)}
                    placeholder="التوقيت (مثال: ٠٤:٠٠ عصرًا)"
                    className="h-9 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              {/* الموعد الثاني (إذا كانت حصتين) */}
              {formSessionsCount === 2 && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    موعد الحصة الثانية
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={formDay2}
                      onChange={(e) => setFormDay2(e.target.value as DayOfWeekId)}
                      className="h-9 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                    >
                      {ORDERED_DAYS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={formTime2}
                      onChange={(e) => setFormTime2(e.target.value)}
                      placeholder="التوقيت (مثال: ٠٤:٠٠ عصرًا)"
                      className="h-9 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              {mode === 'create' && (
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="w-1/3 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
                >
                  السابق
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveGroup}
                disabled={isProcessing}
                className="flex-1 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{mode === 'edit' ? 'حفظ التعديلات' : 'إضافة المجموعة'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW: LIST OF GROUPS (HORIZONTAL SWIPE CAROUSEL, NO EXTRA CHAT/DESCRIPTIONS)
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* Top Simple Bar */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          {onBackToAdminHome && (
            <button
              type="button"
              onClick={onBackToAdminHome}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <h1 className="text-base font-black text-slate-900 dark:text-white">
            المجموعات
          </h1>
        </div>

        <button
          type="button"
          onClick={startCreateWizard}
          className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مجموعة</span>
        </button>
      </div>

      {/* Grade Selector Pills (NO "All grades" button) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {allGrades.map((g) => {
          const isSelected = selectedGradeId === g.id;
          const count = groupsList.filter((grp) => grp.gradeId === g.id).length;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGradeId(g.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all flex items-center gap-2 ${
                isSelected
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <span>{g.shortTitle || g.title}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isSelected ? 'bg-teal-800 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Horizontal Carousel (سحب يمين وشمال) */}
      {gradeGroups.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
          <p className="text-xs text-slate-500">لا توجد مجموعات مسجلة لهذا الصف بعد</p>
          <button
            type="button"
            onClick={startCreateWizard}
            className="h-9 px-4 rounded-xl bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة مجموعة الآن</span>
          </button>
        </div>
      ) : (
        <div className="flex overflow-x-auto gap-4 pb-4 scrollbar-thin snap-x">
          {gradeGroups.map((group) => {
            const studentCount = groupStudentCounts.get(group.id) || 0;
            const isDeleting = deletingId === group.id;

            return (
              <div
                key={group.id}
                className="min-w-[280px] max-w-[320px] shrink-0 snap-start p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4 shadow-2xs"
              >
                {/* Header */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      {group.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 shrink-0">
                      {group.sessionsPerWeek === 2 ? 'حصتان' : 'حصة'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{group.primaryLocation}</span>
                  </p>
                </div>

                {/* Schedules */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1 text-xs">
                  {group.schedules.map((sch, sIdx) => (
                    <div key={sch.id || sIdx} className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-teal-700 dark:text-teal-400">
                        {sch.dayLabel}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {sch.timeLabel}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Enrolled Students info */}
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-teal-600" />
                    <span>{studentCount} طالب</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setViewingGroupStudentsId(group.id);
                      setMode('students');
                    }}
                    className="text-[11px] text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    عرض الطلاب
                  </button>
                </div>

                {/* Actions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => startEditGroup(group)}
                    className="flex-1 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>

                  {isDeleting ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(group.id)}
                        className="px-2 h-8 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        تأكيد
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(null)}
                        className="px-2 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 text-[11px] cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeletingId(group.id)}
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
