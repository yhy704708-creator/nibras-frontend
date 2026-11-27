import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  Laptop,
  Layers,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AssignmentItem,
  ClassGroup,
  ClassSessionRecord,
  EducationalStage,
  GradeConfig,
} from '../../types/platform';
import {
  createAssignmentByTeacher,
  deleteAssignmentByTeacher,
  TeacherAdminStudentEntry,
  updateAssignmentByTeacher,
} from '../../services/db';
import {
  isItemAllowedInScope,
  ResolvedSectionScope,
} from '../../utils/adminScope';
import {
  computeNextSessionDeliveryDisplay,
  getStudentsLinkedToSession,
} from '../../utils/sessionTiming';
import { HierarchySelectorWizard } from './HierarchySelectorWizard';
import {
  AssignmentCreatorFlow,
  AssignmentDraftData,
} from './AssignmentCreatorFlow';

interface TeacherAssignmentsManagerProps {
  stages: EducationalStage[];
  allGrades: GradeConfig[];
  groups: ClassGroup[];
  sessions: ClassSessionRecord[];
  assignments: AssignmentItem[];
  students: TeacherAdminStudentEntry[];
  scope?: ResolvedSectionScope;
  onRefreshBundle: () => Promise<void>;
  showToast: (msg: string) => void;
}

type AssignmentsViewMode = 'list' | 'select_group' | 'select_session' | 'creator';

export const TeacherAssignmentsManager: React.FC<
  TeacherAssignmentsManagerProps
> = ({
  stages,
  allGrades,
  groups,
  sessions,
  assignments,
  students,
  scope,
  onRefreshBundle,
  showToast,
}) => {
  const [viewMode, setViewMode] = useState<AssignmentsViewMode>('list');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterGradeId, setFilterGradeId] = useState<string>('all');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');

  const [wizardGradeId, setWizardGradeId] = useState<string>(
    allGrades[0]?.id || 'sec-3'
  );
  const [wizardGroupId, setWizardGroupId] = useState<string>('');
  const [wizardStageId, setWizardStageId] = useState<string>(
    stages[0]?.id || 'secondary'
  );
  const [targetSession, setTargetSession] =
    useState<ClassSessionRecord | null>(null);
  const [editingAssignment, setEditingAssignment] =
    useState<AssignmentItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);

  const isGradeAllowed = (gId: string) =>
    !scope || scope.unrestricted || scope.allowedGradeIds.has(gId);
  const isGroupAllowed = (grpId: string) =>
    !scope || scope.unrestricted || scope.allowedGroupIds.has(grpId);

  const getGradeTitle = (gradeId: string) =>
    allGrades.find((g) => g.id === gradeId)?.shortTitle ||
    allGrades.find((g) => g.id === gradeId)?.title ||
    gradeId;

  const getGroupName = (groupId?: string) =>
    groupId ? groups.find((g) => g.id === groupId)?.name || '' : '';

  const linkedAssignmentSessionIds = useMemo(() => {
    const ids = new Set<string>();
    assignments.forEach((a) => {
      if (a.sessionId) ids.add(a.sessionId);
    });
    return ids;
  }, [assignments]);

  const linkedAssignmentIds = useMemo(
    () => new Set(assignments.map((a) => a.id)),
    [assignments]
  );

  // Scoped + filtered sessions that are missing homework (`ناقص`)
  const missingSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (!isItemAllowedInScope(scope, s.gradeId, s.groupId)) return false;
        if (s.attendanceTaken) return false;
        if (s.homeworkStatus === 'no_homework_wanted') return false;
        const hasLinked =
          linkedAssignmentSessionIds.has(s.id) ||
          (s.linkedAssignmentId && linkedAssignmentIds.has(s.linkedAssignmentId));
        if (hasLinked) return false;

        if (filterGradeId !== 'all' && s.gradeId !== filterGradeId) return false;
        if (filterGroupId !== 'all' && s.groupId !== filterGroupId) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          if (
            !s.title.toLowerCase().includes(q) &&
            !s.branch.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.orderNumber - a.orderNumber);
  }, [
    sessions,
    scope,
    linkedAssignmentSessionIds,
    linkedAssignmentIds,
    filterGradeId,
    filterGroupId,
    searchQuery,
  ]);

  // Scoped + filtered assignments split into Ready (`جاهز`) vs Delivered (`تم التسليم`)
  const scopedFilteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (!isItemAllowedInScope(scope, a.gradeId, a.groupId)) return false;
      if (filterGradeId !== 'all' && a.gradeId !== filterGradeId) return false;
      if (filterGroupId !== 'all' && a.groupId !== filterGroupId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (
          !a.title.toLowerCase().includes(q) &&
          !a.lessonTitle.toLowerCase().includes(q) &&
          !a.branch.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [assignments, scope, filterGradeId, filterGroupId, searchQuery]);

  const readyAssignments = useMemo(
    () =>
      scopedFilteredAssignments.filter(
        (a) => a.deliveryStatus !== 'delivered'
      ),
    [scopedFilteredAssignments]
  );

  const deliveredAssignments = useMemo(
    () =>
      scopedFilteredAssignments.filter(
        (a) => a.deliveryStatus === 'delivered'
      ),
    [scopedFilteredAssignments]
  );

  // Step 4 candidates when creating homework from wizard
  const step4UnlinkedSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (s.gradeId !== wizardGradeId) return false;
        if (wizardGroupId && s.groupId && s.groupId !== wizardGroupId) {
          return false;
        }
        if (s.attendanceTaken) return false;
        const hasLinked =
          linkedAssignmentSessionIds.has(s.id) ||
          (s.linkedAssignmentId && linkedAssignmentIds.has(s.linkedAssignmentId));
        return !hasLinked;
      })
      .sort((a, b) => b.orderNumber - a.orderNumber);
  }, [
    sessions,
    wizardGradeId,
    wizardGroupId,
    linkedAssignmentSessionIds,
    linkedAssignmentIds,
  ]);

  const openCreatorForSession = (session: ClassSessionRecord) => {
    setEditingAssignment(null);
    setTargetSession(session);
    setWizardGradeId(session.gradeId);
    setWizardGroupId(session.groupId || '');
    setViewMode('creator');
  };

  const openCreatorForEdit = (hw: AssignmentItem) => {
    setEditingAssignment(hw);
    setTargetSession(
      hw.sessionId ? sessions.find((s) => s.id === hw.sessionId) || null : null
    );
    setWizardGradeId(hw.gradeId);
    setWizardGroupId(hw.groupId || '');
    setViewMode('creator');
  };

  const handleDelete = async (hwId: string) => {
    setIsBusy(true);
    try {
      await deleteAssignmentByTeacher(hwId);
      setConfirmDeleteId(null);
      showToast('تم حذف الواجب بنجاح');
      await onRefreshBundle();
    } catch {
      showToast('تعذر حذف الواجب');
    } finally {
      setIsBusy(false);
    }
  };

  // ==========================================================================
  // VIEW 1: Hierarchy Step 1-3 (Stage -> Grade -> Group)
  // ==========================================================================
  if (viewMode === 'select_group') {
    return (
      <HierarchySelectorWizard
        title="إضافة واجب"
        stages={stages}
        groups={groups}
        students={students}
        scope={scope}
        initialSelection={{
          stageId: wizardStageId,
          gradeId: wizardGradeId,
          groupId: wizardGroupId,
        }}
        onCancel={() => setViewMode('list')}
        onComplete={({ stageId, gradeId, groupId }) => {
          setWizardStageId(stageId);
          setWizardGradeId(gradeId);
          setWizardGroupId(groupId);
          setEditingAssignment(null);
          setTargetSession(null);
          setViewMode('select_session');
        }}
      />
    );
  }

  // ==========================================================================
  // VIEW 2: Step 4 — Pick Unlinked Session (without attendance taken)
  // ==========================================================================
  if (viewMode === 'select_session') {
    const grpObj = groups.find((g) => g.id === wizardGroupId);
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewMode('select_group')}
            className="h-10 px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع للمجموعات</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            إلغاء
          </button>
        </div>

        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="space-y-1">
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              الخطوة ٤ · {getGradeTitle(wizardGradeId)}{' '}
              {grpObj ? `· ${grpObj.name}` : ''}
            </span>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              اختر الحصة لربط الواجب بها
            </h2>
          </div>

          {step4UnlinkedSessions.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-3">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                لا توجد حصص بدون واجب (لم يُؤخذ حضورها) في هذه المجموعة حاليًا.
              </p>
              <button
                type="button"
                onClick={() => {
                  setTargetSession(null);
                  setViewMode('creator');
                }}
                className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إنشاء واجب لهذه المجموعة مباشرة</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {step4UnlinkedSessions.map((sess) => {
                const count = getStudentsLinkedToSession(sess, students).length;
                return (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => openCreatorForSession(sess)}
                    className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-right transition-all flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 text-[11px] font-bold">
                          الحصة {sess.orderNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700 text-[11px] font-bold">
                          {sess.branch}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {sess.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {sess.dayAndTimeText || sess.dateText} · {count} طالب
                      </p>
                    </div>
                    <span className="h-9 px-3.5 rounded-xl bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0">
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة واجب</span>
                    </span>
                  </button>
                );
              })}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setTargetSession(null);
                    setViewMode('creator');
                  }}
                  className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  أو إضافة واجب عام للمجموعة دون ربط بحصة
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // VIEW 3: Full-Page Unified Assignment Creator / Editor
  // ==========================================================================
  if (viewMode === 'creator') {
    const grpObj = groups.find(
      (g) => g.id === (editingAssignment?.groupId || targetSession?.groupId || wizardGroupId)
    );
    const gradeId =
      editingAssignment?.gradeId || targetSession?.gradeId || wizardGradeId;
    const autoDue = computeNextSessionDeliveryDisplay(
      grpObj,
      targetSession?.scheduledAtIso
    );

    const initialDraft: Partial<AssignmentDraftData> | null = editingAssignment
      ? {
          title: editingAssignment.title,
          description: editingAssignment.description || '',
          submissionMode: editingAssignment.submissionMode || 'paper_and_online',
          dueDateText: editingAssignment.dueDateText,
          branch: editingAssignment.branch,
          fileUrl: editingAssignment.fileUrl,
          fileMeta: editingAssignment.fileMeta,
          questions: (editingAssignment.sampleQuestions || []).map((q, i) => ({
            id: q.id || `hwq-${i + 1}`,
            questionType: q.questionType || 'mcq',
            question: q.question || '',
            options: [
              q.options?.[0] || '',
              q.options?.[1] || '',
              q.options?.[2] || '',
              q.options?.[3] || '',
            ],
            correctIndex: q.correctIndex || 0,
            explanation: q.explanation || '',
            modelAnswer: q.modelAnswer || '',
          })),
        }
      : null;

    return (
      <AssignmentCreatorFlow
        contextLabel={`${getGradeTitle(gradeId)}${grpObj ? ` · ${grpObj.name}` : ''}${
          targetSession ? ` · ${targetSession.title}` : ''
        }`}
        autoDueDateText={autoDue}
        defaultBranch={targetSession?.branch || 'النحو'}
        defaultTitle={targetSession?.title || ''}
        initialDraft={initialDraft}
        submitLabel={editingAssignment ? 'حفظ تعديلات الواجب' : 'إكمال'}
        onBackToSteps={() => {
          setEditingAssignment(null);
          setViewMode('list');
        }}
        onComplete={async (draft) => {
          const validQuestions = draft.questions
            .filter((q) => q.question.trim())
            .map((q, idx) => ({
              id: q.id || `hwq-${idx + 1}`,
              questionType: q.questionType || 'mcq',
              question: q.question.trim(),
              options: q.options.map((o, i) => o.trim() || `الاختيار ${i + 1}`),
              correctIndex: q.correctIndex,
              explanation: q.explanation.trim() || 'إجابة صحيحة',
              modelAnswer: q.modelAnswer?.trim() || undefined,
            }));

          if (editingAssignment) {
            await updateAssignmentByTeacher(editingAssignment.id, {
              gradeId,
              groupId: editingAssignment.groupId || wizardGroupId || undefined,
              sessionId: editingAssignment.sessionId,
              lessonTitle:
                targetSession?.title ||
                editingAssignment.lessonTitle ||
                draft.title,
              title: draft.title,
              description: draft.description,
              submissionMode: draft.submissionMode,
              branch: draft.branch,
              dueDateText: draft.dueDateText,
              questions: validQuestions,
              fileUrl: draft.fileUrl,
              fileMeta: draft.fileMeta,
            });
            showToast('تم حفظ تعديلات الواجب بنجاح');
          } else {
            await createAssignmentByTeacher({
              gradeId,
              groupId: targetSession?.groupId || wizardGroupId || undefined,
              sessionId: targetSession?.id,
              lessonTitle: targetSession?.title || draft.title,
              title: draft.title,
              description: draft.description,
              submissionMode: draft.submissionMode,
              deliveryStatus: 'pending',
              branch: draft.branch,
              dueDateText: draft.dueDateText,
              suggestedDurationMinutes: 30,
              questions: validQuestions,
              fileUrl: draft.fileUrl,
              fileMeta: draft.fileMeta,
            });
            showToast('تم إضافة الواجب بنجاح');
          }
          setEditingAssignment(null);
          setTargetSession(null);
          setViewMode('list');
          await onRefreshBundle();
        }}
      />
    );
  }

  // ==========================================================================
  // VIEW 4: ASSIGNMENTS DASHBOARD (3 STACKED SECTIONS: ناقص -> جاهز -> تم التسليم)
  // ==========================================================================
  const renderAssignmentCard = (hw: AssignmentItem, isDelivered: boolean) => {
    const grpName = getGroupName(hw.groupId);
    const linkedCount = getStudentsLinkedToSession(
      { gradeId: hw.gradeId, groupId: hw.groupId },
      students
    ).length;
    const isPaperAndOnline = hw.submissionMode !== 'online_only';

    return (
      <div
        key={hw.id}
        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 ${
                isDelivered
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
              }`}
            >
              {isDelivered ? (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  <span>تم التسليم</span>
                </>
              ) : (
                <>
                  <Clock className="w-3 h-3" />
                  <span>جاهز للتسليم</span>
                </>
              )}
            </span>

            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold inline-flex items-center gap-1">
              {isPaperAndOnline ? (
                <>
                  <BookOpen className="w-3 h-3 text-teal-600" />
                  <span>ورقي + أونلاين</span>
                </>
              ) : (
                <>
                  <Laptop className="w-3 h-3 text-teal-600" />
                  <span>أونلاين فقط</span>
                </>
              )}
            </span>

            {grpName && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                {grpName}
              </span>
            )}
          </div>

          <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
            {hw.title}
          </p>

          <p className="text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{getGradeTitle(hw.gradeId)}</span>
            <span>·</span>
            <span>{hw.lessonTitle}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3" />
              {linkedCount} طالب
            </span>
            <span>·</span>
            <span>{hw.questionsCount} سؤال</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {isDelivered && hw.deliveredAt
                ? `سُلّم: ${hw.deliveredAt}`
                : hw.dueDateText}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreatorForEdit(hw)}
            className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>تعديل</span>
          </button>

          {confirmDeleteId === hw.id ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleDelete(hw.id)}
                className="h-8 px-2.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
              >
                تأكيد
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="h-8 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(hw.id)}
              className="h-8 w-8 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 inline-flex items-center justify-center cursor-pointer"
              title="حذف"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            الواجبات ({scopedFilteredAssignments.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setViewMode('select_group')}
          className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة واجب</span>
        </button>
      </div>

      {/* Filters Row */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بعنوان الواجب أو الحصة..."
            className="w-full h-10 pr-8 pl-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
          />
        </div>

        <select
          value={filterGradeId}
          onChange={(e) => {
            setFilterGradeId(e.target.value);
            setFilterGroupId('all');
          }}
          className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none"
        >
          <option value="all">كل السنوات المصرح بها</option>
          {allGrades
            .filter((g) => isGradeAllowed(g.id))
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
        </select>

        <select
          value={filterGroupId}
          onChange={(e) => setFilterGroupId(e.target.value)}
          className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none"
        >
          <option value="all">كل المجموعات المصرح بها</option>
          {groups
            .filter(
              (gr) =>
                isGroupAllowed(gr.id) &&
                (filterGradeId === 'all' || gr.gradeId === filterGradeId)
            )
            .map((gr) => (
              <option key={gr.id} value={gr.id}>
                {gr.name}
              </option>
            ))}
        </select>
      </div>

      {/* SECTION 1 (TOP): ناقص — حصص بدون واجب */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" />
            <span>ناقص — حصص بدون واجب ({missingSessions.length})</span>
          </h3>
        </div>

        {missingSessions.length === 0 ? (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500">
            لا توجد حصص ناقصة الواجب حاليًا.
          </div>
        ) : (
          <div className="space-y-2">
            {missingSessions.map((sess) => {
              const grpName = getGroupName(sess.groupId);
              const linkedCount = getStudentsLinkedToSession(sess, students).length;
              return (
                <div
                  key={sess.id}
                  className="p-4 rounded-2xl bg-amber-50/40 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 text-[11px] font-bold">
                        ناقص
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                        الحصة {sess.orderNumber} · {sess.branch}
                      </span>
                      {grpName && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                          {grpName}
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {sess.title}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
                      <span>{getGradeTitle(sess.gradeId)}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {linkedCount} طالب
                      </span>
                      <span>·</span>
                      <span>{sess.dayAndTimeText || sess.dateText}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openCreatorForSession(sess)}
                    className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة واجب</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2 (MIDDLE): جاهز — واجبات لم تُسلَّم بعد */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <ClipboardList className="w-4 h-4 text-teal-600" />
            <span>جاهز — لم يُسلَّم بعد ({readyAssignments.length})</span>
          </h3>
        </div>

        {readyAssignments.length === 0 ? (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500">
            لا توجد واجبات في قائمة الانتظار حاليًا.
          </div>
        ) : (
          <div className="space-y-2">
            {readyAssignments.map((hw) => renderAssignmentCard(hw, false))}
          </div>
        )}
      </section>

      {/* SECTION 3 (BOTTOM): تم التسليم */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <Layers className="w-4 h-4" />
            <span>تم التسليم ({deliveredAssignments.length})</span>
          </h3>
        </div>

        {deliveredAssignments.length === 0 ? (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500">
            لم يتم تسجيل تسليم واجبات بعد (يتحول الواجب هنا تلقائيًا عند تسجيل حضور الحصة).
          </div>
        ) : (
          <div className="space-y-2">
            {deliveredAssignments.map((hw) => renderAssignmentCard(hw, true))}
          </div>
        )}
      </section>
    </div>
  );
};
