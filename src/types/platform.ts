export type ThemeMode = 'light' | 'dark';

export type AttendanceType = 'in_person' | 'online_only';

export type AccountStatus = 'pending_approval' | 'approved' | 'rejected';

export type MainTabId = 'home' | 'learning' | 'trainings' | 'forum' | 'account';

export type Gender = 'male' | 'female';

export type DayOfWeekId =
  | 'friday'
  | 'saturday'
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday';

export interface GroupMeetingSchedule {
  id: string;
  dayId: DayOfWeekId;
  dayLabel: string;
  timeLabel: string;
  locationLabel: string;
}

export interface ClassGroup {
  id: string;
  name: string;
  stageId: string;
  gradeId: string;
  primaryLocation: string;
  sessionsPerWeek: 1 | 2;
  schedules: GroupMeetingSchedule[];
  maxCapacity?: number;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ClassSessionSlot {
  id: string;
  gradeId: string;
  dayId: DayOfWeekId;
  dayLabel: string;
  timeLabel: string;
  locationLabel: string;
  sessionTitle: string;
}

export interface StudyDurationConfig {
  newLessonDayMinutes: number;
  postClassReviewMinutes: number;
  reviewDayMinutes: number;
  practiceDayMinutes: number;
  preparationDayMinutes: number;
}

export interface GradeConfig {
  id: string;
  stageId: string;
  title: string;
  shortTitle: string;
  description: string;
  isActive: boolean;
  monthlyFeeEGP: number;
  allowedWeeklySessionsCounts: (1 | 2)[];
  availableSessionSlots: ClassSessionSlot[];
  defaultOnlineSessionDays: DayOfWeekId[];
  defaultQuestionsPerLesson: number;
  defaultCumulativeExamQuestions: number;
}

export interface StageConfig {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  isActive: boolean;
  grades: GradeConfig[];
}

export interface PlatformPaymentSettings {
  enabledGlobally: boolean;
  requireForOnlineStudents: boolean;
  requireForInPersonStudents: boolean;
}

export interface PlatformConfig {
  platformName: string;
  teacherName: string;
  stages: StageConfig[];
  paymentSettings: PlatformPaymentSettings;
  studyDurationConfig: StudyDurationConfig;
  homeSmartQuestions: string[];
  aiEndpointConfig: {
    model: string;
    endpointUrl: string;
  };
}

export type EducationalStage = StageConfig;

export interface WeeklyTaskItem {
  id: string;
  title: string;
  subject?: string;
  branch?: string;
  type: 'lesson' | 'review' | 'practice' | 'assignment' | 'prep' | 'tutoring' | 'exam';
  timeLabel?: string;
  startHour24?: number;
  startMinute?: number;
  durationMinutes: number;
  notes?: string;
  reminderEnabled?: boolean;
  reminderTime?: string;
  isCompleted?: boolean;
  isPrivateLesson?: boolean;
  isCarriedOver?: boolean;
  carriedFromDayLabel?: string;
  linkedSessionId?: string;
  linkedAssignmentId?: string;
  linkedExamId?: string;
  questionsQuotaLabel?: string;
  targetTab: MainTabId;
}

export interface PrivateTutoringLesson {
  id: string;
  subject: string;
  dayId: DayOfWeekId;
  dayLabel: string;
  startTimeLabel: string;
  startHour24: number;
  startMinute: number;
}

export interface WeeklyDayPlan {
  dayId: DayOfWeekId;
  dayLabel: string;
  isSessionDay: boolean;
  sessionSlot?: ClassSessionSlot;
  tasks: WeeklyTaskItem[];
  totalSuggestedMinutes: number;
}

export interface StudentPlan {
  isCompleted: boolean;
  weeklySessionsCount: 1 | 2;
  selectedSlotIds: string[];
  groupId?: string;
  generatedAt?: string;
  customSubjects?: string[];
  privateLessonsPrompt?: string;
  privateLessons?: PrivateTutoringLesson[];
  aiNotes?: string;
  notificationsEnabled?: boolean;
  weeklySchedule: WeeklyDayPlan[];
}

export interface StudentPrivacySettings {
  postAnonymouslyByDefault: boolean;
  showAutoAchievementsInForum: boolean;
  hidePhoneInPublicLink: boolean;
}

export interface StudentProfile {
  id: string;
  fullName: string;
  gender: Gender;
  phone: string;
  parentPhone: string;
  attendanceType: AttendanceType;
  stageId: string;
  gradeId: string;
  groupId?: string;
  sessionSlotId?: string;
  avatarUrl?: string;
  avatarMeta?: string;
  bio?: string;
  accountStatus: AccountStatus;
  rejectionReason?: string;
  subscriptionPaid?: boolean;
  subscriptionExpiresAt?: string;
  subscriptionStartsAt?: string;
  paymentMethod?: string;
  paymentReference?: string;
  joinedAt: string;
  lastActiveAt: string;
  privacySettings: StudentPrivacySettings;
}

export interface ClassSessionRecord {
  id: string;
  stageId?: string;
  gradeId: string;
  groupId?: string;
  slotId?: string;
  scheduleId?: string;
  scheduledAtIso?: string;
  sessionType?: string;
  autoNextInSequence?: boolean;
  homeworkStatus?: 'attached' | 'no_homework_wanted' | 'add_later';
  linkedAssignmentId?: string;
  attendanceTaken?: boolean;
  orderNumber: number;
  title: string;
  dateText: string;
  branch: string;
  pdfTitle: string;
  pdfUrl?: string;
  pdfMeta?: string;
  pdfExtractedText?: string;
  supportPdfTitle?: string;
  supportPdfUrl?: string;
  supportPdfMeta?: string;
  supportPdfExtractedText?: string;
  sessionState?: 'old' | 'current' | 'upcoming';
  dayAndTimeText?: string;
  centerLocation?: string;
  teacherMessage?: string;
  aiTeacherExplanation?: string;
  lessonSummary: string;
  keyRules?: string[];
  electronicDrillsCount: number;
  isCompleted: boolean;
  sessionQuestions?: {
    id: string;
    questionType?: 'mcq' | 'essay';
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    modelAnswer?: string;
  }[];
}

export interface LessonItem {
  id: string;
  gradeId: string;
  unitTitle: string;
  title: string;
  branch: 'النحو' | 'البلاغة' | 'الأدب' | 'النصوص' | 'القراءة' | 'الإملاء والقصّة';
  readingTimeMinutes: number;
  progressPercent: number;
  isCompleted: boolean;
  needsReview?: boolean;
  summary: string;
  keyRules: string[];
  examples: { sentence: string; parsingOrNote: string }[];
}

export interface BookletItem {
  id: string;
  gradeId: string;
  title: string;
  branch: string;
  pagesCount: number;
  fileSize: string;
  updatedDate: string;
  highlights: string[];
}

export interface AssignmentItem {
  id: string;
  gradeId: string;
  groupId?: string;
  sessionId?: string;
  lessonId?: string;
  lessonTitle: string;
  title: string;
  description?: string;
  submissionMode?: 'paper_and_online' | 'online_only';
  deliveryStatus?: 'pending' | 'delivered';
  deliveredAt?: string;
  totalScore?: number;
  branch: string;
  questionsCount: number;
  dueDateText: string;
  suggestedDurationMinutes: number;
  status: 'new' | 'completed' | 'overdue';
  scorePercent?: number;
  scoreText?: string;
  fileUrl?: string;
  fileMeta?: string;
  sampleQuestions: {
    id: string;
    questionType?: 'mcq' | 'essay';
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    modelAnswer?: string;
  }[];
}

export interface ExamResultRecord {
  id: string;
  studentId: string;
  studentName?: string;
  examId: string;
  examTitle?: string;
  scoreCount: number;
  totalCount: number;
  scorePercent: number;
  scoreLabel: string;
  submittedAt: string;
}

export interface AttendanceRecordItem {
  id: string;
  studentId: string;
  studentName?: string;
  sessionTitle: string;
  dateText: string;
  status: 'present' | 'absent' | 'excused';
  createdAt: string;
}

export interface ExamItem {
  id: string;
  gradeId: string;
  groupId?: string;
  sessionNumber?: number;
  title: string;
  branch: string;
  isCumulative?: boolean;
  durationMinutes: number;
  questionsCount: number;
  status: 'available' | 'upcoming' | 'completed';
  scheduledDate: string;
  scoreCount?: number;
  totalCount?: number;
  scorePercent?: number;
  scoreLabel?: string;
  sampleQuestions: {
    id: string;
    questionType?: 'mcq' | 'essay';
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    modelAnswer?: string;
  }[];
}

export type TrainingBranchTab =
  | 'المنهج'
  | 'النحو'
  | 'القراءة'
  | 'البلاغة'
  | 'الإملاء والقصّة';

export type CurriculumNodeStatus = 'completed' | 'in_progress' | 'not_started';

export interface CurriculumMapNode {
  id: string;
  gradeId: string;
  groupId?: string;
  orderIndex: number;
  nodeType: 'lesson' | 'cumulative_exam';
  title: string;
  subtitle: string;
  branch: Exclude<TrainingBranchTab, 'المنهج'> | 'شامل';
  status: CurriculumNodeStatus;
  questionsCount: number;
  completedQuestionsCount: number;
  sampleQuestions: {
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
}

export interface TrainingProgressSummary {
  totalExercisesSolved: number;
  commitmentRatePercent: number;
  weeklyCompletedCount: number;
  weeklyPostponedCount: number;
  weeklyCompletionPercent: number;
}

export interface TeacherMessageReply {
  id: string;
  authorName: string;
  isAnonymous: boolean;
  content: string;
  createdAt: string;
}

export interface TeacherMessageComment {
  id: string;
  authorName: string;
  isAnonymous: boolean;
  content: string;
  createdAt: string;
  replies: TeacherMessageReply[];
}

export interface TeacherMessage {
  id: string;
  gradeId: string | 'all';
  title: string;
  content: string;
  createdAt: string;
  isLatest?: boolean;
  commentsLocked?: boolean;
  reactions: Record<string, number>;
  myReaction?: string | null;
  comments: TeacherMessageComment[];
}

export interface PlatformNotification {
  id: string;
  type:
    | 'teacher_message'
    | 'new_assignment'
    | 'new_test'
    | 'test_result'
    | 'curriculum_update'
    | 'system';
  title: string;
  description: string;
  createdAt: string;
  isRead: boolean;
  targetTab?: MainTabId;
}

export type ForumVisibilityScope = 'public' | 'gender_private';

export interface ForumAttachment {
  type: 'link' | 'image' | 'video' | 'file';
  url: string;
  name: string;
  sizeBytes?: number;
}

export interface ForumCommentReply {
  id: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'assistant';
  isAnonymous?: boolean;
  content: string;
  createdAt: string;
}

export interface ForumComment {
  id: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'assistant';
  isAnonymous?: boolean;
  content: string;
  createdAt: string;
  replies: ForumCommentReply[];
}

export interface ForumPostItem {
  id: string;
  gradeId: string;
  visibilityScope: ForumVisibilityScope;
  authorGender: Gender;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'assistant';
  isAnonymous?: boolean;
  branch: 'النحو' | 'البلاغة' | 'الأدب' | 'النصوص' | 'عام';
  title: string;
  content: string;
  attachment?: ForumAttachment;
  createdAt: string;
  likesCount: number;
  isPinned?: boolean;
  comments: ForumComment[];
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  attachedFileName?: string;
  feedback?: 'like' | 'dislike' | null;
}

export interface AiConversation {
  id: string;
  studentId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  isArchived?: boolean;
  messages: AiChatMessage[];
}

export type DelegablePermissionKey =
  | 'sessions'
  | 'assignments'
  | 'trainings'
  | 'exams'
  | 'attendance'
  | 'access_and_payments';

export interface AdminPermissionGrant {
  id: string;
  section: DelegablePermissionKey;
  stageIds: string[];
  gradeIds: string[];
  groupIds: string[];
}
