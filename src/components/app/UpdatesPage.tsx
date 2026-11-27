import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  ChevronLeft,
  ClipboardList,
  Eye,
  EyeOff,
  Filter,
  Layers,
  MessageSquare,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MainTabId, PlatformNotification } from '../../types/platform';

interface UpdatesPageProps {
  notifications: PlatformNotification[];
  studentId?: string;
  onClose: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (notification: PlatformNotification) => void;
  onNavigateTab: (tab: MainTabId) => void;
}

type NotificationFilter = 'all' | 'unread' | 'teacher' | 'study' | 'system';

export const UpdatesPage: React.FC<UpdatesPageProps> = ({
  notifications,
  studentId = 'default_student',
  onClose,
  onMarkAllRead,
  onSelectNotification,
  onNavigateTab,
}) => {
  const readStorageKey = `nibras_read_notifs_${studentId}`;
  const deletedStorageKey = `nibras_deleted_notifs_${studentId}`;

  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('all');

  // Locally managed read & deleted IDs for instant persistence
  const [localReadIds, setLocalReadIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(readStorageKey);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const [localDeletedIds, setLocalDeletedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(deletedStorageKey);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  // Effective notifications after deletions and local read states
  const effectiveNotifications = useMemo(() => {
    return notifications
      .filter((n) => !localDeletedIds.has(n.id))
      .map((n) => ({
        ...n,
        isRead: n.isRead || localReadIds.has(n.id),
      }));
  }, [notifications, localDeletedIds, localReadIds]);

  const unreadCount = useMemo(() => {
    return effectiveNotifications.filter((n) => !n.isRead).length;
  }, [effectiveNotifications]);

  // Filtered List
  const filteredNotifications = useMemo(() => {
    return effectiveNotifications.filter((n) => {
      if (activeFilter === 'unread') return !n.isRead;
      if (activeFilter === 'teacher') return n.type === 'teacher_message';
      if (activeFilter === 'study')
        return (
          n.type === 'new_assignment' ||
          n.type === 'new_test' ||
          n.type === 'test_result' ||
          n.type === 'curriculum_update'
        );
      if (activeFilter === 'system') return n.type === 'system';
      return true;
    });
  }, [effectiveNotifications, activeFilter]);

  // Handlers
  const handleToggleRead = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setLocalReadIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      try {
        localStorage.setItem(readStorageKey, JSON.stringify(Array.from(next)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleDeleteNotification = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setLocalDeletedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem(deletedStorageKey, JSON.stringify(Array.from(next)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleMarkAllRead = () => {
    onMarkAllRead();
    const allIds = effectiveNotifications.map((n) => n.id);
    const nextSet = new Set([...Array.from(localReadIds), ...allIds]);
    setLocalReadIds(nextSet);
    try {
      localStorage.setItem(readStorageKey, JSON.stringify(Array.from(nextSet)));
    } catch {
      // ignore
    }
  };

  const handleClearAllRead = () => {
    const readIds = effectiveNotifications.filter((n) => n.isRead).map((n) => n.id);
    const nextDeleted = new Set([...Array.from(localDeletedIds), ...readIds]);
    setLocalDeletedIds(nextDeleted);
    try {
      localStorage.setItem(deletedStorageKey, JSON.stringify(Array.from(nextDeleted)));
    } catch {
      // ignore
    }
  };

  const getIcon = (type: PlatformNotification['type']) => {
    switch (type) {
      case 'teacher_message':
        return <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />;
      case 'new_assignment':
        return <ClipboardList className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'new_test':
      case 'test_result':
        return <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'curriculum_update':
        return <BookOpen className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />;
      default:
        return <Bell className="w-4 h-4 text-slate-500 dark:text-slate-400" />;
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4 pb-16 px-2 sm:px-4">
      {/* 1. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="رجوع"
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>مركز الإشعارات والتحديثات</span>
              {unreadCount > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  {unreadCount} غير مقروء
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 text-xs font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>تحديد الكل كمقروء</span>
            </button>
          )}

          {effectiveNotifications.some((n) => n.isRead) && (
            <button
              type="button"
              onClick={handleClearAllRead}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              title="مسح المقروء"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مسح المقروء</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
        <button
          type="button"
          onClick={() => setActiveFilter('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'all'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          الكل ({effectiveNotifications.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('unread')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'unread'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          غير المقروء ({unreadCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('teacher')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'teacher'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          رسائل المعلم
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('study')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'study'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          واجبات وامتحانات
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('system')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeFilter === 'system'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          تنبيهات النظام
        </button>
      </div>

      {/* 3. Notifications List */}
      {filteredNotifications.length === 0 ? (
        <div className="py-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <Bell className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
            لا توجد إشعارات في هذا التصنيف
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredNotifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => onSelectNotification(notif)}
              className={`p-3 sm:p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                !notif.isRead
                  ? 'bg-teal-50/40 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800/60 shadow-2xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                  {getIcon(notif.type)}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {notif.title}
                    </h2>
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-teal-600 shrink-0" />
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {notif.description}
                  </p>

                  <span className="text-[11px] text-slate-400 block pt-0.5">
                    {notif.createdAt}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                <button
                  type="button"
                  onClick={(e) => handleToggleRead(notif.id, e)}
                  title={notif.isRead ? 'تحديد كغير مقروء' : 'تحديد كمقروء'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 cursor-pointer"
                >
                  {notif.isRead ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={(e) => handleDeleteNotification(notif.id, e)}
                  title="حذف الإشعار"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
