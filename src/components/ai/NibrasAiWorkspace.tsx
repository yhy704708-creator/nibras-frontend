import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  FileText,
  Mic,
  MicOff,
  PanelRight,
  Plus,
  RotateCcw,
  Settings,
  Share2,
  Sparkles,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AiChatMessage,
  AiConversation,
  GradeConfig,
  PlatformConfig,
  StudentProfile,
} from '../../types/platform';
import { OFFICIAL_LOGO_URL } from '../common/BrandLogo';
import {
  queryBrowserAiAssistant,
  REAL_NIBRAS_AI_ENDPOINT,
  REAL_NIBRAS_AI_MODEL,
} from '../../utils/nibrasEngine';
import {
  deleteStudentAiConversationFromDb,
  fetchStudentAiConversationsFromDb,
  formatArabicTimestamp,
  upsertStudentAiConversationInDb,
} from '../../services/db';

interface NibrasAiWorkspaceProps {
  student: StudentProfile;
  gradeConfig?: GradeConfig;
  platformConfig: PlatformConfig;
  initialPrompt?: string | null;
  initialAttachedFileName?: string | null;
  onClearInitialPrompt?: () => void;
  onBack: () => void;
}

const WELCOME_SUGGESTIONS: {
  id: string;
  label: string;
  prompt: string;
}[] = [
  {
    id: 'mistakes',
    label: 'راجع أخطائي',
    prompt: 'أريد مراجعة أخطائي وكيف أتجنبها في الأسئلة القادمة.',
  },
  {
    id: 'explain-lesson',
    label: 'اشرح لي درسًا',
    prompt: 'اشرح لي درسًا من دروس المنهج بطريقة مبسطة ومنظمة.',
  },
  {
    id: 'solve-question',
    label: 'ساعدني في حل سؤال',
    prompt: 'ساعدني في حل سؤال وفهم خطوات الإجابة الصحيحة.',
  },
  {
    id: 'practice-lesson',
    label: 'درّبني على درس',
    prompt: 'درّبني بأسئلة تطبيقية متدرجة على درس من دروسي.',
  },
  {
    id: 'explain-book',
    label: 'اشرح لي جزءًا من كتاب',
    prompt: 'اشرح لي فقرة أو جزءًا من الكتاب المدرسي بالتفصيل.',
  },
];

function getStorageKey(studentId: string): string {
  return `nibras_ai_conversations_${studentId}`;
}

function loadLocalConversations(studentId: string): AiConversation[] {
  try {
    const raw = localStorage.getItem(getStorageKey(studentId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalConversations(
  studentId: string,
  conversations: AiConversation[]
): void {
  try {
    localStorage.setItem(
      getStorageKey(studentId),
      JSON.stringify(conversations)
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Renders inline formatting (**bold**, `inline code`) cleanly
 */
function renderInlineFormattedText(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong
          key={idx}
          className="font-bold text-slate-900 dark:text-white"
        >
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          dir="ltr"
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 font-mono text-xs text-teal-800 dark:text-teal-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

/**
 * Dedicated Code Block with Copy button (Section 5.6)
 */
const CodeBlockView: React.FC<{ language: string; code: string }> = ({
  language,
  code,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      dir="ltr"
      className="my-4 rounded-2xl overflow-hidden bg-slate-900 dark:bg-slate-950 border border-slate-800 text-slate-100 shadow-xs"
    >
      <div className="px-4 py-2 bg-slate-800/80 dark:bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
        <span className="font-mono text-slate-400 lowercase">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-700/60 hover:bg-slate-700 text-slate-200 text-[11px] font-medium transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>تم النسخ</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>نسخ الكود</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 text-xs sm:text-sm font-mono leading-relaxed overflow-x-auto">
        <code>{code}</code>
      </pre>
    </div>
  );
};

/**
 * Rich, well-spaced Markdown content renderer (Sections 5.2, 5.5, 5.6)
 * Renders directly in the conversation space without wrapping in WhatsApp-like bubbles.
 */
const FormattedAiContent: React.FC<{ content: string }> = ({ content }) => {
  // Split by fenced code blocks ```lang ... ```
  const segments = useMemo(() => {
    const result: {
      type: 'text' | 'code';
      content: string;
      language?: string;
    }[] = [];
    const codeRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = codeRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        result.push({
          type: 'text',
          content: content.slice(lastIndex, match.index),
        });
      }
      result.push({
        type: 'code',
        language: match[1] || 'code',
        content: match[2].replace(/\n$/, ''),
      });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < content.length) {
      result.push({
        type: 'text',
        content: content.slice(lastIndex),
      });
    }

    return result;
  }, [content]);

  const renderTextLines = (rawBlock: string, segIdx: number) => {
    const lines = rawBlock.split('\n');
    const elements: React.ReactNode[] = [];
    let listItems: { ordered: boolean; items: string[] } | null = null;

    const flushList = (keyPrefix: string) => {
      if (!listItems || listItems.items.length === 0) return;
      if (listItems.ordered) {
        elements.push(
          <ol
            key={`${keyPrefix}-ol`}
            className="my-3.5 mr-5 list-decimal space-y-2 text-sm sm:text-[15px] leading-8 text-slate-800 dark:text-slate-200"
          >
            {listItems.items.map((item, i) => (
              <li key={i} className="pr-1">
                {renderInlineFormattedText(item)}
              </li>
            ))}
          </ol>
        );
      } else {
        elements.push(
          <ul
            key={`${keyPrefix}-ul`}
            className="my-3.5 mr-5 list-disc space-y-2 text-sm sm:text-[15px] leading-8 text-slate-800 dark:text-slate-200 marker:text-teal-600 dark:marker:text-teal-400"
          >
            {listItems.items.map((item, i) => (
              <li key={i} className="pr-1">
                {renderInlineFormattedText(item)}
              </li>
            ))}
          </ul>
        );
      }
      listItems = null;
    };

    lines.forEach((rawLine, lineIdx) => {
      const line = rawLine.trim();
      const key = `${segIdx}-${lineIdx}`;

      if (!line) {
        flushList(key);
        return;
      }

      // Headings
      if (line.startsWith('### ')) {
        flushList(key);
        elements.push(
          <h3
            key={key}
            className="mt-6 mb-2.5 text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug"
          >
            {renderInlineFormattedText(line.slice(4))}
          </h3>
        );
        return;
      }
      if (line.startsWith('## ')) {
        flushList(key);
        elements.push(
          <h2
            key={key}
            className="mt-7 mb-3 text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug"
          >
            {renderInlineFormattedText(line.slice(3))}
          </h2>
        );
        return;
      }
      if (line.startsWith('# ')) {
        flushList(key);
        elements.push(
          <h1
            key={key}
            className="mt-7 mb-3.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug"
          >
            {renderInlineFormattedText(line.slice(2))}
          </h1>
        );
        return;
      }

      // Unordered list item
      const ulMatch = line.match(/^[-*•]\s+(.*)$/);
      if (ulMatch) {
        if (!listItems || listItems.ordered) {
          flushList(key);
          listItems = { ordered: false, items: [] };
        }
        listItems.items.push(ulMatch[1]);
        return;
      }

      // Ordered list item
      const olMatch = line.match(/^[0-9٠-٩]+[.) -]\s*(.*)$/);
      if (olMatch) {
        if (!listItems || !listItems.ordered) {
          flushList(key);
          listItems = { ordered: true, items: [] };
        }
        listItems.items.push(olMatch[1]);
        return;
      }

      // Horizontal divider
      if (/^---+$/.test(line)) {
        flushList(key);
        elements.push(
          <hr
            key={key}
            className="my-5 border-slate-200/80 dark:border-slate-800"
          />
        );
        return;
      }

      flushList(key);
      elements.push(
        <p
          key={key}
          className="my-3.5 text-sm sm:text-[15px] leading-8 text-slate-800 dark:text-slate-200"
        >
          {renderInlineFormattedText(line)}
        </p>
      );
    });

    flushList(`${segIdx}-end`);
    return elements;
  };

  return (
    <div className="space-y-1">
      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <CodeBlockView
            key={idx}
            language={seg.language || 'code'}
            code={seg.content}
          />
        ) : (
          <React.Fragment key={idx}>
            {renderTextLines(seg.content, idx)}
          </React.Fragment>
        )
      )}
    </div>
  );
};

export const NibrasAiWorkspace: React.FC<NibrasAiWorkspaceProps> = ({
  student,
  gradeConfig,
  platformConfig,
  initialPrompt,
  initialAttachedFileName,
  onClearInitialPrompt,
  onBack,
}) => {
  const firstName = student.fullName.trim().split(/\s+/)[0] || 'صديقي';
  const gradeTitle = gradeConfig?.title || 'الصف الثالث الثانوي';

  // Conversations State (per student)
  const [conversations, setConversations] = useState<AiConversation[]>(() =>
    loadLocalConversations(student.id)
  );
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);

  // Sidebar & Settings UI State
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] =
    useState<boolean>(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] =
    useState<boolean>(false);
  const [sidebarFilter, setSidebarFilter] = useState<'active' | 'archived'>(
    'active'
  );
  const [showSettingsView, setShowSettingsView] = useState<boolean>(false);

  // Composer State
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [attachedFile, setAttachedFile] = useState<{ name: string } | null>(
    null
  );
  const [isRecordingMic, setIsRecordingMic] = useState<boolean>(false);

  // AI Thinking & Progressive Typewriter State
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(
    null
  );
  const [streamingVisibleText, setStreamingVisibleText] = useState<string>('');

  // Action Feedback States
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [logoImgError, setLogoImgError] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const processedInitialPromptRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // Sync conversations from DB on mount
  useEffect(() => {
    let mounted = true;
    fetchStudentAiConversationsFromDb(student.id).then((dbConvs) => {
      if (!mounted || dbConvs.length === 0) return;
      setConversations((prev) => {
        const mergedMap = new Map<string, AiConversation>();
        dbConvs.forEach((c) => mergedMap.set(c.id, c));
        prev.forEach((c) => {
          const existing = mergedMap.get(c.id);
          if (
            !existing ||
            c.messages.length >= existing.messages.length
          ) {
            mergedMap.set(c.id, c);
          }
        });
        const merged = Array.from(mergedMap.values());
        saveLocalConversations(student.id, merged);
        return merged;
      });
    });
    return () => {
      mounted = false;
    };
  }, [student.id]);

  // Clean up SpeechSynthesis on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  // Progressive Typewriter Effect (Section 5.4)
  useEffect(() => {
    if (!streamingMessageId || !activeConversation) return;
    const targetMsg = activeConversation.messages.find(
      (m) => m.id === streamingMessageId
    );
    if (!targetMsg) {
      setStreamingMessageId(null);
      return;
    }

    const fullText = targetMsg.content;
    let currentIndex = 0;
    setStreamingVisibleText('');

    const stepSize = Math.max(2, Math.ceil(fullText.length / 110));
    const interval = setInterval(() => {
      currentIndex += stepSize;
      if (currentIndex >= fullText.length) {
        setStreamingVisibleText(fullText);
        setStreamingMessageId(null);
        clearInterval(interval);
      } else {
        setStreamingVisibleText(fullText.slice(0, currentIndex));
      }
    }, 18);

    return () => clearInterval(interval);
  }, [streamingMessageId, activeConversation]);

  // Auto-scroll when messages or streaming text change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [
    activeConversation?.messages.length,
    isThinking,
    streamingVisibleText,
  ]);

  const persistConversationUpdate = useCallback(
    (updatedConv: AiConversation) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === updatedConv.id);
        const next = exists
          ? prev.map((c) => (c.id === updatedConv.id ? updatedConv : c))
          : [updatedConv, ...prev];
        saveLocalConversations(student.id, next);
        return next;
      });
      upsertStudentAiConversationInDb(updatedConv);
    },
    [student.id]
  );

  const sendPromptToAi = useCallback(
    async (
      rawPrompt: string,
      options?: {
        targetConversationId?: string | null;
        fileAttachmentName?: string | null;
        forceNewConversation?: boolean;
      }
    ) => {
      const cleanText = rawPrompt.trim();
      const fileLabel = options?.fileAttachmentName ?? attachedFile?.name;
      if (!cleanText && !fileLabel) return;

      setShowSettingsView(false);
      setStreamingMessageId(null);

      const nowLabel = formatArabicTimestamp();
      const userMessageContent = cleanText || `مرفق: ${fileLabel}`;
      const userMsg: AiChatMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        content: userMessageContent,
        attachedFileName: fileLabel || undefined,
        createdAt: nowLabel,
      };

      let targetConv: AiConversation | null = null;
      if (!options?.forceNewConversation) {
        const lookupId =
          options?.targetConversationId !== undefined
            ? options.targetConversationId
            : activeConversationId;
        targetConv = conversations.find((c) => c.id === lookupId) || null;
      }

      if (!targetConv) {
        const titleSnippet =
          userMessageContent.length > 38
            ? `${userMessageContent.slice(0, 38)}...`
            : userMessageContent;
        targetConv = {
          id: `conv-${Date.now()}`,
          studentId: student.id,
          title: titleSnippet,
          createdAt: nowLabel,
          updatedAt: nowLabel,
          isArchived: false,
          messages: [userMsg],
        };
      } else {
        targetConv = {
          ...targetConv,
          updatedAt: nowLabel,
          messages: [...targetConv.messages, userMsg],
        };
      }

      setActiveConversationId(targetConv.id);
      persistConversationUpdate(targetConv);

      setInputPrompt('');
      setAttachedFile(null);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }

      // Show "النبراس يفكر الآن" thinking indicator
      setIsThinking(true);

      const previousHistory = targetConv.messages
        .slice(0, -1)
        .map((m) => ({ role: m.role, content: m.content }));

      const promptWithAttachment = fileLabel
        ? `${cleanText || 'يرجى مساعدة الطالب بخصوص هذا الملف'} [ملف مرفق: ${fileLabel}]`
        : cleanText;

      const replyText = await queryBrowserAiAssistant({
        prompt: promptWithAttachment,
        endpointUrl:
          platformConfig.aiEndpointConfig.endpointUrl ||
          REAL_NIBRAS_AI_ENDPOINT,
        model: platformConfig.aiEndpointConfig.model || REAL_NIBRAS_AI_MODEL,
        studentName: student.fullName,
        gradeTitle,
        conversationHistory: previousHistory,
      });

      setIsThinking(false);

      const assistantMsg: AiChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: replyText,
        createdAt: formatArabicTimestamp(),
        feedback: null,
      };

      const completedConv: AiConversation = {
        ...targetConv,
        updatedAt: formatArabicTimestamp(),
        messages: [...targetConv.messages, assistantMsg],
      };

      persistConversationUpdate(completedConv);
      setStreamingMessageId(assistantMsg.id);
    },
    [
      activeConversationId,
      attachedFile?.name,
      conversations,
      gradeTitle,
      persistConversationUpdate,
      platformConfig.aiEndpointConfig.endpointUrl,
      platformConfig.aiEndpointConfig.model,
      student.fullName,
      student.id,
    ]
  );

  // If opened from HomeTab AI bar with an initialPrompt, start a new conversation immediately (Section 2.1 & Section 9)
  useEffect(() => {
    if (
      initialPrompt &&
      initialPrompt.trim().length > 0 &&
      processedInitialPromptRef.current !== initialPrompt
    ) {
      processedInitialPromptRef.current = initialPrompt;
      const promptToRun = initialPrompt;
      const fileToRun = initialAttachedFileName;
      onClearInitialPrompt?.();
      sendPromptToAi(promptToRun, {
        forceNewConversation: true,
        fileAttachmentName: fileToRun,
      });
    }
  }, [
    initialPrompt,
    initialAttachedFileName,
    onClearInitialPrompt,
    sendPromptToAi,
  ]);

  const handleStartNewConversation = () => {
    setActiveConversationId(null);
    setStreamingMessageId(null);
    setShowSettingsView(false);
    setIsMobileSidebarOpen(false);
    setInputPrompt('');
    setAttachedFile(null);
  };

  const handleToggleArchiveConversation = (
    e: React.MouseEvent,
    conv: AiConversation
  ) => {
    e.stopPropagation();
    const updated: AiConversation = {
      ...conv,
      isArchived: !conv.isArchived,
      updatedAt: formatArabicTimestamp(),
    };
    persistConversationUpdate(updated);
    showToast(updated.isArchived ? 'تمت أرشفة المحادثة' : 'تمت استعادة المحادثة');
  };

  const handleDeleteConversation = (
    e: React.MouseEvent,
    conversationId: string
  ) => {
    e.stopPropagation();
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== conversationId);
      saveLocalConversations(student.id, next);
      return next;
    });
    deleteStudentAiConversationFromDb(conversationId);
    if (activeConversationId === conversationId) {
      setActiveConversationId(null);
    }
    showToast('تم حذف المحادثة');
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedMessageId(id);
    showToast('تم النسخ إلى الحافظة');
    setTimeout(() => {
      setCopiedMessageId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const handleSpeakResponse = (msg: AiChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('القراءة الصوتية غير مدعومة في هذا المتصفح');
      return;
    }

    if (speakingMessageId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanSpeechText = msg.content
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#*_`~>-]/g, ' ');
    const utterance = new SpeechSynthesisUtterance(cleanSpeechText);
    utterance.lang = 'ar-SA';
    utterance.rate = 1.0;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);

    setSpeakingMessageId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleShareResponse = async (msg: AiChatMessage) => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'النبراس AI',
          text: msg.content,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    navigator.clipboard?.writeText(msg.content);
    showToast('تم نسخ الرد لمشاركته');
  };

  const handleRetryResponse = async (assistantMessageIndex: number) => {
    if (!activeConversation || isThinking) return;
    // Find the user message right before this assistant message
    let targetUserPrompt = '';
    for (let i = assistantMessageIndex - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === 'user') {
        targetUserPrompt = activeConversation.messages[i].content;
        break;
      }
    }
    if (!targetUserPrompt) return;

    // Remove the assistant message being retried and generate a fresh one
    const trimmedMessages = activeConversation.messages.filter(
      (_, idx) => idx !== assistantMessageIndex
    );
    const updatedConv: AiConversation = {
      ...activeConversation,
      updatedAt: formatArabicTimestamp(),
      messages: trimmedMessages,
    };
    persistConversationUpdate(updatedConv);

    setIsThinking(true);
    const previousHistory = trimmedMessages
      .slice(0, -1)
      .map((m) => ({ role: m.role, content: m.content }));

    const freshReply = await queryBrowserAiAssistant({
      prompt: targetUserPrompt,
      endpointUrl:
        platformConfig.aiEndpointConfig.endpointUrl || REAL_NIBRAS_AI_ENDPOINT,
      model: platformConfig.aiEndpointConfig.model || REAL_NIBRAS_AI_MODEL,
      studentName: student.fullName,
      gradeTitle,
      conversationHistory: previousHistory,
    });
    setIsThinking(false);

    const freshAssistantMsg: AiChatMessage = {
      id: `msg-a-${Date.now()}`,
      role: 'assistant',
      content: freshReply,
      createdAt: formatArabicTimestamp(),
      feedback: null,
    };

    const finalConv: AiConversation = {
      ...updatedConv,
      updatedAt: formatArabicTimestamp(),
      messages: [...trimmedMessages, freshAssistantMsg],
    };
    persistConversationUpdate(finalConv);
    setStreamingMessageId(freshAssistantMsg.id);
  };

  const handleSetFeedback = (
    messageId: string,
    feedbackType: 'like' | 'dislike'
  ) => {
    if (!activeConversation) return;
    const updatedMessages = activeConversation.messages.map((m) => {
      if (m.id !== messageId) return m;
      const nextFeedback = m.feedback === feedbackType ? null : feedbackType;
      return { ...m, feedback: nextFeedback };
    });
    persistConversationUpdate({
      ...activeConversation,
      messages: updatedMessages,
    });
  };

  const handleToggleMic = () => {
    if (isRecordingMic) {
      setIsRecordingMic(false);
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      return;
    }

    const SpeechRecognitionApi =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionApi) {
      showToast('الميكروفون الصوتي غير مدعوم في هذا المتصفح');
      return;
    }

    try {
      const recognition = new SpeechRecognitionApi();
      recognition.lang = 'ar-EG';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsRecordingMic(true);
      };
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInputPrompt((prev) =>
            prev ? `${prev} ${transcript}` : transcript
          );
        }
      };
      recognition.onerror = () => {
        setIsRecordingMic(false);
      };
      recognition.onend = () => {
        setIsRecordingMic(false);
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsRecordingMic(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachedFile({ name: file.name });
    e.target.value = '';
  };

  const handleComposerSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isThinking) return;
    if (!inputPrompt.trim() && !attachedFile) return;
    sendPromptToAi(inputPrompt);
  };

  const visibleConversations = conversations.filter((c) =>
    sidebarFilter === 'archived' ? Boolean(c.isArchived) : !c.isArchived
  );

  // Reusable Logo Emblem for Nibras AI (Uses platform logo until custom transparent AI logo is provided)
  const renderAiLogoEmblem = (size: 'sm' | 'md' | 'lg' = 'md') => {
    const sizeClasses = {
      sm: 'w-7 h-7 rounded-xl p-1',
      md: 'w-9 h-9 rounded-2xl p-1.5',
      lg: 'w-16 h-16 rounded-3xl p-2.5',
    }[size];

    return (
      <div
        className={`${sizeClasses} bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-center shrink-0 shadow-2xs`}
      >
        {!logoImgError ? (
          <img
            src={OFFICIAL_LOGO_URL}
            alt="شعار النبراس AI"
            referrerPolicy="no-referrer"
            onError={() => setLogoImgError(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
        )}
      </div>
    );
  };

  // Sidebar Content (Shared between Desktop Modern Panel and Mobile Slide-Over)
  const renderConversationsSidebarContent = () => (
    <div className="h-full flex flex-col justify-between p-3.5 select-none">
      <div className="space-y-3 min-h-0 flex-1 flex flex-col">
        {/* Top Row inside Sidebar: Brand + New Chat Button */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5">
            {renderAiLogoEmblem('sm')}
            <span className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
              النبراس AI
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            className="lg:hidden h-8 w-8 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
            aria-label="إغلاق القائمة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Start New Conversation Button */}
        <button
          type="button"
          onClick={handleStartNewConversation}
          className="w-full h-10 px-3.5 rounded-2xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold flex items-center justify-between transition-colors cursor-pointer shadow-2xs"
        >
          <span>ابدأ محادثة جديدة</span>
          <SquarePen className="w-4 h-4" />
        </button>

        {/* Active vs Archived Filter */}
        <div className="flex items-center justify-between px-1 pt-1">
          <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            {sidebarFilter === 'archived'
              ? 'المحادثات المؤرشفة'
              : 'المحادثات السابقة'}
          </span>
          <button
            type="button"
            onClick={() =>
              setSidebarFilter((prev) =>
                prev === 'active' ? 'archived' : 'active'
              )
            }
            className="text-[11px] font-medium text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors cursor-pointer"
          >
            {sidebarFilter === 'archived' ? 'عرض النشطة' : 'الأرشيف'}
          </button>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5 no-scrollbar">
          {visibleConversations.length === 0 ? (
            <div className="py-10 px-3 text-center">
              <p className="text-xs text-slate-400 dark:text-slate-500">
                {sidebarFilter === 'archived'
                  ? 'لا توجد محادثات مؤرشفة'
                  : 'لا توجد محادثات سابقة بعد'}
              </p>
            </div>
          ) : (
            visibleConversations.map((conv) => {
              const isSelected =
                !showSettingsView && activeConversationId === conv.id;
              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    setActiveConversationId(conv.id);
                    setStreamingMessageId(null);
                    setShowSettingsView(false);
                    setIsMobileSidebarOpen(false);
                  }}
                  className={`group w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-right transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="text-xs truncate flex-1">{conv.title}</span>

                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleToggleArchiveConversation(e, conv)}
                      title={conv.isArchived ? 'إلغاء الأرشفة' : 'أرشفة المحادثة'}
                      className="p-1 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
                    >
                      {conv.isArchived ? (
                        <ArchiveRestore className="w-3.5 h-3.5" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteConversation(e, conv.id)}
                      title="حذف المحادثة"
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom of Sidebar: Settings Option (Section 3.3) */}
      <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            setShowSettingsView(true);
            setIsMobileSidebarOpen(false);
          }}
          className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
            showSettingsView
              ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>الإعدادات</span>
          </div>
          <span className="text-[11px] font-normal text-slate-400">
            {gradeConfig?.shortTitle || ''}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 flex overflow-hidden"
    >
      {/* DESKTOP MODERN COLLAPSIBLE SIDEBAR (Right side in RTL) */}
      <aside
        className={`hidden lg:block h-full bg-white/95 dark:bg-[#111723] border-l border-slate-200/80 dark:border-slate-800/80 transition-all duration-300 shrink-0 overflow-hidden ${
          isDesktopSidebarOpen ? 'w-72' : 'w-0 border-l-0'
        }`}
      >
        <div className="w-72 h-full">{renderConversationsSidebarContent()}</div>
      </aside>

      {/* MOBILE MODERN SLIDE-OVER SIDEBAR */}
      {isMobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-white dark:bg-[#111723] border-l border-slate-200 dark:border-slate-800 shadow-2xl">
            {renderConversationsSidebarContent()}
          </aside>
        </div>
      )}

      {/* MAIN CONVERSATION WORKSPACE */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative">
        {/* TOP HEADER BAR (Back Button + Sidebar Toggle + Nibras AI Identity) */}
        <header className="h-14 px-4 sm:px-6 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/80 dark:bg-[#0b0f17]/80 backdrop-blur-md flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-2">
            {/* Back Button (Section 3.2: Returns student to where they entered from) */}
            <button
              type="button"
              onClick={onBack}
              aria-label="رجوع"
              title="الرجوع إلى المنصة"
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Modern Sidebar Panel Toggle */}
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setIsDesktopSidebarOpen((prev) => !prev);
                } else {
                  setIsMobileSidebarOpen(true);
                }
              }}
              aria-label="المحادثات"
              title="قائمة المحادثات"
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>

          {/* Center Brand Identity: النبراس AI + Logo */}
          <div className="flex items-center gap-2">
            {renderAiLogoEmblem('sm')}
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              النبراس AI
            </span>
          </div>

          {/* Quick New Chat Action */}
          <button
            type="button"
            onClick={handleStartNewConversation}
            aria-label="محادثة جديدة"
            title="ابدأ محادثة جديدة"
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
          >
            <SquarePen className="w-4 h-4" />
          </button>
        </header>

        {/* TOAST NOTIFICATION */}
        {toastMessage && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-lg">
            {toastMessage}
          </div>
        )}

        {/* SETTINGS PAGE PLACEHOLDER (Section 3.3) */}
        {showSettingsView ? (
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-8">
            <div className="max-w-xl mx-auto space-y-6">
              <div className="flex items-center justify-between">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  إعدادات النبراس AI
                </h1>
                <button
                  type="button"
                  onClick={() => setShowSettingsView(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  العودة للمحادثة
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-[#131a27] border border-slate-200/80 dark:border-slate-800/80 space-y-4">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  {renderAiLogoEmblem('md')}
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      حساب الطالب المرتبط بالمساعد
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {student.fullName} · {gradeTitle}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p className="font-bold text-slate-900 dark:text-white">
                    تخصيص المساعد الذكي
                  </p>
                  <p>
                    تم تجهيز صفحة إعدادات النبراس AI، وسيتم إضافة إعدادات ربط الدروس
                    والذاكرة وتخصيص أسلوب الشرح بالتفصيل في المرحلة القادمة.
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* CHAT SCROLLABLE AREA */
          <div className="flex-1 overflow-y-auto px-4 sm:px-6">
            {!activeConversation || activeConversation.messages.length === 0 ? (
              /* WELCOME SCREEN (Section 4.1) */
              <div className="min-h-full flex flex-col items-center justify-center py-12 max-w-2xl mx-auto text-center">
                <div className="mb-5">{renderAiLogoEmblem('lg')}</div>

                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                  أهلًا بك يا {firstName}
                </h1>

                {/* Suggestion Chips (Section 4.1) */}
                <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 max-w-xl">
                  {WELCOME_SUGGESTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => sendPromptToAi(item.prompt)}
                      className="px-4 py-2.5 rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200/90 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 transition-all cursor-pointer shadow-2xs"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* ACTIVE CONVERSATION THREAD (Sections 4.2, 5, 6) */
              <div className="max-w-3xl mx-auto py-6 sm:py-8 space-y-8">
                {activeConversation.messages.map((msg, msgIdx) => {
                  if (msg.role === 'user') {
                    const isCopied = copiedMessageId === msg.id;
                    return (
                      /* 1. STUDENT MESSAGE + COPY & RESEND OPTIONS (Section 5.1) */
                      <div
                        key={msg.id}
                        className="flex flex-col items-start space-y-1.5"
                      >
                        <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 bg-slate-200/75 dark:bg-[#1c2536] text-slate-900 dark:text-slate-100 text-sm sm:text-[15px] leading-relaxed">
                          {msg.attachedFileName && (
                            <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/70 dark:bg-slate-800 text-xs text-teal-700 dark:text-teal-300">
                              <FileText className="w-3.5 h-3.5" />
                              <span>{msg.attachedFileName}</span>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>

                        {/* Subtle Options below Student Message: Copy & Resend */}
                        <div className="flex items-center gap-1 px-1 text-slate-400 dark:text-slate-500">
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg.id, msg.content)}
                            title="نسخ الرسالة"
                            className="px-2 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/60 hover:text-slate-700 dark:hover:text-slate-300 text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span>تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>نسخ</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isThinking}
                            onClick={() => sendPromptToAi(msg.content)}
                            title="إعادة إرسال الرسالة"
                            className="px-2 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/60 hover:text-slate-700 dark:hover:text-slate-300 text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>إعادة إرسال</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // 2. AI RESPONSE (Frameless, direct on canvas, progressive streaming, post-response tools)
                  const isCurrentlyStreaming = streamingMessageId === msg.id;
                  const displayedContent = isCurrentlyStreaming
                    ? streamingVisibleText
                    : msg.content;
                  const isCopied = copiedMessageId === msg.id;
                  const isSpeaking = speakingMessageId === msg.id;

                  return (
                    <div key={msg.id} className="space-y-3">
                      <div className="flex items-center gap-2">
                        {renderAiLogoEmblem('sm')}
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          النبراس AI
                        </span>
                      </div>

                      {/* Direct Canvas Text Rendering (No WhatsApp Box) */}
                      <div className="pr-1 sm:pr-2">
                        <FormattedAiContent content={displayedContent} />
                      </div>

                      {/* POST-RESPONSE ACTION BAR (Section 6: Appears ONLY after streaming completes) */}
                      {!isCurrentlyStreaming && (
                        <div className="pt-1 flex flex-wrap items-center gap-1 text-slate-400 dark:text-slate-500">
                          {/* نسخ */}
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg.id, msg.content)}
                            title="نسخ الرد"
                            className="h-8 px-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/70 hover:text-slate-700 dark:hover:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>نسخ</span>
                          </button>

                          {/* القراءة */}
                          <button
                            type="button"
                            onClick={() => handleSpeakResponse(msg)}
                            title="قراءة الرد صوتيًا"
                            className={`h-8 px-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/70 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isSpeaking
                                ? 'text-teal-600 dark:text-teal-400 bg-teal-50/70 dark:bg-teal-950/50'
                                : 'hover:text-slate-700 dark:hover:text-slate-200'
                            }`}
                          >
                            {isSpeaking ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>{isSpeaking ? 'إيقاف' : 'القراءة'}</span>
                          </button>

                          {/* مشاركة */}
                          <button
                            type="button"
                            onClick={() => handleShareResponse(msg)}
                            title="مشاركة الرد"
                            className="h-8 px-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/70 hover:text-slate-700 dark:hover:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>مشاركة</span>
                          </button>

                          {/* إعادة المحاولة */}
                          <button
                            type="button"
                            disabled={isThinking}
                            onClick={() => handleRetryResponse(msgIdx)}
                            title="إعادة المحاولة"
                            className="h-8 px-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/70 hover:text-slate-700 dark:hover:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>إعادة المحاولة</span>
                          </button>

                          {/* إعجاب */}
                          <button
                            type="button"
                            onClick={() => handleSetFeedback(msg.id, 'like')}
                            title="إعجاب"
                            aria-label="إعجاب"
                            className={`h-8 w-8 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/70 inline-flex items-center justify-center transition-colors cursor-pointer ${
                              msg.feedback === 'like'
                                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40'
                                : 'hover:text-slate-700 dark:hover:text-slate-200'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>

                          {/* عدم إعجاب */}
                          <button
                            type="button"
                            onClick={() => handleSetFeedback(msg.id, 'dislike')}
                            title="رد غير مناسب"
                            aria-label="عدم إعجاب"
                            className={`h-8 w-8 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/70 inline-flex items-center justify-center transition-colors cursor-pointer ${
                              msg.feedback === 'dislike'
                                ? 'text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/40'
                                : 'hover:text-slate-700 dark:hover:text-slate-200'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* THINKING INDICATOR: "النبراس يفكر الآن" (Section 5.3) */}
                {isThinking && (
                  <div className="flex items-center gap-2.5 py-2">
                    <Sparkles className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
                    <span className="text-xs sm:text-sm font-bold thinking-shimmer-text">
                      النبراس يفكر الآن
                    </span>
                  </div>
                )}

                <div ref={messagesEndRef} className="h-4" />
              </div>
            )}
          </div>
        )}

        {/* BOTTOM COMPOSER BAR (Sections 7 & 8: Rectangular Composer matching screenshot + Multi-color Neon) */}
        {!showSettingsView && (
          <div className="px-3 sm:px-6 pb-4 pt-2 bg-gradient-to-t from-slate-50 via-slate-50/95 to-transparent dark:from-[#0b0f17] dark:via-[#0b0f17]/95 shrink-0">
            <div className="max-w-3xl mx-auto">
              <div className="neon-multicolor-composer">
                <form
                  onSubmit={handleComposerSubmit}
                  className="relative z-10 rounded-[24px] bg-white dark:bg-[#212327] px-4 pt-3 pb-2.5 flex flex-col gap-2"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.txt,.doc,.docx,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {/* Attached file badge if present */}
                  {attachedFile && (
                    <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200">
                      <FileText className="w-3.5 h-3.5 text-teal-500" />
                      <span className="truncate max-w-[200px]">
                        {attachedFile.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAttachedFile(null)}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Top Input Area inside Rectangle */}
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={inputPrompt}
                    onChange={(e) => {
                      setInputPrompt(e.target.value);
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.min(
                        e.target.scrollHeight,
                        140
                      )}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleComposerSubmit();
                      }
                    }}
                    placeholder={
                      isRecordingMic
                        ? 'جاري الاستماع إلى صوتك...'
                        : 'اكتب رسالتك للنبراس AI...'
                    }
                    className="w-full bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none resize-none leading-relaxed max-h-36"
                  />

                  {/* Bottom Controls Row inside Rectangle (Matching uploaded screenshot)
                      - Right side (in RTL): + File Attachment Button
                      - Left side (in RTL): Microphone Button + Blue Circular Up-Arrow Send Button */}
                  <div className="flex items-center justify-between pt-1">
                    {/* Right side in RTL: Add Files (+) */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="إضافة ملف"
                      title="إضافة ملف"
                      className="h-9 w-9 rounded-full text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Plus className="w-5 h-5 stroke-[2.2]" />
                    </button>

                    {/* Left side in RTL: Microphone + Circular Send Button */}
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleToggleMic}
                        aria-label="الميكروفون"
                        title="التحدث بالميكروفون"
                        className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isRecordingMic
                            ? 'bg-rose-600 text-white animate-pulse'
                            : 'text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        {isRecordingMic ? (
                          <MicOff className="w-5 h-5" />
                        ) : (
                          <Mic className="w-5 h-5" />
                        )}
                      </button>

                      <button
                        type="submit"
                        disabled={
                          isThinking || (!inputPrompt.trim() && !attachedFile)
                        }
                        aria-label="إرسال"
                        title="إرسال"
                        className={`h-9 w-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                          inputPrompt.trim() || attachedFile
                            ? 'bg-[#3b5bfd] hover:bg-[#2f4ce6] text-white shadow-sm'
                            : 'bg-[#3b5bfd]/50 text-white/70 cursor-not-allowed'
                        }`}
                      >
                        <ArrowUp className="w-5 h-5 stroke-[2.4]" />
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
