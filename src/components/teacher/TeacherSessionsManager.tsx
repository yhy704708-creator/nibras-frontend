import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  Eye,
  FileText,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  AssignmentItem,
  ClassGroup,
  ClassSessionRecord,
  ClassSessionSlot,
  EducationalStage,
  GradeConfig,
} from '../../types/platform';
import {
  createAssignmentByTeacher,
  createSessionByTeacher,
  deleteAssignmentByTeacher,
  deleteSessionByTeacher,
  TeacherAdminStudentEntry,
  updateAssignmentByTeacher,
  updateSessionByTeacher,
} from '../../services/db';
import { uploadDocumentFile } from '../../services/storage';
import {
  computeNextSlotOccurrenceIso,
  computeNextSessionDeliveryDisplay,
  formatArabicDateOnly,
  formatScheduledDateTimeArabic,
  getSessionAutoScheduleStatus,
  getStudentsLinkedToSession,
  getUpcomingDatesForGroup,
  matchGroupScheduleForDate,
  toLocalYmd,
} from '../../utils/sessionTiming';
import {
  isItemAllowedInScope,
  ResolvedSectionScope,
} from '../../utils/adminScope';
import {
  AssignmentCreatorFlow,
  AssignmentDraftData,
} from './AssignmentCreatorFlow';
import { BlackboardPdfCreatorPage } from './BlackboardPdfCreatorPage';
import { BookKnowledgeExtractorPage } from './BookKnowledgeExtractorPage';

interface TeacherSessionsManagerProps {
  stages?: EducationalStage[];
  allGrades: GradeConfig[];
  groups?: ClassGroup[];
  sessions: ClassSessionRecord[];
  slots: ClassSessionSlot[];
  students?: TeacherAdminStudentEntry[];
  assignments?: AssignmentItem[];
  trainings?: any[];
  externalAssistantUrl?: string;
  tutorialVideoUrl?: string;
  scope?: ResolvedSectionScope;
  onBackToAdminHome: () => void;
  onRefreshBundle: () => Promise<void>;
}

interface DraftSessionQuestion {
  id: string;
  questionType?: 'mcq' | 'essay';
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  modelAnswer?: string;
}

type ManagerViewMode =
  | 'list'
  | 'wizard'
  | 'preview'
  | 'homework_creator'
  | 'blackboard_creator'
  | 'extractor_page';

type WizardStepId =
  | 'stage'
  | 'grade'
  | 'schedule'
  | 'branch'
  | 'title'
  | 'teacher_message'
  | 'files'
  | 'ai_assistant'
  | 'drills'
  | 'homework'
  | 'review';

const WIZARD_STEPS_ORDER: WizardStepId[] = [
  'stage',
  'grade',
  'schedule',
  'branch',
  'title',
  'teacher_message',
  'files',
  'ai_assistant',
  'drills',
  'homework',
  'review',
];

const SESSION_TYPES: {
  id: string;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'شرح أساسي',
    title: 'حصة شرح أساسية',
    subtitle: 'شرح تفصيلي لدرس جديد مع القواعد والأمثلة التطبيقية',
  },
  {
    id: 'مراجعة وتطبيقات',
    title: 'حصة مراجعة وتطبيقات',
    subtitle: 'مراجعة مركزة على القواعد السابقة مع تدريبات مكثفة',
  },
  {
    id: 'حل وتدريبات شاملة',
    title: 'حصة حل وتدريبات شاملة',
    subtitle: 'حل تدريبات وامتحانات تطبيقية خطوة بخطوة',
  },
  {
    id: 'حصة تأسيس',
    title: 'حصة تأسيس وتمهيد',
    subtitle: 'تأسيس القواعد الأساسية وبناء المهارات اللغوية',
  },
];

const ARABIC_BRANCHES = [
  'نحو',
  'بلاغة',
  'أدب',
  'قراءة',
  'نصوص',
  'قصة',
  'تعبير',
  'مراجعة',
];

async function extractTextFromPdfBrowser(file: File): Promise<string> {
  try {
    const buffer = await file.arrayBuffer();
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const raw = decoder.decode(buffer);
    const matches = raw.match(/[\u0600-\u06FF\s،؛؟.,0-9A-Za-z()-]{8,}/g);
    if (matches && matches.length > 0) {
      const joined = matches
        .map((m) => m.trim())
        .filter((m) => m.length >= 8)
        .slice(0, 60)
        .join(' ');
      if (joined.length > 30) {
        return joined.slice(0, 3500);
      }
    }
    return `ملف PDF: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
  } catch {
    return `ملف PDF: ${file.name}`;
  }
}

export const TeacherSessionsManager: React.FC<TeacherSessionsManagerProps> = ({
  stages = [],
  allGrades,
  groups = [],
  sessions,
  slots,
  students = [],
  assignments = [],
  trainings = [],
  externalAssistantUrl,
  tutorialVideoUrl,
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

  const [wizardScopeError, setWizardScopeError] = useState<string>('');
  const [viewMode, setViewMode] = useState<ManagerViewMode>('list');
  const [previewSession, setPreviewSession] =
    useState<ClassSessionRecord | null>(null);

  // ==========================================================================
  // 1. Filters
  // ==========================================================================
  const [filterStageId, setFilterStageId] = useState<string>('all');
  const [filterGradeId, setFilterGradeId] = useState<string>('all');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Status banner
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Reschedule modal for a session card
  const [rescheduleTarget, setRescheduleTarget] =
    useState<ClassSessionRecord | null>(null);
  const [rescheduleGroupId, setRescheduleGroupId] = useState<string>('');
  const [rescheduleDateYmd, setRescheduleDateYmd] = useState<string>('');

  // ==========================================================================
  // 2. Step-by-Step Session Creation Wizard State (each step in a separate page)
  // ==========================================================================
  const [wizardStep, setWizardStep] = useState<WizardStepId>('stage');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);

  const defaultStageId = stages[0]?.id || 'secondary';
  const [selectedStageId, setSelectedStageId] =
    useState<string>(defaultStageId);
  const [selectedGradeId, setSelectedGradeId] = useState<string>(
    allGrades[0]?.id || 'sec-1'
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [selectedDateYmd, setSelectedDateYmd] = useState<string>('');
  const [scheduleId, setScheduleId] = useState<string>('');
  const [scheduledAtIso, setScheduledAtIso] = useState<string>('');
  const [centerLocation, setCenterLocation] = useState<string>('');
  const [sessionType, setSessionType] = useState<string>('شرح أساسي');
  const [branch, setBranch] = useState<string>('النحو');

  // Step 5: Lesson Title
  const [title, setTitle] = useState<string>('');
  const [teacherMessage, setTeacherMessage] = useState<string>('');
  const [lessonSummary, setLessonSummary] = useState<string>('');
  const [keyRulesText, setKeyRulesText] = useState<string>('');

  // Step 7: Lesson Files (Main PDF + Blackboard PDF)
  const [pdfTitle, setPdfTitle] = useState<string>('');
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [pdfMeta, setPdfMeta] = useState<string>('');
  const [pdfExtractedText, setPdfExtractedText] = useState<string>('');
  const [supportPdfTitle, setSupportPdfTitle] = useState<string>('');
  const [supportPdfUrl, setSupportPdfUrl] = useState<string>('');
  const [supportPdfMeta, setSupportPdfMeta] = useState<string>('');
  const [supportPdfExtractedText, setSupportPdfExtractedText] =
    useState<string>('');
  const [isUploadingMainPdf, setIsUploadingMainPdf] = useState<boolean>(false);
  const [isUploadingSupportPdf, setIsUploadingSupportPdf] =
    useState<boolean>(false);
  const mainPdfInputRef = useRef<HTMLInputElement | null>(null);
  const supportPdfInputRef = useRef<HTMLInputElement | null>(null);

  // Step 8: Session AI Assistant Configuration
  const [wizardAiPrompt, setWizardAiPrompt] = useState<string>('');

  // Step 9: Interactive Session Drills (Manual MCQ / Essay)
  const [sessionQuestions, setSessionQuestions] = useState<
    DraftSessionQuestion[]
  >([
    {
      id: 'sq-1',
      questionType: 'mcq',
      question: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
      modelAnswer: '',
    },
  ]);

  // Step 10: Homework Step State
  const [attachedHomeworkDraft, setAttachedHomeworkDraft] =
    useState<AssignmentDraftData | null>(null);
  const [linkedAssignmentId, setLinkedAssignmentId] = useState<
    string | undefined
  >(undefined);
  const [homeworkChoice, setHomeworkChoice] = useState<
    'attached' | 'no_homework_wanted' | 'add_later' | null
  >(null);

  // Resolve stages list fallback if empty
  const resolvedStages: EducationalStage[] = useMemo(() => {
    if (stages.length > 0) return stages;
    return [
      {
        id: 'prep',
        title: 'المرحلة الإعدادية',
        subtitle: 'الصفوف الأول والثاني والثالث الإعدادي',
        description: 'مرحلة التعليم الإعدادي',
        isActive: true,
        grades: allGrades.filter((g) => g.id.startsWith('prep')),
      },
      {
        id: 'secondary',
        title: 'المرحلة الثانوية',
        subtitle: 'الصفوف الأول والثاني والثالث الثانوي',
        description: 'مرحلة التعليم الثانوي',
        isActive: true,
        grades: allGrades.filter((g) => !g.id.startsWith('prep')),
      },
    ].filter((st) => st.grades.length > 0);
  }, [stages, allGrades]);

  // Grades for the selected stage in the wizard
  const wizardStageGrades = useMemo(() => {
    const foundStage = resolvedStages.find((s) => s.id === selectedStageId);
    if (foundStage && foundStage.grades.length > 0) {
      return foundStage.grades;
    }
    return allGrades;
  }, [resolvedStages, selectedStageId, allGrades]);

  // Groups for the selected grade in the wizard
  const wizardGradeGroups = useMemo(
    () => groups.filter((g) => g.gradeId === selectedGradeId),
    [groups, selectedGradeId]
  );

  // Automatic sequence order number for the selected grade
  const autoOrderNumber = useMemo(() => {
    if (editingSessionId) {
      const existing = sessions.find((s) => s.id === editingSessionId);
      if (existing) return existing.orderNumber;
    }
    const gradeSessions = sessions.filter((s) => s.gradeId === selectedGradeId);
    const maxOrder = gradeSessions.reduce(
      (max, s) => Math.max(max, s.orderNumber || 0),
      0
    );
    return maxOrder + 1;
  }, [sessions, selectedGradeId, editingSessionId]);

  // Selected group object
  const selectedGroupObj = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  );

  // Linked students for the currently selected grade & group
  const linkedStudentsForWizard = useMemo(() => {
    return getStudentsLinkedToSession(
      { gradeId: selectedGradeId, groupId: selectedGroupId || undefined },
      students
    );
  }, [selectedGradeId, selectedGroupId, students]);

  // Helper to compute next ISO from a ClassGroup's primary schedule
  const getNextIsoForGroup = (grp: ClassGroup): string => {
    const firstSch = grp.schedules[0];
    if (!firstSch) {
      return new Date(Date.now() + 86400000).toISOString();
    }
    return computeNextSlotOccurrenceIso({
      id: grp.id,
      gradeId: grp.gradeId,
      dayId: firstSch.dayId,
      dayLabel: firstSch.dayLabel,
      timeLabel: firstSch.timeLabel,
      locationLabel: firstSch.locationLabel || grp.primaryLocation,
      sessionTitle: grp.name,
    });
  };

  // Helper to apply a group's next valid date & schedule info
  const applyGroupDefaultDate = (grp: ClassGroup | null) => {
    if (!grp) {
      setCenterLocation('السنتر الرئيسي');
      const tomorrow = new Date(Date.now() + 86400000);
      setSelectedDateYmd(toLocalYmd(tomorrow));
      setScheduledAtIso(tomorrow.toISOString());
      setScheduleId('');
      return;
    }
    const upcoming = getUpcomingDatesForGroup(grp, 2);
    if (upcoming.length > 0) {
      const first = upcoming[0];
      setSelectedDateYmd(first.ymd);
      setScheduledAtIso(first.scheduledAtIso);
      setScheduleId(first.schedule.id);
      setCenterLocation(first.locationLabel);
    } else {
      const nextIso = getNextIsoForGroup(grp);
      setSelectedDateYmd(toLocalYmd(new Date(nextIso)));
      setScheduledAtIso(nextIso);
      setScheduleId(grp.schedules[0]?.id || '');
      setCenterLocation(grp.primaryLocation || 'السنتر الرئيسي');
    }
  };

  // Keep selectedGroupId in sync when grade changes
  useEffect(() => {
    const gradeGroups = groups.filter(
      (g) => g.gradeId === selectedGradeId && isGroupAllowed(g.id)
    );
    if (
      gradeGroups.length > 0 &&
      !gradeGroups.some((g) => g.id === selectedGroupId)
    ) {
      const first = gradeGroups[0];
      setSelectedGroupId(first.id);
      applyGroupDefaultDate(first);
    } else if (
      gradeGroups.length === 0 &&
      selectedGroupId &&
      !isGroupAllowed(selectedGroupId)
    ) {
      setSelectedGroupId('');
    }
  }, [selectedGradeId, groups, selectedGroupId, scope]);

  // Filtered sessions for the main cards list
  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (!isItemAllowedInScope(scope, s.gradeId, s.groupId)) return false;
        if (filterStageId !== 'all') {
          const st = resolvedStages.find((item) => item.id === filterStageId);
          const stageGradeIds = new Set(st?.grades.map((g: GradeConfig) => g.id) || []);
          if (s.stageId && s.stageId !== filterStageId) return false;
          if (!s.stageId && !stageGradeIds.has(s.gradeId)) return false;
        }
        if (filterGradeId !== 'all' && s.gradeId !== filterGradeId) {
          return false;
        }
        if (filterGroupId !== 'all' && s.groupId !== filterGroupId) {
          return false;
        }
        if (filterBranch !== 'all' && s.branch !== filterBranch) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const inTitle = s.title.toLowerCase().includes(q);
          const inBranch = s.branch.toLowerCase().includes(q);
          if (!inTitle && !inBranch) return false;
        }
        return true;
      })
      .sort((a, b) => b.orderNumber - a.orderNumber);
  }, [
    sessions,
    filterStageId,
    filterGradeId,
    filterGroupId,
    filterBranch,
    searchQuery,
    resolvedStages,
    scope,
  ]);

  // Start adding a new session from Step 1
  const handleStartCreateSession = (prefill?: {
    stageId?: string;
    gradeId?: string;
    groupId?: string;
    branch?: string;
    sessionType?: string;
    title?: string;
  }) => {
    setEditingSessionId(null);
    setWizardScopeError('');

    const allowedStages = resolvedStages.filter((st) => isStageAllowed(st.id));
    const preferredStage =
      (prefill?.stageId && isStageAllowed(prefill.stageId)
        ? resolvedStages.find((s) => s.id === prefill.stageId)
        : null) ||
      allowedStages[0] ||
      resolvedStages[0];

    const stageGradesList = preferredStage?.grades || allGrades;
    const allowedGradeInStage =
      (prefill?.gradeId && isGradeAllowed(prefill.gradeId)
        ? allGrades.find((g) => g.id === prefill.gradeId)
        : null) ||
      (filterGradeId !== 'all' && isGradeAllowed(filterGradeId)
        ? allGrades.find((g) => g.id === filterGradeId)
        : null) ||
      stageGradesList.find((g: GradeConfig) => isGradeAllowed(g.id)) ||
      stageGradesList[0] ||
      allGrades[0];

    const initialGradeId = allowedGradeInStage?.id || 'sec-1';
    const matchingStage =
      resolvedStages.find((st) =>
        st.grades.some((g: GradeConfig) => g.id === initialGradeId)
      ) || preferredStage;

    setSelectedStageId(matchingStage?.id || 'secondary');
    setSelectedGradeId(initialGradeId);

    const gGroups = groups.filter(
      (g) => g.gradeId === initialGradeId && isGroupAllowed(g.id)
    );
    const chosenGroup =
      (prefill?.groupId ? gGroups.find((g) => g.id === prefill.groupId) : null) ||
      gGroups[0] ||
      null;
    setSelectedGroupId(chosenGroup?.id || '');
    applyGroupDefaultDate(chosenGroup);

    setSessionType(prefill?.sessionType || 'شرح أساسي');
    setBranch(prefill?.branch || 'النحو');
    setTitle(prefill?.title || '');
    setTeacherMessage('');
    setLessonSummary('');
    setKeyRulesText('');
    setPdfTitle('');
    setPdfUrl('');
    setPdfMeta('');
    setPdfExtractedText('');
    setSupportPdfTitle('');
    setSupportPdfUrl('');
    setSupportPdfMeta('');
    setSupportPdfExtractedText('');
    setWizardAiPrompt('');
    setSessionQuestions([
      {
        id: `sq-${Date.now()}-1`,
        questionType: 'mcq',
        question: '',
        options: ['', '', '', ''],
        correctIndex: 0,
        explanation: '',
        modelAnswer: '',
      },
    ]);
    setAttachedHomeworkDraft(null);
    setLinkedAssignmentId(undefined);
    setHomeworkChoice(null);
    setWizardStep('stage');
    setViewMode('wizard');
  };

  // Start editing an existing session
  const handleStartEditSession = (session: ClassSessionRecord) => {
    setEditingSessionId(session.id);
    setWizardScopeError('');
    const matchingStage =
      resolvedStages.find((st) =>
        st.grades.some((g: GradeConfig) => g.id === session.gradeId)
      ) || resolvedStages[0];
    setSelectedStageId(session.stageId || matchingStage?.id || 'secondary');
    setSelectedGradeId(session.gradeId);
    setSelectedGroupId(session.groupId || '');

    const grp = groups.find((g) => g.id === session.groupId) || null;
    const rawIso = session.scheduledAtIso || new Date().toISOString();
    const parsedDt = new Date(rawIso);
    const ymd = !isNaN(parsedDt.getTime()) ? toLocalYmd(parsedDt) : toLocalYmd(new Date());
    setSelectedDateYmd(ymd);
    setScheduledAtIso(rawIso);
    setScheduleId(session.scheduleId || grp?.schedules[0]?.id || '');
    setCenterLocation(session.centerLocation || grp?.primaryLocation || 'السنتر الرئيسي');

    setSessionType(session.sessionType || 'شرح أساسي');
    setBranch(session.branch || 'النحو');
    setTitle(session.title);
    setTeacherMessage(session.teacherMessage || '');
    setLessonSummary(session.lessonSummary || '');
    setKeyRulesText((session.keyRules || []).join('\n'));
    setPdfTitle(session.pdfTitle || '');
    setPdfUrl(session.pdfUrl || '');
    setPdfMeta(session.pdfMeta || '');
    setPdfExtractedText(session.pdfExtractedText || '');
    setSupportPdfTitle(session.supportPdfTitle || '');
    setSupportPdfUrl(session.supportPdfUrl || '');
    setSupportPdfMeta(session.supportPdfMeta || '');
    setSupportPdfExtractedText(session.supportPdfExtractedText || '');
    setWizardAiPrompt(session.aiTeacherExplanation || '');

    if (session.sessionQuestions && session.sessionQuestions.length > 0) {
      setSessionQuestions(
        session.sessionQuestions.map((q, idx) => ({
          id: q.id || `sq-${idx + 1}`,
          questionType: q.questionType || 'mcq',
          question: q.question,
          options: [
            q.options[0] || '',
            q.options[1] || '',
            q.options[2] || '',
            q.options[3] || '',
          ],
          correctIndex: q.correctIndex || 0,
          explanation: q.explanation || '',
          modelAnswer: q.modelAnswer || '',
        }))
      );
    } else {
      setSessionQuestions([
        {
          id: 'sq-1',
          questionType: 'mcq',
          question: '',
          options: ['', '', '', ''],
          correctIndex: 0,
          explanation: '',
          modelAnswer: '',
        },
      ]);
    }

    const existingHw = assignments.find(
      (a) => a.sessionId === session.id || a.id === session.linkedAssignmentId
    );
    if (existingHw) {
      setLinkedAssignmentId(existingHw.id);
      setAttachedHomeworkDraft({
        title: existingHw.title,
        description: existingHw.description || '',
        submissionMode: existingHw.submissionMode || 'paper_and_online',
        dueDateText: existingHw.dueDateText,
        branch: existingHw.branch,
        fileUrl: existingHw.fileUrl,
        fileMeta: existingHw.fileMeta,
        questions: (existingHw.sampleQuestions || []).map((q, i) => ({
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
      });
      setHomeworkChoice('attached');
    } else {
      setLinkedAssignmentId(undefined);
      setAttachedHomeworkDraft(null);
      setHomeworkChoice(
        session.homeworkStatus === 'no_homework_wanted' ||
          session.homeworkStatus === 'add_later'
          ? session.homeworkStatus
          : null
      );
    }

    setWizardStep('stage');
    setViewMode('wizard');
  };

  // Upload handlers for Step 6
  const handleUploadPdfFile = async (
    file: File,
    target: 'main' | 'support'
  ) => {
    if (target === 'main') {
      setIsUploadingMainPdf(true);
    } else {
      setIsUploadingSupportPdf(true);
    }
    try {
      const extracted = await extractTextFromPdfBrowser(file);
      const uploaded = await uploadDocumentFile(file, 'sessions');
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      if (target === 'main') {
        setPdfTitle(file.name.replace(/\.pdf$/i, ''));
        setPdfUrl(uploaded.url || uploaded.storage_url || '');
        setPdfMeta(`PDF · ${sizeKb} KB`);
        setPdfExtractedText(extracted);
      } else {
        setSupportPdfTitle(file.name.replace(/\.pdf$/i, ''));
        setSupportPdfUrl(uploaded.url || uploaded.storage_url || '');
        setSupportPdfMeta(`PDF · ${sizeKb} KB`);
        setSupportPdfExtractedText(extracted);
      }
    } finally {
      if (target === 'main') {
        setIsUploadingMainPdf(false);
      } else {
        setIsUploadingSupportPdf(false);
      }
    }
  };

  // Save Session (Create or Update) + Linked Homework in Step 11
  const handleSaveSession = async () => {
    setIsBusy(true);
    setStatusBanner(null);
    try {
      const groupObj = groups.find((g) => g.id === selectedGroupId) || null;
      const matchedSchedule = selectedDateYmd
        ? matchGroupScheduleForDate(groupObj, selectedDateYmd)
        : null;

      const isoValue = matchedSchedule
        ? matchedSchedule.scheduledAtIso
        : scheduledAtIso
        ? new Date(scheduledAtIso).toISOString()
        : groupObj
        ? getNextIsoForGroup(groupObj)
        : new Date().toISOString();

      const formattedDate =
        matchedSchedule?.arabicDateLabel ||
        (selectedDateYmd ? formatArabicDateOnly(selectedDateYmd) : '') ||
        formatScheduledDateTimeArabic(isoValue);
      const dayAndTimeText = matchedSchedule
        ? `${matchedSchedule.arabicDateLabel} — ${matchedSchedule.schedule.timeLabel}`
        : groupObj?.schedules[0]
        ? `${groupObj.name} (${groupObj.schedules.map((s) => `${s.dayLabel} ${s.timeLabel}`).join(' / ')})`
        : formattedDate || 'حسب موعد المجموعة';

      const finalLocation =
        matchedSchedule?.locationLabel ||
        centerLocation.trim() ||
        groupObj?.primaryLocation ||
        'السنتر الرئيسي';

      const finalTitle =
        title.trim() || `الحصة رقم ${autoOrderNumber} — ${branch}`;
      const rulesList = keyRulesText
        .split('\n')
        .map((r) => r.trim())
        .filter(Boolean);

      const cleanedQuestions = sessionQuestions
        .filter((q) => q.question.trim())
        .map((q, idx) => ({
          id: q.id || `sq-${idx + 1}`,
          questionType: q.questionType || 'mcq',
          question: q.question.trim(),
          options: [
            q.options[0] || 'الاختيار الأول',
            q.options[1] || 'الاختيار الثاني',
            q.options[2] || 'الاختيار الثالث',
            q.options[3] || 'الاختيار الرابع',
          ],
          correctIndex: q.correctIndex,
          explanation:
            q.explanation.trim() || 'تطبيق على القاعدة المقررة في الحصة.',
          modelAnswer: q.modelAnswer?.trim() || undefined,
        }));

      const finalHomeworkStatus: ClassSessionRecord['homeworkStatus'] =
        attachedHomeworkDraft
          ? 'attached'
          : homeworkChoice === 'no_homework_wanted'
          ? 'no_homework_wanted'
          : 'add_later';

      const payload = {
        stageId: selectedStageId,
        gradeId: selectedGradeId,
        groupId: selectedGroupId || undefined,
        scheduleId: matchedSchedule?.schedule.id || scheduleId || undefined,
        scheduledAtIso: isoValue,
        sessionType,
        autoNextInSequence: false,
        homeworkStatus: finalHomeworkStatus,
        linkedAssignmentId: attachedHomeworkDraft ? linkedAssignmentId : undefined,
        orderNumber: autoOrderNumber,
        title: finalTitle,
        dateText: formattedDate || dayAndTimeText,
        branch,
        pdfTitle: pdfTitle.trim() || `PDF شرح — ${finalTitle}`,
        pdfUrl: pdfUrl.trim() || undefined,
        pdfMeta: pdfMeta.trim() || undefined,
        pdfExtractedText: pdfExtractedText || undefined,
        supportPdfTitle:
          supportPdfTitle.trim() || `PDF Support — ${finalTitle}`,
        supportPdfUrl: supportPdfUrl.trim() || undefined,
        supportPdfMeta: supportPdfMeta.trim() || undefined,
        supportPdfExtractedText: supportPdfExtractedText || undefined,
        dayAndTimeText,
        centerLocation: finalLocation,
        teacherMessage:
          teacherMessage.trim() ||
          `أهلاً بكم في الحصة رقم ${autoOrderNumber} بعنوان «${finalTitle}».`,
        aiTeacherExplanation: wizardAiPrompt.trim() || undefined,
        lessonSummary: lessonSummary.trim() || undefined,
        keyRules: rulesList,
        electronicDrillsCount: cleanedQuestions.length,
        sessionQuestions:
          cleanedQuestions.length > 0 ? cleanedQuestions : undefined,
        isCompleted: false,
      };

      let savedSessionId = editingSessionId || '';
      if (editingSessionId) {
        await updateSessionByTeacher(editingSessionId, payload);
      } else {
        savedSessionId = await createSessionByTeacher(payload);
      }

      // Sync linked Homework assignment if attached (or deleted if detached)
      if (attachedHomeworkDraft && savedSessionId) {
        const cleanedHwQuestions = attachedHomeworkDraft.questions
          .filter((q) => q.question.trim())
          .map((q, idx) => ({
            id: q.id || `hwq-${idx + 1}`,
            questionType: q.questionType || 'mcq',
            question: q.question.trim(),
            options: q.options.map(
              (o, i) => o.trim() || `الاختيار ${i + 1}`
            ),
            correctIndex: q.correctIndex,
            explanation: q.explanation.trim() || 'إجابة صحيحة',
            modelAnswer: q.modelAnswer?.trim() || undefined,
          }));

        if (linkedAssignmentId) {
          await updateAssignmentByTeacher(linkedAssignmentId, {
            gradeId: selectedGradeId,
            groupId: selectedGroupId || undefined,
            sessionId: savedSessionId,
            lessonTitle: finalTitle,
            title: attachedHomeworkDraft.title,
            description: attachedHomeworkDraft.description,
            submissionMode: attachedHomeworkDraft.submissionMode,
            branch: attachedHomeworkDraft.branch || branch,
            dueDateText: attachedHomeworkDraft.dueDateText,
            questions: cleanedHwQuestions,
            fileUrl: attachedHomeworkDraft.fileUrl,
            fileMeta: attachedHomeworkDraft.fileMeta,
          });
        } else {
          await createAssignmentByTeacher({
            gradeId: selectedGradeId,
            groupId: selectedGroupId || undefined,
            sessionId: savedSessionId,
            lessonTitle: finalTitle,
            title: attachedHomeworkDraft.title,
            description: attachedHomeworkDraft.description,
            submissionMode: attachedHomeworkDraft.submissionMode,
            deliveryStatus: 'pending',
            branch: attachedHomeworkDraft.branch || branch,
            dueDateText: attachedHomeworkDraft.dueDateText,
            suggestedDurationMinutes: 30,
            questions: cleanedHwQuestions,
            fileUrl: attachedHomeworkDraft.fileUrl,
            fileMeta: attachedHomeworkDraft.fileMeta,
          });
        }
      } else if (!attachedHomeworkDraft && linkedAssignmentId) {
        await deleteAssignmentByTeacher(linkedAssignmentId);
      }

      await onRefreshBundle();
      setStatusBanner({
        type: 'success',
        message: editingSessionId
          ? `تم حفظ تعديلات الحصة رقم ${autoOrderNumber} («${finalTitle}») بنجاح.`
          : `تم إنشاء الحصة رقم ${autoOrderNumber} («${finalTitle}») بنجاح.`,
      });
      setViewMode('list');
    } catch {
      setStatusBanner({
        type: 'error',
        message: 'حدث خطأ أثناء حفظ الحصة. يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  // Delete Session
  const handleDeleteSession = async (session: ClassSessionRecord) => {
    setIsBusy(true);
    setStatusBanner(null);
    try {
      await deleteSessionByTeacher(session.id);
      setConfirmDeleteId(null);
      await onRefreshBundle();
      setStatusBanner({
        type: 'success',
        message: `تم حذف الحصة «${session.title}» بنجاح.`,
      });
    } catch {
      setStatusBanner({
        type: 'error',
        message: 'تعذر حذف الحصة.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  // Save Rescheduled Group/Appointment for a Session
  const handleSaveReschedule = async () => {
    if (!rescheduleTarget) return;
    setIsBusy(true);
    setStatusBanner(null);
    try {
      const groupObj = groups.find((g) => g.id === rescheduleGroupId) || null;
      const matched = rescheduleDateYmd
        ? matchGroupScheduleForDate(groupObj, rescheduleDateYmd)
        : null;
      if (groupObj && groupObj.schedules.length > 0 && !matched) {
        setStatusBanner({
          type: 'error',
          message: 'التاريخ المختار لا يطابق مواعيد المجموعة المحددة.',
        });
        setIsBusy(false);
        return;
      }

      const isoValue = matched
        ? matched.scheduledAtIso
        : groupObj
        ? getNextIsoForGroup(groupObj)
        : rescheduleTarget.scheduledAtIso || new Date().toISOString();

      const formattedDate =
        matched?.arabicDateLabel || formatScheduledDateTimeArabic(isoValue);
      const dayAndTimeText = matched
        ? `${matched.arabicDateLabel} — ${matched.schedule.timeLabel}`
        : groupObj?.schedules[0]
        ? `${groupObj.name} (${groupObj.schedules[0].dayLabel} — ${groupObj.schedules[0].timeLabel})`
        : formattedDate || rescheduleTarget.dayAndTimeText || '';

      await updateSessionByTeacher(rescheduleTarget.id, {
        stageId: rescheduleTarget.stageId,
        gradeId: rescheduleTarget.gradeId,
        groupId: rescheduleGroupId || rescheduleTarget.groupId,
        slotId: rescheduleTarget.slotId,
        scheduleId: matched?.schedule.id || rescheduleTarget.scheduleId,
        scheduledAtIso: isoValue,
        sessionType: rescheduleTarget.sessionType,
        autoNextInSequence: false,
        homeworkStatus: rescheduleTarget.homeworkStatus,
        linkedAssignmentId: rescheduleTarget.linkedAssignmentId,
        attendanceTaken: rescheduleTarget.attendanceTaken,
        orderNumber: rescheduleTarget.orderNumber,
        title: rescheduleTarget.title,
        dateText: formattedDate || dayAndTimeText,
        branch: rescheduleTarget.branch,
        pdfTitle: rescheduleTarget.pdfTitle,
        pdfUrl: rescheduleTarget.pdfUrl,
        pdfMeta: rescheduleTarget.pdfMeta,
        pdfExtractedText: rescheduleTarget.pdfExtractedText,
        supportPdfTitle: rescheduleTarget.supportPdfTitle,
        supportPdfUrl: rescheduleTarget.supportPdfUrl,
        supportPdfMeta: rescheduleTarget.supportPdfMeta,
        supportPdfExtractedText: rescheduleTarget.supportPdfExtractedText,
        dayAndTimeText,
        centerLocation:
          matched?.locationLabel ||
          groupObj?.primaryLocation ||
          rescheduleTarget.centerLocation,
        teacherMessage: rescheduleTarget.teacherMessage,
        lessonSummary: rescheduleTarget.lessonSummary,
        keyRules: rescheduleTarget.keyRules || [],
        sessionQuestions: rescheduleTarget.sessionQuestions,
        isCompleted: false,
      });

      await onRefreshBundle();
      setRescheduleTarget(null);
      setStatusBanner({
        type: 'success',
        message: `تم تحديث مجموعة وموعد الحصة «${rescheduleTarget.title}» بنجاح.`,
      });
    } catch {
      setStatusBanner({
        type: 'error',
        message: 'تعذر تحديث موعد الحصة.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  // ==========================================================================
  // VIEW MODE 1: FULL-SCREEN SESSION PREVIEW INSIDE CONTROL PANEL
  // (Only Back button at the top, no top/bottom headers or tabs)
  // ==========================================================================
  if (viewMode === 'preview' && previewSession) {
    const autoStatus = getSessionAutoScheduleStatus(previewSession, slots);
    const gradeObj = allGrades.find((g) => g.id === previewSession.gradeId);
    const linkedStudents = getStudentsLinkedToSession(previewSession, students);

    return (
      <div
        dir="rtl"
        className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 sm:px-6 pt-4 pb-12"
      >
        <div className="max-w-2xl mx-auto space-y-5">
          {/* Top Bar: ONLY Back Button */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => {
                setPreviewSession(null);
                setViewMode('list');
              }}
              aria-label="رجوع"
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Session Details Card */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold">
                  الحصة رقم {previewSession.orderNumber}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300">
                  {previewSession.branch}
                </span>
                {previewSession.sessionType && (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                    {previewSession.sessionType}
                  </span>
                )}
              </div>

              <span
                className={`px-3 py-1 rounded-xl text-xs font-bold ${
                  autoStatus.isEnded
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    : autoStatus.status === 'active'
                    ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300'
                }`}
              >
                {autoStatus.badgeLabel}
              </span>
            </div>

            <div>
              <p className="text-xs font-bold text-teal-700 dark:text-teal-400">
                {gradeObj?.title || previewSession.gradeId}
              </p>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {previewSession.title}
              </h1>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">موعد الحصة</p>
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    {autoStatus.scheduledDisplay}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">المكان / السنتر</p>
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    {previewSession.centerLocation || 'السنتر الرئيسي'}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                <Users className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">الطلاب المرتبطون</p>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {linkedStudents.length} طالب
                  </p>
                </div>
              </div>
            </div>

            {previewSession.teacherMessage && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-1">
                <p className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                  رسالة المدرس للطلاب في الحصة:
                </p>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {previewSession.teacherMessage}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                  <span className="text-xs font-bold truncate">
                    {previewSession.pdfTitle || 'PDF شرح الحصة'}
                  </span>
                </div>
                {previewSession.pdfUrl && (
                  <a
                    href={previewSession.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline shrink-0"
                  >
                    فتح الملف
                  </a>
                )}
              </div>

              <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                  <span className="text-xs font-bold truncate">
                    {previewSession.supportPdfTitle || 'PDF Support الحصة'}
                  </span>
                </div>
                {previewSession.supportPdfUrl && (
                  <a
                    href={previewSession.supportPdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline shrink-0"
                  >
                    فتح الملف
                  </a>
                )}
              </div>
            </div>

            {previewSession.sessionQuestions &&
              previewSession.sessionQuestions.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    تدريبات الحصة التفاعلية ({previewSession.sessionQuestions.length}{' '}
                    أسئلة):
                  </p>
                  <div className="space-y-2">
                    {previewSession.sessionQuestions.map((q, idx) => (
                      <div
                        key={q.id || idx}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1"
                      >
                        <p className="font-bold text-slate-800 dark:text-slate-200">
                          س{idx + 1}: {q.question}
                        </p>
                        <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          الإجابة الصحيحة: {q.options[q.correctIndex]}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleStartEditSession(previewSession)}
                className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>تعديل بيانات الحصة</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // VIEW MODE 2: FULL-PAGE HOMEWORK CREATOR (FROM STEP 10)
  // ==========================================================================
  if (viewMode === 'homework_creator') {
    const selectedGradeObj = allGrades.find((g) => g.id === selectedGradeId);
    const autoDueText = computeNextSessionDeliveryDisplay(
      selectedGroupObj,
      selectedDateYmd || scheduledAtIso
    );
    return (
      <AssignmentCreatorFlow
        contextLabel={`${selectedGradeObj?.title || ''} · ${selectedGroupObj?.name || ''} · ${
          title.trim() || `الحصة ${autoOrderNumber}`
        }`}
        autoDueDateText={autoDueText}
        defaultBranch={branch}
        defaultTitle={title.trim() || `الحصة ${autoOrderNumber}`}
        initialDraft={attachedHomeworkDraft}
        submitLabel="اعتماد الواجب للحصة"
        onBackToSteps={() => {
          setWizardStep('homework');
          setViewMode('wizard');
        }}
        onComplete={(draft) => {
          setAttachedHomeworkDraft(draft);
          setHomeworkChoice('attached');
          setWizardScopeError('');
          setWizardStep('homework');
          setViewMode('wizard');
        }}
      />
    );
  }

  if (viewMode === 'blackboard_creator') {
    return (
      <BlackboardPdfCreatorPage
        sessionTitle={title}
        defaultTeacherName="مستر حمادة معتوق"
        onBack={() => setViewMode('wizard')}
        onGeneratedAndUploaded={({ pdfTitle, pdfUrl, pagesCount }) => {
          setSupportPdfTitle(pdfTitle);
          setSupportPdfUrl(pdfUrl);
          setSupportPdfMeta(`${pagesCount} صفحات سبورة مدمجة`);
          setViewMode('wizard');
          setStatusBanner({
            type: 'success',
            message: `تم إنشاء ودمج ${pagesCount} صورة في ملف سبورة الحصة بنجاح! تم اعتماد الملف تلقائيًا.`,
          });
        }}
      />
    );
  }

  if (viewMode === 'extractor_page') {
    return (
      <BookKnowledgeExtractorPage
        sessionTitle={title}
        sessionBranch={branch}
        defaultTeacherName="مستر حمادة معتوق"
        externalAssistantUrl={externalAssistantUrl}
        tutorialVideoUrl={tutorialVideoUrl}
        onBack={() => setViewMode('wizard')}
        onExtractedReadyAndReturn={(promptOrText) => {
          setWizardAiPrompt(promptOrText);
          setViewMode('wizard');
          setStatusBanner({
            type: 'success',
            message: 'تم استحضار وتجهيز الوصف الاحترافي للدرس بنجاح! الصق الرد هنا بعد استلامه أو تابع مباشرة.',
          });
        }}
      />
    );
  }

  if (viewMode === 'wizard') {
    const currentStepIndex = WIZARD_STEPS_ORDER.indexOf(wizardStep);
    const prevStep =
      currentStepIndex > 0 ? WIZARD_STEPS_ORDER[currentStepIndex - 1] : null;
    const nextStep =
      currentStepIndex < WIZARD_STEPS_ORDER.length - 1
        ? WIZARD_STEPS_ORDER[currentStepIndex + 1]
        : null;

    const handleWizardBack = () => {
      if (prevStep) {
        setWizardStep(prevStep);
      } else {
        setViewMode('list');
      }
    };

    const selectedGradeObj = allGrades.find((g) => g.id === selectedGradeId);
    const selectedStageObj = resolvedStages.find(
      (s) => s.id === selectedStageId
    );

    return (
      <div
        dir="rtl"
        className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 sm:px-6 pt-4 pb-12"
      >
        <div className="max-w-xl mx-auto min-h-[85vh] flex flex-col justify-between gap-6">
          <div className="space-y-5">
            {/* Top Bar: ONLY Back Button */}
            <div className="flex items-center">
              <button
                type="button"
                onClick={handleWizardBack}
                aria-label="رجوع"
                className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* STEP 1: اختيار المرحلة الدراسية */}
            {wizardStep === 'stage' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ١ من ١١
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    اختيار المرحلة الدراسية
                  </h1>
                </div>

                {wizardScopeError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{wizardScopeError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3">
                  {resolvedStages.map((st) => {
                    const allowed = isStageAllowed(st.id);
                    const isSelected = allowed && selectedStageId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          if (!allowed) {
                            setWizardScopeError('غير مصرح لك بالوصول إلى هذه المرحلة');
                            return;
                          }
                          setWizardScopeError('');
                          setSelectedStageId(st.id);
                          const firstAllowedGr =
                            st.grades.find((g: GradeConfig) => isGradeAllowed(g.id)) ||
                            st.grades[0];
                          if (
                            st.grades.length > 0 &&
                            (!st.grades.some((g: GradeConfig) => g.id === selectedGradeId) ||
                              !isGradeAllowed(selectedGradeId))
                          ) {
                            if (firstAllowedGr) setSelectedGradeId(firstAllowedGr.id);
                          }
                        }}
                        className={`p-4 rounded-2xl border text-right transition-all flex items-center justify-between gap-3 ${
                          !allowed
                            ? 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800/70 opacity-45 cursor-not-allowed'
                            : isSelected
                            ? 'bg-teal-50/90 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100 shadow-2xs cursor-pointer'
                            : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300 cursor-pointer'
                        }`}
                      >
                        <div className="space-y-1">
                          <p className="text-sm sm:text-base font-bold">
                            {st.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {st.subtitle} ({st.grades.length} صفوف)
                          </p>
                        </div>
                        {!allowed ? (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                            <Lock className="w-3 h-3" />
                            <span>غير مصرح</span>
                          </span>
                        ) : (
                          <div
                            className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {isSelected && <CheckCircle2 className="w-4 h-4" />}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2: اختيار السنة الدراسية */}
            {wizardStep === 'grade' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ٢ من ١١ · {selectedStageObj?.title}
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    اختيار السنة الدراسية
                  </h1>
                </div>

                {wizardScopeError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{wizardScopeError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3">
                  {wizardStageGrades.map((gr: GradeConfig) => {
                    const allowed = isGradeAllowed(gr.id);
                    const isSelected = allowed && selectedGradeId === gr.id;
                    const gradeStudentsCount = students.filter(
                      (s) => s.student.gradeId === gr.id
                    ).length;
                    const gradeSessionsCount = sessions.filter(
                      (s) => s.gradeId === gr.id
                    ).length;

                    return (
                      <button
                        key={gr.id}
                        type="button"
                        onClick={() => {
                          if (!allowed) {
                            setWizardScopeError('غير مصرح لك بالوصول إلى هذه السنة الدراسية');
                            return;
                          }
                          setWizardScopeError('');
                          setSelectedGradeId(gr.id);
                        }}
                        className={`p-4 rounded-2xl border text-right transition-all flex items-center justify-between gap-3 ${
                          !allowed
                            ? 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800/70 opacity-45 cursor-not-allowed'
                            : isSelected
                            ? 'bg-teal-50/90 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100 shadow-2xs cursor-pointer'
                            : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300 cursor-pointer'
                        }`}
                      >
                        <div className="space-y-1">
                          <p className="text-sm sm:text-base font-bold">
                            {gr.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {gradeSessionsCount} حصص · {gradeStudentsCount} طالب
                          </p>
                        </div>
                        {!allowed ? (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                            <Lock className="w-3 h-3" />
                            <span>غير مصرح</span>
                          </span>
                        ) : (
                          <div
                            className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {isSelected && <CheckCircle2 className="w-4 h-4" />}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 3: اختيار المجموعة وتاريخ الحصة (مقيد بمواعيد المجموعة ومكانها تلقائيًا) */}
            {wizardStep === 'schedule' && (() => {
              const upcomingChoices = getUpcomingDatesForGroup(selectedGroupObj, 2);
              const matchedDateInfo = selectedDateYmd
                ? matchGroupScheduleForDate(selectedGroupObj, selectedDateYmd)
                : null;
              const dateMatchesSchedule =
                !selectedGroupObj ||
                selectedGroupObj.schedules.length === 0 ||
                Boolean(matchedDateInfo);

              return (
                <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                      الخطوة ٣ من ١١ · {selectedGradeObj?.title}
                    </span>
                    <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      اختيار المجموعة وتاريخ الحصة
                    </h1>
                  </div>

                  {wizardScopeError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{wizardScopeError}</span>
                    </div>
                  )}

                  {/* Groups for this Grade from DB */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      المجموعة:
                    </label>

                    {wizardGradeGroups.length === 0 ? (
                      <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 text-center">
                        لا توجد مجموعات مسجلة لهذا الصف. أضف مجموعة من قسم المجموعات أولًا.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5">
                        {wizardGradeGroups.map((grp) => {
                          const allowed = isGroupAllowed(grp.id);
                          const isSelected = allowed && selectedGroupId === grp.id;
                          const grpStudentsCount = students.filter(
                            (s) => (s.student.groupId || s.student.sessionSlotId) === grp.id
                          ).length;
                          return (
                            <button
                              key={grp.id}
                              type="button"
                              onClick={() => {
                                if (!allowed) {
                                  setWizardScopeError('غير مصرح لك بالوصول إلى هذه المجموعة');
                                  return;
                                }
                                setWizardScopeError('');
                                setSelectedGroupId(grp.id);
                                applyGroupDefaultDate(grp);
                              }}
                              className={`p-4 rounded-2xl border text-right transition-all flex items-center justify-between gap-3 ${
                                !allowed
                                  ? 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800/70 opacity-45 cursor-not-allowed'
                                  : isSelected
                                  ? 'bg-teal-50/90 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100 cursor-pointer'
                                  : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <Layers className="w-4 h-4 text-teal-600 shrink-0" />
                                  <p className="text-xs sm:text-sm font-bold">
                                    {grp.name}
                                  </p>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {grp.schedules
                                    .slice(0, 2)
                                    .map((sch) => `${sch.dayLabel} ${sch.timeLabel}`)
                                    .join(' · ')}{' '}
                                  · {grp.primaryLocation} · {grpStudentsCount} طالب
                                </p>
                              </div>
                              {!allowed ? (
                                <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                                  <Lock className="w-3 h-3" />
                                  <span>غير مصرح</span>
                                </span>
                              ) : (
                                isSelected && (
                                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                                )
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Group Fixed Schedules + Date-Only Selection */}
                  {selectedGroupObj && (
                    <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="space-y-1.5">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          مواعيد المجموعة الثابتة (تُضبط الساعة والمكان تلقائيًا):
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {selectedGroupObj.schedules.slice(0, 2).map((sch) => (
                            <div
                              key={sch.id}
                              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                            >
                              <Clock className="w-3.5 h-3.5 text-teal-600" />
                              <span>
                                {sch.dayLabel} · {sch.timeLabel}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {sch.locationLabel || selectedGroupObj.primaryLocation}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {upcomingChoices.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                            اختر تاريخ الحصة من المواعيد القادمة:
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {upcomingChoices.slice(0, 4).map((choice) => {
                              const isPicked = selectedDateYmd === choice.ymd;
                              return (
                                <button
                                  key={choice.ymd}
                                  type="button"
                                  onClick={() => {
                                    setWizardScopeError('');
                                    setSelectedDateYmd(choice.ymd);
                                    setScheduledAtIso(choice.scheduledAtIso);
                                    setScheduleId(choice.schedule.id);
                                    setCenterLocation(choice.locationLabel);
                                  }}
                                  className={`p-3 rounded-xl border text-right text-xs transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                    isPicked
                                      ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100 font-bold'
                                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <div className="space-y-0.5">
                                    <p className="font-bold">{choice.arabicDateLabel}</p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {choice.schedule.timeLabel} · {choice.locationLabel}
                                    </p>
                                  </div>
                                  {isPicked && (
                                    <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          أو حدد تاريخ الحصة (اليوم فقط):
                        </label>
                        <input
                          type="date"
                          value={selectedDateYmd}
                          onChange={(e) => {
                            const ymd = e.target.value;
                            setSelectedDateYmd(ymd);
                            const matched = matchGroupScheduleForDate(
                              selectedGroupObj,
                              ymd
                            );
                            if (matched) {
                              setWizardScopeError('');
                              setScheduledAtIso(matched.scheduledAtIso);
                              setScheduleId(matched.schedule.id);
                              setCenterLocation(matched.locationLabel);
                            } else if (
                              selectedGroupObj &&
                              selectedGroupObj.schedules.length === 0 &&
                              ymd
                            ) {
                              setWizardScopeError('');
                              setScheduledAtIso(
                                new Date(`${ymd}T16:00:00`).toISOString()
                              );
                            }
                          }}
                          className={`w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs font-semibold focus:outline-none ${
                            dateMatchesSchedule
                              ? 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                              : 'border-rose-400 dark:border-rose-700'
                          }`}
                        />
                        {!dateMatchesSchedule && (
                          <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                            التاريخ المختار لا يطابق أيام هذه المجموعة الثابتة (
                            {selectedGroupObj.schedules
                              .slice(0, 2)
                              .map((s) => s.dayLabel)
                              .join(' أو ')}
                            ).
                          </p>
                        )}
                      </div>

                      {matchedDateInfo && (
                        <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 font-bold text-teal-900 dark:text-teal-200">
                            <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                            <span>
                              {matchedDateInfo.arabicDateLabel} ·{' '}
                              {matchedDateInfo.schedule.timeLabel} · المكان:{' '}
                              {matchedDateInfo.locationLabel}
                            </span>
                          </div>
                          <span className="font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            <span>{linkedStudentsForWizard.length} طالب</span>
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* STEP 4: اختيار نوع الفرع */}
            {wizardStep === 'branch' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ٤ من ١١ · {selectedGradeObj?.shortTitle}
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    اختيار نوع الفرع
                  </h1>
                </div>

                <div className="space-y-2.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    فرع اللغة العربية:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {ARABIC_BRANCHES.map((b) => {
                      const isSelected = branch === b;
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setBranch(b)}
                          className={`h-12 px-3 rounded-2xl border text-xs sm:text-sm font-bold transition-all flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'bg-teal-700 border-teal-700 text-white shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <span>{b}</span>
                          {isSelected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    طبيعة الحصة (اختياري):
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SESSION_TYPES.map((t) => {
                      const isSelected = sessionType === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSessionType(t.id)}
                          className={`p-3 rounded-2xl border text-right transition-all flex items-center justify-between gap-2 cursor-pointer ${
                            isSelected
                              ? 'bg-teal-50/90 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100'
                              : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-bold">{t.title}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              {t.subtitle}
                            </p>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: عنوان الدرس في صفحة مستقلة */}
            {wizardStep === 'title' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ٥ من ١١ · فرع «{branch}» · الحصة رقم {autoOrderNumber}
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    عنوان درس الحصة
                  </h1>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    عنوان الدرس:
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`مثال: إعمال اسم الفاعل وصيغ المبالغة (${branch})`}
                    className="w-full h-12 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                  />
                </div>
              </div>
            )}

            {/* STEP 6: رسالة المدرس في صفحة مستقلة */}
            {wizardStep === 'teacher_message' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ٦ من ١١ · رسالة المدرس
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    رسالة وتوجيهات المدرس للطلاب
                  </h1>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      نص رسالة وتوجيهات الحصة:
                    </label>
                    <textarea
                      rows={6}
                      value={teacherMessage}
                      onChange={(e) => setTeacherMessage(e.target.value)}
                      placeholder="اكتب الرسالة والتوجيهات التي ستظهر للطلاب قبل الحصة..."
                      className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 7: رفع ملفات الحصة (PDF شرح الحصة + سبورة الحصة PDF) */}
            {wizardStep === 'files' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ٧ من ١١ · ملفات الحصة
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    ملفات الحصة (PDF الشرح + سبورة الحصة PDF)
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ارفع ملف شرح الدرس، وملف سبورة الحصة (يمكنك رفعه كـ PDF جاهز أو إنشاء ملف PDF من صور السبورة الملتقطة).
                  </p>
                </div>

                {/* Main PDF */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      ١. ملف شرح الحصة الأساسي (PDF)
                    </span>
                    <input
                      ref={mainPdfInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadPdfFile(file, 'main');
                      }}
                    />
                    <button
                      type="button"
                      disabled={isUploadingMainPdf}
                      onClick={() => mainPdfInputRef.current?.click()}
                      className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {isUploadingMainPdf ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>رفع PDF الشرح من الجهاز</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    value={pdfTitle}
                    onChange={(e) => setPdfTitle(e.target.value)}
                    placeholder="اسم ملف شرح الحصة (مثال: ملزمة شرح الدرس كاملًا)"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={pdfUrl}
                    onChange={(e) => setPdfUrl(e.target.value)}
                    placeholder="رابط ملف الشرح (يُملأ تلقائيًا عند الرفع من الجهاز)"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                {/* Blackboard PDF (سبورة الحصة) */}
                <div className="p-4 rounded-2xl bg-teal-50/50 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/70 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-teal-900 dark:text-teal-200 block">
                        ٢. ملف سبورة الحصة (PDF)
                      </span>
                      <span className="text-[11px] text-teal-700 dark:text-teal-400">
                        مخططات وخرائط السبورة المكتوبة بخط اليد وصور الشرح الفعلي
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Button: إنشاء ملف جديد من سبورة الحصة */}
                      <button
                        type="button"
                        onClick={() => setViewMode('blackboard_creator')}
                        className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        <span>إنشاء PDF من صور سبورة الحصة</span>
                      </button>

                      {/* Button: رفع PDF جاهز */}
                      <input
                        ref={supportPdfInputRef}
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadPdfFile(file, 'support');
                        }}
                      />
                      <button
                        type="button"
                        disabled={isUploadingSupportPdf}
                        onClick={() => supportPdfInputRef.current?.click()}
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isUploadingSupportPdf ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>رفع PDF جاهز للسبورة</span>
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={supportPdfTitle}
                    onChange={(e) => setSupportPdfTitle(e.target.value)}
                    placeholder="اسم ملف سبورة الحصة (مثال: سبورة الحصة — شرح الدرس)"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={supportPdfUrl}
                    onChange={(e) => setSupportPdfUrl(e.target.value)}
                    placeholder="رابط ملف سبورة الحصة (يُملأ تلقائيًا عند الإنشاء أو الرفع)"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>
            )}

            {/* STEP 8: المساعد الذكي الخاص بالحصة (استحضار الشرح والتدريب) */}
            {wizardStep === 'ai_assistant' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                      الخطوة ٨ من ١١ · تدريب المساعد الذكي للحصة
                    </span>
                    <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      استحضار الشرح وتدريب الذكاء الاصطناعي
                    </h1>
                  </div>

                  {/* Button: استحضار الشرح (صفحة كاملة) */}
                  <button
                    type="button"
                    onClick={() => setViewMode('extractor_page')}
                    className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-teal-600 to-emerald-600 hover:opacity-95 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>استحضار الشرح من كتاب المنهج</span>
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      نص الشرح الكامل لتدريب الذكاء الاصطناعي على الحصة:
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const text = await navigator.clipboard?.readText();
                          if (text) {
                            setWizardAiPrompt(text);
                            setStatusBanner({
                              type: 'success',
                              message: 'تم لصق النص من الحافظة بنجاح!',
                            });
                          }
                        } catch {
                          setStatusBanner({
                            type: 'error',
                            message: 'يرجى لصق النص يدويًا بالضغط على زر الفأرة الأيمن أو Ctrl+V',
                          });
                        }
                      }}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      لصق من الحافظة
                    </button>
                  </div>

                  <textarea
                    rows={8}
                    value={wizardAiPrompt}
                    onChange={(e) => setWizardAiPrompt(e.target.value)}
                    placeholder="الصق هنا شرح الدرس والقواعد وأفكار المتفوقين أو الوصف المستحضر من كتاب المنهج..."
                    className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 font-mono leading-relaxed"
                  />
                </div>
              </div>
            )}

            {/* STEP 9: تدريبات الحصة التفاعلية (يدوي بدون توليد ذكاء اصطناعي) */}
            {wizardStep === 'drills' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                      الخطوة ٩ من ١١ · تدريبات الحصة
                    </span>
                    <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      تدريبات الحصة التفاعلية
                    </h1>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setSessionQuestions((prev) => [
                        ...prev,
                        {
                          id: `sq-${Date.now()}-${prev.length + 1}`,
                          questionType: 'mcq',
                          question: '',
                          options: ['', '', '', ''],
                          correctIndex: 0,
                          explanation: '',
                          modelAnswer: '',
                        },
                      ])
                    }
                    className="h-9 px-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة سؤال</span>
                  </button>
                </div>

                {/* Questions List */}
                <div className="space-y-3 max-h-[450px] overflow-y-auto pr-1">
                  {sessionQuestions.map((q, idx) => {
                    const qType = q.questionType || 'mcq';
                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                              السؤال {idx + 1}
                            </span>
                            <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 text-[11px] font-bold">
                              <button
                                type="button"
                                onClick={() =>
                                  setSessionQuestions((prev) =>
                                    prev.map((item) =>
                                      item.id === q.id
                                        ? { ...item, questionType: 'mcq' }
                                        : item
                                    )
                                  )
                                }
                                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                  qType === 'mcq'
                                    ? 'bg-teal-700 text-white'
                                    : 'text-slate-500'
                                }`}
                              >
                                اختياري
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSessionQuestions((prev) =>
                                    prev.map((item) =>
                                      item.id === q.id
                                        ? { ...item, questionType: 'essay' }
                                        : item
                                    )
                                  )
                                }
                                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                  qType === 'essay'
                                    ? 'bg-teal-700 text-white'
                                    : 'text-slate-500'
                                }`}
                              >
                                مقالي
                              </button>
                            </div>
                          </div>

                          {sessionQuestions.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSessionQuestions((prev) =>
                                  prev.filter((item) => item.id !== q.id)
                                )
                              }
                              className="text-xs text-rose-600 hover:underline cursor-pointer"
                            >
                              حذف السؤال
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          value={q.question}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSessionQuestions((prev) =>
                              prev.map((item) =>
                                item.id === q.id
                                  ? { ...item, question: val }
                                  : item
                              )
                            );
                          }}
                          placeholder="نص السؤال..."
                          className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        />

                        {qType === 'mcq' ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, optIdx) => (
                              <div key={optIdx} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={`correct-${q.id}`}
                                  checked={q.correctIndex === optIdx}
                                  onChange={() =>
                                    setSessionQuestions((prev) =>
                                      prev.map((item) =>
                                        item.id === q.id
                                          ? { ...item, correctIndex: optIdx }
                                          : item
                                      )
                                    )
                                  }
                                  className="accent-teal-600 cursor-pointer"
                                />
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSessionQuestions((prev) =>
                                      prev.map((item) => {
                                        if (item.id !== q.id) return item;
                                        const nextOpts = [...item.options] as [
                                          string,
                                          string,
                                          string,
                                          string,
                                        ];
                                        nextOpts[optIdx] = val;
                                        return { ...item, options: nextOpts };
                                      })
                                    );
                                  }}
                                  placeholder={`الاختيار ${optIdx + 1}`}
                                  className="flex-1 h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                                />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <textarea
                            rows={2}
                            value={q.modelAnswer || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSessionQuestions((prev) =>
                                prev.map((item) =>
                                  item.id === q.id
                                    ? { ...item, modelAnswer: val }
                                    : item
                                )
                              );
                            }}
                            placeholder="الإجابة النموذجية للمقالي (اختياري)..."
                            className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 10: واجب الحصة */}
            {wizardStep === 'homework' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ١٠ من ١١ · واجب الحصة
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    إضافة واجب الحصة
                  </h1>
                </div>

                {wizardScopeError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{wizardScopeError}</span>
                  </div>
                )}

                {/* Automatic Next-Session Delivery Banner */}
                <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 flex items-center gap-2.5 text-xs">
                  <Calendar className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">
                      موعد تسليم الواجب تلقائيًا:{' '}
                    </span>
                    <span className="font-bold text-teal-900 dark:text-teal-200">
                      {computeNextSessionDeliveryDisplay(
                        selectedGroupObj,
                        selectedDateYmd || scheduledAtIso
                      )}
                    </span>
                  </div>
                </div>

                {attachedHomeworkDraft ? (
                  <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>تم إرفاق واجب بالحصة</span>
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {attachedHomeworkDraft.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {attachedHomeworkDraft.submissionMode === 'paper_and_online'
                            ? 'ورقي + أونلاين'
                            : 'أونلاين فقط'}{' '}
                          · {attachedHomeworkDraft.questions.filter((q) => q.question.trim()).length} سؤال ·{' '}
                          {attachedHomeworkDraft.dueDateText}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setViewMode('homework_creator')}
                        className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-teal-600" />
                        <span>تعديل الواجب</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAttachedHomeworkDraft(null);
                          setHomeworkChoice(null);
                        }}
                        className="h-9 px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>إزالة الواجب</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs">
                        <ClipboardList className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          لم يُضف واجب لهذه الحصة بعد
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWizardScopeError('');
                          setViewMode('homework_creator');
                        }}
                        className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-4 h-4" />
                        <span>إضافة واجب إلى الحصة</span>
                      </button>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        هل تريد حفظ الحصة بدون واجب؟
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setWizardScopeError('');
                            setHomeworkChoice('no_homework_wanted');
                          }}
                          className={`p-3.5 rounded-2xl border-2 text-right transition-all flex items-start justify-between gap-2 cursor-pointer ${
                            homeworkChoice === 'no_homework_wanted'
                              ? 'bg-teal-50/90 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100'
                              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="space-y-1">
                            <p className="text-xs font-bold">
                              أنا لا أريد واجب لهذه الحصة
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              لن تظهر الحصة ضمن الحصص الناقصة في قسم الواجبات
                            </p>
                          </div>
                          {homeworkChoice === 'no_homework_wanted' && (
                            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setWizardScopeError('');
                            setHomeworkChoice('add_later');
                          }}
                          className={`p-3.5 rounded-2xl border-2 text-right transition-all flex items-start justify-between gap-2 cursor-pointer ${
                            homeworkChoice === 'add_later'
                              ? 'bg-teal-50/90 dark:bg-teal-950/70 border-teal-600 text-teal-950 dark:text-teal-100'
                              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="space-y-1">
                            <p className="text-xs font-bold">سأضيف الواجب لاحقًا</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              ستظهر الحصة في قسم «ناقص» بالواجبات حتى تتم إضافته
                            </p>
                          </div>
                          {homeworkChoice === 'add_later' && (
                            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 11: معاينة الحصة وحفظها */}
            {wizardStep === 'review' && (
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xs">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                    الخطوة ١١ من ١١ · المراجعة والحفظ
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    معاينة بيانات الحصة قبل النشر
                  </h1>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400">المرحلة والسنة الدراسية: </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {selectedStageObj?.title} — {selectedGradeObj?.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardStep('grade')}
                      className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                    >
                      تعديل
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400">المجموعة والموعد: </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {selectedGroupObj?.name || 'المجموعة'} ·{' '}
                        {selectedDateYmd
                          ? formatArabicDateOnly(selectedDateYmd)
                          : formatScheduledDateTimeArabic(scheduledAtIso)}{' '}
                        ({centerLocation || 'السنتر الرئيسي'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardStep('schedule')}
                      className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                    >
                      تعديل
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400">الفرع والدرس: </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {branch} ({sessionType}) · {title || `الحصة رقم ${autoOrderNumber}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardStep('title')}
                      className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                    >
                      تعديل
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400">الملفات والتدريبات: </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {pdfUrl ? 'ملف الشرح مرفوع' : 'ملف الشرح الافتراضي'} ·{' '}
                        {sessionQuestions.filter((q) => q.question.trim()).length} سؤال تدريبي ·{' '}
                        {linkedStudentsForWizard.length} طالب
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardStep('drills')}
                      className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                    >
                      تعديل
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400">واجب الحصة: </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {attachedHomeworkDraft
                          ? `${attachedHomeworkDraft.title} (${
                              attachedHomeworkDraft.submissionMode === 'paper_and_online'
                                ? 'ورقي + أونلاين'
                                : 'أونلاين فقط'
                            })`
                          : homeworkChoice === 'no_homework_wanted'
                          ? 'بدون واجب لهذه الحصة'
                          : 'سيُضاف الواجب لاحقًا'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardStep('homework')}
                      className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                    >
                      تعديل
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Step Navigation Action */}
          <div className="pt-2">
            {nextStep ? (
              <button
                type="button"
                onClick={() => {
                  if (wizardStep === 'stage' && !isStageAllowed(selectedStageId)) {
                    setWizardScopeError('غير مصرح لك بالوصول إلى هذه المرحلة');
                    return;
                  }
                  if (wizardStep === 'grade' && !isGradeAllowed(selectedGradeId)) {
                    setWizardScopeError('غير مصرح لك بالوصول إلى هذه السنة الدراسية');
                    return;
                  }
                  if (wizardStep === 'schedule') {
                    if (
                      scope &&
                      !scope.unrestricted &&
                      (!selectedGroupId || !isGroupAllowed(selectedGroupId))
                    ) {
                      setWizardScopeError('غير مصرح لك بالوصول إلى هذه المجموعة');
                      return;
                    }
                    if (
                      selectedGroupObj &&
                      selectedGroupObj.schedules.length > 0 &&
                      (!selectedDateYmd ||
                        !matchGroupScheduleForDate(selectedGroupObj, selectedDateYmd))
                    ) {
                      setWizardScopeError(
                        'يرجى اختيار تاريخ يطابق أحد مواعيد المجموعة الثابتة'
                      );
                      return;
                    }
                  }
                  if (
                    wizardStep === 'homework' &&
                    !attachedHomeworkDraft &&
                    homeworkChoice !== 'no_homework_wanted' &&
                    homeworkChoice !== 'add_later'
                  ) {
                    setWizardScopeError(
                      'يرجى إضافة واجب إلى الحصة أو اختيار أحد خيارات المتابعة بدون واجب'
                    );
                    return;
                  }
                  setWizardScopeError('');
                  setWizardStep(nextStep);
                }}
                className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm sm:text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>التالي</span>
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSaveSession}
                className="min-h-[52px] w-full rounded-2xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-bold text-sm sm:text-base shadow-xs active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جاري حفظ الحصة...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {editingSessionId ? 'حفظ تعديلات الحصة' : 'حفظ ونشر الحصة'}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // VIEW MODE 3: MAIN SESSIONS PAGE IN CONTROL PANEL
  // Top bar: Back button + "إضافة حصة جديدة" button (Smart assistant removed)
  // ==========================================================================
  return (
    <div
      dir="rtl"
      className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 sm:px-6 pt-4 pb-12"
    >
      <div className="max-w-4xl mx-auto space-y-4">
        {/* 1. الشريط العلوي: زر رجوع + زر إضافة حصة جديدة */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToAdminHome}
              aria-label="رجوع"
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              الحصص ({filteredSessions.length})
            </h1>
          </div>

          <button
            type="button"
            onClick={() => handleStartCreateSession()}
            className="h-11 px-5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة حصة جديدة</span>
          </button>
        </div>

        {/* 2. الفلاتر والبحث */}
        <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {/* Stage Filter */}
            <select
              value={filterStageId}
              onChange={(e) => {
                setFilterStageId(e.target.value);
                setFilterGradeId('all');
                setFilterGroupId('all');
              }}
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="all">كل المراحل المصرح بها</option>
              {resolvedStages
                .filter((st) => isStageAllowed(st.id))
                .map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.title}
                  </option>
                ))}
            </select>

            {/* Grade Filter */}
            <select
              value={filterGradeId}
              onChange={(e) => {
                setFilterGradeId(e.target.value);
                setFilterGroupId('all');
              }}
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="all">كل السنوات المصرح بها</option>
              {allGrades
                .filter((g) => {
                  if (!isGradeAllowed(g.id)) return false;
                  if (filterStageId === 'all') return true;
                  const st = resolvedStages.find((s) => s.id === filterStageId);
                  return st ? st.grades.some((gr: GradeConfig) => gr.id === g.id) : true;
                })
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
            </select>

            {/* Group Filter */}
            <select
              value={filterGroupId}
              onChange={(e) => setFilterGroupId(e.target.value)}
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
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

            {/* Branch Filter */}
            <select
              value={filterBranch}
              onChange={(e) => setFilterBranch(e.target.value)}
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="all">كل فروع المادة</option>
              {ARABIC_BRANCHES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            {/* Search Input */}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بعنوان الحصة..."
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>

        {statusBanner && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <span>{statusBanner.message}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}

        {/* Reschedule Modal Inline if open */}
        {rescheduleTarget && (() => {
          const rGrp = groups.find((gr) => gr.id === rescheduleGroupId) || null;
          const rMatched = rescheduleDateYmd
            ? matchGroupScheduleForDate(rGrp, rescheduleDateYmd)
            : null;
          return (
            <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-600/80 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  تغيير المجموعة / التاريخ: «{rescheduleTarget.title}»
                </p>
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={rescheduleGroupId}
                  onChange={(e) => {
                    const gid = e.target.value;
                    setRescheduleGroupId(gid);
                    const found = groups.find((gr) => gr.id === gid);
                    if (found) {
                      const up = getUpcomingDatesForGroup(found, 2);
                      if (up[0]) setRescheduleDateYmd(up[0].ymd);
                    }
                  }}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <option value="">اختر المجموعة</option>
                  {groups
                    .filter((gr) => gr.gradeId === rescheduleTarget.gradeId)
                    .map((gr) => (
                      <option key={gr.id} value={gr.id}>
                        {gr.name}
                      </option>
                    ))}
                </select>

                <input
                  type="date"
                  value={rescheduleDateYmd}
                  onChange={(e) => setRescheduleDateYmd(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              {rMatched && (
                <p className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                  {rMatched.arabicDateLabel} · {rMatched.schedule.timeLabel} · {rMatched.locationLabel}
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSaveReschedule}
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
                >
                  حفظ التعديل
                </button>
              </div>
            </div>
          );
        })()}

        {/* 3. الحصص في كروت تحت الفلاتر */}
        {filteredSessions.length === 0 ? (
          <div className="p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center space-y-3">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              لا توجد حصص مطابقة للفلاتر المحددة
            </p>
            <button
              type="button"
              onClick={() => handleStartCreateSession()}
              className="h-10 px-5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة حصة جديدة</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredSessions.map((session) => {
              const autoStatus = getSessionAutoScheduleStatus(session, slots);
              const gradeObj = allGrades.find((g) => g.id === session.gradeId);
              const groupObj = groups.find((gr) => gr.id === session.groupId);
              const linkedStudents = getStudentsLinkedToSession(
                session,
                students
              );
              const hasLinkedHw = assignments.some(
                (a) => a.sessionId === session.id || a.id === session.linkedAssignmentId
              );

              return (
                <div
                  key={session.id}
                  className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 text-xs font-bold">
                          الحصة {session.orderNumber}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold">
                          {session.branch}
                        </span>
                        {gradeObj && (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[11px] font-semibold">
                            {gradeObj.shortTitle}
                          </span>
                        )}
                        {groupObj && (
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                            {groupObj.name}
                          </span>
                        )}
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          autoStatus.isEnded
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            : autoStatus.status === 'active'
                            ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300'
                        }`}
                      >
                        {autoStatus.badgeLabel}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {session.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        الموعد: {autoStatus.scheduledDisplay} · المكان:{' '}
                        {session.centerLocation || 'السنتر الرئيسي'} ·{' '}
                        {linkedStudents.length} طالب
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        {hasLinkedHw ? (
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 text-[11px] font-bold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>الواجب مرفق</span>
                          </span>
                        ) : session.homeworkStatus === 'no_homework_wanted' ? (
                          <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                            بدون واجب
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80 text-[11px] font-bold">
                            بانتظار إضافة واجب
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewSession(session);
                          setViewMode('preview');
                        }}
                        className="h-8 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>فتح الحصة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEditSession(session)}
                        className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(session);
                          setRescheduleGroupId(session.groupId || '');
                          const dt = session.scheduledAtIso
                            ? new Date(session.scheduledAtIso)
                            : new Date();
                          setRescheduleDateYmd(
                            !isNaN(dt.getTime()) ? toLocalYmd(dt) : toLocalYmd(new Date())
                          );
                        }}
                        className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>ترحيل</span>
                      </button>
                    </div>

                    {confirmDeleteId === session.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteSession(session)}
                          className="h-8 px-2.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          تأكيد الحذف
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
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(session.id)}
                        className="h-8 w-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                        title="حذف الحصة"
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
    </div>
  );
};
