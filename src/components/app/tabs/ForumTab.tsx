import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  FileText,
  Heart,
  Image as ImageIcon,
  Link as LinkIcon,
  MessageSquare,
  Paperclip,
  Pin,
  Search,
  Send,
  User,
  Video,
  X,
} from 'lucide-react';
import {
  ForumAttachment,
  ForumPostItem,
  ForumVisibilityScope,
  GradeConfig,
  StudentProfile,
} from '../../../types/platform';
import { uploadDocumentFile, uploadMediaFile } from '../../../services/storage';

interface ForumTabProps {
  student: StudentProfile;
  gradeConfig?: GradeConfig;
  posts: ForumPostItem[];
  onAddPost: (newPost: ForumPostItem) => void;
  onAddComment: (
    postId: string,
    content: string,
    isAnonymous: boolean
  ) => void;
  onAddReply: (
    postId: string,
    commentId: string,
    content: string,
    isAnonymous: boolean
  ) => void;
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const ForumTab: React.FC<ForumTabProps> = ({
  student,
  gradeConfig,
  posts,
  onAddPost,
  onAddComment,
  onAddReply,
}) => {
  const [scopeTab, setScopeTab] = useState<ForumVisibilityScope>('public');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [composerContent, setComposerContent] = useState<string>('');
  const [showLinkInput, setShowLinkInput] = useState<boolean>(false);
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [attachment, setAttachment] = useState<ForumAttachment | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState<boolean>(false);
  const [composerError, setComposerError] = useState<string>('');
  const [postAsAnonymous, setPostAsAnonymous] = useState<boolean>(
    student.privacySettings.postAnonymouslyByDefault
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileAcceptType, setFileAcceptType] = useState<string>('*/*');
  const [pendingAttachmentKind, setPendingAttachmentKind] = useState<
    'image' | 'video' | 'file'
  >('file');

  const [expandedCommentsPostIds, setExpandedCommentsPostIds] = useState<
    Record<string, boolean>
  >({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [commentAnonMap, setCommentAnonMap] = useState<Record<string, boolean>>({});
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});

  const scopedPosts = posts.filter((post) => {
    if (post.gradeId !== student.gradeId) return false;
    if (scopeTab === 'public') {
      return post.visibilityScope === 'public';
    }
    return (
      post.visibilityScope === 'gender_private' &&
      post.authorGender === student.gender
    );
  });

  const cleanSearch = searchQuery.trim();
  const visiblePosts = cleanSearch
    ? scopedPosts.filter(
        (p) =>
          p.title.includes(cleanSearch) ||
          p.content.includes(cleanSearch) ||
          (!p.isAnonymous && p.authorName.includes(cleanSearch))
      )
    : scopedPosts;

  const triggerFilePicker = (kind: 'image' | 'video' | 'file', accept: string) => {
    setComposerError('');
    setPendingAttachmentKind(kind);
    setFileAcceptType(accept);
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 40);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposerError('');

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setComposerError('الحد الأقصى للملف 50MB');
      e.target.value = '';
      return;
    }

    setIsUploadingAttachment(true);
    try {
      const meta =
        pendingAttachmentKind === 'image' || pendingAttachmentKind === 'video'
          ? await uploadMediaFile(file)
          : await uploadDocumentFile(file);

      setAttachment({
        type: pendingAttachmentKind,
        name: meta.original_name,
        url: meta.storage_url,
        sizeBytes: meta.size,
      });
    } catch (err: any) {
      setComposerError(err?.message || 'فشل رفع المرفق إلى التخزين السحابي');
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError('');

    if (!composerContent.trim() && !attachment && !linkUrl.trim()) {
      return;
    }

    let finalAttachment = attachment || undefined;
    if (!finalAttachment && linkUrl.trim()) {
      finalAttachment = {
        type: 'link',
        name: linkUrl.trim(),
        url: linkUrl.trim().startsWith('http')
          ? linkUrl.trim()
          : `https://${linkUrl.trim()}`,
      };
    }

    const newPost: ForumPostItem = {
      id: `fp-${Date.now()}`,
      gradeId: student.gradeId,
      visibilityScope: scopeTab,
      authorGender: student.gender,
      authorName: postAsAnonymous ? 'طالب مجهول' : student.fullName,
      authorRole: 'student',
      isAnonymous: postAsAnonymous,
      branch: 'عام',
      title: '',
      content: composerContent.trim(),
      attachment: finalAttachment,
      createdAt: 'الآن',
      likesCount: 1,
      comments: [],
    };

    onAddPost(newPost);
    setComposerContent('');
    setLinkUrl('');
    setShowLinkInput(false);
    setAttachment(null);
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  return (
    <div className="space-y-3.5 pb-8 max-w-xl mx-auto">
      {/* Header + 2 Tabs Side-by-Side on Mobile & Desktop */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
          المنتدى
        </h1>

        <div
          role="tablist"
          aria-label="نطاق المنتدى"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-800/90"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scopeTab === 'public'}
            onClick={() => setScopeTab('public')}
            className={`h-8 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              scopeTab === 'public'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            عام
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={scopeTab === 'gender_private'}
            onClick={() => setScopeTab('gender_private')}
            className={`h-8 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              scopeTab === 'gender_private'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            مخصص
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث في المنتدى..."
          className="w-full h-10 pr-10 pl-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Compact Post Composer */}
      <form
        onSubmit={handleCreatePost}
        className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={fileAcceptType}
          onChange={handleFileSelected}
          className="hidden"
        />

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
            {postAsAnonymous ? 'طالب مجهول' : student.fullName}
          </span>

          <button
            type="button"
            onClick={() => setPostAsAnonymous((prev) => !prev)}
            className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
              postAsAnonymous
                ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 text-teal-700 dark:text-teal-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
          >
            <EyeOff className="w-3 h-3" />
            <span>{postAsAnonymous ? 'مجهول' : 'باسمي'}</span>
          </button>
        </div>

        <textarea
          rows={2}
          value={composerContent}
          onChange={(e) => setComposerContent(e.target.value)}
          placeholder="اكتب سؤالك أو مشاركتك..."
          className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 resize-none"
        />

        {showLinkInput && (
          <div className="flex items-center gap-1.5">
            <input
              type="url"
              dir="ltr"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="flex-1 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setShowLinkInput(false);
                setLinkUrl('');
              }}
              className="text-slate-400 p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {attachment && (
          <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <Paperclip className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span className="truncate">{attachment.name}</span>
            </div>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="text-slate-400 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {composerError && (
          <p className="text-[11px] text-rose-600 dark:text-rose-400">{composerError}</p>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowLinkInput((prev) => !prev)}
              aria-label="رابط"
              className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <LinkIcon className="w-3 h-3 text-teal-600" />
              <span>رابط</span>
            </button>
            <button
              type="button"
              onClick={() => triggerFilePicker('image', 'image/*')}
              aria-label="صورة"
              className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <ImageIcon className="w-3 h-3 text-emerald-600" />
              <span>صورة</span>
            </button>
            <button
              type="button"
              onClick={() => triggerFilePicker('video', 'video/*')}
              aria-label="فيديو"
              className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Video className="w-3 h-3 text-amber-600" />
              <span>فيديو</span>
            </button>
            <button
              type="button"
              onClick={() => triggerFilePicker('file', '*/*')}
              aria-label="ملف"
              className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <FileText className="w-3 h-3 text-cyan-600" />
              <span>ملف</span>
            </button>
          </div>

          <button
            type="submit"
            className="h-8 px-4 rounded-lg bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Send className="w-3 h-3" />
            <span>نشر</span>
          </button>
        </div>
      </form>

      {/* Posts Feed */}
      {visiblePosts.length === 0 ? (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500">
          لا توجد منشورات في هذا القسم({gradeConfig?.shortTitle}).
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePosts.map((post) => {
            const isLiked = Boolean(likedPostIds[post.id]);
            const isCommentsOpen =
              expandedCommentsPostIds[post.id] ?? post.comments.length > 0;

            return (
              <article
                key={post.id}
                className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                      {post.isAnonymous ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <User className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {post.isAnonymous ? 'طالب مجهول' : post.authorName}
                        </span>
                        {post.authorRole !== 'student' && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400">{post.createdAt}</p>
                    </div>
                  </div>

                  {post.isPinned && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                      <Pin className="w-3 h-3" />
                      <span>مثبت</span>
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  {post.title && (
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {post.title}
                    </h2>
                  )}
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {post.content}
                  </p>
                </div>

                {post.attachment && (
                  <div>
                    {post.attachment.type === 'image' && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-64 bg-slate-100 dark:bg-slate-800">
                        <img
                          src={post.attachment.url}
                          alt={post.attachment.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain max-h-64"
                        />
                      </div>
                    )}

                    {post.attachment.type === 'video' && (
                      <video
                        src={post.attachment.url}
                        controls
                        className="w-full max-h-64 rounded-xl bg-black"
                      />
                    )}

                    {(post.attachment.type === 'file' ||
                      post.attachment.type === 'link') && (
                      <a
                        href={post.attachment.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span className="font-semibold text-teal-700 dark:text-teal-300 truncate">
                            {post.attachment.name}
                          </span>
                        </div>
                        {post.attachment.sizeBytes && (
                          <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                            {formatFileSize(post.attachment.sizeBytes)}
                          </span>
                        )}
                      </a>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-4 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() =>
                      setLikedPostIds((prev) => ({
                        ...prev,
                        [post.id]: !prev[post.id],
                      }))
                    }
                    className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                      isLiked ? 'text-rose-600 dark:text-rose-400' : ''
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">
                      {post.likesCount + (isLiked ? 1 : 0)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCommentsPostIds((prev) => ({
                        ...prev,
                        [post.id]: !isCommentsOpen,
                      }))
                    }
                    className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{post.comments.length}</span>
                  </button>
                </div>

                {isCommentsOpen && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    {post.comments.map((comment) => (
                      <div
                        key={comment.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {comment.isAnonymous ? 'طالب مجهول' : comment.authorName}
                          </span>
                          <span className="text-slate-400">{comment.createdAt}</span>
                        </div>

                        <p className="text-xs text-slate-700 dark:text-slate-200">
                          {comment.content}
                        </p>

                        {comment.replies.length > 0 && (
                          <div className="pr-2.5 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 pt-0.5">
                            {comment.replies.map((rep) => (
                              <div key={rep.id} className="text-[11px]">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {rep.isAnonymous ? 'طالب مجهول' : rep.authorName}:{' '}
                                </span>
                                <span className="text-slate-600 dark:text-slate-300">
                                  {rep.content}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 pt-0.5">
                          <input
                            type="text"
                            value={replyInputs[comment.id] || ''}
                            onChange={(e) =>
                              setReplyInputs((prev) => ({
                                ...prev,
                                [comment.id]: e.target.value,
                              }))
                            }
                            placeholder="رد..."
                            className="flex-1 h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const txt = replyInputs[comment.id]?.trim();
                              if (!txt) return;
                              onAddReply(
                                post.id,
                                comment.id,
                                txt,
                                Boolean(commentAnonMap[post.id])
                              );
                              setReplyInputs((prev) => ({
                                ...prev,
                                [comment.id]: '',
                              }));
                            }}
                            className="h-7 px-2.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            رد
                          </button>
                        </div>
                      </div>
                    ))}

                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        value={commentInputs[post.id] || ''}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder="أضف تعليقًا..."
                        className="flex-1 h-8 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCommentAnonMap((prev) => ({
                            ...prev,
                            [post.id]: !prev[post.id],
                          }))
                        }
                        className={`h-8 px-2 rounded-xl border text-[11px] font-medium cursor-pointer ${
                          commentAnonMap[post.id]
                            ? 'border-teal-600 text-teal-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        مجهول
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const txt = commentInputs[post.id]?.trim();
                          if (!txt) return;
                          onAddComment(
                            post.id,
                            txt,
                            Boolean(commentAnonMap[post.id])
                          );
                          setCommentInputs((prev) => ({
                            ...prev,
                            [post.id]: '',
                          }));
                        }}
                        className="h-8 px-3 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        إرسال
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
