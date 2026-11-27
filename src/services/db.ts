import {
  AccountStatus,
  AdminPermissionGrant,
  AiChatMessage,
  AiConversation,
  AssignmentItem,
  AttendanceRecordItem,
  AttendanceType,
  ClassGroup,
  ClassSessionRecord,
  ClassSessionSlot,
  CurriculumMapNode,
  CurriculumNodeStatus,
  DayOfWeekId,
  ExamItem,
  ExamResultRecord,
  ForumComment,
  ForumPostItem,
  ForumVisibilityScope,
  Gender,
  GroupMeetingSchedule,
  LessonItem,
  PlatformNotification,
  StudentPlan,
  StudentProfile,
  TeacherMessage,
  TeacherMessageComment,
  TrainingProgressSummary,
} from '../types/platform';
import {
  INITIAL_STUDENT_PLAN,
  INITIAL_TRAINING_PROGRESS,
} from '../data/mockPlatformData';

const API_URL = 'https://api-data-yahya.y55071271.workers.dev/db/3';

export async function query(sql: string, args: unknown[] = []) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sql,
      args,
    }),
  });

  return await response.json();
}

export async function queryRows<T = Record<string, any>>(
  sql: string,
  args: unknown[] = []
): Promise<T[]> {
  const raw = await query(sql, args);

  // Check for database error
  const firstResult = raw?.results?.[0];
  if (firstResult?.type === 'error') {
    throw new Error(firstResult.error?.message || 'Database query error');
  }

  const execResult = firstResult?.response?.result;
  if (execResult && Array.isArray(execResult.cols) && Array.isArray(execResult.rows)) {
    const colNames: string[] = execResult.cols.map((c: any) => c.name);
    return execResult.rows.map((rowArr: any[]) => {
      const obj: Record<string, any> = {};
      colNames.forEach((colName, idx) => {
        const cell = rowArr[idx];
        if (!cell || cell.type === 'null') {
          obj[colName] = null;
        } else if (cell.type === 'integer' || cell.type === 'float') {
          obj[colName] = Number(cell.value);
        } else {
          obj[colName] = cell.value !== undefined ? cell.value : cell;
        }
      });
      return obj as T;
    });
  }

  if (Array.isArray(raw?.rows)) {
    return raw.rows as T[];
  }
  if (Array.isArray(raw?.data)) {
    return raw.data as T[];
  }
  return [];
}

let schemaInitialized = false;
let schemaInitPromise: Promise<void> | null = null;

export async function initDatabaseSchema(): Promise<void> {
  if (schemaInitialized) return;
  if (schemaInitPromise) return schemaInitPromise;

  schemaInitPromise = (async () => {
    const statements = [
      `CREATE TABLE IF NOT EXISTS platform_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        gender TEXT NOT NULL,
        phone TEXT UNIQUE NOT NULL,
        parent_phone TEXT NOT NULL,
        password TEXT NOT NULL,
        attendance_type TEXT NOT NULL,
        stage_id TEXT NOT NULL,
        grade_id TEXT NOT NULL,
        avatar_url TEXT,
        avatar_meta TEXT,
        bio TEXT,
        account_status TEXT NOT NULL DEFAULT 'pending_approval',
        subscription_paid INTEGER DEFAULT 0,
        payment_method TEXT,
        payment_reference TEXT,
        privacy_settings TEXT,
        student_plan TEXT,
        joined_at TEXT NOT NULL,
        last_active_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS session_slots (
        id TEXT PRIMARY KEY,
        grade_id TEXT NOT NULL,
        day_id TEXT NOT NULL,
        day_label TEXT NOT NULL,
        time_label TEXT NOT NULL,
        location_label TEXT NOT NULL,
        session_title TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        grade_id TEXT NOT NULL,
        order_number INTEGER NOT NULL,
        title TEXT NOT NULL,
        date_text TEXT NOT NULL,
        branch TEXT NOT NULL,
        pdf_title TEXT,
        pdf_url TEXT,
        pdf_meta TEXT,
        lesson_summary TEXT,
        key_rules TEXT,
        electronic_drills_count INTEGER DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS student_session_progress (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'completed',
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS assignments (
        id TEXT PRIMARY KEY,
        grade_id TEXT NOT NULL,
        lesson_title TEXT NOT NULL,
        title TEXT NOT NULL,
        branch TEXT NOT NULL,
        due_date_text TEXT NOT NULL,
        suggested_duration_minutes INTEGER DEFAULT 30,
        questions_json TEXT NOT NULL,
        file_url TEXT,
        file_meta TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS student_assignments (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        assignment_id TEXT NOT NULL,
        status TEXT NOT NULL,
        score_percent INTEGER,
        score_text TEXT,
        submitted_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS exams (
        id TEXT PRIMARY KEY,
        grade_id TEXT NOT NULL,
        session_number INTEGER,
        title TEXT NOT NULL,
        branch TEXT NOT NULL,
        is_cumulative INTEGER DEFAULT 0,
        duration_minutes INTEGER DEFAULT 25,
        scheduled_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'available',
        questions_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS exam_results (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        exam_id TEXT NOT NULL,
        score_count INTEGER NOT NULL,
        total_count INTEGER NOT NULL,
        score_percent INTEGER NOT NULL,
        score_label TEXT NOT NULL,
        submitted_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS trainings (
        id TEXT PRIMARY KEY,
        grade_id TEXT NOT NULL,
        order_index INTEGER NOT NULL,
        node_type TEXT NOT NULL,
        title TEXT NOT NULL,
        subtitle TEXT,
        branch TEXT NOT NULL,
        questions_count INTEGER DEFAULT 100,
        questions_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS student_training_progress (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        training_id TEXT NOT NULL,
        status TEXT NOT NULL,
        completed_questions_count INTEGER DEFAULT 0,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS attendance_records (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        session_title TEXT NOT NULL,
        date_text TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS teacher_messages (
        id TEXT PRIMARY KEY,
        grade_id TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        comments_locked INTEGER DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS teacher_message_reactions (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        emoji TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS teacher_message_comments (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL,
        parent_comment_id TEXT,
        student_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        is_anonymous INTEGER DEFAULT 0,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS forum_posts (
        id TEXT PRIMARY KEY,
        grade_id TEXT NOT NULL,
        visibility_scope TEXT NOT NULL,
        author_gender TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_role TEXT NOT NULL,
        is_anonymous INTEGER DEFAULT 0,
        branch TEXT NOT NULL,
        title TEXT,
        content TEXT NOT NULL,
        attachment_json TEXT,
        created_at TEXT NOT NULL,
        likes_count INTEGER DEFAULT 0,
        is_pinned INTEGER DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS forum_comments (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL,
        parent_comment_id TEXT,
        author_name TEXT NOT NULL,
        author_role TEXT NOT NULL,
        is_anonymous INTEGER DEFAULT 0,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS teacher_account (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        password TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS ai_conversations (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        title TEXT NOT NULL,
        is_archived INTEGER DEFAULT 0,
        messages_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS payment_requests (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        student_name TEXT NOT NULL,
        student_phone TEXT NOT NULL,
        stage_id TEXT,
        grade_id TEXT,
        amount INTEGER NOT NULL,
        payment_method TEXT NOT NULL,
        sender_number TEXT NOT NULL,
        proof_image_url TEXT NOT NULL,
        proof_image_meta TEXT,
        status TEXT NOT NULL DEFAULT 'pending_review',
        rejection_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS platform_admins (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        job_title TEXT NOT NULL,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        is_super_admin INTEGER DEFAULT 0,
        permissions_json TEXT NOT NULL,
        permission_grants_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS class_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        stage_id TEXT NOT NULL,
        grade_id TEXT NOT NULL,
        primary_location TEXT NOT NULL,
        sessions_per_week INTEGER NOT NULL DEFAULT 1,
        schedules_json TEXT NOT NULL,
        max_capacity INTEGER,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT
      )`,
    ];

    for (const stmt of statements) {
      await query(stmt, []);
    }

    try {
      await query('ALTER TABLE students ADD COLUMN group_id TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE sessions ADD COLUMN group_id TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE assignments ADD COLUMN group_id TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE exams ADD COLUMN group_id TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE trainings ADD COLUMN group_id TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE platform_admins ADD COLUMN permission_grants_json TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE assignments ADD COLUMN session_id TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE assignments ADD COLUMN description TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE assignments ADD COLUMN submission_mode TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE assignments ADD COLUMN delivery_status TEXT');
    } catch {
      // ignore if column already exists
    }
    try {
      await query('ALTER TABLE assignments ADD COLUMN delivered_at TEXT');
    } catch {
      // ignore if column already exists
    }

    // Ensure all existing students are enrolled in their grade's default group
    try {
      await query("UPDATE students SET group_id = 'grp-sec1-a' WHERE (group_id IS NULL OR group_id = '') AND grade_id = 'sec-1'");
      await query("UPDATE students SET group_id = 'grp-sec2-a' WHERE (group_id IS NULL OR group_id = '') AND grade_id = 'sec-2'");
      await query("UPDATE students SET group_id = 'grp-sec3-a' WHERE (group_id IS NULL OR group_id = '') AND (grade_id = 'sec-3' OR grade_id IS NULL OR grade_id = '')");
      await query("UPDATE students SET group_id = 'grp-prep3-a' WHERE (group_id IS NULL OR group_id = '') AND grade_id = 'prep-3'");
    } catch {
      // ignore
    }

    try {
      const existingAdmins = await queryRows('SELECT id FROM platform_admins LIMIT 1');
      if (existingAdmins.length === 0) {
        await query(
          'INSERT INTO platform_admins (id, name, job_title, username, password, is_super_admin, permissions_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            'super-admin-1',
            'مستر حمادة معتوق',
            'المسؤول العام',
            'admin',
            'admin',
            1,
            JSON.stringify([
              'sessions',
              'assignments',
              'trainings',
              'exams',
              'attendance',
              'groups',
              'access_requests',
              'payment_requests',
              'settings',
              'admins',
            ]),
            new Date().toISOString(),
          ]
        );
      }
      const existingGate = await queryRows(
        'SELECT value FROM platform_settings WHERE key = ?',
        ['gate_security_code']
      );
      if (existingGate.length === 0) {
        await query(
          'INSERT INTO platform_settings (key, value) VALUES (?, ?)',
          ['gate_security_code', '123456']
        );
      }

      // Seed default class groups if empty
      const existingGroups = await queryRows('SELECT id FROM class_groups LIMIT 1');
      if (existingGroups.length === 0) {
        const defaultGroups = [
          {
            id: 'grp-sec1-a',
            name: 'مجموعة (أ) - السبت والثلاثاء',
            stage_id: 'secondary',
            grade_id: 'sec-1',
            primary_location: 'سنتر الأمل - قاعة 1',
            sessions_per_week: 2,
            schedules_json: JSON.stringify([
              { id: 'm1', dayId: 'saturday', dayLabel: 'السبت', timeLabel: '٠٤:٠٠ عصرًا', locationLabel: 'سنتر الأمل - قاعة 1' },
              { id: 'm2', dayId: 'tuesday', dayLabel: 'الثلاثاء', timeLabel: '٠٤:٠٠ عصرًا', locationLabel: 'سنتر الأمل - قاعة 1' }
            ]),
            max_capacity: 35,
            notes: 'مجموعة متميزة في التأسيس النحوي والبلاغي',
            created_at: new Date().toISOString(),
          },
          {
            id: 'grp-sec1-b',
            name: 'مجموعة (ب) - الأحد والأربعاء',
            stage_id: 'secondary',
            grade_id: 'sec-1',
            primary_location: 'سنتر الرواد - قاعة 2',
            sessions_per_week: 2,
            schedules_json: JSON.stringify([
              { id: 'm1', dayId: 'sunday', dayLabel: 'الأحد', timeLabel: '٠٥:٣٠ مساءً', locationLabel: 'سنتر الرواد - قاعة 2' },
              { id: 'm2', dayId: 'wednesday', dayLabel: 'الأربعاء', timeLabel: '٠٥:٣٠ مساءً', locationLabel: 'سنتر الرواد - قاعة 2' }
            ]),
            max_capacity: 30,
            notes: 'مجموعة مسائية',
            created_at: new Date().toISOString(),
          },
          {
            id: 'grp-sec2-a',
            name: 'مجموعة (أ) - الأحد والأربعاء',
            stage_id: 'secondary',
            grade_id: 'sec-2',
            primary_location: 'سنتر الأمل - قاعة 3',
            sessions_per_week: 2,
            schedules_json: JSON.stringify([
              { id: 'm1', dayId: 'sunday', dayLabel: 'الأحد', timeLabel: '٠٤:٠٠ عصرًا', locationLabel: 'سنتر الأمل - قاعة 3' },
              { id: 'm2', dayId: 'wednesday', dayLabel: 'الأربعاء', timeLabel: '٠٤:٠٠ عصرًا', locationLabel: 'سنتر الأمل - قاعة 3' }
            ]),
            max_capacity: 40,
            notes: 'تعميق القواعد النحوية والأساليب البلاغية',
            created_at: new Date().toISOString(),
          },
          {
            id: 'grp-sec2-b',
            name: 'مجموعة (ب) - الإثنين والخميس',
            stage_id: 'secondary',
            grade_id: 'sec-2',
            primary_location: 'سنتر النخبة - قاعة 1',
            sessions_per_week: 2,
            schedules_json: JSON.stringify([
              { id: 'm1', dayId: 'monday', dayLabel: 'الإثنين', timeLabel: '٠٦:٠٠ مساءً', locationLabel: 'سنتر النخبة - قاعة 1' },
              { id: 'm2', dayId: 'thursday', dayLabel: 'الخميس', timeLabel: '٠٦:٠٠ مساءً', locationLabel: 'سنتر النخبة - قاعة 1' }
            ]),
            max_capacity: 35,
            notes: 'مجموعة تطبيق متحرر مكثف',
            created_at: new Date().toISOString(),
          },
          {
            id: 'grp-sec3-a',
            name: 'المجموعة الذهبية (أ) - الجمعة والثلاثاء',
            stage_id: 'secondary',
            grade_id: 'sec-3',
            primary_location: 'سنتر الأمل - القاعة الكبرى',
            sessions_per_week: 2,
            schedules_json: JSON.stringify([
              { id: 'm1', dayId: 'friday', dayLabel: 'الجمعة', timeLabel: '٠٩:٠٠ صباحًا', locationLabel: 'سنتر الأمل - القاعة الكبرى' },
              { id: 'm2', dayId: 'tuesday', dayLabel: 'الثلاثاء', timeLabel: '٠٦:٠٠ مساءً', locationLabel: 'سنتر الأمل - القاعة الكبرى' }
            ]),
            max_capacity: 50,
            notes: 'إعداد شامل للثانوية العامة مع تدريبات أسبوعية مكثفة',
            created_at: new Date().toISOString(),
          },
          {
            id: 'grp-sec3-b',
            name: 'المجموعة المكثفة (ب) - السبت',
            stage_id: 'secondary',
            grade_id: 'sec-3',
            primary_location: 'سنتر الرواد - قاعة المحاضرات',
            sessions_per_week: 1,
            schedules_json: JSON.stringify([
              { id: 'm1', dayId: 'saturday', dayLabel: 'السبت', timeLabel: '١٠:٠٠ صباحًا', locationLabel: 'سنتر الرواد - قاعة المحاضرات' }
            ]),
            max_capacity: 45,
            notes: 'محاضرة واحدة شاملة ومكثفة أسبوعياً',
            created_at: new Date().toISOString(),
          },
          {
            id: 'grp-prep3-a',
            name: 'مجموعة المتفوقين (أ) - الجمعة والإثنين',
            stage_id: 'preparatory',
            grade_id: 'prep-3',
            primary_location: 'سنتر النبراس - قاعة 1',
            sessions_per_week: 2,
            schedules_json: JSON.stringify([
              { id: 'm1', dayId: 'friday', dayLabel: 'الجمعة', timeLabel: '٠٢:٠٠ ظهرًا', locationLabel: 'سنتر النبراس - قاعة 1' },
              { id: 'm2', dayId: 'monday', dayLabel: 'الإثنين', timeLabel: '٠٤:٣٠ عصرًا', locationLabel: 'سنتر النبراس - قاعة 1' }
            ]),
            max_capacity: 35,
            notes: 'تأسيس متميز وتدريبات امتحانات المحافظات للشهادة الإعدادية',
            created_at: new Date().toISOString(),
          },
        ];

        for (const g of defaultGroups) {
          await query(
            `INSERT INTO class_groups (id, name, stage_id, grade_id, primary_location, sessions_per_week, schedules_json, max_capacity, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              g.id,
              g.name,
              g.stage_id,
              g.grade_id,
              g.primary_location,
              g.sessions_per_week,
              g.schedules_json,
              g.max_capacity,
              g.notes,
              g.created_at,
              g.created_at,
            ]
          );
        }
      }
    } catch {
      // ignore
    }

    schemaInitialized = true;
  })();

  return schemaInitPromise;
}

export function formatArabicTimestamp(): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 16).replace('T', ' ');
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeStatus(raw: string | null | undefined): AccountStatus {
  const lower = (raw || '').toLowerCase();
  if (lower === 'approved') return 'approved';
  if (lower === 'rejected') return 'rejected';
  return 'pending_approval';
}

export function mapRowToStudent(row: Record<string, any>): {
  student: StudentProfile;
  plan: StudentPlan;
} {
  const privacy = safeJsonParse(row.privacy_settings, {
    postAnonymouslyByDefault: false,
    showAutoAchievementsInForum: true,
    hidePhoneInPublicLink: true,
  });

  const plan = safeJsonParse<StudentPlan>(row.student_plan, INITIAL_STUDENT_PLAN);

  const student: StudentProfile = {
    id: String(row.id),
    fullName: String(row.full_name || ''),
    gender: (row.gender === 'female' ? 'female' : 'male') as Gender,
    phone: String(row.phone || ''),
    parentPhone: String(row.parent_phone || ''),
    attendanceType: (row.attendance_type === 'online_only'
      ? 'online_only'
      : 'in_person') as AttendanceType,
    stageId: String(row.stage_id || 'secondary'),
    gradeId: String(row.grade_id || 'sec-3'),
    groupId:
      row.group_id && String(row.group_id).trim()
        ? String(row.group_id)
        : plan?.selectedSlotIds?.[0] && !String(plan.selectedSlotIds[0]).includes('#')
        ? String(plan.selectedSlotIds[0])
        : String(row.grade_id) === 'sec-1'
        ? 'grp-sec1-a'
        : String(row.grade_id) === 'sec-2'
        ? 'grp-sec2-a'
        : String(row.grade_id) === 'prep-3'
        ? 'grp-prep3-a'
        : 'grp-sec3-a',
    sessionSlotId:
      row.group_id && String(row.group_id).trim()
        ? String(row.group_id)
        : plan?.selectedSlotIds?.[0] && !String(plan.selectedSlotIds[0]).includes('#')
        ? String(plan.selectedSlotIds[0])
        : String(row.grade_id) === 'sec-1'
        ? 'grp-sec1-a'
        : String(row.grade_id) === 'sec-2'
        ? 'grp-sec2-a'
        : String(row.grade_id) === 'prep-3'
        ? 'grp-prep3-a'
        : 'grp-sec3-a',
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    avatarMeta: row.avatar_meta ? String(row.avatar_meta) : undefined,
    bio: row.bio ? String(row.bio) : undefined,
    accountStatus: normalizeStatus(row.account_status),
    subscriptionPaid: Boolean(Number(row.subscription_paid)),
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    paymentReference: row.payment_reference
      ? String(row.payment_reference)
      : undefined,
    joinedAt: String(row.joined_at || 'اليوم'),
    lastActiveAt: String(row.last_active_at || 'اليوم'),
    privacySettings: privacy,
  };

  return { student, plan };
}

// ==========================================
// In-Memory Cache to avoid redundant requests
// ==========================================
export interface PlatformBundleData {
  studentGroup?: ClassGroup | null;
  slots: ClassSessionSlot[];
  sessions: ClassSessionRecord[];
  lessons: LessonItem[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  curriculumNodes: CurriculumMapNode[];
  trainingProgress: TrainingProgressSummary;
  attendanceRecords: AttendanceRecordItem[];
  teacherMessages: TeacherMessage[];
  notifications: PlatformNotification[];
  forumPosts: ForumPostItem[];
}

const memoryCache: {
  studentById: Record<string, { student: StudentProfile; plan: StudentPlan }>;
  bundleByStudentId: Record<string, PlatformBundleData>;
} = {
  studentById: {},
  bundleByStudentId: {},
};

export function clearMemoryCache() {
  memoryCache.studentById = {};
  memoryCache.bundleByStudentId = {};
}

// ==========================================
// Student Auth & Account Queries
// ==========================================

export async function loginStudentFromDb(
  phone: string,
  password: string
): Promise<{ student: StudentProfile; plan: StudentPlan }> {
  await initDatabaseSchema();
  const rows = await queryRows(
    'SELECT * FROM students WHERE phone = ? LIMIT 1',
    [phone.trim()]
  );

  if (rows.length === 0) {
    throw new Error('رقم الهاتف غير مسجل في المنصة، يرجى إنشاء حساب أولًا');
  }

  const row = rows[0];
  if (row.account_status === 'rejected') {
    throw new Error('تم حظر هذا الحساب من قِبل إدارة المنصة. لا يمكنك تسجيل الدخول.');
  }

  if (String(row.password) !== password) {
    throw new Error('كلمة المرور غير صحيحة');
  }

  const nowStr = formatArabicTimestamp();
  await query('UPDATE students SET last_active_at = ? WHERE id = ?', [
    nowStr,
    row.id,
  ]);
  row.last_active_at = nowStr;

  const mapped = mapRowToStudent(row);
  memoryCache.studentById[mapped.student.id] = mapped;
  return mapped;
}

export async function registerStudentInDb(params: {
  profile: StudentProfile;
  password: string;
  avatarMeta?: string;
  paymentMethod?: string;
  paymentReference?: string;
  selectedSlotId?: string;
  groupId?: string;
}): Promise<{ student: StudentProfile; plan: StudentPlan }> {
  await initDatabaseSchema();
  const {
    profile,
    password,
    avatarMeta,
    paymentMethod,
    paymentReference,
    selectedSlotId,
    groupId,
  } = params;

  const effectiveGroupId = groupId || profile.groupId || selectedSlotId;

  const existing = await queryRows(
    'SELECT id, account_status FROM students WHERE phone = ? LIMIT 1',
    [profile.phone.trim()]
  );
  if (existing.length > 0) {
    if (existing[0].account_status === 'rejected') {
      throw new Error('تم حظر هذا الحساب من قِبل إدارة المنصة ولا يمكن التسجيل به.');
    }
    throw new Error('رقم الهاتف مسجل بالفعل، يمكنك تسجيل الدخول مباشرة');
  }

  const nowStr = formatArabicTimestamp();
  const initialPlan: StudentPlan = {
    ...INITIAL_STUDENT_PLAN,
    selectedSlotIds: effectiveGroupId ? [effectiveGroupId] : (selectedSlotId ? [selectedSlotId] : []),
    isCompleted: false,
  };

  await query(
    `INSERT INTO students (
      id, full_name, gender, phone, parent_phone, password,
      attendance_type, stage_id, grade_id, avatar_url, avatar_meta,
      bio, account_status, subscription_paid, payment_method, payment_reference,
      privacy_settings, student_plan, joined_at, last_active_at, group_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      profile.id,
      profile.fullName,
      profile.gender,
      profile.phone.trim(),
      profile.parentPhone.trim(),
      password,
      profile.attendanceType,
      profile.stageId,
      profile.gradeId,
      profile.avatarUrl || null,
      avatarMeta || null,
      profile.bio || null,
      'pending_approval',
      profile.subscriptionPaid ? 1 : 0,
      paymentMethod || null,
      paymentReference || null,
      JSON.stringify(profile.privacySettings),
      JSON.stringify(initialPlan),
      nowStr,
      nowStr,
      effectiveGroupId || null,
    ]
  );

  const created: StudentProfile = {
    ...profile,
    groupId: effectiveGroupId,
    sessionSlotId: effectiveGroupId,
    accountStatus: 'pending_approval',
    joinedAt: nowStr,
    lastActiveAt: nowStr,
  };

  const result = { student: created, plan: initialPlan };
  memoryCache.studentById[created.id] = result;
  return result;
}

export async function fetchStudentByIdFromDb(
  studentId: string,
  forceRefresh = false
): Promise<{ student: StudentProfile; plan: StudentPlan } | null> {
  if (!studentId || !studentId.trim()) return null;
  const cleanId = studentId.trim();

  if (!forceRefresh && memoryCache.studentById[cleanId]) {
    return memoryCache.studentById[cleanId];
  }

  await initDatabaseSchema();
  const rows = await queryRows(
    "SELECT * FROM students WHERE id = ? OR phone = ? OR REPLACE(phone, ' ', '') = ? LIMIT 1",
    [cleanId, cleanId, cleanId.replace(/\s+/g, '')]
  );
  if (rows.length === 0) return null;

  const mapped = mapRowToStudent(rows[0]);
  memoryCache.studentById[cleanId] = mapped;
  if (mapped.student.id !== cleanId) {
    memoryCache.studentById[mapped.student.id] = mapped;
  }
  return mapped;
}

export async function fetchStudentApprovalSnapshotFromDb(
  studentId: string
): Promise<{
  student: StudentProfile;
  plan: StudentPlan;
  paymentRequestStatus?: PaymentRequestStatus;
  rejectionReason?: string;
} | null> {
  if (!studentId || !studentId.trim()) return null;
  await initDatabaseSchema();
  const studentRecord = await fetchStudentByIdFromDb(studentId, true);
  if (!studentRecord) return null;

  let paymentRequestStatus: PaymentRequestStatus | undefined;
  let rejectionReason: string | undefined;

  try {
    const payRows = await queryRows(
      'SELECT status, rejection_reason FROM payment_requests WHERE student_id = ? ORDER BY rowid DESC LIMIT 1',
      [studentRecord.student.id]
    );
    if (payRows.length > 0) {
      paymentRequestStatus = (payRows[0].status || 'pending_review') as PaymentRequestStatus;
      rejectionReason = payRows[0].rejection_reason
        ? String(payRows[0].rejection_reason)
        : undefined;

      // Keep student row synchronized if payment request was already marked approved
      if (
        paymentRequestStatus === 'approved' &&
        studentRecord.student.accountStatus !== 'approved'
      ) {
        studentRecord.student.accountStatus = 'approved';
        studentRecord.student.subscriptionPaid = true;
      } else if (
        paymentRequestStatus === 'rejected' &&
        studentRecord.student.accountStatus === 'pending_approval'
      ) {
        studentRecord.student.accountStatus = 'rejected';
      }
    }
  } catch {
    // non-blocking
  }

  return {
    student: studentRecord.student,
    plan: studentRecord.plan,
    paymentRequestStatus,
    rejectionReason,
  };
}

export async function updateStudentProfileInDb(
  studentId: string,
  updated: Partial<StudentProfile>
): Promise<StudentProfile | null> {
  const current = await fetchStudentByIdFromDb(studentId, true);
  if (!current) return null;

  const nextStudent: StudentProfile = {
    ...current.student,
    ...updated,
    privacySettings: updated.privacySettings
      ? { ...current.student.privacySettings, ...updated.privacySettings }
      : current.student.privacySettings,
  };

  await query(
    `UPDATE students SET
      full_name = ?,
      gender = ?,
      attendance_type = ?,
      stage_id = ?,
      grade_id = ?,
      avatar_url = ?,
      avatar_meta = ?,
      bio = ?,
      account_status = ?,
      privacy_settings = ?,
      last_active_at = ?
    WHERE id = ?`,
    [
      nextStudent.fullName,
      nextStudent.gender,
      nextStudent.attendanceType,
      nextStudent.stageId,
      nextStudent.gradeId,
      nextStudent.avatarUrl || null,
      nextStudent.avatarMeta || null,
      nextStudent.bio || null,
      nextStudent.accountStatus,
      JSON.stringify(nextStudent.privacySettings),
      formatArabicTimestamp(),
      studentId,
    ]
  );

  memoryCache.studentById[studentId] = {
    student: nextStudent,
    plan: current.plan,
  };
  return nextStudent;
}

export async function updateStudentPlanInDb(
  studentId: string,
  plan: StudentPlan
): Promise<void> {
  await query('UPDATE students SET student_plan = ? WHERE id = ?', [
    JSON.stringify(plan),
    studentId,
  ]);
  if (memoryCache.studentById[studentId]) {
    memoryCache.studentById[studentId].plan = plan;
  }
}

export async function updateStudentPasswordInDb(
  studentId: string,
  newPassword: string
): Promise<void> {
  await initDatabaseSchema();
  await query('UPDATE students SET password = ? WHERE id = ?', [
    newPassword.trim(),
    studentId,
  ]);
  clearMemoryCache();
}

export async function verifyStudentPasswordInDb(
  studentId: string,
  password: string
): Promise<boolean> {
  await initDatabaseSchema();
  const rows = await queryRows(
    'SELECT password FROM students WHERE id = ? LIMIT 1',
    [studentId]
  );
  if (rows.length === 0) return false;
  return String(rows[0].password) === password.trim();
}

// ==========================================
// Student Platform Bundle Loader (Cached)
// ==========================================

export async function fetchPlatformBundleForStudent(
  student: StudentProfile,
  forceRefresh = false
): Promise<PlatformBundleData> {
  if (!forceRefresh && memoryCache.bundleByStudentId[student.id]) {
    return memoryCache.bundleByStudentId[student.id];
  }

  await initDatabaseSchema();

  const [
    groupRows,
    slotRows,
    sessionRows,
    sessionProgRows,
    assignmentRows,
    studentAssignRows,
    examRows,
    examResultRows,
    trainingRows,
    trainingProgRows,
    attendanceRows,
    messageRows,
    reactionRows,
    messageCommentRows,
    forumPostRows,
    forumCommentRows,
  ] = await Promise.all([
    queryRows('SELECT * FROM class_groups WHERE grade_id = ? ORDER BY rowid ASC', [
      student.gradeId,
    ]),
    queryRows('SELECT * FROM session_slots ORDER BY created_at ASC'),
    queryRows(
      'SELECT * FROM sessions WHERE grade_id = ? ORDER BY order_number ASC',
      [student.gradeId]
    ),
    queryRows(
      'SELECT * FROM student_session_progress WHERE student_id = ?',
      [student.id]
    ),
    queryRows(
      'SELECT * FROM assignments WHERE grade_id = ? ORDER BY created_at DESC',
      [student.gradeId]
    ),
    queryRows('SELECT * FROM student_assignments WHERE student_id = ?', [
      student.id,
    ]),
    queryRows(
      'SELECT * FROM exams WHERE grade_id = ? ORDER BY created_at DESC',
      [student.gradeId]
    ),
    queryRows('SELECT * FROM exam_results WHERE student_id = ?', [student.id]),
    queryRows(
      'SELECT * FROM trainings WHERE grade_id = ? ORDER BY order_index ASC',
      [student.gradeId]
    ),
    queryRows('SELECT * FROM student_training_progress WHERE student_id = ?', [
      student.id,
    ]),
    queryRows(
      'SELECT * FROM attendance_records WHERE student_id = ? ORDER BY rowid DESC',
      [student.id]
    ),
    queryRows(
      'SELECT * FROM teacher_messages WHERE grade_id = ? OR grade_id = ? ORDER BY rowid DESC',
      [student.gradeId, 'all']
    ),
    queryRows('SELECT * FROM teacher_message_reactions'),
    queryRows(
      'SELECT * FROM teacher_message_comments ORDER BY rowid ASC'
    ),
    queryRows(
      'SELECT * FROM forum_posts WHERE grade_id = ? ORDER BY is_pinned DESC, rowid DESC',
      [student.gradeId]
    ),
    queryRows('SELECT * FROM forum_comments ORDER BY rowid ASC'),
  ]);

  const gradeGroups: ClassGroup[] = groupRows.map(mapRowToClassGroup);
  const rawGid = String(student.groupId || student.sessionSlotId || '').split('#')[0];
  const studentGroup: ClassGroup | null =
    gradeGroups.find((g) => g.id === rawGid) || gradeGroups[0] || null;

  const groupDerivedSlots: ClassSessionSlot[] = gradeGroups.flatMap((grp) =>
    grp.schedules.map((sch, idx) => ({
      id: `${grp.id}#m${idx + 1}`,
      gradeId: grp.gradeId,
      dayId: sch.dayId,
      dayLabel: sch.dayLabel,
      timeLabel: sch.timeLabel,
      locationLabel: sch.locationLabel || grp.primaryLocation,
      sessionTitle: grp.name,
    }))
  );

  const explicitSlots: ClassSessionSlot[] = slotRows.map((r) => ({
    id: String(r.id),
    gradeId: String(r.grade_id),
    dayId: (r.day_id || 'friday') as DayOfWeekId,
    dayLabel: String(r.day_label || 'الجمعة'),
    timeLabel: String(r.time_label || ''),
    locationLabel: String(r.location_label || ''),
    sessionTitle: String(r.session_title || ''),
  }));

  const slots: ClassSessionSlot[] = [...groupDerivedSlots, ...explicitSlots];

  const completedSessionIds = new Set(
    sessionProgRows
      .filter((p) => p.status === 'completed')
      .map((p) => String(p.session_id))
  );

  const allSessions: ClassSessionRecord[] = sessionRows.map((r) => {
    const parsedRules = safeJsonParse<string[]>(r.key_rules, []);
    const metaObj = safeJsonParse<Record<string, any>>(r.pdf_meta, {});
    const dateTextStr = String(r.date_text || '');
    const inferredUpcoming =
      metaObj.sessionState === 'upcoming' ||
      dateTextStr.includes('قريب') ||
      dateTextStr.includes('لم تبدأ');
    const resolvedGroupId = r.group_id
      ? String(r.group_id)
      : metaObj.groupId
      ? String(metaObj.groupId)
      : undefined;

    return {
      id: String(r.id),
      stageId: metaObj.stageId ? String(metaObj.stageId) : undefined,
      gradeId: String(r.grade_id),
      groupId: resolvedGroupId,
      slotId: metaObj.slotId ? String(metaObj.slotId) : undefined,
      scheduleId: metaObj.scheduleId ? String(metaObj.scheduleId) : undefined,
      scheduledAtIso: metaObj.scheduledAtIso
        ? String(metaObj.scheduledAtIso)
        : undefined,
      sessionType: metaObj.sessionType ? String(metaObj.sessionType) : undefined,
      autoNextInSequence: Boolean(metaObj.autoNextInSequence),
      homeworkStatus: metaObj.homeworkStatus as ClassSessionRecord['homeworkStatus'],
      linkedAssignmentId: metaObj.linkedAssignmentId
        ? String(metaObj.linkedAssignmentId)
        : undefined,
      attendanceTaken: Boolean(metaObj.attendanceTaken),
      orderNumber: Number(r.order_number || 1),
      title: String(r.title || ''),
      dateText: dateTextStr,
      branch: String(r.branch || 'النحو'),
      pdfTitle: String(r.pdf_title || 'PDF شرح الحصة'),
      pdfUrl: r.pdf_url ? String(r.pdf_url) : undefined,
      pdfMeta: r.pdf_meta ? String(r.pdf_meta) : undefined,
      pdfExtractedText: metaObj.pdfExtractedText
        ? String(metaObj.pdfExtractedText)
        : undefined,
      supportPdfTitle: metaObj.supportPdfTitle
        ? String(metaObj.supportPdfTitle)
        : 'PDF Support الحصة',
      supportPdfUrl: metaObj.supportPdfUrl
        ? String(metaObj.supportPdfUrl)
        : r.pdf_url
        ? String(r.pdf_url)
        : undefined,
      supportPdfMeta: metaObj.supportPdfMeta
        ? String(metaObj.supportPdfMeta)
        : undefined,
      supportPdfExtractedText: metaObj.supportPdfExtractedText
        ? String(metaObj.supportPdfExtractedText)
        : undefined,
      sessionState: inferredUpcoming
        ? 'upcoming'
        : metaObj.sessionState === 'old' || metaObj.sessionState === 'current'
        ? metaObj.sessionState
        : undefined,
      dayAndTimeText: metaObj.dayAndTimeText
        ? String(metaObj.dayAndTimeText)
        : dateTextStr,
      centerLocation: metaObj.centerLocation
        ? String(metaObj.centerLocation)
        : undefined,
      teacherMessage: metaObj.teacherMessage
        ? String(metaObj.teacherMessage)
        : String(r.lesson_summary || ''),
      aiTeacherExplanation: metaObj.aiTeacherExplanation
        ? String(metaObj.aiTeacherExplanation)
        : String(r.lesson_summary || ''),
      lessonSummary: String(r.lesson_summary || ''),
      keyRules: parsedRules,
      electronicDrillsCount: Number(r.electronic_drills_count || 0),
      isCompleted: completedSessionIds.has(String(r.id)),
      sessionQuestions: Array.isArray(metaObj.sessionQuestions)
        ? metaObj.sessionQuestions
        : undefined,
    };
  });

  const studentGid = student.groupId || student.sessionSlotId;
  const sessions = allSessions.filter(
    (s) => !s.groupId || !studentGid || s.groupId === studentGid
  );

  // Derive LessonItem[] directly from real sessions in DB
  const lessons: LessonItem[] = sessions.map((s) => ({
    id: `les-${s.id}`,
    gradeId: s.gradeId,
    unitTitle: `الحصة #${s.orderNumber}`,
    title: s.title,
    branch: (s.branch as any) || 'النحو',
    readingTimeMinutes: 20,
    progressPercent: s.isCompleted ? 100 : 50,
    isCompleted: s.isCompleted,
    needsReview: !s.isCompleted,
    summary: s.lessonSummary || s.title,
    keyRules:
      s.keyRules && s.keyRules.length > 0
        ? s.keyRules
        : s.lessonSummary
        ? [s.lessonSummary]
        : [],
    examples: [],
  }));

  const studentAssignMap = new Map<string, Record<string, any>>();
  studentAssignRows.forEach((sa) => {
    studentAssignMap.set(String(sa.assignment_id), sa);
  });

  const assignments: AssignmentItem[] = assignmentRows
    .map((r) => {
      const questions = safeJsonParse<AssignmentItem['sampleQuestions']>(
        r.questions_json,
        []
      );
      const sub = studentAssignMap.get(String(r.id));
      return {
        id: String(r.id),
        gradeId: String(r.grade_id),
        groupId: r.group_id ? String(r.group_id) : undefined,
        sessionId: r.session_id ? String(r.session_id) : undefined,
        lessonTitle: String(r.lesson_title || r.title || ''),
        title: String(r.title || ''),
        description: r.description ? String(r.description) : undefined,
        submissionMode: (r.submission_mode === 'online_only'
          ? 'online_only'
          : 'paper_and_online') as AssignmentItem['submissionMode'],
        deliveryStatus: (r.delivery_status === 'delivered'
          ? 'delivered'
          : 'pending') as AssignmentItem['deliveryStatus'],
        deliveredAt: r.delivered_at ? String(r.delivered_at) : undefined,
        totalScore: questions.length,
        branch: String(r.branch || 'النحو'),
        questionsCount: questions.length,
        dueDateText: String(r.due_date_text || 'الحصة القادمة'),
        suggestedDurationMinutes: Number(r.suggested_duration_minutes || 30),
        status: sub
          ? (sub.status as 'new' | 'completed' | 'overdue')
          : 'new',
        scorePercent:
          sub?.score_percent !== null && sub?.score_percent !== undefined
            ? Number(sub.score_percent)
            : undefined,
        scoreText: sub?.score_text ? String(sub.score_text) : undefined,
        fileUrl: r.file_url ? String(r.file_url) : undefined,
        fileMeta: r.file_meta ? String(r.file_meta) : undefined,
        sampleQuestions: questions,
      };
    })
    .filter((a) => !a.groupId || !studentGid || a.groupId === studentGid);

  const examResultMap = new Map<string, Record<string, any>>();
  examResultRows.forEach((er) => {
    examResultMap.set(String(er.exam_id), er);
  });

  const exams: ExamItem[] = examRows
    .map((r) => {
      const questions = safeJsonParse<ExamItem['sampleQuestions']>(
        r.questions_json,
        []
      );
      const res = examResultMap.get(String(r.id));
      return {
        id: String(r.id),
        gradeId: String(r.grade_id),
        groupId: r.group_id ? String(r.group_id) : undefined,
        sessionNumber: r.session_number ? Number(r.session_number) : undefined,
        title: String(r.title || ''),
        branch: String(r.branch || 'شامل'),
        isCumulative: Boolean(Number(r.is_cumulative)),
        durationMinutes: Number(r.duration_minutes || 25),
        questionsCount: questions.length,
        status: res
          ? 'completed'
          : ((r.status || 'available') as 'available' | 'upcoming' | 'completed'),
        scheduledDate: String(r.scheduled_date || 'متاح الآن'),
        scoreCount:
          res?.score_count !== null && res?.score_count !== undefined
            ? Number(res.score_count)
            : undefined,
        totalCount:
          res?.total_count !== null && res?.total_count !== undefined
            ? Number(res.total_count)
            : undefined,
        scorePercent:
          res?.score_percent !== null && res?.score_percent !== undefined
            ? Number(res.score_percent)
            : undefined,
        scoreLabel: res?.score_label ? String(res.score_label) : undefined,
        sampleQuestions: questions,
      };
    })
    .filter((ex) => !ex.groupId || !studentGid || ex.groupId === studentGid);

  const trainingProgMap = new Map<string, Record<string, any>>();
  trainingProgRows.forEach((tp) => {
    trainingProgMap.set(String(tp.training_id), tp);
  });

  const curriculumNodes: CurriculumMapNode[] = trainingRows
    .map((r, idx) => {
      const questions = safeJsonParse<CurriculumMapNode['sampleQuestions']>(
        r.questions_json,
        []
      );
      const prog = trainingProgMap.get(String(r.id));
      const status: CurriculumNodeStatus = prog
        ? (prog.status as CurriculumNodeStatus)
        : 'not_started';
      const qCount = Number(r.questions_count || questions.length || 100);
      return {
        id: String(r.id),
        gradeId: String(r.grade_id),
        groupId: r.group_id ? String(r.group_id) : undefined,
        orderIndex: Number(r.order_index || idx + 1),
        nodeType: (r.node_type === 'cumulative_exam'
          ? 'cumulative_exam'
          : 'lesson') as CurriculumMapNode['nodeType'],
        title: String(r.title || ''),
        subtitle: String(r.subtitle || ''),
        branch: (r.branch || 'النحو') as any,
        status,
        questionsCount: qCount,
        completedQuestionsCount: prog
          ? Number(prog.completed_questions_count || 0)
          : 0,
        sampleQuestions: questions,
      };
    })
    .filter((tr) => !tr.groupId || !studentGid || tr.groupId === studentGid);

  const completedAssignCount = assignments.filter(
    (a) => a.status === 'completed'
  ).length;
  const completedNodeCount = curriculumNodes.filter(
    (n) => n.status === 'completed'
  ).length;
  const totalSolved = curriculumNodes.reduce(
    (sum, n) => sum + n.completedQuestionsCount,
    0
  );

  const trainingProgress: TrainingProgressSummary = {
    ...INITIAL_TRAINING_PROGRESS,
    totalExercisesSolved: totalSolved,
    weeklyCompletedCount: completedAssignCount + completedNodeCount,
    weeklyCompletionPercent:
      assignments.length + curriculumNodes.length > 0
        ? Math.min(
            100,
            Math.round(
              ((completedAssignCount + completedNodeCount) /
                Math.max(1, assignments.length + curriculumNodes.length)) *
                100
            )
          )
        : 100,
  };

  // Teacher Messages with Reactions & Comments
  const teacherMessages: TeacherMessage[] = messageRows.map((m, idx) => {
    const msgId = String(m.id);
    const msgReactions = reactionRows.filter(
      (rx) => String(rx.message_id) === msgId
    );
    const reactionsMap: Record<string, number> = {};
    let myReaction: string | null = null;
    msgReactions.forEach((rx) => {
      const em = String(rx.emoji);
      reactionsMap[em] = (reactionsMap[em] || 0) + 1;
      if (String(rx.student_id) === student.id) {
        myReaction = em;
      }
    });

    const msgCommentsRaw = messageCommentRows.filter(
      (c) => String(c.message_id) === msgId
    );
    const rootComments = msgCommentsRaw.filter((c) => !c.parent_comment_id);
    const repliesByParent = new Map<string, any[]>();
    msgCommentsRaw
      .filter((c) => c.parent_comment_id)
      .forEach((rep) => {
        const pid = String(rep.parent_comment_id);
        const list = repliesByParent.get(pid) || [];
        list.push({
          id: String(rep.id),
          authorName: String(rep.author_name || 'طالب'),
          isAnonymous: Boolean(Number(rep.is_anonymous)),
          content: String(rep.content || ''),
          createdAt: String(rep.created_at || ''),
        });
        repliesByParent.set(pid, list);
      });

    const comments: TeacherMessageComment[] = rootComments.map((c) => ({
      id: String(c.id),
      authorName: String(c.author_name || 'طالب'),
      isAnonymous: Boolean(Number(c.is_anonymous)),
      content: String(c.content || ''),
      createdAt: String(c.created_at || ''),
      replies: repliesByParent.get(String(c.id)) || [],
    }));

    return {
      id: msgId,
      gradeId: String(m.grade_id || 'all'),
      title: String(m.title || 'رسالة المعلم'),
      content: String(m.content || ''),
      createdAt: String(m.created_at || ''),
      isLatest: idx === 0,
      commentsLocked: Boolean(Number(m.comments_locked)),
      reactions: reactionsMap,
      myReaction,
      comments,
    };
  });

  // Forum Posts & Comments
  const forumPosts: ForumPostItem[] = forumPostRows.map((p) => {
    const postId = String(p.id);
    const pComments = forumCommentRows.filter(
      (c) => String(c.post_id) === postId
    );
    const roots = pComments.filter((c) => !c.parent_comment_id);
    const repliesMap = new Map<string, any[]>();
    pComments
      .filter((c) => c.parent_comment_id)
      .forEach((rep) => {
        const pid = String(rep.parent_comment_id);
        const arr = repliesMap.get(pid) || [];
        arr.push({
          id: String(rep.id),
          authorName: String(rep.author_name || 'طالب'),
          authorRole: (rep.author_role || 'student') as
            | 'student'
            | 'teacher'
            | 'assistant',
          isAnonymous: Boolean(Number(rep.is_anonymous)),
          content: String(rep.content || ''),
          createdAt: String(rep.created_at || ''),
        });
        repliesMap.set(pid, arr);
      });

    const comments: ForumComment[] = roots.map((c) => ({
      id: String(c.id),
      authorName: String(c.author_name || 'طالب'),
      authorRole: (c.author_role || 'student') as
        | 'student'
        | 'teacher'
        | 'assistant',
      isAnonymous: Boolean(Number(c.is_anonymous)),
      content: String(c.content || ''),
      createdAt: String(c.created_at || ''),
      replies: repliesMap.get(String(c.id)) || [],
    }));

    return {
      id: postId,
      gradeId: String(p.grade_id),
      visibilityScope: (p.visibility_scope === 'gender_private'
        ? 'gender_private'
        : 'public') as ForumVisibilityScope,
      authorGender: (p.author_gender === 'female' ? 'female' : 'male') as Gender,
      authorName: String(p.author_name || 'طالب'),
      authorRole: (p.author_role || 'student') as
        | 'student'
        | 'teacher'
        | 'assistant',
      isAnonymous: Boolean(Number(p.is_anonymous)),
      branch: (p.branch || 'عام') as any,
      title: String(p.title || ''),
      content: String(p.content || ''),
      attachment: safeJsonParse(p.attachment_json, undefined),
      createdAt: String(p.created_at || ''),
      likesCount: Number(p.likes_count || 0),
      isPinned: Boolean(Number(p.is_pinned)),
      comments,
    };
  });

  // Derive real notifications from actual teacher messages, assignments, and exams
  const notifications: PlatformNotification[] = [];
  teacherMessages.slice(0, 3).forEach((m) => {
    notifications.push({
      id: `notif-msg-${m.id}`,
      type: 'teacher_message',
      title: m.title || 'رسالة من المعلم',
      description: m.content,
      createdAt: m.createdAt,
      isRead: false,
      targetTab: 'home',
    });
  });
  assignments
    .filter((a) => a.status === 'new')
    .slice(0, 3)
    .forEach((a) => {
      notifications.push({
        id: `notif-hw-${a.id}`,
        type: 'new_assignment',
        title: `واجب متاح: ${a.title}`,
        description: `الدرس: ${a.lessonTitle} — الموعد: ${a.dueDateText}`,
        createdAt: a.dueDateText,
        isRead: false,
        targetTab: 'learning',
      });
    });
  exams.slice(0, 2).forEach((ex) => {
    notifications.push({
      id: `notif-ex-${ex.id}`,
      type: ex.status === 'completed' ? 'test_result' : 'new_test',
      title:
        ex.status === 'completed'
          ? `نتيجة اختبار: ${ex.title} (${ex.scorePercent}٪)`
          : `اختبار متاح: ${ex.title}`,
      description: `${ex.branch} · ${ex.questionsCount} سؤال`,
      createdAt: ex.scheduledDate,
      isRead: ex.status === 'completed',
      targetTab: 'learning',
    });
  });

  const attendanceRecords: AttendanceRecordItem[] = attendanceRows.map((a) => ({
    id: String(a.id),
    studentId: String(a.student_id),
    sessionTitle: String(a.session_title || ''),
    dateText: String(a.date_text || ''),
    status: (a.status || 'present') as 'present' | 'absent' | 'excused',
    createdAt: String(a.created_at || ''),
  }));

  const bundle: PlatformBundleData = {
    studentGroup,
    slots,
    sessions,
    lessons,
    assignments,
    exams,
    curriculumNodes,
    trainingProgress,
    attendanceRecords,
    teacherMessages,
    notifications,
    forumPosts,
  };

  memoryCache.bundleByStudentId[student.id] = bundle;
  return bundle;
}

// ==========================================
// Student Interactive Mutations in DB
// ==========================================

export async function markStudentSessionCompletedInDb(params: {
  studentId: string;
  sessionId: string;
}): Promise<void> {
  const { studentId, sessionId } = params;
  const nowStr = formatArabicTimestamp();
  const existing = await queryRows(
    'SELECT id FROM student_session_progress WHERE student_id = ? AND session_id = ? LIMIT 1',
    [studentId, sessionId]
  );

  if (existing.length > 0) {
    await query(
      'UPDATE student_session_progress SET status = ?, updated_at = ? WHERE id = ?',
      ['completed', nowStr, existing[0].id]
    );
  } else {
    await query(
      'INSERT INTO student_session_progress (id, student_id, session_id, status, updated_at) VALUES (?, ?, ?, ?, ?)',
      [`ssp-${Date.now()}`, studentId, sessionId, 'completed', nowStr]
    );
  }
}

export async function submitStudentAssignmentInDb(params: {
  studentId: string;
  assignmentId: string;
  scorePercent: number;
  scoreText: string;
}): Promise<void> {
  const { studentId, assignmentId, scorePercent, scoreText } = params;
  const nowStr = formatArabicTimestamp();
  const existing = await queryRows(
    'SELECT id FROM student_assignments WHERE student_id = ? AND assignment_id = ? LIMIT 1',
    [studentId, assignmentId]
  );

  if (existing.length > 0) {
    await query(
      'UPDATE student_assignments SET status = ?, score_percent = ?, score_text = ?, submitted_at = ? WHERE id = ?',
      ['completed', scorePercent, scoreText, nowStr, existing[0].id]
    );
  } else {
    await query(
      'INSERT INTO student_assignments (id, student_id, assignment_id, status, score_percent, score_text, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        `sa-${Date.now()}`,
        studentId,
        assignmentId,
        'completed',
        scorePercent,
        scoreText,
        nowStr,
      ]
    );
  }
}

export async function submitStudentExamResultInDb(params: {
  studentId: string;
  examId: string;
  scoreCount: number;
  totalCount: number;
  scorePercent: number;
  scoreLabel: string;
}): Promise<void> {
  const {
    studentId,
    examId,
    scoreCount,
    totalCount,
    scorePercent,
    scoreLabel,
  } = params;
  const nowStr = formatArabicTimestamp();
  const existing = await queryRows(
    'SELECT id FROM exam_results WHERE student_id = ? AND exam_id = ? LIMIT 1',
    [studentId, examId]
  );

  if (existing.length > 0) {
    await query(
      'UPDATE exam_results SET score_count = ?, total_count = ?, score_percent = ?, score_label = ?, submitted_at = ? WHERE id = ?',
      [scoreCount, totalCount, scorePercent, scoreLabel, nowStr, existing[0].id]
    );
  } else {
    await query(
      'INSERT INTO exam_results (id, student_id, exam_id, score_count, total_count, score_percent, score_label, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        `er-${Date.now()}`,
        studentId,
        examId,
        scoreCount,
        totalCount,
        scorePercent,
        scoreLabel,
        nowStr,
      ]
    );
  }
}

export async function updateStudentTrainingStatusInDb(params: {
  studentId: string;
  trainingId: string;
  status: CurriculumNodeStatus;
  completedQuestionsCount: number;
}): Promise<void> {
  const { studentId, trainingId, status, completedQuestionsCount } = params;
  const nowStr = formatArabicTimestamp();
  const existing = await queryRows(
    'SELECT id FROM student_training_progress WHERE student_id = ? AND training_id = ? LIMIT 1',
    [studentId, trainingId]
  );

  if (existing.length > 0) {
    await query(
      'UPDATE student_training_progress SET status = ?, completed_questions_count = ?, updated_at = ? WHERE id = ?',
      [status, completedQuestionsCount, nowStr, existing[0].id]
    );
  } else {
    await query(
      'INSERT INTO student_training_progress (id, student_id, training_id, status, completed_questions_count, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [
        `stp-${Date.now()}`,
        studentId,
        trainingId,
        status,
        completedQuestionsCount,
        nowStr,
      ]
    );
  }
}

export async function toggleTeacherMessageReactionInDb(params: {
  messageId: string;
  studentId: string;
  emoji: string;
}): Promise<void> {
  const { messageId, studentId, emoji } = params;
  const existing = await queryRows(
    'SELECT id, emoji FROM teacher_message_reactions WHERE message_id = ? AND student_id = ? LIMIT 1',
    [messageId, studentId]
  );

  if (existing.length > 0) {
    if (String(existing[0].emoji) === emoji) {
      await query('DELETE FROM teacher_message_reactions WHERE id = ?', [
        existing[0].id,
      ]);
    } else {
      await query(
        'UPDATE teacher_message_reactions SET emoji = ? WHERE id = ?',
        [emoji, existing[0].id]
      );
    }
  } else {
    await query(
      'INSERT INTO teacher_message_reactions (id, message_id, student_id, emoji) VALUES (?, ?, ?, ?)',
      [`tmrx-${Date.now()}`, messageId, studentId, emoji]
    );
  }
}

export async function addTeacherMessageCommentInDb(params: {
  id: string;
  messageId: string;
  parentCommentId?: string | null;
  studentId: string;
  authorName: string;
  isAnonymous: boolean;
  content: string;
  createdAt: string;
}): Promise<void> {
  const {
    id,
    messageId,
    parentCommentId,
    studentId,
    authorName,
    isAnonymous,
    content,
    createdAt,
  } = params;

  await query(
    `INSERT INTO teacher_message_comments (
      id, message_id, parent_comment_id, student_id, author_name, is_anonymous, content, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      messageId,
      parentCommentId || null,
      studentId,
      authorName,
      isAnonymous ? 1 : 0,
      content,
      createdAt,
    ]
  );
}

export async function createForumPostInDb(post: ForumPostItem): Promise<void> {
  await query(
    `INSERT INTO forum_posts (
      id, grade_id, visibility_scope, author_gender, author_name, author_role,
      is_anonymous, branch, title, content, attachment_json, created_at, likes_count, is_pinned
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      post.id,
      post.gradeId,
      post.visibilityScope,
      post.authorGender,
      post.authorName,
      post.authorRole,
      post.isAnonymous ? 1 : 0,
      post.branch,
      post.title || '',
      post.content,
      post.attachment ? JSON.stringify(post.attachment) : null,
      post.createdAt,
      post.likesCount || 0,
      post.isPinned ? 1 : 0,
    ]
  );
}

export async function addForumCommentInDb(params: {
  id: string;
  postId: string;
  parentCommentId?: string | null;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'assistant';
  isAnonymous: boolean;
  content: string;
  createdAt: string;
}): Promise<void> {
  const {
    id,
    postId,
    parentCommentId,
    authorName,
    authorRole,
    isAnonymous,
    content,
    createdAt,
  } = params;

  await query(
    `INSERT INTO forum_comments (
      id, post_id, parent_comment_id, author_name, author_role, is_anonymous, content, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      postId,
      parentCommentId || null,
      authorName,
      authorRole,
      isAnonymous ? 1 : 0,
      content,
      createdAt,
    ]
  );
}

// ==========================================
// Teacher Dashboard Operations (Real DB)
// ==========================================

export async function verifyTeacherPasswordInDb(
  password: string
): Promise<boolean> {
  await initDatabaseSchema();
  const clean = password.trim();
  if (!clean) return false;

  const accountRows = await queryRows(
    'SELECT id FROM teacher_account WHERE password = ? LIMIT 1',
    [clean]
  );
  if (accountRows.length > 0) return true;

  const settingRows = await queryRows(
    'SELECT key FROM platform_settings WHERE key = ? AND value = ? LIMIT 1',
    ['teacher_password', clean]
  );
  return settingRows.length > 0;
}

export async function updateTeacherPasswordInDb(
  newPassword: string
): Promise<void> {
  await initDatabaseSchema();
  const clean = newPassword.trim();
  const nowStr = formatArabicTimestamp();
  await query(
    'INSERT OR REPLACE INTO platform_settings (key, value) VALUES (?, ?)',
    ['teacher_password', clean]
  );
  await query(
    'INSERT OR REPLACE INTO teacher_account (id, name, password, updated_at) VALUES (?, ?, ?, ?)',
    ['teacher-1', 'مستر حمادة معتوق', clean, nowStr]
  );
}

// ==========================================
// Admin Accounts & Gate Security Persistence
// ==========================================

export type AdminPermission =
  | 'sessions'
  | 'assignments'
  | 'trainings'
  | 'exams'
  | 'attendance'
  | 'groups'
  | 'access_requests'
  | 'payment_requests'
  | 'settings'
  | 'admins';

export interface AdminAccount {
  id: string;
  name: string;
  jobTitle: string;
  username: string;
  password?: string;
  isSuperAdmin: boolean;
  permissions: AdminPermission[];
  permissionGrants?: AdminPermissionGrant[];
  createdAt: string;
  updatedAt?: string;
}

const LOCAL_ADMINS_KEY = 'nibras_platform_admins_v1';
const LOCAL_GATE_KEY = 'nibras_gate_security_code_v1';

export async function verifyGateSecurityCode(code: string): Promise<boolean> {
  await initDatabaseSchema();
  const clean = code.trim();
  if (!clean) return false;

  try {
    const rows = await queryRows(
      'SELECT value FROM platform_settings WHERE key = ? LIMIT 1',
      ['gate_security_code']
    );
    if (rows.length > 0 && rows[0].value) {
      return String(rows[0].value).trim() === clean;
    }
  } catch {
    // fallback
  }

  const cached = localStorage.getItem(LOCAL_GATE_KEY);
  if (cached) {
    return cached.trim() === clean;
  }
  // Default code if none is stored
  return clean === '123456';
}

export async function updateGateSecurityCode(newCode: string): Promise<void> {
  await initDatabaseSchema();
  const clean = newCode.trim();
  if (!clean) return;

  try {
    await query(
      'INSERT OR REPLACE INTO platform_settings (key, value) VALUES (?, ?)',
      ['gate_security_code', clean]
    );
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(LOCAL_GATE_KEY, clean);
  } catch {
    // ignore
  }
}

export async function getGateSecurityCode(): Promise<string> {
  await initDatabaseSchema();
  try {
    const rows = await queryRows(
      'SELECT value FROM platform_settings WHERE key = ? LIMIT 1',
      ['gate_security_code']
    );
    if (rows.length > 0 && rows[0].value) {
      return String(rows[0].value).trim();
    }
  } catch {
    // ignore
  }
  return localStorage.getItem(LOCAL_GATE_KEY) || '123456';
}

export async function loginAdminAccount(
  username: string,
  pass: string
): Promise<AdminAccount | null> {
  await initDatabaseSchema();
  const cleanUser = username.trim().toLowerCase();
  const cleanPass = pass.trim();
  if (!cleanUser || !cleanPass) return null;

  try {
    const rows = await queryRows(
      'SELECT id, name, job_title, username, password, is_super_admin, permissions_json, permission_grants_json, created_at, updated_at FROM platform_admins WHERE LOWER(username) = ? LIMIT 1',
      [cleanUser]
    );
    if (rows.length > 0) {
      const row = rows[0];
      if (String(row.password) === cleanPass) {
        return {
          id: String(row.id),
          name: String(row.name),
          jobTitle: String(row.job_title),
          username: String(row.username),
          isSuperAdmin: Number(row.is_super_admin) === 1,
          permissions: safeJsonParse<AdminPermission[]>(
            String(row.permissions_json || ''),
            []
          ),
          permissionGrants: safeJsonParse<AdminPermissionGrant[]>(
            String(row.permission_grants_json || ''),
            []
          ),
          createdAt: String(row.created_at || ''),
          updatedAt: row.updated_at ? String(row.updated_at) : undefined,
        };
      }
    }
  } catch {
    // fallback
  }

  // Check localStorage cache fallback
  try {
    const raw = localStorage.getItem(LOCAL_ADMINS_KEY);
    if (raw) {
      const parsed: AdminAccount[] = JSON.parse(raw);
      const match = parsed.find(
        (a) => a.username.toLowerCase() === cleanUser && a.password === cleanPass
      );
      if (match) return match;
    }
  } catch {
    // ignore
  }

  // Fallback for default master account if DB was fresh
  if (cleanUser === 'admin' && cleanPass === 'admin') {
    return {
      id: 'super-admin-1',
      name: 'مستر حمادة معتوق',
      jobTitle: 'المسؤول العام',
      username: 'admin',
      isSuperAdmin: true,
      permissions: [
        'sessions',
        'assignments',
        'trainings',
        'exams',
        'attendance',
        'groups',
        'access_requests',
        'payment_requests',
        'settings',
        'admins',
      ],
      permissionGrants: [],
      createdAt: new Date().toISOString(),
    };
  }

  return null;
}

export async function fetchAdminAccounts(): Promise<AdminAccount[]> {
  await initDatabaseSchema();
  try {
    const rows = await queryRows(
      'SELECT id, name, job_title, username, password, is_super_admin, permissions_json, permission_grants_json, created_at, updated_at FROM platform_admins ORDER BY is_super_admin DESC, created_at ASC',
      []
    );
    if (rows.length > 0) {
      const list: AdminAccount[] = rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        jobTitle: String(row.job_title),
        username: String(row.username),
        password: String(row.password),
        isSuperAdmin: Number(row.is_super_admin) === 1,
        permissions: safeJsonParse<AdminPermission[]>(
          String(row.permissions_json || ''),
          []
        ),
        permissionGrants: safeJsonParse<AdminPermissionGrant[]>(
          String(row.permission_grants_json || ''),
          []
        ),
        createdAt: String(row.created_at || ''),
        updatedAt: row.updated_at ? String(row.updated_at) : undefined,
      }));
      try {
        localStorage.setItem(LOCAL_ADMINS_KEY, JSON.stringify(list));
      } catch {
        // ignore
      }
      return list;
    }
  } catch {
    // fallback
  }

  // Fallback to localStorage or default seed
  try {
    const raw = localStorage.getItem(LOCAL_ADMINS_KEY);
    if (raw) {
      const parsed: AdminAccount[] = JSON.parse(raw);
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }

  const defaultAdmin: AdminAccount = {
    id: 'super-admin-1',
    name: 'مستر حمادة معتوق',
    jobTitle: 'المسؤول العام',
    username: 'admin',
    password: 'admin',
    isSuperAdmin: true,
    permissions: [
      'sessions',
      'assignments',
      'trainings',
      'attendance',
      'access_requests',
      'payment_requests',
      'settings',
      'admins',
    ],
    createdAt: new Date().toISOString(),
  };
  return [defaultAdmin];
}

export async function saveAdminAccount(admin: AdminAccount): Promise<void> {
  await initDatabaseSchema();
  const now = new Date().toISOString();
  try {
    await query(
      `INSERT OR REPLACE INTO platform_admins 
       (id, name, job_title, username, password, is_super_admin, permissions_json, permission_grants_json, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        admin.id,
        admin.name.trim(),
        admin.jobTitle.trim(),
        admin.username.trim().toLowerCase(),
        admin.password || 'admin',
        admin.isSuperAdmin ? 1 : 0,
        JSON.stringify(admin.permissions),
        JSON.stringify(admin.permissionGrants || []),
        admin.createdAt || now,
        now,
      ]
    );
  } catch {
    // ignore
  }

  try {
    const current = await fetchAdminAccounts();
    const updated = [
      ...current.filter((a) => a.id !== admin.id),
      { ...admin, updatedAt: now },
    ];
    localStorage.setItem(LOCAL_ADMINS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export async function deleteAdminAccount(id: string): Promise<void> {
  await initDatabaseSchema();
  try {
    await query('DELETE FROM platform_admins WHERE id = ? AND is_super_admin = 0', [id]);
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(LOCAL_ADMINS_KEY);
    if (raw) {
      const parsed: AdminAccount[] = JSON.parse(raw);
      const filtered = parsed.filter((a) => a.id !== id || a.isSuperAdmin);
      localStorage.setItem(LOCAL_ADMINS_KEY, JSON.stringify(filtered));
    }
  } catch {
    // ignore
  }
}

export async function updateAdminCredentials(
  id: string,
  newUsername?: string,
  newPassword?: string,
  newJobTitle?: string,
  permissions?: AdminPermission[],
  permissionGrants?: AdminPermissionGrant[]
): Promise<void> {
  await initDatabaseSchema();
  const now = new Date().toISOString();
  try {
    if (newUsername) {
      await query(
        'UPDATE platform_admins SET username = ?, updated_at = ? WHERE id = ?',
        [newUsername.trim().toLowerCase(), now, id]
      );
    }
    if (newPassword) {
      await query(
        'UPDATE platform_admins SET password = ?, updated_at = ? WHERE id = ?',
        [newPassword.trim(), now, id]
      );
    }
    if (newJobTitle) {
      await query(
        'UPDATE platform_admins SET job_title = ?, updated_at = ? WHERE id = ?',
        [newJobTitle.trim(), now, id]
      );
    }
    if (permissions) {
      await query(
        'UPDATE platform_admins SET permissions_json = ?, updated_at = ? WHERE id = ? AND is_super_admin = 0',
        [JSON.stringify(permissions), now, id]
      );
    }
    if (permissionGrants) {
      await query(
        'UPDATE platform_admins SET permission_grants_json = ?, updated_at = ? WHERE id = ? AND is_super_admin = 0',
        [JSON.stringify(permissionGrants), now, id]
      );
    }
  } catch {
    // ignore
  }

  try {
    const raw = localStorage.getItem(LOCAL_ADMINS_KEY);
    if (raw) {
      const parsed: AdminAccount[] = JSON.parse(raw);
      const updated = parsed.map((a) => {
        if (a.id === id) {
          return {
            ...a,
            username: newUsername ? newUsername.trim().toLowerCase() : a.username,
            password: newPassword ? newPassword.trim() : a.password,
            jobTitle: newJobTitle ? newJobTitle.trim() : a.jobTitle,
            permissions: permissions && !a.isSuperAdmin ? permissions : a.permissions,
            permissionGrants:
              permissionGrants && !a.isSuperAdmin
                ? permissionGrants
                : a.permissionGrants,
            updatedAt: now,
          };
        }
        return a;
      });
      localStorage.setItem(LOCAL_ADMINS_KEY, JSON.stringify(updated));
    }
  } catch {
    // ignore
  }
}

export async function fetchPlatformSettingsMapFromDb(): Promise<
  Record<string, string>
> {
  await initDatabaseSchema();
  const rows = await queryRows(
    'SELECT key, value FROM platform_settings WHERE key != ?',
    ['teacher_password']
  );
  const map: Record<string, string> = {};
  rows.forEach((r) => {
    if (r.key) {
      map[String(r.key)] = String(r.value || '');
    }
  });
  return map;
}

export async function savePlatformSettingInDb(
  key: string,
  value: string
): Promise<void> {
  await initDatabaseSchema();
  await query(
    'INSERT OR REPLACE INTO platform_settings (key, value) VALUES (?, ?)',
    [key, value]
  );
}

export type PaymentRequestStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'resubmit_needed';

export interface PaymentRequestRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentPhone: string;
  stageId?: string;
  gradeId?: string;
  amount: number;
  paymentMethod: 'vodafone' | 'etisalat' | 'orange' | 'instapay' | 'we';
  senderNumber: string;
  proofImageUrl: string;
  proofImageMeta?: string;
  notes?: string;
  status: PaymentRequestStatus;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type TeacherAdminStudentEntry = { student: StudentProfile; plan: StudentPlan };

export interface TeacherAdminDataBundle {
  students: TeacherAdminStudentEntry[];
  groups: ClassGroup[];
  slots: ClassSessionSlot[];
  sessions: ClassSessionRecord[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  examResults: ExamResultRecord[];
  trainings: CurriculumMapNode[];
  attendance: AttendanceRecordItem[];
  teacherMessages: TeacherMessage[];
  forumPosts: ForumPostItem[];
  settingsMap: Record<string, string>;
  paymentRequests: PaymentRequestRecord[];
}

export function mapRowToClassGroup(r: Record<string, any>): ClassGroup {
  return {
    id: String(r.id),
    name: String(r.name || ''),
    stageId: String(r.stage_id || 'secondary'),
    gradeId: String(r.grade_id || 'sec-3'),
    primaryLocation: String(r.primary_location || ''),
    sessionsPerWeek: (Number(r.sessions_per_week) === 2 ? 2 : 1) as 1 | 2,
    schedules: safeJsonParse<GroupMeetingSchedule[]>(r.schedules_json, []),
    maxCapacity: r.max_capacity ? Number(r.max_capacity) : undefined,
    notes: r.notes ? String(r.notes) : undefined,
    createdAt: String(r.created_at || ''),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
  };
}

export async function fetchClassGroups(): Promise<ClassGroup[]> {
  await initDatabaseSchema();
  const rows = await queryRows('SELECT * FROM class_groups ORDER BY rowid ASC');
  return rows.map(mapRowToClassGroup);
}

export async function createClassGroup(
  group: Omit<ClassGroup, 'id' | 'createdAt'>
): Promise<ClassGroup> {
  await initDatabaseSchema();
  const id = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const newGroup: ClassGroup = {
    ...group,
    id,
    createdAt: now,
  };
  await query(
    `INSERT INTO class_groups (id, name, stage_id, grade_id, primary_location, sessions_per_week, schedules_json, max_capacity, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newGroup.id,
      newGroup.name,
      newGroup.stageId,
      newGroup.gradeId,
      newGroup.primaryLocation,
      newGroup.sessionsPerWeek,
      JSON.stringify(newGroup.schedules || []),
      newGroup.maxCapacity || null,
      newGroup.notes || null,
      newGroup.createdAt,
      newGroup.createdAt,
    ]
  );
  return newGroup;
}

export async function updateClassGroup(
  id: string,
  updates: Partial<ClassGroup>
): Promise<void> {
  await initDatabaseSchema();
  const now = new Date().toISOString();
  const existingRows = await queryRows(
    'SELECT * FROM class_groups WHERE id = ? LIMIT 1',
    [id]
  );
  if (existingRows.length === 0) throw new Error('المجموعة غير موجودة');
  const existing = mapRowToClassGroup(existingRows[0]);
  const updated: ClassGroup = {
    ...existing,
    ...updates,
    updatedAt: now,
  };
  await query(
    `UPDATE class_groups SET name = ?, stage_id = ?, grade_id = ?, primary_location = ?, sessions_per_week = ?, schedules_json = ?, max_capacity = ?, notes = ?, updated_at = ? WHERE id = ?`,
    [
      updated.name,
      updated.stageId,
      updated.gradeId,
      updated.primaryLocation,
      updated.sessionsPerWeek,
      JSON.stringify(updated.schedules || []),
      updated.maxCapacity || null,
      updated.notes || null,
      updated.updatedAt,
      id,
    ]
  );
}

export async function duplicateClassGroup(id: string): Promise<ClassGroup> {
  await initDatabaseSchema();
  const existingRows = await queryRows(
    'SELECT * FROM class_groups WHERE id = ? LIMIT 1',
    [id]
  );
  if (existingRows.length === 0) throw new Error('المجموعة المراد نسخها غير موجودة');
  const original = mapRowToClassGroup(existingRows[0]);
  const newId = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const cloned: ClassGroup = {
    ...original,
    id: newId,
    name: `${original.name} (نسخة جديدة)`,
    createdAt: now,
    updatedAt: now,
  };
  await query(
    `INSERT INTO class_groups (id, name, stage_id, grade_id, primary_location, sessions_per_week, schedules_json, max_capacity, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      cloned.id,
      cloned.name,
      cloned.stageId,
      cloned.gradeId,
      cloned.primaryLocation,
      cloned.sessionsPerWeek,
      JSON.stringify(cloned.schedules || []),
      cloned.maxCapacity || null,
      cloned.notes || null,
      cloned.createdAt,
      cloned.updatedAt,
    ]
  );
  return cloned;
}

export async function deleteClassGroup(id: string): Promise<boolean> {
  await initDatabaseSchema();
  await query('DELETE FROM class_groups WHERE id = ?', [id]);
  return true;
}

export async function fetchTeacherAdminBundle(): Promise<TeacherAdminDataBundle> {
  await initDatabaseSchema();

  const [
    studentRows,
    groupRows,
    slotRows,
    sessionRows,
    assignmentRows,
    examRows,
    examResultRows,
    trainingRows,
    attendanceRows,
    messageRows,
    forumPostRows,
    paymentRequestRows,
    settingsMap,
  ] = await Promise.all([
    queryRows(
      `SELECT
        id, full_name, gender, phone, parent_phone,
        attendance_type, stage_id, grade_id, avatar_url, avatar_meta,
        bio, account_status, subscription_paid, payment_method, payment_reference,
        privacy_settings, student_plan, joined_at, last_active_at, group_id
      FROM students ORDER BY rowid DESC`
    ),
    queryRows('SELECT * FROM class_groups ORDER BY rowid ASC'),
    queryRows('SELECT * FROM session_slots ORDER BY rowid DESC'),
    queryRows('SELECT * FROM sessions ORDER BY grade_id ASC, order_number ASC'),
    queryRows('SELECT * FROM assignments ORDER BY rowid DESC'),
    queryRows('SELECT * FROM exams ORDER BY rowid DESC'),
    queryRows('SELECT * FROM exam_results ORDER BY rowid DESC'),
    queryRows('SELECT * FROM trainings ORDER BY grade_id ASC, order_index ASC'),
    queryRows('SELECT * FROM attendance_records ORDER BY rowid DESC'),
    queryRows('SELECT * FROM teacher_messages ORDER BY rowid DESC'),
    queryRows('SELECT * FROM forum_posts ORDER BY is_pinned DESC, rowid DESC'),
    queryRows('SELECT * FROM payment_requests ORDER BY rowid DESC'),
    fetchPlatformSettingsMapFromDb(),
  ]);

  const students = studentRows.map(mapRowToStudent);
  const groups: ClassGroup[] = groupRows.map(mapRowToClassGroup);
  const studentNameMap = new Map<string, string>();
  students.forEach((s) => studentNameMap.set(s.student.id, s.student.fullName));

  const explicitSlots: ClassSessionSlot[] = slotRows.map((r) => ({
    id: String(r.id),
    gradeId: String(r.grade_id),
    dayId: (r.day_id || 'friday') as DayOfWeekId,
    dayLabel: String(r.day_label || 'الجمعة'),
    timeLabel: String(r.time_label || ''),
    locationLabel: String(r.location_label || ''),
    sessionTitle: String(r.session_title || ''),
  }));

  const groupSlots: ClassSessionSlot[] = groups.flatMap((g) =>
    g.schedules.map((sch, sIdx) => ({
      id: `${g.id}#m${sIdx + 1}`,
      gradeId: g.gradeId,
      dayId: sch.dayId,
      dayLabel: sch.dayLabel,
      timeLabel: sch.timeLabel,
      locationLabel: sch.locationLabel || g.primaryLocation,
      sessionTitle: g.name,
    }))
  );

  const slots = [...groupSlots, ...explicitSlots];

  const sessions: ClassSessionRecord[] = sessionRows.map((r) => {
    const metaObj = safeJsonParse<Record<string, any>>(r.pdf_meta, {});
    const dateTextStr = String(r.date_text || '');
    const inferredUpcoming =
      metaObj.sessionState === 'upcoming' ||
      dateTextStr.includes('قريب') ||
      dateTextStr.includes('لم تبدأ');

    return {
      id: String(r.id),
      stageId: metaObj.stageId ? String(metaObj.stageId) : undefined,
      gradeId: String(r.grade_id),
      groupId: r.group_id
        ? String(r.group_id)
        : metaObj.groupId
        ? String(metaObj.groupId)
        : undefined,
      slotId: metaObj.slotId ? String(metaObj.slotId) : undefined,
      scheduleId: metaObj.scheduleId ? String(metaObj.scheduleId) : undefined,
      scheduledAtIso: metaObj.scheduledAtIso
        ? String(metaObj.scheduledAtIso)
        : undefined,
      sessionType: metaObj.sessionType ? String(metaObj.sessionType) : undefined,
      autoNextInSequence: Boolean(metaObj.autoNextInSequence),
      homeworkStatus: metaObj.homeworkStatus as ClassSessionRecord['homeworkStatus'],
      linkedAssignmentId: metaObj.linkedAssignmentId
        ? String(metaObj.linkedAssignmentId)
        : undefined,
      attendanceTaken: Boolean(metaObj.attendanceTaken),
      orderNumber: Number(r.order_number || 1),
      title: String(r.title || ''),
      dateText: dateTextStr,
      branch: String(r.branch || 'النحو'),
      pdfTitle: String(r.pdf_title || 'PDF شرح الحصة'),
      pdfUrl: r.pdf_url ? String(r.pdf_url) : undefined,
      pdfMeta: r.pdf_meta ? String(r.pdf_meta) : undefined,
      pdfExtractedText: metaObj.pdfExtractedText
        ? String(metaObj.pdfExtractedText)
        : undefined,
      supportPdfTitle: metaObj.supportPdfTitle
        ? String(metaObj.supportPdfTitle)
        : 'PDF Support الحصة',
      supportPdfUrl: metaObj.supportPdfUrl
        ? String(metaObj.supportPdfUrl)
        : undefined,
      supportPdfMeta: metaObj.supportPdfMeta
        ? String(metaObj.supportPdfMeta)
        : undefined,
      supportPdfExtractedText: metaObj.supportPdfExtractedText
        ? String(metaObj.supportPdfExtractedText)
        : undefined,
      sessionState: inferredUpcoming
        ? 'upcoming'
        : metaObj.sessionState === 'old' || metaObj.sessionState === 'current'
        ? metaObj.sessionState
        : undefined,
      dayAndTimeText: metaObj.dayAndTimeText
        ? String(metaObj.dayAndTimeText)
        : dateTextStr,
      centerLocation: metaObj.centerLocation
        ? String(metaObj.centerLocation)
        : undefined,
      teacherMessage: metaObj.teacherMessage
        ? String(metaObj.teacherMessage)
        : String(r.lesson_summary || ''),
      aiTeacherExplanation: metaObj.aiTeacherExplanation
        ? String(metaObj.aiTeacherExplanation)
        : String(r.lesson_summary || ''),
      lessonSummary: String(r.lesson_summary || ''),
      keyRules: safeJsonParse<string[]>(r.key_rules, []),
      electronicDrillsCount: Number(r.electronic_drills_count || 0),
      isCompleted: false,
      sessionQuestions: Array.isArray(metaObj.sessionQuestions)
        ? metaObj.sessionQuestions
        : undefined,
    };
  });

  const assignments: AssignmentItem[] = assignmentRows.map((r) => {
    const questions = safeJsonParse<AssignmentItem['sampleQuestions']>(
      r.questions_json,
      []
    );
    return {
      id: String(r.id),
      gradeId: String(r.grade_id),
      groupId: r.group_id ? String(r.group_id) : undefined,
      sessionId: r.session_id ? String(r.session_id) : undefined,
      lessonTitle: String(r.lesson_title || ''),
      title: String(r.title || ''),
      description: r.description ? String(r.description) : undefined,
      submissionMode: (r.submission_mode === 'online_only'
        ? 'online_only'
        : 'paper_and_online') as AssignmentItem['submissionMode'],
      deliveryStatus: (r.delivery_status === 'delivered'
        ? 'delivered'
        : 'pending') as AssignmentItem['deliveryStatus'],
      deliveredAt: r.delivered_at ? String(r.delivered_at) : undefined,
      totalScore: questions.length,
      branch: String(r.branch || 'النحو'),
      questionsCount: questions.length,
      dueDateText: String(r.due_date_text || ''),
      suggestedDurationMinutes: Number(r.suggested_duration_minutes || 30),
      status: 'new',
      fileUrl: r.file_url ? String(r.file_url) : undefined,
      fileMeta: r.file_meta ? String(r.file_meta) : undefined,
      sampleQuestions: questions,
    };
  });

  const examTitleMap = new Map<string, string>();
  const exams: ExamItem[] = examRows.map((r) => {
    const questions = safeJsonParse<ExamItem['sampleQuestions']>(
      r.questions_json,
      []
    );
    examTitleMap.set(String(r.id), String(r.title || ''));
    return {
      id: String(r.id),
      gradeId: String(r.grade_id),
      groupId: r.group_id ? String(r.group_id) : undefined,
      sessionNumber: r.session_number ? Number(r.session_number) : undefined,
      title: String(r.title || ''),
      branch: String(r.branch || 'شامل'),
      isCumulative: Boolean(Number(r.is_cumulative)),
      durationMinutes: Number(r.duration_minutes || 25),
      questionsCount: questions.length,
      status: (r.status || 'available') as
        | 'available'
        | 'upcoming'
        | 'completed',
      scheduledDate: String(r.scheduled_date || ''),
      sampleQuestions: questions,
    };
  });

  const examResults: ExamResultRecord[] = examResultRows.map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    studentName: studentNameMap.get(String(r.student_id)) || 'طالب',
    examId: String(r.exam_id),
    examTitle: examTitleMap.get(String(r.exam_id)) || 'اختبار',
    scoreCount: Number(r.score_count || 0),
    totalCount: Number(r.total_count || 0),
    scorePercent: Number(r.score_percent || 0),
    scoreLabel: String(r.score_label || ''),
    submittedAt: String(r.submitted_at || ''),
  }));

  const trainings: CurriculumMapNode[] = trainingRows.map((r, idx) => {
    const questions = safeJsonParse<CurriculumMapNode['sampleQuestions']>(
      r.questions_json,
      []
    );
    return {
      id: String(r.id),
      gradeId: String(r.grade_id),
      groupId: r.group_id ? String(r.group_id) : undefined,
      orderIndex: Number(r.order_index || idx + 1),
      nodeType:
        r.node_type === 'cumulative_exam' ? 'cumulative_exam' : 'lesson',
      title: String(r.title || ''),
      subtitle: String(r.subtitle || ''),
      branch: (r.branch || 'النحو') as any,
      status: 'not_started',
      questionsCount: Number(r.questions_count || questions.length || 100),
      completedQuestionsCount: 0,
      sampleQuestions: questions,
    };
  });

  const attendance: AttendanceRecordItem[] = attendanceRows.map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    studentName: studentNameMap.get(String(r.student_id)) || 'طالب',
    sessionTitle: String(r.session_title || ''),
    dateText: String(r.date_text || ''),
    status: (r.status || 'present') as 'present' | 'absent' | 'excused',
    createdAt: String(r.created_at || ''),
  }));

  const teacherMessages: TeacherMessage[] = messageRows.map((m, idx) => ({
    id: String(m.id),
    gradeId: String(m.grade_id || 'all'),
    title: String(m.title || ''),
    content: String(m.content || ''),
    createdAt: String(m.created_at || ''),
    isLatest: idx === 0,
    commentsLocked: Boolean(Number(m.comments_locked)),
    reactions: {},
    comments: [],
  }));

  const forumPosts: ForumPostItem[] = forumPostRows.map((p) => ({
    id: String(p.id),
    gradeId: String(p.grade_id),
    visibilityScope: (p.visibility_scope === 'gender_private'
      ? 'gender_private'
      : 'public') as ForumVisibilityScope,
    authorGender: (p.author_gender === 'female' ? 'female' : 'male') as Gender,
    authorName: String(p.author_name || ''),
    authorRole: (p.author_role || 'student') as
      | 'student'
      | 'teacher'
      | 'assistant',
    isAnonymous: Boolean(Number(p.is_anonymous)),
    branch: (p.branch || 'عام') as any,
    title: String(p.title || ''),
    content: String(p.content || ''),
    attachment: safeJsonParse(p.attachment_json, undefined),
    createdAt: String(p.created_at || ''),
    likesCount: Number(p.likes_count || 0),
    isPinned: Boolean(Number(p.is_pinned)),
    comments: [],
  }));

  const paymentRequests: PaymentRequestRecord[] = paymentRequestRows.map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    studentName: String(r.student_name || ''),
    studentPhone: String(r.student_phone || ''),
    stageId: r.stage_id ? String(r.stage_id) : undefined,
    gradeId: r.grade_id ? String(r.grade_id) : undefined,
    amount: Number(r.amount || 0),
    paymentMethod: (r.payment_method || 'vodafone') as any,
    senderNumber: String(r.sender_number || ''),
    proofImageUrl: String(r.proof_image_url || ''),
    proofImageMeta: r.proof_image_meta ? String(r.proof_image_meta) : undefined,
    status: (r.status || 'pending_review') as PaymentRequestStatus,
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  }));

  return {
    students,
    groups,
    slots,
    sessions,
    assignments,
    exams,
    examResults,
    trainings,
    attendance,
    teacherMessages,
    forumPosts,
    settingsMap,
    paymentRequests,
  };
}

export async function updateStudentStatusByTeacher(
  studentId: string,
  status: AccountStatus
): Promise<void> {
  const dbStatusValue =
    status === 'approved'
      ? 'Approved'
      : status === 'rejected'
      ? 'Rejected'
      : 'pending_approval';
  await query('UPDATE students SET account_status = ? WHERE id = ?', [
    dbStatusValue,
    studentId,
  ]);
  if (memoryCache.studentById[studentId]) {
    memoryCache.studentById[studentId].student.accountStatus = status;
  }
}

export async function updateStudentPaymentStatusByTeacher(
  studentId: string,
  isPaid: boolean,
  accountStatus?: AccountStatus
): Promise<void> {
  if (accountStatus) {
    const dbStatusValue =
      accountStatus === 'approved'
        ? 'Approved'
        : accountStatus === 'rejected'
        ? 'Rejected'
        : 'pending_approval';
    await query(
      'UPDATE students SET subscription_paid = ?, account_status = ? WHERE id = ?',
      [isPaid ? 1 : 0, dbStatusValue, studentId]
    );
  } else {
    await query('UPDATE students SET subscription_paid = ? WHERE id = ?', [
      isPaid ? 1 : 0,
      studentId,
    ]);
  }
  if (memoryCache.studentById[studentId]) {
    memoryCache.studentById[studentId].student.subscriptionPaid = isPaid;
    if (accountStatus) {
      memoryCache.studentById[studentId].student.accountStatus = accountStatus;
    }
  }
  clearMemoryCache();
}

export async function createOrUpdatePaymentRequestInDb(params: {
  studentId: string;
  studentName: string;
  studentPhone: string;
  stageId?: string;
  gradeId?: string;
  amount: number;
  paymentMethod: 'vodafone' | 'etisalat' | 'orange' | 'instapay' | 'we';
  senderNumber: string;
  proofImageUrl: string;
  proofImageMeta?: string;
  notes?: string;
}): Promise<PaymentRequestRecord> {
  await initDatabaseSchema();
  const nowStr = formatArabicTimestamp();
  const existing = await queryRows(
    'SELECT id FROM payment_requests WHERE student_id = ? ORDER BY rowid DESC LIMIT 1',
    [params.studentId]
  );

  let requestId = `pr-${Date.now()}`;
  if (existing.length > 0) {
    requestId = String(existing[0].id);
    await query(
      `UPDATE payment_requests SET
        student_name = ?,
        student_phone = ?,
        stage_id = ?,
        grade_id = ?,
        amount = ?,
        payment_method = ?,
        sender_number = ?,
        proof_image_url = ?,
        proof_image_meta = ?,
        status = 'pending_review',
        rejection_reason = NULL,
        updated_at = ?
      WHERE id = ?`,
      [
        params.studentName,
        params.studentPhone,
        params.stageId || null,
        params.gradeId || null,
        params.amount,
        params.paymentMethod,
        params.senderNumber.trim(),
        params.proofImageUrl,
        params.proofImageMeta || null,
        nowStr,
        requestId,
      ]
    );
  } else {
    await query(
      `INSERT INTO payment_requests (
        id, student_id, student_name, student_phone, stage_id, grade_id,
        amount, payment_method, sender_number, proof_image_url, proof_image_meta,
        status, rejection_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', NULL, ?, ?)`,
      [
        requestId,
        params.studentId,
        params.studentName,
        params.studentPhone,
        params.stageId || null,
        params.gradeId || null,
        params.amount,
        params.paymentMethod,
        params.senderNumber.trim(),
        params.proofImageUrl,
        params.proofImageMeta || null,
        nowStr,
        nowStr,
      ]
    );
  }

  // Also sync student table payment fields
  await query(
    `UPDATE students SET
      payment_method = ?,
      payment_reference = ?,
      subscription_paid = 0,
      account_status = 'pending_approval'
    WHERE id = ?`,
    [params.paymentMethod, params.senderNumber.trim(), params.studentId]
  );

  clearMemoryCache();

  return {
    id: requestId,
    studentId: params.studentId,
    studentName: params.studentName,
    studentPhone: params.studentPhone,
    stageId: params.stageId,
    gradeId: params.gradeId,
    amount: params.amount,
    paymentMethod: params.paymentMethod,
    senderNumber: params.senderNumber.trim(),
    proofImageUrl: params.proofImageUrl,
    proofImageMeta: params.proofImageMeta,
    status: 'pending_review',
    createdAt: nowStr,
    updatedAt: nowStr,
  };
}

export async function fetchStudentPaymentRequestFromDb(
  studentId: string
): Promise<PaymentRequestRecord | null> {
  await initDatabaseSchema();
  const rows = await queryRows(
    'SELECT * FROM payment_requests WHERE student_id = ? ORDER BY rowid DESC LIMIT 1',
    [studentId]
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    id: String(r.id),
    studentId: String(r.student_id),
    studentName: String(r.student_name || ''),
    studentPhone: String(r.student_phone || ''),
    stageId: r.stage_id ? String(r.stage_id) : undefined,
    gradeId: r.grade_id ? String(r.grade_id) : undefined,
    amount: Number(r.amount || 0),
    paymentMethod: (r.payment_method || 'vodafone') as any,
    senderNumber: String(r.sender_number || ''),
    proofImageUrl: String(r.proof_image_url || ''),
    proofImageMeta: r.proof_image_meta ? String(r.proof_image_meta) : undefined,
    status: (r.status || 'pending_review') as PaymentRequestStatus,
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export async function fetchAllPaymentRequestsFromDb(): Promise<PaymentRequestRecord[]> {
  await initDatabaseSchema();
  const rows = await queryRows(
    'SELECT * FROM payment_requests ORDER BY rowid DESC'
  );
  return rows.map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    studentName: String(r.student_name || ''),
    studentPhone: String(r.student_phone || ''),
    stageId: r.stage_id ? String(r.stage_id) : undefined,
    gradeId: r.grade_id ? String(r.grade_id) : undefined,
    amount: Number(r.amount || 0),
    paymentMethod: (r.payment_method || 'vodafone') as any,
    senderNumber: String(r.sender_number || ''),
    proofImageUrl: String(r.proof_image_url || ''),
    proofImageMeta: r.proof_image_meta ? String(r.proof_image_meta) : undefined,
    status: (r.status || 'pending_review') as PaymentRequestStatus,
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  }));
}

export async function updatePaymentRequestStatusByTeacher(params: {
  requestId: string;
  studentId: string;
  status: PaymentRequestStatus;
  rejectionReason?: string;
}): Promise<void> {
  await initDatabaseSchema();
  const nowStr = formatArabicTimestamp();
  await query(
    `UPDATE payment_requests SET
      status = ?,
      rejection_reason = ?,
      updated_at = ?
    WHERE id = ?`,
    [params.status, params.rejectionReason || null, nowStr, params.requestId]
  );

  if (params.status === 'approved') {
    await query(
      `UPDATE students SET
        subscription_paid = 1,
        account_status = 'approved'
      WHERE id = ?`,
      [params.studentId]
    );
    if (memoryCache.studentById[params.studentId]) {
      memoryCache.studentById[params.studentId].student.subscriptionPaid = true;
      memoryCache.studentById[params.studentId].student.accountStatus = 'approved';
    }
  } else if (params.status === 'rejected') {
    await query(
      `UPDATE students SET
        subscription_paid = 0,
        account_status = 'rejected'
      WHERE id = ?`,
      [params.studentId]
    );
    if (memoryCache.studentById[params.studentId]) {
      memoryCache.studentById[params.studentId].student.subscriptionPaid = false;
      memoryCache.studentById[params.studentId].student.accountStatus = 'rejected';
    }
  } else if (params.status === 'resubmit_needed') {
    await query(
      `UPDATE students SET
        subscription_paid = 0,
        account_status = 'pending_approval'
      WHERE id = ?`,
      [params.studentId]
    );
    if (memoryCache.studentById[params.studentId]) {
      memoryCache.studentById[params.studentId].student.subscriptionPaid = false;
      memoryCache.studentById[params.studentId].student.accountStatus = 'pending_approval';
    }
  }

  clearMemoryCache();
}

export async function deleteStudentByTeacher(studentId: string): Promise<void> {
  await initDatabaseSchema();
  await query('DELETE FROM students WHERE id = ?', [studentId]);
  await query('DELETE FROM payment_requests WHERE student_id = ?', [studentId]);
  await query('DELETE FROM attendance_records WHERE student_id = ?', [studentId]);
  delete memoryCache.studentById[studentId];
  delete memoryCache.bundleByStudentId[studentId];
  clearMemoryCache();
}

export async function createSessionSlotByTeacher(
  slot: Omit<ClassSessionSlot, 'id'> & { sessionTitle?: string }
): Promise<ClassSessionSlot> {
  const id = `slot-${Date.now()}`;
  const nowStr = formatArabicTimestamp();
  const title = slot.sessionTitle || 'حصة اللغة العربية الأسبوعية';
  await query(
    `INSERT INTO session_slots (
      id, grade_id, day_id, day_label, time_label, location_label, session_title, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      slot.gradeId,
      slot.dayId,
      slot.dayLabel,
      slot.timeLabel,
      slot.locationLabel,
      title,
      nowStr,
    ]
  );
  clearMemoryCache();
  return {
    id,
    gradeId: slot.gradeId,
    dayId: slot.dayId,
    dayLabel: slot.dayLabel,
    timeLabel: slot.timeLabel,
    locationLabel: slot.locationLabel,
    sessionTitle: title,
  };
}

export async function deleteSessionSlotByTeacher(slotId: string): Promise<void> {
  await query('DELETE FROM session_slots WHERE id = ?', [slotId]);
  clearMemoryCache();
}

export async function fetchSessionSlotsByGradeFromDb(
  gradeId: string
): Promise<ClassSessionSlot[]> {
  await initDatabaseSchema();
  const [slotRows, groupRows] = await Promise.all([
    queryRows(
      'SELECT * FROM session_slots WHERE grade_id = ? ORDER BY rowid ASC',
      [gradeId]
    ),
    queryRows(
      'SELECT * FROM class_groups WHERE grade_id = ? ORDER BY rowid ASC',
      [gradeId]
    ),
  ]);

  const explicitSlots: ClassSessionSlot[] = slotRows.map((r) => ({
    id: String(r.id),
    gradeId: String(r.grade_id),
    dayId: (r.day_id || 'friday') as DayOfWeekId,
    dayLabel: String(r.day_label || 'الجمعة'),
    timeLabel: String(r.time_label || ''),
    locationLabel: String(r.location_label || ''),
    sessionTitle: String(r.session_title || ''),
  }));

  const groupSlots: ClassSessionSlot[] = groupRows.flatMap((r) => {
    const grp = mapRowToClassGroup(r);
    return grp.schedules.map((sch, idx) => ({
      id: `${grp.id}#m${idx + 1}`,
      gradeId: grp.gradeId,
      dayId: sch.dayId,
      dayLabel: sch.dayLabel,
      timeLabel: sch.timeLabel,
      locationLabel: sch.locationLabel || grp.primaryLocation,
      sessionTitle: grp.name,
    }));
  });

  return [...groupSlots, ...explicitSlots];
}

async function demoteCurrentSessionsForGradeInDb(
  gradeId: string,
  excludeSessionId?: string
): Promise<void> {
  const rows = await queryRows(
    'SELECT id, pdf_meta, date_text FROM sessions WHERE grade_id = ? ORDER BY order_number ASC',
    [gradeId]
  );

  // Determine which existing sessions are currently considered 'current'
  const explicitCurrentIds = rows
    .filter((r) => {
      if (excludeSessionId && String(r.id) === excludeSessionId) return false;
      const meta = safeJsonParse<Record<string, any>>(r.pdf_meta, {});
      return meta.sessionState === 'current';
    })
    .map((r) => String(r.id));

  // Also check if there were sessions without explicit state that acted as current
  const candidateIds = new Set<string>(explicitCurrentIds);
  if (candidateIds.size === 0) {
    rows.forEach((r) => {
      if (excludeSessionId && String(r.id) === excludeSessionId) return;
      const meta = safeJsonParse<Record<string, any>>(r.pdf_meta, {});
      const dt = String(r.date_text || '');
      const isUpcoming =
        meta.sessionState === 'upcoming' ||
        dt.includes('قريب') ||
        dt.includes('لم تبدأ');
      if (!isUpcoming && meta.sessionState !== 'old') {
        candidateIds.add(String(r.id));
      }
    });
  }

  for (const row of rows) {
    const rowId = String(row.id);
    if (!candidateIds.has(rowId)) continue;
    const meta = safeJsonParse<Record<string, any>>(row.pdf_meta, {});
    const updatedMeta = {
      ...meta,
      sessionState: 'old',
    };
    await query('UPDATE sessions SET pdf_meta = ? WHERE id = ?', [
      JSON.stringify(updatedMeta),
      rowId,
    ]);
  }
}

export interface UpsertSessionParams {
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
  lessonSummary?: string;
  keyRules?: string[];
  electronicDrillsCount?: number;
  isCompleted?: boolean;
  sessionQuestions?: ClassSessionRecord['sessionQuestions'];
}

export async function createSessionByTeacher(
  params: UpsertSessionParams
): Promise<string> {
  const id = `sess-${Date.now()}`;
  const nowStr = formatArabicTimestamp();
  const targetState = params.sessionState || 'current';

  if (targetState === 'current') {
    await demoteCurrentSessionsForGradeInDb(params.gradeId, id);
  }

  const baseMeta = safeJsonParse<Record<string, any>>(params.pdfMeta, {});
  const combinedMeta = {
    ...baseMeta,
    stageId: params.stageId || undefined,
    groupId: params.groupId || undefined,
    slotId: params.slotId || undefined,
    scheduleId: params.scheduleId || undefined,
    scheduledAtIso: params.scheduledAtIso || undefined,
    sessionType: params.sessionType || undefined,
    autoNextInSequence: Boolean(params.autoNextInSequence),
    homeworkStatus: params.homeworkStatus || undefined,
    linkedAssignmentId: params.linkedAssignmentId || undefined,
    attendanceTaken: Boolean(params.attendanceTaken),
    pdfExtractedText: params.pdfExtractedText || undefined,
    supportPdfTitle: params.supportPdfTitle || 'PDF Support الحصة',
    supportPdfUrl: params.supportPdfUrl || undefined,
    supportPdfMeta: params.supportPdfMeta || undefined,
    supportPdfExtractedText: params.supportPdfExtractedText || undefined,
    sessionState: targetState,
    dayAndTimeText: params.dayAndTimeText || params.dateText,
    centerLocation: params.centerLocation || undefined,
    teacherMessage: params.teacherMessage || params.lessonSummary,
    aiTeacherExplanation: params.aiTeacherExplanation || params.lessonSummary,
    sessionQuestions: params.sessionQuestions || undefined,
  };

  await query(
    `INSERT INTO sessions (
      id, grade_id, group_id, order_number, title, date_text, branch,
      pdf_title, pdf_url, pdf_meta, lesson_summary, key_rules, electronic_drills_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.gradeId,
      params.groupId || null,
      params.orderNumber,
      params.title,
      params.dateText,
      params.branch,
      params.pdfTitle,
      params.pdfUrl || null,
      JSON.stringify(combinedMeta),
      params.lessonSummary || params.teacherMessage || '',
      JSON.stringify(params.keyRules || []),
      params.electronicDrillsCount ?? params.sessionQuestions?.length ?? 0,
      nowStr,
    ]
  );

  // If teacher enabled automatic next session in sequence (`تحديد الحصة التالية تلقائيًا حسب التسلسل`),
  // create the next sequential session placeholder scheduled for the next week on the same slot!
  if (params.autoNextInSequence) {
    const nextOrder = (Number(params.orderNumber) || 1) + 1;
    const nextId = `sess-${Date.now() + 1}`;
    let nextScheduledIso: string | undefined = undefined;
    if (params.scheduledAtIso) {
      const d = new Date(params.scheduledAtIso);
      if (!isNaN(d.getTime())) {
        d.setDate(d.getDate() + 7);
        nextScheduledIso = d.toISOString();
      }
    }
    const nextMeta = {
      stageId: params.stageId || undefined,
      groupId: params.groupId || undefined,
      slotId: params.slotId || undefined,
      scheduledAtIso: nextScheduledIso,
      sessionType: params.sessionType || 'حصة شرح جديدة',
      autoNextInSequence: false,
      sessionState: 'upcoming',
      dayAndTimeText: params.dayAndTimeText || params.dateText,
      centerLocation: params.centerLocation || undefined,
      teacherMessage: `الحصة رقم ${nextOrder} المجدولة تلقائيًا حسب التسلسل.`,
      aiTeacherExplanation: '',
      supportPdfTitle: 'PDF Support الحصة',
    };
    await query(
      `INSERT INTO sessions (
        id, grade_id, group_id, order_number, title, date_text, branch,
        pdf_title, pdf_url, pdf_meta, lesson_summary, key_rules, electronic_drills_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nextId,
        params.gradeId,
        params.groupId || null,
        nextOrder,
        `الحصة التالية (${nextOrder}) — ${params.branch}`,
        `${params.dayAndTimeText || params.dateText} (لم تبدأ)`,
        params.branch,
        `PDF شرح الحصة ${nextOrder}`,
        null,
        JSON.stringify(nextMeta),
        `الحصة رقم ${nextOrder} في تسلسل المنهج`,
        JSON.stringify([`الحصة رقم ${nextOrder} — ${params.branch}`]),
        0,
        nowStr,
      ]
    );
  }

  clearMemoryCache();
  return id;
}

export async function updateSessionByTeacher(
  sessionId: string,
  params: UpsertSessionParams
): Promise<void> {
  const targetState = params.sessionState || 'current';

  const baseMeta = safeJsonParse<Record<string, any>>(params.pdfMeta, {});
  const combinedMeta = {
    ...baseMeta,
    stageId: params.stageId || baseMeta.stageId || undefined,
    groupId: params.groupId !== undefined ? params.groupId : baseMeta.groupId,
    slotId: params.slotId !== undefined ? params.slotId : baseMeta.slotId,
    scheduleId:
      params.scheduleId !== undefined ? params.scheduleId : baseMeta.scheduleId,
    scheduledAtIso:
      params.scheduledAtIso !== undefined
        ? params.scheduledAtIso
        : baseMeta.scheduledAtIso,
    sessionType:
      params.sessionType !== undefined
        ? params.sessionType
        : baseMeta.sessionType,
    autoNextInSequence:
      params.autoNextInSequence !== undefined
        ? Boolean(params.autoNextInSequence)
        : Boolean(baseMeta.autoNextInSequence),
    homeworkStatus:
      params.homeworkStatus !== undefined
        ? params.homeworkStatus
        : baseMeta.homeworkStatus,
    linkedAssignmentId:
      params.linkedAssignmentId !== undefined
        ? params.linkedAssignmentId
        : baseMeta.linkedAssignmentId,
    attendanceTaken:
      params.attendanceTaken !== undefined
        ? Boolean(params.attendanceTaken)
        : Boolean(baseMeta.attendanceTaken),
    pdfExtractedText: params.pdfExtractedText || undefined,
    supportPdfTitle: params.supportPdfTitle || 'PDF Support الحصة',
    supportPdfUrl: params.supportPdfUrl || undefined,
    supportPdfMeta: params.supportPdfMeta || undefined,
    supportPdfExtractedText: params.supportPdfExtractedText || undefined,
    sessionState: targetState,
    dayAndTimeText: params.dayAndTimeText || params.dateText,
    centerLocation: params.centerLocation || undefined,
    teacherMessage: params.teacherMessage || params.lessonSummary,
    aiTeacherExplanation: params.aiTeacherExplanation || params.lessonSummary,
    sessionQuestions: params.sessionQuestions || undefined,
  };

  await query(
    `UPDATE sessions SET
      grade_id = ?,
      group_id = ?,
      order_number = ?,
      title = ?,
      date_text = ?,
      branch = ?,
      pdf_title = ?,
      pdf_url = ?,
      pdf_meta = ?,
      lesson_summary = ?,
      key_rules = ?,
      electronic_drills_count = ?
    WHERE id = ?`,
    [
      params.gradeId,
      params.groupId || null,
      params.orderNumber,
      params.title,
      params.dateText,
      params.branch,
      params.pdfTitle,
      params.pdfUrl || null,
      JSON.stringify(combinedMeta),
      params.lessonSummary || params.teacherMessage || '',
      JSON.stringify(params.keyRules || []),
      params.electronicDrillsCount ?? params.sessionQuestions?.length ?? 0,
      sessionId,
    ]
  );
  clearMemoryCache();
}

/**
 * ترحيل الحصة (Transition Session State):
 * - إذا كانت الحصة في قسم الحصص القادمة (upcoming) -> تنتقل إلى الحصة الحالية (current)، وتتحول الحصة الحالية السابقة تلقائيًا إلى الحصص القديمة (old).
 * - إذا كانت الحصة في قسم الحصة الحالية (current) -> تنتقل إلى الحصص القديمة (old)، وإذا وجدت حصة قادمة بعدها تتحول تلقائيًا إلى الحصة الحالية (current).
 * - إذا كانت الحصة قديمة (old) وتم الضغط على ترحيلها للحالية -> تنتقل إلى الحصة الحالية (current) وتتحول الحالية السابقة إلى قديمة (old).
 */
export async function transitionSessionStateByTeacher(
  sessionId: string
): Promise<{ message: string }> {
  const targetRows = await queryRows(
    'SELECT * FROM sessions WHERE id = ? LIMIT 1',
    [sessionId]
  );
  if (targetRows.length === 0) {
    return { message: 'الحصة غير موجودة' };
  }

  const targetRow = targetRows[0];
  const gradeId = String(targetRow.grade_id);
  const targetMeta = safeJsonParse<Record<string, any>>(targetRow.pdf_meta, {});
  const dateTextStr = String(targetRow.date_text || '');
  const isUpcoming =
    targetMeta.sessionState === 'upcoming' ||
    dateTextStr.includes('قريب') ||
    dateTextStr.includes('لم تبدأ');
  const currentState: 'old' | 'current' | 'upcoming' = isUpcoming
    ? 'upcoming'
    : targetMeta.sessionState === 'old'
    ? 'old'
    : 'current';

  if (currentState === 'upcoming') {
    // 1. Demote previous current session(s) of the same grade to 'old'
    await demoteCurrentSessionsForGradeInDb(gradeId, sessionId);

    // 2. Promote this upcoming session to 'current'
    const newDateText =
      dateTextStr.includes('قريب') || dateTextStr.includes('لم تبدأ')
        ? targetMeta.dayAndTimeText &&
          !String(targetMeta.dayAndTimeText).includes('قريب') &&
          !String(targetMeta.dayAndTimeText).includes('لم تبدأ')
          ? String(targetMeta.dayAndTimeText)
          : 'متاح الآن'
        : dateTextStr;

    const updatedMeta = {
      ...targetMeta,
      sessionState: 'current',
    };
    await query(
      'UPDATE sessions SET pdf_meta = ?, date_text = ? WHERE id = ?',
      [JSON.stringify(updatedMeta), newDateText, sessionId]
    );
    clearMemoryCache();
    return {
      message:
        'تم ترحيل الحصة إلى «الحصة الحالية» وتحويل الحصة الحالية السابقة إلى «الحصص القديمة»',
    };
  }

  if (currentState === 'current') {
    // 1. Move this current session to 'old'
    const updatedCurrentMeta = {
      ...targetMeta,
      sessionState: 'old',
    };
    await query('UPDATE sessions SET pdf_meta = ? WHERE id = ?', [
      JSON.stringify(updatedCurrentMeta),
      sessionId,
    ]);

    // 2. Check if there is an upcoming session for the same grade and promote the next one
    const allGradeRows = await queryRows(
      'SELECT * FROM sessions WHERE grade_id = ? ORDER BY order_number ASC',
      [gradeId]
    );
    const nextUpcomingRow = allGradeRows.find((r) => {
      if (String(r.id) === sessionId) return false;
      const m = safeJsonParse<Record<string, any>>(r.pdf_meta, {});
      const dt = String(r.date_text || '');
      return (
        m.sessionState === 'upcoming' ||
        dt.includes('قريب') ||
        dt.includes('لم تبدأ')
      );
    });

    if (nextUpcomingRow) {
      const nextMeta = safeJsonParse<Record<string, any>>(
        nextUpcomingRow.pdf_meta,
        {}
      );
      const nextDt = String(nextUpcomingRow.date_text || '');
      const cleanDt =
        nextDt.includes('قريب') || nextDt.includes('لم تبدأ')
          ? nextMeta.dayAndTimeText &&
            !String(nextMeta.dayAndTimeText).includes('قريب') &&
            !String(nextMeta.dayAndTimeText).includes('لم تبدأ')
            ? String(nextMeta.dayAndTimeText)
            : 'متاح الآن'
          : nextDt;

      await query(
        'UPDATE sessions SET pdf_meta = ?, date_text = ? WHERE id = ?',
        [
          JSON.stringify({ ...nextMeta, sessionState: 'current' }),
          cleanDt,
          String(nextUpcomingRow.id),
        ]
      );
      clearMemoryCache();
      return {
        message: `تم ترحيل الحصة إلى «الحصص القديمة» وترقية الحصة القادمة «${nextUpcomingRow.title}» لتصبح الحصة الحالية تلقائيًا`,
      };
    }

    clearMemoryCache();
    return {
      message: 'تم ترحيل الحصة إلى قسم «الحصص القديمة»',
    };
  }

  // If old -> promote back to current and demote previous current
  await demoteCurrentSessionsForGradeInDb(gradeId, sessionId);
  const updatedOldMeta = {
    ...targetMeta,
    sessionState: 'current',
  };
  await query('UPDATE sessions SET pdf_meta = ? WHERE id = ?', [
    JSON.stringify(updatedOldMeta),
    sessionId,
  ]);
  clearMemoryCache();
  return {
    message: 'تم إعادة تفعيل الحصة كـ «حصة حالية»',
  };
}

export async function deleteSessionByTeacher(sessionId: string): Promise<void> {
  await query('DELETE FROM sessions WHERE id = ?', [sessionId]);
  clearMemoryCache();
}

export async function patchSessionMetaInDb(
  sessionId: string,
  metaUpdates: Record<string, any>
): Promise<void> {
  await initDatabaseSchema();
  const rows = await queryRows('SELECT pdf_meta FROM sessions WHERE id = ? LIMIT 1', [
    sessionId,
  ]);
  if (rows.length === 0) return;
  const currentMeta = safeJsonParse<Record<string, any>>(rows[0].pdf_meta, {});
  const nextMeta = { ...currentMeta, ...metaUpdates };
  await query('UPDATE sessions SET pdf_meta = ? WHERE id = ?', [
    JSON.stringify(nextMeta),
    sessionId,
  ]);
  clearMemoryCache();
}

export async function createAssignmentByTeacher(params: {
  gradeId: string;
  groupId?: string;
  sessionId?: string;
  lessonTitle: string;
  title: string;
  description?: string;
  submissionMode?: 'paper_and_online' | 'online_only';
  deliveryStatus?: 'pending' | 'delivered';
  deliveredAt?: string;
  branch: string;
  dueDateText: string;
  suggestedDurationMinutes: number;
  questions: AssignmentItem['sampleQuestions'];
  fileUrl?: string;
  fileMeta?: string;
}): Promise<string> {
  await initDatabaseSchema();
  const id = `hw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nowStr = formatArabicTimestamp();
  await query(
    `INSERT INTO assignments (
      id, grade_id, group_id, session_id, lesson_title, title, description,
      submission_mode, delivery_status, delivered_at,
      branch, due_date_text, suggested_duration_minutes, questions_json, file_url, file_meta, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.gradeId,
      params.groupId || null,
      params.sessionId || null,
      params.lessonTitle,
      params.title,
      params.description || null,
      params.submissionMode || 'paper_and_online',
      params.deliveryStatus || 'pending',
      params.deliveredAt || null,
      params.branch,
      params.dueDateText,
      params.suggestedDurationMinutes,
      JSON.stringify(params.questions),
      params.fileUrl || null,
      params.fileMeta || null,
      nowStr,
    ]
  );

  if (params.sessionId) {
    await patchSessionMetaInDb(params.sessionId, {
      homeworkStatus: 'attached',
      linkedAssignmentId: id,
    });
  }

  clearMemoryCache();
  return id;
}

export async function updateAssignmentByTeacher(
  assignmentId: string,
  params: {
    gradeId?: string;
    groupId?: string;
    sessionId?: string;
    lessonTitle?: string;
    title: string;
    description?: string;
    submissionMode?: 'paper_and_online' | 'online_only';
    deliveryStatus?: 'pending' | 'delivered';
    deliveredAt?: string;
    branch: string;
    dueDateText: string;
    suggestedDurationMinutes?: number;
    questions: AssignmentItem['sampleQuestions'];
    fileUrl?: string;
    fileMeta?: string;
  }
): Promise<void> {
  await initDatabaseSchema();
  await query(
    `UPDATE assignments SET
      lesson_title = COALESCE(?, lesson_title),
      title = ?,
      description = ?,
      submission_mode = ?,
      delivery_status = COALESCE(?, delivery_status),
      delivered_at = COALESCE(?, delivered_at),
      branch = ?,
      due_date_text = ?,
      suggested_duration_minutes = COALESCE(?, suggested_duration_minutes),
      questions_json = ?,
      file_url = ?,
      file_meta = ?
    WHERE id = ?`,
    [
      params.lessonTitle || null,
      params.title,
      params.description || null,
      params.submissionMode || 'paper_and_online',
      params.deliveryStatus || null,
      params.deliveredAt || null,
      params.branch,
      params.dueDateText,
      params.suggestedDurationMinutes || null,
      JSON.stringify(params.questions),
      params.fileUrl || null,
      params.fileMeta || null,
      assignmentId,
    ]
  );
  clearMemoryCache();
}

export async function deleteAssignmentByTeacher(
  assignmentId: string
): Promise<void> {
  await initDatabaseSchema();
  try {
    const rows = await queryRows(
      'SELECT session_id FROM assignments WHERE id = ? LIMIT 1',
      [assignmentId]
    );
    const linkedSid = rows[0]?.session_id ? String(rows[0].session_id) : '';
    if (linkedSid) {
      await patchSessionMetaInDb(linkedSid, {
        homeworkStatus: 'add_later',
        linkedAssignmentId: undefined,
      });
    }
  } catch {
    // ignore
  }
  await query('DELETE FROM assignments WHERE id = ?', [assignmentId]);
  clearMemoryCache();
}

export async function markSessionAttendanceAndDeliverHomeworkInDb(params: {
  gradeId: string;
  groupId?: string;
}): Promise<void> {
  await initDatabaseSchema();
  const nowStr = formatArabicTimestamp();
  try {
    if (params.groupId && params.groupId !== 'general') {
      await query(
        `UPDATE assignments SET delivery_status = 'delivered', delivered_at = ?
         WHERE grade_id = ? AND (group_id = ? OR group_id IS NULL) AND (delivery_status IS NULL OR delivery_status != 'delivered')`,
        [nowStr, params.gradeId, params.groupId]
      );
      const sessRows = await queryRows(
        'SELECT id, group_id, pdf_meta FROM sessions WHERE grade_id = ?',
        [params.gradeId]
      );
      for (const r of sessRows) {
        const meta = safeJsonParse<Record<string, any>>(r.pdf_meta, {});
        const rowGid = r.group_id ? String(r.group_id) : meta.groupId ? String(meta.groupId) : '';
        if (!rowGid || rowGid === params.groupId) {
          await query('UPDATE sessions SET pdf_meta = ? WHERE id = ?', [
            JSON.stringify({ ...meta, attendanceTaken: true }),
            String(r.id),
          ]);
        }
      }
    } else {
      await query(
        `UPDATE assignments SET delivery_status = 'delivered', delivered_at = ?
         WHERE grade_id = ? AND (delivery_status IS NULL OR delivery_status != 'delivered')`,
        [nowStr, params.gradeId]
      );
      const sessRows = await queryRows(
        'SELECT id, pdf_meta FROM sessions WHERE grade_id = ?',
        [params.gradeId]
      );
      for (const r of sessRows) {
        const meta = safeJsonParse<Record<string, any>>(r.pdf_meta, {});
        await query('UPDATE sessions SET pdf_meta = ? WHERE id = ?', [
          JSON.stringify({ ...meta, attendanceTaken: true }),
          String(r.id),
        ]);
      }
    }
  } catch {
    // non-blocking
  }
  clearMemoryCache();
}

export async function createExamByTeacher(params: {
  gradeId: string;
  groupId?: string;
  sessionNumber?: number;
  title: string;
  branch: string;
  isCumulative: boolean;
  durationMinutes: number;
  scheduledDate: string;
  status: 'available' | 'upcoming';
  questions: ExamItem['sampleQuestions'];
}): Promise<void> {
  const id = `ex-${Date.now()}`;
  const nowStr = formatArabicTimestamp();
  await query(
    `INSERT INTO exams (
      id, grade_id, group_id, session_number, title, branch, is_cumulative,
      duration_minutes, scheduled_date, status, questions_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.gradeId,
      params.groupId || null,
      params.sessionNumber || null,
      params.title,
      params.branch,
      params.isCumulative ? 1 : 0,
      params.durationMinutes,
      params.scheduledDate,
      params.status,
      JSON.stringify(params.questions),
      nowStr,
    ]
  );
  clearMemoryCache();
}

export async function deleteExamByTeacher(examId: string): Promise<void> {
  await query('DELETE FROM exams WHERE id = ?', [examId]);
  clearMemoryCache();
}

export async function createTrainingNodeByTeacher(params: {
  gradeId: string;
  groupId?: string;
  orderIndex: number;
  nodeType: 'lesson' | 'cumulative_exam';
  title: string;
  subtitle: string;
  branch: string;
  questionsCount: number;
  questions: CurriculumMapNode['sampleQuestions'];
}): Promise<void> {
  const id = `node-${Date.now()}`;
  const nowStr = formatArabicTimestamp();
  await query(
    `INSERT INTO trainings (
      id, grade_id, group_id, order_index, node_type, title, subtitle, branch, questions_count, questions_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.gradeId,
      params.groupId || null,
      params.orderIndex,
      params.nodeType,
      params.title,
      params.subtitle,
      params.branch,
      params.questionsCount,
      JSON.stringify(params.questions),
      nowStr,
    ]
  );
  clearMemoryCache();
}

export async function deleteTrainingNodeByTeacher(
  nodeId: string
): Promise<void> {
  await query('DELETE FROM trainings WHERE id = ?', [nodeId]);
  clearMemoryCache();
}

export async function recordAttendanceByTeacher(params: {
  studentId: string;
  sessionTitle: string;
  dateText: string;
  status: 'present' | 'absent' | 'excused';
}): Promise<void> {
  const id = `att-${Date.now()}`;
  const nowStr = formatArabicTimestamp();
  await query(
    `INSERT INTO attendance_records (
      id, student_id, session_title, date_text, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.studentId,
      params.sessionTitle,
      params.dateText,
      params.status,
      nowStr,
    ]
  );
}

export async function recordBatchAttendanceByTeacher(
  records: {
    studentId: string;
    sessionTitle: string;
    dateText: string;
    status: 'present' | 'absent' | 'excused';
  }[]
): Promise<void> {
  const nowStr = formatArabicTimestamp();
  for (const r of records) {
    const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      await query(
        `INSERT INTO attendance_records (
          id, student_id, session_title, date_text, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [id, r.studentId, r.sessionTitle, r.dateText, r.status, nowStr]
      );
    } catch {
      // ignore individual row failure
    }
  }
}

export async function deleteAttendanceByTeacher(attId: string): Promise<void> {
  await query('DELETE FROM attendance_records WHERE id = ?', [attId]);
}

export async function createTeacherMessageByTeacher(params: {
  gradeId: string;
  title: string;
  content: string;
  commentsLocked: boolean;
}): Promise<void> {
  const id = `tm-${Date.now()}`;
  const nowStr = formatArabicTimestamp();
  await query(
    `INSERT INTO teacher_messages (
      id, grade_id, title, content, created_at, comments_locked
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.gradeId,
      params.title,
      params.content,
      nowStr,
      params.commentsLocked ? 1 : 0,
    ]
  );
  clearMemoryCache();
}

export async function deleteTeacherMessageByTeacher(
  msgId: string
): Promise<void> {
  await query('DELETE FROM teacher_messages WHERE id = ?', [msgId]);
  clearMemoryCache();
}

export async function deleteForumPostByTeacher(postId: string): Promise<void> {
  await query('DELETE FROM forum_posts WHERE id = ?', [postId]);
  await query('DELETE FROM forum_comments WHERE post_id = ?', [postId]);
  clearMemoryCache();
}

// ==========================================
// Per-Student AI Conversations Persistence
// ==========================================

export async function fetchStudentAiConversationsFromDb(
  studentId: string
): Promise<AiConversation[]> {
  try {
    await initDatabaseSchema();
    const rows = await queryRows(
      'SELECT * FROM ai_conversations WHERE student_id = ? ORDER BY rowid DESC',
      [studentId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      studentId: String(r.student_id),
      title: String(r.title || 'محادثة جديدة'),
      isArchived: Number(r.is_archived) === 1,
      messages: safeJsonParse<AiChatMessage[]>(r.messages_json, []),
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    }));
  } catch {
    return [];
  }
}

export async function upsertStudentAiConversationInDb(
  conv: AiConversation
): Promise<void> {
  try {
    await initDatabaseSchema();
    const existing = await queryRows(
      'SELECT id FROM ai_conversations WHERE id = ? LIMIT 1',
      [conv.id]
    );
    if (existing.length > 0) {
      await query(
        `UPDATE ai_conversations SET
          title = ?,
          is_archived = ?,
          messages_json = ?,
          updated_at = ?
        WHERE id = ?`,
        [
          conv.title,
          conv.isArchived ? 1 : 0,
          JSON.stringify(conv.messages),
          conv.updatedAt,
          conv.id,
        ]
      );
    } else {
      await query(
        `INSERT INTO ai_conversations (
          id, student_id, title, is_archived, messages_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          conv.id,
          conv.studentId,
          conv.title,
          conv.isArchived ? 1 : 0,
          JSON.stringify(conv.messages),
          conv.createdAt,
          conv.updatedAt,
        ]
      );
    }
  } catch {
    // Non-blocking DB sync
  }
}

export async function deleteStudentAiConversationFromDb(
  conversationId: string
): Promise<void> {
  try {
    await initDatabaseSchema();
    await query('DELETE FROM ai_conversations WHERE id = ?', [conversationId]);
  } catch {
    // Non-blocking DB sync
  }
}

