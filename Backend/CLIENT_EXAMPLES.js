// ============================================
// SERVICE WORKER (service-worker.js)
// Place this file in your public folder
// ============================================

self.addEventListener('push', function(event) {
  console.log('Push notification received:', event);
  
  const data = event.data ? event.data.json() : {
    title: 'New Notification',
    body: 'You have a new notification'
  };
  
  const options = {
    body: data.body,
    icon: data.icon || '/icon-192x192.png',
    badge: data.badge || '/badge-72x72.png',
    data: data.data || {},
    actions: data.actions || [
      { action: 'view', title: 'View' },
      { action: 'close', title: 'Close' }
    ],
    vibrate: [200, 100, 200],
    tag: data.data?.notificationId || 'task-notification',
    requireInteraction: true,
    timestamp: Date.now()
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', function(event) {
  console.log('Notification clicked:', event);
  
  event.notification.close();
  
  if (event.action === 'close') {
    return;
  }
  
  const urlToOpen = event.notification.data?.url || '/';
  const fullUrl = new URL(urlToOpen, self.location.origin).href;
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function(clientList) {
        // Check if there's already a window open
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client.url.includes(urlToOpen) && 'focus' in client) {
            return client.focus();
          }
        }
        // Open new window
        if (clients.openWindow) {
          return clients.openWindow(fullUrl);
        }
      })
  );
});

self.addEventListener('notificationclose', function(event) {
  console.log('Notification closed:', event);
});


// ============================================
// NOTIFICATION SERVICE (notificationService.js)
// ============================================

const API_BASE_URL = 'http://localhost:4000/api/v1';

class NotificationService {
  constructor() {
    this.authToken = null;
  }

  setAuthToken(token) {
    this.authToken = token;
  }

  getHeaders() {
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.authToken}`
    };
  }

  // Helper function to convert VAPID key
  urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/\-/g, '+')
      .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  // Check if browser supports notifications
  isSupported() {
    return 'Notification' in window && 
           'serviceWorker' in navigator && 
           'PushManager' in window;
  }

  // Request notification permission
  async requestPermission() {
    if (!this.isSupported()) {
      console.log('This browser does not support notifications');
      return false;
    }

    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  // Register service worker
  async registerServiceWorker() {
    try {
      const registration = await navigator.serviceWorker.register('/service-worker.js');
      console.log('Service Worker registered:', registration);
      await navigator.serviceWorker.ready;
      return registration;
    } catch (error) {
      console.error('Service Worker registration failed:', error);
      throw error;
    }
  }

  // Get VAPID public key from server
  async getPublicKey() {
    try {
      const response = await fetch(`${API_BASE_URL}/tms/notifications/push/public-key`, {
        headers: this.getHeaders()
      });
      const result = await response.json();
      return result.data.publicKey;
    } catch (error) {
      console.error('Failed to get public key:', error);
      throw error;
    }
  }

  // Subscribe to push notifications
  async subscribe() {
    try {
      // Check permission
      const hasPermission = await this.requestPermission();
      if (!hasPermission) {
        throw new Error('Notification permission denied');
      }

      // Register service worker
      const registration = await this.registerServiceWorker();

      // Get VAPID public key
      const publicKey = await this.getPublicKey();

      // Subscribe to push
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(publicKey)
      });

      // Send subscription to server
      const response = await fetch(`${API_BASE_URL}/tms/notifications/push/subscribe`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ subscription })
      });

      const result = await response.json();
      
      if (result.success) {
        console.log('Successfully subscribed to push notifications');
        return true;
      } else {
        throw new Error(result.error || 'Subscription failed');
      }
    } catch (error) {
      console.error('Failed to subscribe to push notifications:', error);
      throw error;
    }
  }

  // Unsubscribe from push notifications
  async unsubscribe() {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        await subscription.unsubscribe();
        
        await fetch(`${API_BASE_URL}/tms/notifications/push/unsubscribe`, {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({ endpoint: subscription.endpoint })
        });

        console.log('Successfully unsubscribed from push notifications');
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Failed to unsubscribe:', error);
      throw error;
    }
  }

  // Check if already subscribed
  async isSubscribed() {
    try {
      if (!this.isSupported()) return false;
      
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      return !!subscription;
    } catch (error) {
      console.error('Failed to check subscription status:', error);
      return false;
    }
  }

  // Get all notifications
  async getNotifications(page = 1, limit = 20, filters = {}) {
    try {
      const params = new URLSearchParams({
        page,
        limit,
        ...filters
      });

      const response = await fetch(`${API_BASE_URL}/tms/notifications?${params}`, {
        headers: this.getHeaders()
      });

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Failed to get notifications:', error);
      throw error;
    }
  }

  // Get unread count
  async getUnreadCount() {
    try {
      const response = await fetch(`${API_BASE_URL}/tms/notifications/unread-count`, {
        headers: this.getHeaders()
      });

      const result = await response.json();
      return result.data.count;
    } catch (error) {
      console.error('Failed to get unread count:', error);
      throw error;
    }
  }

  // Mark notification as read
  async markAsRead(notificationId) {
    try {
      const response = await fetch(`${API_BASE_URL}/tms/notifications/${notificationId}/read`, {
        method: 'PATCH',
        headers: this.getHeaders()
      });

      const result = await response.json();
      return result.success;
    } catch (error) {
      console.error('Failed to mark as read:', error);
      throw error;
    }
  }

  // Mark all as read
  async markAllAsRead() {
    try {
      const response = await fetch(`${API_BASE_URL}/tms/notifications/mark-all-read`, {
        method: 'PATCH',
        headers: this.getHeaders()
      });

      const result = await response.json();
      return result.success;
    } catch (error) {
      console.error('Failed to mark all as read:', error);
      throw error;
    }
  }

  // Delete notification
  async deleteNotification(notificationId) {
    try {
      const response = await fetch(`${API_BASE_URL}/tms/notifications/${notificationId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      });

      const result = await response.json();
      return result.success;
    } catch (error) {
      console.error('Failed to delete notification:', error);
      throw error;
    }
  }

  // Get notification stats
  async getStats() {
    try {
      const response = await fetch(`${API_BASE_URL}/tms/notifications/stats`, {
        headers: this.getHeaders()
      });

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Failed to get stats:', error);
      throw error;
    }
  }

  // Send test notification
  async sendTestNotification(title = 'Test', message = 'This is a test notification') {
    try {
      const response = await fetch(`${API_BASE_URL}/tms/notifications/push/test`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ title, message })
      });

      const result = await response.json();
      return result.success;
    } catch (error) {
      console.error('Failed to send test notification:', error);
      throw error;
    }
  }
}

// Export singleton instance
const notificationService = new NotificationService();
export default notificationService;


// ============================================
// REACT HOOK (useNotifications.js)
// ============================================

import { useState, useEffect, useCallback } from 'react';
import notificationService from './notificationService';

export function useNotifications(authToken) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (authToken) {
      notificationService.setAuthToken(authToken);
      initialize();
    }
  }, [authToken]);

  const initialize = async () => {
    try {
      setLoading(true);
      await checkSubscription();
      await loadNotifications();
      await loadUnreadCount();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const checkSubscription = async () => {
    const subscribed = await notificationService.isSubscribed();
    setIsSubscribed(subscribed);
  };

  const loadNotifications = async (page = 1, limit = 20) => {
    try {
      const data = await notificationService.getNotifications(page, limit);
      setNotifications(data.data);
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const loadUnreadCount = async () => {
    try {
      const count = await notificationService.getUnreadCount();
      setUnreadCount(count);
      return count;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const subscribe = async () => {
    try {
      await notificationService.subscribe();
      setIsSubscribed(true);
      return true;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const unsubscribe = async () => {
    try {
      await notificationService.unsubscribe();
      setIsSubscribed(false);
      return true;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const markAsRead = async (notificationId) => {
    try {
      await notificationService.markAsRead(notificationId);
      await loadNotifications();
      await loadUnreadCount();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const markAllAsRead = async () => {
    try {
      await notificationService.markAllAsRead();
      await loadNotifications();
      setUnreadCount(0);
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const deleteNotification = async (notificationId) => {
    try {
      await notificationService.deleteNotification(notificationId);
      await loadNotifications();
      await loadUnreadCount();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const refresh = useCallback(async () => {
    await loadNotifications();
    await loadUnreadCount();
  }, []);

  return {
    notifications,
    unreadCount,
    isSubscribed,
    loading,
    error,
    subscribe,
    unsubscribe,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    refresh,
    loadNotifications,
  };
}


// ============================================
// REACT COMPONENT EXAMPLE (NotificationBell.jsx)
// ============================================

import React from 'react';
import { useNotifications } from './useNotifications';

function NotificationBell({ authToken }) {
  const {
    notifications,
    unreadCount,
    isSubscribed,
    loading,
    subscribe,
    markAsRead,
    markAllAsRead,
  } = useNotifications(authToken);

  const [isOpen, setIsOpen] = React.useState(false);

  const handleSubscribe = async () => {
    try {
      await subscribe();
      alert('Successfully subscribed to notifications!');
    } catch (error) {
      alert('Failed to subscribe: ' + error.message);
    }
  };

  const handleNotificationClick = async (notification) => {
    await markAsRead(notification.id);
    
    // Navigate to the task
    if (notification.task_id && notification.project_id) {
      window.location.href = `/projects/${notification.project_id}/tasks/${notification.task_id}`;
    }
  };

  return (
    <div className="notification-bell">
      <button 
        className="bell-button"
        onClick={() => setIsOpen(!isOpen)}
      >
        🔔
        {unreadCount > 0 && (
          <span className="badge">{unreadCount}</span>
        )}
      </button>

      {isOpen && (
        <div className="notification-dropdown">
          <div className="notification-header">
            <h3>Notifications</h3>
            {!isSubscribed && (
              <button onClick={handleSubscribe} className="subscribe-btn">
                Enable Push
              </button>
            )}
            {unreadCount > 0 && (
              <button onClick={markAllAsRead} className="mark-all-btn">
                Mark all read
              </button>
            )}
          </div>

          <div className="notification-list">
            {loading ? (
              <div className="loading">Loading...</div>
            ) : notifications.length === 0 ? (
              <div className="empty">No notifications</div>
            ) : (
              notifications.map(notification => (
                <div
                  key={notification.id}
                  className={`notification-item ${notification.is_read ? 'read' : 'unread'}`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="notification-content">
                    <h4>{notification.title}</h4>
                    <p>{notification.message}</p>
                    <small>
                      {new Date(notification.createdAt).toLocaleString()}
                    </small>
                  </div>
                  {!notification.is_read && (
                    <div className="unread-indicator"></div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
