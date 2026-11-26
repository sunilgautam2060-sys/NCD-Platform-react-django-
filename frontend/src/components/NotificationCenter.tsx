import { useState, useEffect, useRef } from 'react';
import { getNotifications, markNotificationRead } from '../services/api';
import type { Notification, PaginatedNotifications } from '../services/api';
import { API_BASE_URL } from '../services/api';

const NOTIFICATION_ICONS: Record<string, string> = {
  appointment_request: '📅',
  appointment_status: '📋',
  follow_up: '🔔',
  provider_enrollment: '✉️',
};

const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  appointment_request: 'Appointment Request',
  appointment_status: 'Appointment Status',
  follow_up: 'Follow-up Scheduled',
  provider_enrollment: 'Provider Enrollment',
};

export function NotificationCenter() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const loadNotifications = async (pageNum = 1, append = false) => {
    setLoading(true);
    setError(null);
    try {
      const response: PaginatedNotifications = await getNotifications({ page: pageNum, page_size: 20 });
      if (append) {
        setNotifications(prev => [...prev, ...response.results]);
      } else {
        setNotifications(response.results);
      }
      setHasMore(!!response.next);
      const unread = response.results.filter(n => !n.is_read).length;
      if (!append) {
        setUnreadCount(unread);
      } else {
        setUnreadCount(prev => prev + unread);
      }
      setPage(pageNum);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications(1);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
          buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkRead = async (notification: Notification) => {
    if (notification.is_read) return;
    try {
      await markNotificationRead(notification.id);
      setError(null);
      setNotifications(prev => prev.map(n =>
        n.id === notification.id ? { ...n, is_read: true } : n
      ));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notification as read. Please try again.');
    }
  };

  const handleMarkAllRead = async () => {
    const unreadNotifications = notifications.filter(n => !n.is_read);
    try {
      await Promise.all(unreadNotifications.map(n => markNotificationRead(n.id)));
      setError(null);
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notifications as read. Please try again.');
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const loadMore = () => {
    if (!loading && hasMore) {
      loadNotifications(page + 1, true);
    }
  };

  return (
    <div className="notification-center" ref={dropdownRef}>
      <button
        ref={buttonRef}
        type="button"
        className="notification-bell"
        aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'No unread notifications'}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => { setIsOpen(!isOpen); if (!isOpen) loadNotifications(1); }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notification-badge" aria-live="polite" aria-atomic="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="notification-dropdown" role="listbox" aria-label="Notifications">
          <div className="notification-header">
            <h3 className="notification-title">Notifications</h3>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notification-mark-all"
                onClick={handleMarkAllRead}
                disabled={loading}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="notification-list" role="list">
            {error && <div className="state-message state-error" role="alert">{error}</div>}
            {loading && notifications.length === 0 && (
              <div className="notification-loading" role="status">Loading notifications...</div>
            )}

            {notifications.length === 0 && !loading && (
              <div className="notification-empty">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <p>No notifications yet</p>
                <span>You're all caught up!</span>
              </div>
            )}

            {notifications.map(notification => (
              <div
                key={notification.id}
                className={`notification-item${!notification.is_read ? ' unread' : ''}`}
                role="option"
                onClick={() => handleMarkRead(notification)}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleMarkRead(notification); }}}
              >
                <div className="notification-icon" aria-hidden="true">
                  {NOTIFICATION_ICONS[notification.type]}
                </div>
                <div className="notification-content">
                  <div className="notification-top">
                    <span className="notification-type">{NOTIFICATION_TYPE_LABELS[notification.type] || notification.type}</span>
                    <span className="notification-time">{formatDate(notification.created_at)}</span>
                  </div>
                  <div className="notification-title-text">{notification.title}</div>
                  <div className="notification-message">{notification.message}</div>
                  {notification.type === 'provider_enrollment' && (
                    <a
                      className="notification-admin-link"
                      href={new URL('/admin/core/accountprofile/?role__exact=provider&is_approved__exact=0', API_BASE_URL).toString()}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(event) => {
                        event.stopPropagation();
                        handleMarkRead(notification);
                      }}
                    >
                      Review pending requests in Django admin
                    </a>
                  )}
                </div>
                {!notification.is_read && (
                  <div className="notification-unread-indicator" aria-hidden="true" />
                )}
              </div>
            ))}

            {hasMore && (
              <button
                type="button"
                className="notification-load-more"
                onClick={loadMore}
                disabled={loading}
              >
                {loading ? 'Loading...' : 'Load more'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
