import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  CurriculumMapNode,
  CurriculumNodeStatus,
  GradeConfig,
  TrainingBranchTab,
} from '../../../types/platform';

interface TrainingsTabProps {
  gradeConfig?: GradeConfig;
  curriculumNodes: CurriculumMapNode[];
  onUpdateNodeStatus: (
    nodeId: string,
    newStatus: CurriculumNodeStatus,
    completedCount?: number
  ) => void;
  onFullScreenChange?: (isFullScreen: boolean) => void;
}

const TRAINING_TABS: TrainingBranchTab[] = [
  'المنهج',
  'النحو',
  'القراءة',
  'البلاغة',
  'الإملاء والقصّة',
];

export const TrainingsTab: React.FC<TrainingsTabProps> = ({
  gradeConfig,
  curriculumNodes,
  onUpdateNodeStatus,
  onFullScreenChange,
}) => {
  const [activeBranchTab, setActiveBranchTab] = useState<TrainingBranchTab>('المنهج');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [drillAnswers, setDrillAnswers] = useState<Record<string, number>>({});
  const [drillChecked, setDrillChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    onFullScreenChange?.(Boolean(selectedNodeId));
    return () => {
      onFullScreenChange?.(false);
    };
  }, [selectedNodeId, onFullScreenChange]);

  const defaultLessonQCount = gradeConfig?.defaultQuestionsPerLesson || 200;
  const defaultCumulativeQCount = gradeConfig?.defaultCumulativeExamQuestions || 350;

  const adaptedNodes = curriculumNodes
    .map((node) => {
      const qCount =
        node.questionsCount > 0
          ? node.questionsCount
          : node.nodeType === 'cumulative_exam'
          ? defaultCumulativeQCount
          : defaultLessonQCount;
      const completedCount =
        node.completedQuestionsCount > 0
          ? node.completedQuestionsCount
          : node.status === 'completed'
          ? qCount
          : node.status === 'in_progress'
          ? Math.max(1, Math.round(qCount * 0.5))
          : 0;
      return {
        ...node,
        questionsCount: qCount,
        completedQuestionsCount: completedCount,
      };
    })
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const selectedNode = adaptedNodes.find((n) => n.id === selectedNodeId);

  const renderStatusBadge = (status: CurriculumNodeStatus) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
          <span>✓</span>
          <span>مكتمل</span>
        </span>
      );
    }
    if (status === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 dark:text-teal-400">
          <span>◐</span>
          <span>قيد التقدم</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
        <span>○</span>
        <span>لم يبدأ</span>
      </span>
    );
  };

  // 1. Inside a Node's Question Bank Practice Session (Full-Screen with Back Button Only)
  if (selectedNode) {
    return (
      <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 py-5 px-4 sm:px-6">
        <div className="space-y-4 pb-10 max-w-2xl mx-auto">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => {
                setSelectedNodeId(null);
                setDrillAnswers({});
                setDrillChecked({});
              }}
              aria-label="رجوع"
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                  {selectedNode.branch}
                </span>
                <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {selectedNode.title}
                </h1>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {renderStatusBadge(selectedNode.status)}
                <span className="text-xs text-slate-400 tabular-nums">
                  {selectedNode.completedQuestionsCount} / {selectedNode.questionsCount} س
                </span>
              </div>
            </div>

          <div className="space-y-3">
            {selectedNode.sampleQuestions.map((q, idx) => {
              const chosen = drillAnswers[q.id];
              const isChecked = Boolean(drillChecked[q.id]);

              return (
                <div
                  key={q.id}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-2.5"
                >
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                    س{idx + 1}: {q.question}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const isSelected = chosen === optIdx;
                      const isCorrect = optIdx === q.correctIndex;

                      let cls =
                        'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200';
                      if (isChecked) {
                        if (isCorrect) {
                          cls =
                            'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-500 text-emerald-900 dark:text-emerald-200';
                        } else if (isSelected) {
                          cls =
                            'bg-rose-50 dark:bg-rose-950/70 border-rose-500 text-rose-900 dark:text-rose-200';
                        }
                      } else if (isSelected) {
                        cls =
                          'bg-teal-50 dark:bg-teal-950/80 border-teal-600 text-teal-900 dark:text-teal-200';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => {
                            setDrillAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                            setDrillChecked((prev) => ({ ...prev, [q.id]: true }));
                          }}
                          className={`min-h-[40px] px-3 py-2 rounded-xl border text-right text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${cls}`}
                        >
                          <span>{opt}</span>
                          {isChecked && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {isChecked && (
                    <p className="text-[11px] text-teal-800 dark:text-teal-300 pt-0.5 leading-relaxed">
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateNodeStatus(
                  selectedNode.id,
                  'in_progress',
                  Math.max(1, Object.keys(drillChecked).length)
                )
              }
              className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              ◐ قيد التقدم
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateNodeStatus(
                  selectedNode.id,
                  'completed',
                  selectedNode.questionsCount
                )
              }
              className="h-9 px-3.5 rounded-xl bg-teal-700 text-xs font-semibold text-white cursor-pointer"
            >
              ✓ مكتمل
            </button>
          </div>
        </div>
        </div>
      </div>
    );
  }

  const branchFilteredNodes =
    activeBranchTab === 'المنهج'
      ? adaptedNodes
      : adaptedNodes.filter(
          (n) => n.branch === activeBranchTab || n.branch === 'شامل'
        );

  return (
    <div className="space-y-4 pb-8 max-w-xl mx-auto">
      {/* 5 Responsive Top Tabs */}
      <div
        role="tablist"
        aria-label="فروع التدريبات"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-slate-200/80 dark:border-slate-800"
      >
        {TRAINING_TABS.map((tab) => {
          const isActive = activeBranchTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveBranchTab(tab)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-t-xl text-xs font-bold whitespace-nowrap transition-all border-b-2 cursor-pointer ${
                isActive
                  ? 'border-teal-600 dark:border-teal-400 text-teal-700 dark:text-teal-400 bg-teal-50/50 dark:bg-teal-950/30'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* TAB 1: المنهج — ZIGZAG CURRICULUM PRACTICE MAP (Mobile & Desktop) */}
      {activeBranchTab === 'المنهج' ? (
        <div className="relative py-2">
          {/* Central Spine Line */}
          <div
            aria-hidden="true"
            className="absolute top-4 bottom-4 left-1/2 -translate-x-1/2 w-0.5 bg-gradient-to-b from-teal-600 via-slate-300 to-slate-200 dark:from-teal-500 dark:via-slate-700 dark:to-slate-800"
          />

          <div className="space-y-3.5 relative z-10">
            {adaptedNodes.map((node, index) => {
              // Alternating Right -> Left -> Right -> Left zigzag on both Mobile and Desktop
              const isRightSide = index % 2 === 0;
              const isCumulative = node.nodeType === 'cumulative_exam';

              const borderClass = isCumulative
                ? 'border-teal-500/60 dark:border-teal-400/50 shadow-[0_0_16px_rgba(20,184,166,0.12)]'
                : node.status === 'completed'
                ? 'border-emerald-500/40 dark:border-emerald-500/35'
                : node.status === 'in_progress'
                ? 'border-teal-500/50 dark:border-teal-500/40'
                : 'border-slate-200/90 dark:border-slate-800';

              return (
                <div
                  key={node.id}
                  className={`relative flex items-center w-full ${
                    isRightSide ? 'justify-start' : 'justify-end'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className={`w-[84%] sm:w-[72%] p-3.5 rounded-2xl bg-white dark:bg-slate-900 border ${borderClass} text-right transition-all hover:border-teal-600 cursor-pointer space-y-2`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                        {isCumulative && <Sparkles className="w-3 h-3" />}
                        <span>{isCumulative ? 'اختبار تراكمي' : node.branch}</span>
                      </span>
                      {renderStatusBadge(node.status)}
                    </div>

                    <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {node.title}
                    </h2>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span className="tabular-nums">
                        {node.completedQuestionsCount}/{node.questionsCount} س
                      </span>
                      <span className="font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                        <span>تدريب</span>
                        <ArrowLeft className="w-3 h-3" />
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* BRANCH TABS: النحو | القراءة | البلاغة | الإملاء والقصّة */
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {branchFilteredNodes.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <Layers className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                لا توجد تدريبات في «{activeBranchTab}»
              </p>
            </div>
          ) : (
            branchFilteredNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNodeId(node.id)}
                className="w-full px-3.5 py-3.5 text-right hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {renderStatusBadge(node.status)}
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-400 tabular-nums">
                      {node.completedQuestionsCount}/{node.questionsCount} س
                    </span>
                  </div>
                  <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {node.title}
                  </h2>
                </div>

                <ArrowLeft className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
