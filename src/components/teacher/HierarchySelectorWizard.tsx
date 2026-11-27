import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Lock,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import {
  ClassGroup,
  GradeConfig,
  StageConfig,
  StudentProfile,
} from '../../types/platform';
import { ResolvedSectionScope } from '../../utils/adminScope';

export interface HierarchySelection {
  stageId: string;
  gradeId: string;
  groupId: string;
}

interface HierarchySelectorWizardProps {
  stages: StageConfig[];
  groups: ClassGroup[];
  students?: { student: StudentProfile }[];
  title: string;
  initialSelection?: Partial<HierarchySelection>;
  scope?: ResolvedSectionScope;
  onCancel: () => void;
  onComplete: (selection: HierarchySelection) => void;
}

export const HierarchySelectorWizard: React.FC<HierarchySelectorWizardProps> = ({
  stages,
  groups,
  students = [],
  title,
  initialSelection,
  scope,
  onCancel,
  onComplete,
}) => {
  const activeStages = useMemo(
    () => stages.filter((s) => s.isActive && s.grades.length > 0),
    [stages]
  );

  const isStageAllowed = (sId: string) =>
    !scope || scope.unrestricted || scope.allowedStageIds.has(sId);
  const isGradeAllowed = (gId: string) =>
    !scope || scope.unrestricted || scope.allowedGradeIds.has(gId);
  const isGroupAllowed = (grpId: string) =>
    !scope || scope.unrestricted || scope.allowedGroupIds.has(grpId);

  const firstAllowedStage =
    activeStages.find((s) => isStageAllowed(s.id)) || activeStages[0];
  const defaultStageId =
    initialSelection?.stageId && isStageAllowed(initialSelection.stageId)
      ? initialSelection.stageId
      : firstAllowedStage?.id || 'secondary';
  const defaultStageObj =
    activeStages.find((s) => s.id === defaultStageId) || firstAllowedStage;
  const firstAllowedGrade =
    defaultStageObj?.grades.find((g) => isGradeAllowed(g.id)) ||
    defaultStageObj?.grades[0];
  const defaultGradeId =
    initialSelection?.gradeId && isGradeAllowed(initialSelection.gradeId)
      ? initialSelection.gradeId
      : firstAllowedGrade?.id || 'sec-1';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [stageId, setStageId] = useState<string>(defaultStageId);
  const [gradeId, setGradeId] = useState<string>(defaultGradeId);
  const [groupId, setGroupId] = useState<string>(() => {
    if (initialSelection?.groupId && isGroupAllowed(initialSelection.groupId)) {
      return initialSelection.groupId;
    }
    const matching = groups.find(
      (g) => g.gradeId === defaultGradeId && isGroupAllowed(g.id)
    );
    return matching?.id || '';
  });
  const [deniedMsg, setDeniedMsg] = useState<string>('');

  const showDenied = (msg: string) => {
    setDeniedMsg(msg);
    setTimeout(() => setDeniedMsg(''), 3000);
  };

  const selectedStageObj = useMemo(
    () => activeStages.find((s) => s.id === stageId) || activeStages[0],
    [activeStages, stageId]
  );

  const gradesForStage: GradeConfig[] = useMemo(
    () => selectedStageObj?.grades || [],
    [selectedStageObj]
  );

  const selectedGradeObj = useMemo(
    () => gradesForStage.find((g) => g.id === gradeId) || gradesForStage[0],
    [gradesForStage, gradeId]
  );

  const groupsForGrade = useMemo(
    () => groups.filter((g) => g.gradeId === gradeId),
    [groups, gradeId]
  );

  const handleBack = () => {
    setDeniedMsg('');
    if (step === 3) {
      setStep(2);
    } else if (step === 2) {
      setStep(1);
    } else {
      onCancel();
    }
  };

  return (
    <div dir="rtl" className="max-w-2xl mx-auto space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleBack}
            aria-label="رجوع"
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
            {title} ({step}/3)
          </h1>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="إغلاق"
          className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {deniedMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{deniedMsg}</span>
        </div>
      )}

      {/* STEP 1: المرحلة الدراسية */}
      {step === 1 && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">
            اختر المرحلة الدراسية
          </h2>

          <div className="grid grid-cols-2 gap-3.5">
            {activeStages.map((st) => {
              const allowed = isStageAllowed(st.id);
              const isSelected = allowed && stageId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    if (!allowed) {
                      showDenied('غير مصرح لك بالوصول إلى هذه المرحلة');
                      return;
                    }
                    setDeniedMsg('');
                    setStageId(st.id);
                    const firstGrade =
                      st.grades.find((g) => isGradeAllowed(g.id))?.id ||
                      st.grades[0]?.id ||
                      '';
                    setGradeId(firstGrade);
                    const firstGroup = groups.find(
                      (g) => g.gradeId === firstGrade && isGroupAllowed(g.id)
                    );
                    setGroupId(firstGroup?.id || '');
                  }}
                  className={`h-24 rounded-2xl border text-center transition-all font-black text-sm sm:text-base flex flex-col items-center justify-center gap-1.5 relative ${
                    !allowed
                      ? 'opacity-45 bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                      : isSelected
                      ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-800 dark:text-teal-300 ring-2 ring-teal-600/20 cursor-pointer'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  {!allowed && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500">
                      <Lock className="w-3 h-3" />
                      غير مصرح
                    </span>
                  )}
                  <span>{st.title}</span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {st.grades.length}{' '}
                    {st.grades.length === 1 ? 'صف دراسي' : 'صفوف دراسية'}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!isStageAllowed(stageId)}
            onClick={() => {
              if (!isStageAllowed(stageId)) {
                showDenied('غير مصرح لك بالوصول إلى هذه المرحلة');
                return;
              }
              setStep(2);
            }}
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white font-bold text-xs sm:text-sm cursor-pointer transition-all flex items-center justify-center gap-1.5"
          >
            <span>التالي</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 2: السنة الدراسية */}
      {step === 2 && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">
            اختر السنة الدراسية — {selectedStageObj?.title}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {gradesForStage.map((gr) => {
              const allowed = isGradeAllowed(gr.id);
              const isSelected = allowed && gradeId === gr.id;
              const gradeGroupsCount = groups.filter(
                (g) => g.gradeId === gr.id && isGroupAllowed(g.id)
              ).length;
              return (
                <button
                  key={gr.id}
                  type="button"
                  onClick={() => {
                    if (!allowed) {
                      showDenied('غير مصرح لك بالوصول لهذه السنة الدراسية');
                      return;
                    }
                    setDeniedMsg('');
                    setGradeId(gr.id);
                    const firstGroup = groups.find(
                      (g) => g.gradeId === gr.id && isGroupAllowed(g.id)
                    );
                    setGroupId(firstGroup?.id || '');
                  }}
                  className={`p-4 rounded-xl border text-right transition-all flex items-center justify-between gap-2 ${
                    !allowed
                      ? 'opacity-45 bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                      : isSelected
                      ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-800 dark:text-teal-300 ring-2 ring-teal-600/20 cursor-pointer'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  <div>
                    <p className="font-bold text-xs sm:text-sm">{gr.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {allowed ? `${gradeGroupsCount} مجموعات` : 'غير مصرح'}
                    </p>
                  </div>
                  {!allowed ? (
                    <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                    )
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!isGradeAllowed(gradeId)}
            onClick={() => {
              if (!isGradeAllowed(gradeId)) {
                showDenied('غير مصرح لك بالوصول لهذه السنة الدراسية');
                return;
              }
              if (
                !groupId ||
                !groupsForGrade.some(
                  (g) => g.id === groupId && isGroupAllowed(g.id)
                )
              ) {
                const firstAllowed = groupsForGrade.find((g) =>
                  isGroupAllowed(g.id)
                );
                setGroupId(firstAllowed?.id || '');
              }
              setStep(3);
            }}
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white font-bold text-xs sm:text-sm cursor-pointer transition-all flex items-center justify-center gap-1.5"
          >
            <span>التالي</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 3: المجموعة (من قاعدة البيانات) */}
      {step === 3 && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">
            اختر المجموعة — {selectedGradeObj?.title}
          </h2>

          {groupsForGrade.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500">
              لا توجد مجموعات مسجلة لهذا الصف في قاعدة البيانات.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {groupsForGrade.map((grp) => {
                const allowed = isGroupAllowed(grp.id);
                const isSelected = allowed && groupId === grp.id;
                const count = students.filter(
                  (s) => (s.student.groupId || s.student.sessionSlotId) === grp.id
                ).length;

                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => {
                      if (!allowed) {
                        showDenied('غير مصرح لك بالوصول لهذه المجموعة');
                        return;
                      }
                      setDeniedMsg('');
                      setGroupId(grp.id);
                    }}
                    className={`p-4 rounded-xl border text-right transition-all flex items-center justify-between gap-3 ${
                      !allowed
                        ? 'opacity-45 bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                        : isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-900 dark:text-teal-200 ring-2 ring-teal-600/20 cursor-pointer'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 cursor-pointer'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-teal-600 shrink-0" />
                        <span className="font-bold text-xs sm:text-sm">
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

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-teal-600" />
                        {count}
                      </span>
                      {!allowed ? (
                        <Lock className="w-4 h-4 text-slate-400" />
                      ) : (
                        isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-teal-600" />
                        )
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            disabled={!groupId || !isGroupAllowed(groupId)}
            onClick={() => {
              if (!groupId || !isGroupAllowed(groupId)) {
                showDenied('غير مصرح لك بالوصول لهذه المجموعة');
                return;
              }
              onComplete({ stageId, gradeId, groupId });
            }}
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white font-bold text-xs sm:text-sm cursor-pointer transition-all flex items-center justify-center gap-1.5"
          >
            <span>متابعة</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

