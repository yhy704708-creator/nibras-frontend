import * as pdfjsLib from 'pdfjs-dist';
import { REAL_NIBRAS_AI_ENDPOINT } from './nibrasEngine';

// Configure PDF.js worker using CDN matching installed pdfjs-dist version or fallback
try {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
} catch {
  // Ignore worker config issues
}

/**
 * Extracts real text content from a PDF File or Document in the browser.
 * Uses pdfjs-dist to read all pages of the PDF and falls back to raw text decoding if needed.
 */
export async function extractRealTextFromUploadedFile(file: File): Promise<string> {
  // 1. If plain text file
  if (
    file.type.startsWith('text/') ||
    file.name.toLowerCase().endsWith('.txt') ||
    file.name.toLowerCase().endsWith('.md')
  ) {
    try {
      const txt = await file.text();
      if (txt.trim()) return txt.trim();
    } catch {
      // continue
    }
  }

  // 2. Primary PDF text extraction using pdfjs-dist
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      useSystemFonts: true,
      disableFontFace: true,
    });
    const pdfDocument = await loadingTask.promise;
    const totalPages = Math.min(pdfDocument.numPages, 40); // Read up to 40 pages
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdfDocument.getPage(pageNum);
      const textContent = await page.getTextContent();
      const strings = (textContent.items as any[])
        .map((item) => (typeof item.str === 'string' ? item.str : ''))
        .filter(Boolean);
      const joinedPage = strings.join(' ').replace(/\s+/g, ' ').trim();
      if (joinedPage) {
        pageTexts.push(`--- صفحة ${pageNum} ---\n${joinedPage}`);
      }
    }

    const fullExtracted = pageTexts.join('\n\n').trim();
    if (fullExtracted.length > 10) {
      return fullExtracted;
    }
  } catch {
    // Fallback below if worker/font fails in strict browser environments
  }

  // 3. Fallback: try pdfjs without worker or decode readable Arabic/UTF-8 text chunks from buffer
  try {
    const rawBuffer = await file.arrayBuffer();
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const rawString = decoder.decode(rawBuffer);

    // Extract readable Arabic/English sentences if present
    const matches = rawString.match(/[\u0600-\u06FF\s،؛؟.,0-9a-zA-Z()-]{8,}/g);
    if (matches && matches.length > 0) {
      const cleaned = matches
        .map((m) => m.replace(/\s+/g, ' ').trim())
        .filter((m) => /[\u0600-\u06FF]/.test(m) || m.length > 20)
        .slice(0, 120)
        .join('\n');
      if (cleaned.trim().length > 20) {
        return cleaned.trim();
      }
    }
  } catch {
    // ignore
  }

  return '';
}

/**
 * Extracts text from a remote PDF URL if the teacher is editing an existing session
 * and wants to re-read the uploaded PDF URL.
 */
export async function extractRealTextFromPdfUrl(url: string): Promise<string> {
  if (!url) return '';
  try {
    const res = await fetch(url);
    if (!res.ok) return '';
    const blob = await res.blob();
    const file = new File([blob], 'session.pdf', {
      type: blob.type || 'application/pdf',
    });
    return await extractRealTextFromUploadedFile(file);
  } catch {
    return '';
  }
}

function cleanAiOutput(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

async function callRealAiWorker(prompt: string): Promise<string> {
  // Primary POST
  try {
    const response = await fetch(REAL_NIBRAS_AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    if (response.ok) {
      const data = await response.json();
      const text =
        data?.reply ||
        data?.response ||
        data?.result?.response ||
        data?.choices?.[0]?.message?.content ||
        data?.text ||
        data?.output;
      if (typeof text === 'string' && text.trim()) {
        return cleanAiOutput(text);
      }
    }
  } catch {
    // fallback to GET
  }

  // Secondary GET
  const getUrl = `${REAL_NIBRAS_AI_ENDPOINT}?prompt=${encodeURIComponent(prompt)}`;
  const response = await fetch(getUrl, { method: 'GET' });
  if (response.ok) {
    const data = await response.json();
    const text =
      data?.reply ||
      data?.response ||
      data?.result?.response ||
      data?.text;
    if (typeof text === 'string' && text.trim()) {
      return cleanAiOutput(text);
    }
  }

  throw new Error('تعذر الاتصال بنموذج الذكاء الاصطناعي حالياً');
}

/**
 * Step 3 Generator:
 * Reads the real extracted PDF content + session metadata and generates the structured
 * scientific content for the Session AI Assistant.
 */
export async function generateSessionAiContentFromPdf(params: {
  gradeTitle: string;
  branch: string;
  orderNumber: number;
  lessonTitle: string;
  teacherMessage: string;
  mainPdfTitle: string;
  mainPdfText: string;
  supportPdfTitle: string;
  supportPdfText: string;
}): Promise<string> {
  const {
    gradeTitle,
    branch,
    orderNumber,
    lessonTitle,
    teacherMessage,
    mainPdfTitle,
    mainPdfText,
    supportPdfTitle,
    supportPdfText,
  } = params;

  const pdfContextBlock = [
    mainPdfText.trim()
      ? `=== النص المستخرج فعليًا من ملف شرح الحصة الأساسي (${mainPdfTitle || 'PDF الشرح'}) ===\n${mainPdfText.slice(0, 7500)}`
      : `ملاحظة: ملف شرح الحصة المرفوع بعنوان (${mainPdfTitle || lessonTitle}).`,
    supportPdfText.trim()
      ? `=== النص المستخرج فعليًا من ملف Support الحصة الإضافي (${supportPdfTitle || 'PDF Support'}) ===\n${supportPdfText.slice(0, 4500)}`
      : supportPdfTitle
      ? `ملف Support المرفوع بعنوان: (${supportPdfTitle}).`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const prompt = `أنت الخبير العلمي والأكاديمي في اللغة العربية بمنصة النبراس التعليمية (أستاذ حمادة معتوق).
المطلوب منك الآن: قراءة وتحليل المحتوى الفعلي المرفق لملفات الـ PDF الخاصة بالحصة، وإعداد المرجع العلمي الكامل والمنظم الذي سيعتمد عليه المساعد الذكي عند شرح الدرس للطالب والإجابة عن أسئلته.

بيانات الحصة:
- الصف الدراسي: ${gradeTitle}
- الفرع / القسم: ${branch}
- رقم الحصة: الحصة رقم ${orderNumber}
- عنوان الدرس: ${lessonTitle}
${teacherMessage ? `- توجيه وملاحظة المدرس للطلاب: ${teacherMessage}` : ''}

${pdfContextBlock}

قم باستخراج وتنظيم المحتوى العلمي الكامل للدرس باللغة العربية الفصحى الواضحة في الأقسام الستة التالية بدقة وتفصيل:

أولًا: شرح كامل ومفصل للدرس
(اشرح جميع عناصر الدرس خطوة بخطوة بأسلوب تعليمي واضح ومبسط يناسب طلاب ${gradeTitle}).

ثانيًا: جميع القواعد والنقاط الأساسية
(استخرج القواعد الأساسية والتعريفات والأركان والشروط في نقاط مرتبة ومرقمة).

ثالثًا: الأمثلة المهمة والشواهد
(اذكر الأمثلة التطبيقية والشواهد الإعرابية أو البلاغية أو الأدبية مع توضيح وجه الاستشهاد أو الإعراب).

رابعًا: الملاحظات والتنبيهات الامتحانية
(اذكر التركات الامتحانية، الفروق الدقيقة، والأخطاء الشائعة التي يجب أن ينتبه إليها الطالب).

خامسًا: ملخص منظم للدرس
(خلاصة مركزة وسريعة للمراجعة النهائية قبل حل التدريبات).

سادسًا: النقاط والأسئلة المتوقعة التي قد يسأل عنها الطالب وإجاباتها النموذجية
(أهم التساؤلات التي تدور في ذهن الطالب حول هذا الدرس مع الإجابة الشافية عنها).`;

  return await callRealAiWorker(prompt);
}

/**
 * Step 4 Generator:
 * Generates interactive multiple-choice questions based on the real PDF content
 * and the approved AI content from Step 3.
 */
export async function generateSessionQuestionsFromAi(params: {
  gradeTitle: string;
  branch: string;
  lessonTitle: string;
  questionsCount: number;
  approvedAiContent: string;
  mainPdfText: string;
  supportPdfText: string;
}): Promise<
  {
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[]
> {
  const {
    gradeTitle,
    branch,
    lessonTitle,
    questionsCount,
    approvedAiContent,
    mainPdfText,
    supportPdfText,
  } = params;

  const combinedSource = [
    approvedAiContent ? `المحتوى العلمي المعتمد للحصة:\n${approvedAiContent.slice(0, 6000)}` : '',
    mainPdfText ? `محتوى ملف شرح الحصة PDF:\n${mainPdfText.slice(0, 4000)}` : '',
    supportPdfText ? `محتوى ملف Support الحصة PDF:\n${supportPdfText.slice(0, 3000)}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const prompt = `أنت واضع أسئلة خبير في اللغة العربية بمنصة النبراس التعليمية.
بناءً على محتوى الحصة التالي:
- الصف الدراسي: ${gradeTitle}
- الفرع: ${branch}
- عنوان الدرس: ${lessonTitle}
${combinedSource ? `\n${combinedSource}\n` : ''}

المطلوب: توليد عدد (${questionsCount}) أسئلة اختيار من متعدد تفاعلية دقيقة ومتدرجة تناسب الصف الدراسي وموضوع الدرس.
لكل سؤال:
- نص السؤال واضح ودقيق (question)
- 4 اختيارات بالضبط (options: مصفوفة من 4 نصوص)
- رقم الاختيار الصحيح من 0 إلى 3 (correctIndex)
- شرح وتفسير مبسط وواضح لسبب صحة الإجابة (explanation)

يجب أن تُرجع النتيجة بصيغة JSON فقط بدون أي نص إضافي خارج JSON، على شكل مصفوفة كما يلي:
[
  {
    "question": "نص السؤال هنا؟",
    "options": ["الاختيار الأول", "الاختيار الثاني", "الاختيار الثالث", "الاختيار الرابع"],
    "correctIndex": 0,
    "explanation": "تفسير الإجابة الصحيحة بالتفصيل المبسط."
  }
]`;

  const rawReply = await callRealAiWorker(prompt);

  // Extract JSON array from reply
  const firstBracket = rawReply.indexOf('[');
  const lastBracket = rawReply.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    const jsonCandidate = rawReply.slice(firstBracket, lastBracket + 1);
    try {
      const parsed = JSON.parse(jsonCandidate);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.slice(0, questionsCount).map((item: any, idx: number) => {
          const rawOptions = Array.isArray(item.options)
            ? item.options.map((o: any) => String(o || '').trim()).filter(Boolean)
            : [];
          while (rawOptions.length < 4) {
            rawOptions.push(`الاختيار ${rawOptions.length + 1}`);
          }
          const options = rawOptions.slice(0, 4);
          const correctIndex =
            typeof item.correctIndex === 'number' &&
            item.correctIndex >= 0 &&
            item.correctIndex < 4
              ? item.correctIndex
              : 0;
          return {
            id: `sq-${Date.now()}-${idx + 1}`,
            question: String(
              item.question || `سؤال ${idx + 1} على درس «${lessonTitle}»`
            ).trim(),
            options,
            correctIndex,
            explanation: String(
              item.explanation ||
                `الإجابة الصحيحة هي «${options[correctIndex]}» تطبيقًا لقواعد درس «${lessonTitle}».`
            ).trim(),
          };
        });
      }
    } catch {
      // fall through to structured fallback parser if JSON had minor syntax issues
    }
  }

  throw new Error('لم يتمكن النموذج من تنسيق الأسئلة تلقائيًا، يرجى المحاولة مرة أخرى');
}
