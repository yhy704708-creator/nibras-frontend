import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
} from 'lucide-react';
import {
  AdminPermissionGrant,
  ClassGroup,
  DelegablePermissionKey,
  StageConfig,
} from '../../types/platform';
import {
  checkDuplicateGrant,
  DELEGABLE_SECTIONS_META,
} from '../../utils/adminScope';

type ScopeWizardStep = 'stage' | 'grade' | 'group' | 'sections';

interface AdminScopeWizardProps {
  mode: 'create' | 'add_permission';
  adminName?: string;
  stages: StageConfig[];
  groups: ClassGroup[];
  existingGrants?: AdminPermissionGrant[];
  initialGrants?: AdminPermissionGrant[];
  onBack?: () => void;
  onCancel: () => void;
  onComplete: (newGrants: AdminPermissionGrant[]) => Promise<void> | void;
}

export const AdminScopeWizard: React.FC<AdminScopeWizardProps> = ({
  mode,
  adminName,
  stages,
  groups,
  existingGrants = [],
  onBack,
  onCancel,
  onComplete,
}) => {
  const activeStages = useMemo(
    () => stages.filter((s) => s.isActive && s.grades.length > 0),
    [stages]
  );

  const [step, setStep] = useState<ScopeWizardStep>('stage');
  const [fullStageIds, setFullStageIds] = useState<string[]>([]);
  const [drillStageIds, setDrillStageIds] = useState<string[]>([]);
  const [fullGradeIds, setFullGradeIds] = useState<string[]>([]);
  const [drillGradeIds, setDrillGradeIds] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [selectedSections, setSelectedSections] = useState<
    DelegablePermissionKey[]
  >([]);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const toggleItem = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    id: string
  ) => {
    setErrorMsg('');
    setList((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const drillGrades = useMemo(() => {
    const stageSet = new Set(drillStageIds);
    return activeStages
      .filter((st) => stageSet.has(st.id))
      .flatMap((st) => st.grades);
  }, [activeStages, drillStageIds]);

  const drillGroupsByGrade = useMemo(() => {
    const gradeSet = new Set(drillGradeIds);
    return drillGrades
      .filter((gr) => gradeSet.has(gr.id))
      .map((gr) => ({
        grade: gr,
        groups: groups.filter((grp) => grp.gradeId === gr.id),
      }));
  }, [drillGrades, drillGradeIds, groups]);

  const hasAnyScopeSelected =
    fullStageIds.length > 0 ||
    fullGradeIds.length > 0 ||
    selectedGroupIds.length > 0;

  const scopeSummaryLabel = useMemo(() => {
    const allGrades = activeStages.flatMap((s) => s.grades);
    const parts: string[] = [];
    fullStageIds.forEach((id) => {
      const t = activeStages.find((s) => s.id === id)?.title;
      if (t) parts.push(`${t} (كاملة)`);
    });
    fullGradeIds.forEach((id) => {
      const t = allGrades.find((g) => g.id === id)?.title;
      if (t) parts.push(`${t} (كاملة)`);
    });
    selectedGroupIds.forEach((id) => {
      const grp = groups.find((g) => g.id === id);
      if (grp) parts.push(grp.name);
    });
    return parts.join(' · ');
  }, [activeStages, fullStageIds, fullGradeIds, selectedGroupIds, groups]);

  const handleStepBack = () => {
    setErrorMsg('');
    if (step === 'sections') {
      if (selectedGroupIds.length > 0 || drillGradeIds.length > 0) {
        setStep('group');
      } else if (fullGradeIds.length > 0 || drillStageIds.length > 0) {
        setStep('grade');
      } else {
        setStep('stage');
      }
      return;
    }
    if (step === 'group') {
      setStep('grade');
      return;
    }
    if (step === 'grade') {
      setStep('stage');
      return;
    }
    if (onBack) {
      onBack();
    } else {
      onCancel();
    }
  };

  const handleConfirmSections = async () => {
    setErrorMsg('');
    if (!hasAnyScopeSelected) {
      setErrorMsg('يرجى تحديد مرحلة أو سنة دراسية أو مجموعة أولاً');
      return;
    }
    if (selectedSections.length === 0) {
      setErrorMsg('اختر قسمًا واحدًا على الأقل');
      return;
    }

    const target = {
      stageIds: fullStageIds,
      gradeIds: fullGradeIds,
      groupIds: selectedGroupIds,
    };

    if (mode === 'add_permission') {
      for (const sec of selectedSections) {
        const dupMsg = checkDuplicateGrant(
          existingGrants,
          sec,
          target,
          stages,
          groups
        );
        if (dupMsg) {
          setErrorMsg(dupMsg);
          return;
        }
      }
    }

    const nowTs = Date.now();
    const newGrants: AdminPermissionGrant[] = selectedSections.map(
      (sec, idx) => ({
        id: `grant-${nowTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        section: sec,
        stageIds: [...fullStageIds],
        gradeIds: [...fullGradeIds],
        groupIds: [...selectedGroupIds],
      })
    );

    setIsSaving(true);
    try {
      await onComplete(newGrants);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleStepBack}
            aria-label="رجوع"
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {mode === 'add_permission'
                ? `إضافة صلاحية${adminName ? ` — ${adminName}` : ''}`
                : 'تحديد النطاق والأقسام'}
            </h3>
            <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
              {step === 'stage' && 'تحديد المرحلة الدراسية'}
              {step === 'grade' && 'تحديد السنة الدراسية'}
              {step === 'group' && 'تحديد المجموعات'}
              {step === 'sections' && 'اختر الأقسام المصرح له بإدارتها'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
        >
          إلغاء
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* =======================================
          STEP 1: المرحلة الدراسية
         ======================================= */}
      {step === 'stage' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeStages.map((st) => {
              const isFull = fullStageIds.includes(st.id);
              const isDrill = drillStageIds.includes(st.id);

              return (
                <div
                  key={st.id}
                  className={`p-4 rounded-2xl border-2 transition-all space-y-3 ${
                    isFull
                      ? 'bg-teal-50/80 dark:bg-teal-950/60 border-teal-600'
                      : isDrill
                      ? 'bg-sky-50/60 dark:bg-sky-950/40 border-sky-500'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {st.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {st.grades.length}{' '}
                        {st.grades.length === 1 ? 'صف دراسي' : 'صفوف دراسية'}
                      </p>
                    </div>
                    {isFull && (
                      <span className="px-2 py-0.5 rounded-md bg-teal-700 text-white text-[10px] font-bold">
                        المرحلة كاملة
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        if (isFull) {
                          setFullStageIds((prev) =>
                            prev.filter((id) => id !== st.id)
                          );
                        } else {
                          setFullStageIds((prev) => [...prev, st.id]);
                          setDrillStageIds((prev) =>
                            prev.filter((id) => id !== st.id)
                          );
                        }
                      }}
                      className={`h-9 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center justify-center gap-1 ${
                        isFull
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-500'
                      }`}
                    >
                      {isFull && <Check className="w-3.5 h-3.5" />}
                      <span>اختر المرحلة</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        if (isDrill) {
                          setDrillStageIds((prev) =>
                            prev.filter((id) => id !== st.id)
                          );
                        } else {
                          setDrillStageIds((prev) => [...prev, st.id]);
                          setFullStageIds((prev) =>
                            prev.filter((id) => id !== st.id)
                          );
                        }
                      }}
                      className={`h-9 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        isDrill
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-500'
                      }`}
                    >
                      تحديد سنة/مجموعة
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            {drillStageIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('grade');
                }}
                className="flex-1 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>التالي: تحديد السنة الدراسية</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {fullStageIds.length > 0 && drillStageIds.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('sections');
                }}
                className="flex-1 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>التالي: اختيار الأقسام</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* =======================================
          STEP 2: السنة الدراسية
         ======================================= */}
      {step === 'grade' && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            {drillGrades.map((gr) => {
              const isFullGrade = fullGradeIds.includes(gr.id);
              const isDrillGrade = drillGradeIds.includes(gr.id);
              const gradeGroupsCount = groups.filter(
                (g) => g.gradeId === gr.id
              ).length;

              return (
                <div
                  key={gr.id}
                  className={`p-3.5 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                    isFullGrade
                      ? 'bg-teal-50/80 dark:bg-teal-950/60 border-teal-600'
                      : isDrillGrade
                      ? 'bg-sky-50/60 dark:bg-sky-950/40 border-sky-500'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {gr.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {gradeGroupsCount} مجموعات متاحة
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        if (isFullGrade) {
                          setFullGradeIds((prev) =>
                            prev.filter((id) => id !== gr.id)
                          );
                        } else {
                          setFullGradeIds((prev) => [...prev, gr.id]);
                          setDrillGradeIds((prev) =>
                            prev.filter((id) => id !== gr.id)
                          );
                        }
                      }}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                        isFullGrade
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-500'
                      }`}
                    >
                      {isFullGrade && <Check className="w-3.5 h-3.5" />}
                      <span>اختر السنة</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        if (isDrillGrade) {
                          setDrillGradeIds((prev) =>
                            prev.filter((id) => id !== gr.id)
                          );
                        } else {
                          setDrillGradeIds((prev) => [...prev, gr.id]);
                          setFullGradeIds((prev) =>
                            prev.filter((id) => id !== gr.id)
                          );
                        }
                      }}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        isDrillGrade
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-500'
                      }`}
                    >
                      تحديد مجموعات
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            {drillGradeIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('group');
                }}
                className="flex-1 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>التالي: تحديد المجموعات</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {(fullGradeIds.length > 0 || fullStageIds.length > 0) &&
              drillGradeIds.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setStep('sections');
                  }}
                  className="flex-1 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>التالي: اختيار الأقسام</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
          </div>
        </div>
      )}

      {/* =======================================
          STEP 3: المجموعات
         ======================================= */}
      {step === 'group' && (
        <div className="space-y-4">
          {drillGroupsByGrade.map(({ grade, groups: gList }) => (
            <div key={grade.id} className="space-y-2">
              <h4 className="text-xs font-bold text-teal-700 dark:text-teal-400 px-1">
                {grade.title}
              </h4>

              {gList.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 text-center">
                  لا توجد مجموعات مسجلة لهذا الصف.
                </div>
              ) : (
                <div className="space-y-2">
                  {gList.map((grp) => {
                    const isPicked = selectedGroupIds.includes(grp.id);
                    return (
                      <div
                        key={grp.id}
                        onClick={() =>
                          toggleItem(
                            selectedGroupIds,
                            setSelectedGroupIds,
                            grp.id
                          )
                        }
                        className={`p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3 cursor-pointer transition-all ${
                          isPicked
                            ? 'bg-teal-50/80 dark:bg-teal-950/60 border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-teal-400'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Layers className="w-4 h-4 text-teal-600 shrink-0" />
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {grp.name}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {grp.schedules.map((sch, idx) => (
                              <span
                                key={sch.id || idx}
                                className="inline-flex items-center gap-1"
                              >
                                <Calendar className="w-3 h-3 text-teal-600" />
                                {sch.dayLabel}
                                <Clock className="w-3 h-3 mr-0.5" />
                                {sch.timeLabel}
                              </span>
                            ))}
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {grp.primaryLocation}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`h-8 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0 ${
                            isPicked
                              ? 'bg-teal-700 text-white'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isPicked && <Check className="w-3.5 h-3.5" />}
                          <span>{isPicked ? 'محددة' : 'اختر'}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          <button
            type="button"
            disabled={!hasAnyScopeSelected}
            onClick={() => {
              setErrorMsg('');
              setStep('sections');
            }}
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>التالي: اختيار الأقسام</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =======================================
          STEP 4: اختيار الأقسام المصرح له بإدارتها
         ======================================= */}
      {step === 'sections' && (
        <div className="space-y-4">
          {scopeSummaryLabel && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs">
              <span className="text-slate-500">النطاق المختار: </span>
              <span className="font-bold text-teal-700 dark:text-teal-400">
                {scopeSummaryLabel}
              </span>
            </div>
          )}

          <div className="space-y-2">
            {DELEGABLE_SECTIONS_META.map((sec) => {
              const isChecked = selectedSections.includes(sec.id);
              const dupMessage =
                mode === 'add_permission'
                  ? checkDuplicateGrant(
                      existingGrants,
                      sec.id,
                      {
                        stageIds: fullStageIds,
                        gradeIds: fullGradeIds,
                        groupIds: selectedGroupIds,
                      },
                      stages,
                      groups
                    )
                  : null;

              return (
                <label
                  key={sec.id}
                  className={`flex items-center justify-between p-3.5 rounded-xl border-2 text-xs font-bold cursor-pointer transition-all ${
                    dupMessage
                      ? 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/70 text-slate-700 dark:text-slate-300'
                      : isChecked
                      ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-600 text-teal-900 dark:text-teal-200'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{sec.label}</span>
                    {sec.hint && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {sec.hint}
                      </span>
                    )}
                    {dupMessage && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/70 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                        {dupMessage}
                      </span>
                    )}
                  </div>

                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {
                      if (dupMessage) {
                        setErrorMsg(dupMessage);
                        return;
                      }
                      setErrorMsg('');
                      setSelectedSections((prev) =>
                        isChecked
                          ? prev.filter((item) => item !== sec.id)
                          : [...prev, sec.id]
                      );
                    }}
                    className="accent-teal-600 w-4 h-4 cursor-pointer"
                  />
                </label>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isSaving || selectedSections.length === 0}
            onClick={handleConfirmSections}
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isSaving
                ? 'جاري الحفظ...'
                : mode === 'add_permission'
                ? 'حفظ الصلاحية'
                : 'التالي: مراجعة وتأكيد'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
