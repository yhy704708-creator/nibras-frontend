import express, { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = 'gemini-4-hydrogen';

interface BuildScheduleRequestBody {
  studentName?: string;
  gradeTitle?: string;
  attendanceType?: 'in_person' | 'online_only';
  groupName?: string;
  groupSchedules?: {
    dayId: string;
    dayLabel: string;
    timeLabel: string;
    locationLabel?: string;
  }[];
  activeAssignmentTitle?: string;
  activeAssignmentQuestionsCount?: number;
  activeDrillsCount?: number;
  upcomingExams?: {
    id: string;
    title: string;
    scheduledDate: string;
  }[];
  privateLessonsText?: string;
}

const VALID_DAY_IDS = [
  'friday',
  'saturday',
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
] as const;

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: GEMINI_MODEL });
  });

  app.post('/api/gemini/build-schedule', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(500).json({
        error: 'مفتاح GEMINI_API_KEY غير مهيأ على الخادم حاليًا.',
      });
      return;
    }

    const body = (req.body || {}) as BuildScheduleRequestBody;
    const studentName = String(body.studentName || 'الطالب').trim();
    const gradeTitle = String(body.gradeTitle || 'اللغة العربية').trim();
    const attendanceType = body.attendanceType === 'online_only' ? 'online_only' : 'in_person';
    const groupName = String(body.groupName || '').trim();
    const groupSchedules = Array.isArray(body.groupSchedules) ? body.groupSchedules : [];
    const assignmentQuestions = Math.max(0, Number(body.activeAssignmentQuestionsCount || 0));
    const drillsQuestions = Math.max(0, Number(body.activeDrillsCount || 0));
    const upcomingExams = Array.isArray(body.upcomingExams) ? body.upcomingExams : [];
    const privateLessonsText = String(body.privateLessonsText || '').trim();

    const halfHw = assignmentQuestions > 0 ? Math.ceil(assignmentQuestions / 2) : 0;
    const quarterHw = assignmentQuestions > 0 ? Math.max(1, Math.round(assignmentQuestions / 4)) : 0;
    const quarterDrills = drillsQuestions > 0 ? Math.max(1, Math.round(drillsQuestions / 4)) : 0;

    const systemInstruction = `أنت منظم الجداول الدراسية الذكي في منصة النبراس للغة العربية لمستر حمادة معتوق.
مهمتك:
1) استخراج جميع الدروس الخصوصية التي ذكرها الطالب في إجابته بدقة (المادة، اليوم dayId بالإنجليزية من القيم المحددة، التسمية العربية لليوم، ساعة البدء بنظام 24 ساعة startHour24 والدقيقة startMinute وتنسيق الوقت بالعربية مثل "٠١:٠٠ ظهرًا").
2) تطبيق قاعدة هامش الأمان لكل درس خصوصي: أي درس خصوصي يستغرق ساعتين (120 دقيقة)، ويُمنع وضع أي مهمة لغة عربية قبله بساعة أو أثناءه أو بعده بساعة (أي نافذة محظورة مدتها 4 ساعات من [startHour24 - 1] إلى [startHour24 + 3]).
3) توزيع مهام اللغة العربية على الأسبوع وفق عدد حصص المجموعة (${groupSchedules.length === 2 ? 'حصتان أسبوعيًا' : 'حصة واحدة أسبوعيًا'}) مع تجنب مواعيد الحصص الأساسية وجميع النوافذ المحظورة للدروس الخصوصية:
   - في يوم الحصة الأساسية (${attendanceType === 'online_only' ? 'أونلاين' : 'حضوري'}):
     * إذا كان هناك متسع بعد الحصة بساعتين دون تعارض: اقترح وقتًا (hour24, minute) لـ "مراجعة الحصة الجديدة" ووقتًا لاحقًا لـ "حل نصف الواجب (${halfHw || 'نصف الأسئلة'}) وربع التدريبات (${quarterDrills || 'ربع التدريبات'})".
   - في اليوم التالي للحصة:
     * اقترح وقتًا آمنًا لـ "مراجعة الحصة مرة أخرى + حل ربع الواجب (${quarterHw || 'ربع الأسئلة'}) وربع التدريبات (${quarterDrills || 'ربع التدريبات'})".
   - في منتصف الأسبوع (لنظام الحصة الواحدة: اليوم الرابع بعد الحصة، مثل الثلاثاء لحصة الجمعة):
     * اقترح وقتًا آمنًا لـ "مراجعة الحصة + حل بقية التدريبات والواجب".
   - في اليوم الذي يسبق الحصة التالية مباشرة:
     * اقترح وقتًا آمنًا لـ "التحضير للحصة الجديدة (من ملزمتك أو مذكرتك)".
   - لنظام الحصتين أسبوعيًا: وزّع المراجعات وحل نصف ثم ربع ثم بقية الواجب والتدريبات والتحضير بين يومَي الحصتين بنفس المنطق مع تجنب أي تعارض مع الدروس الخصوصية.
4) اكتب ردًا موجزًا وودودًا باللغة العربية في aiReply يوضح للطالب كيف نظّمت أسبوعه حول دروسه الخصوصية ومواعيد مجموعة اللغة العربية.`;

    const userPrompt = `بيانات الطالب:
- الاسم: ${studentName}
- الصف: ${gradeTitle}
- نظام الحضور: ${attendanceType === 'online_only' ? 'أونلاين عبر المنصة' : 'حضوري في السنتر'}
- المجموعة: ${groupName || 'المجموعة المسجل بها'}
- مواعيد حصص اللغة العربية في المجموعة:
${
  groupSchedules.length > 0
    ? groupSchedules
        .map((s) => `  * ${s.dayLabel} (${s.dayId}) الساعة ${s.timeLabel}${s.locationLabel ? ` - ${s.locationLabel}` : ''}`)
        .join('\n')
    : '  * الجمعة (friday) الساعة ٠٨:٠٠ صباحًا'
}
- الواجب الحالي: ${assignmentQuestions > 0 ? `${assignmentQuestions} سؤال` : 'سيُحتسب تلقائيًا عند نزول الواجب'}
- التدريبات الحالية: ${drillsQuestions > 0 ? `${drillsQuestions} سؤال` : 'ستُحتسب تلقائيًا عند نزول التدريبات'}
- الاختبارات المسجلة: ${upcomingExams.length > 0 ? upcomingExams.map((e) => `${e.title} (${e.scheduledDate})`).join('، ') : 'لا توجد اختبارات حاليًا'}

نص الطالب حول دروسه الخصوصية الأسبوعية:
"${privateLessonsText || 'لا يوجد دروس خصوصية مذكورة، نظم الجدول بأفضل أوقات مريحة للمذاكرة.'}"`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              aiReply: {
                type: Type.STRING,
                description: 'رد موجز وواضح بالعربية يوضح كيفية تنظيم الجدول حول الدروس الخصوصية',
              },
              parsedPrivateLessons: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    subject: { type: Type.STRING },
                    dayId: {
                      type: Type.STRING,
                      enum: [...VALID_DAY_IDS],
                    },
                    dayLabel: { type: Type.STRING },
                    startHour24: { type: Type.INTEGER },
                    startMinute: { type: Type.INTEGER },
                    startTimeLabel: { type: Type.STRING },
                  },
                  required: [
                    'subject',
                    'dayId',
                    'dayLabel',
                    'startHour24',
                    'startMinute',
                    'startTimeLabel',
                  ],
                },
              },
              studyWindowsByDay: {
                type: Type.ARRAY,
                description: 'أوقات المذاكرة الآمنة المقترحة لكل يوم بدون تعارض مع الدروس الخصوصية',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dayId: {
                      type: Type.STRING,
                      enum: [...VALID_DAY_IDS],
                    },
                    preferredHour24: { type: Type.INTEGER },
                    preferredMinute: { type: Type.INTEGER },
                    secondaryHour24: { type: Type.INTEGER },
                    secondaryMinute: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['dayId', 'preferredHour24', 'preferredMinute'],
                },
              },
            },
            required: ['aiReply', 'parsedPrivateLessons', 'studyWindowsByDay'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText || !rawText.trim()) {
        res.status(502).json({
          error: 'لم يُرجع الذكاء الاصطناعي بيانات صالحة. يرجى المحاولة مرة أخرى.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: any) {
      const rawMsg = String(err?.message || '');
      console.error('Gemini build-schedule error:', rawMsg || err);
      const isOverloaded =
        rawMsg.includes('503') ||
        rawMsg.includes('UNAVAILABLE') ||
        rawMsg.includes('high demand') ||
        rawMsg.includes('429');
      res.status(502).json({
        error: isOverloaded
          ? 'خدمة الذكاء الاصطناعي تشهد ضغطًا مؤقتًا الآن. يرجى المحاولة مرة أخرى بعد لحظات أو الضغط على تخطي لبناء الجدول الأساسي.'
          : 'تعذر الاتصال بخدمة الذكاء الاصطناعي لإنشاء الجدول حاليًا. يرجى المحاولة مرة أخرى.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Nibras server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
