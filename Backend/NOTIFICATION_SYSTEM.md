# Real-Time Task Notification System

## Overview
This system implements real-time push notifications for task management using Web Push API. It notifies both employees and super admins about task creation, status updates, and reassignments.

## Features
- ✅ **Background Push Notifications** - Notifications work even when the browser is closed
- ✅ **Task Creation Notifications** - Notify assigned employee and super admins
- ✅ **Status Update Notifications** - Notify when task status changes
- ✅ **Task Reassignment Notifications** - Notify new assignee when task is reassigned
- ✅ **Notification History** - Store and retrieve all notifications
- ✅ **Read/Unread Status** - Track which notifications have been read
- ✅ **Notification Statistics** - Get counts and analytics

## Backend API Endpoints

### Push Notification Subscription
- `GET /api/v1/tms/notifications/push/public-key` - Get VAPID public key
- `POST /api/v1/tms/notifications/push/subscribe` - Subscribe to push notifications
- `POST /api/v1/tms/notifications/push/unsubscribe` - Unsubscribe from push notifications
- `POST /api/v1/tms/notifications/push/test` - Send test notification

### Notification Management
- `GET /api/v1/tms/notifications` - Get all notifications (with pagination)
- `GET /api/v1/tms/notifications/unread-count` - Get unread notification count
- `GET /api/v1/tms/notifications/recent` - Get recent notifications
- `GET /api/v1/tms/notifications/stats` - Get notification statistics
- `GET /api/v1/tms/notifications/:id` - Get specific notification
- `PATCH /api/v1/tms/notifications/:id/read` - Mark notification as read
- `PATCH /api/v1/tms/notifications/mark-all-read` - Mark all as read
- `DELETE /api/v1/tms/notifications/:id` - Delete notification
- `DELETE /api/v1/tms/notifications` - Delete all notifications

## Database Models

### Notification Model
```javascript
{
  id: UUID,
  user_id: UUID,
  user_email: String,
  type: ENUM('TASK_CREATED', 'TASK_ASSIGNED', 'TASK_STATUS_UPDATED', 'TASK_UPDATED', 'TASK_DELETED'),
  title: String,
  message: Text,
  task_id: UUID,
  project_id: UUID,
  metadata: JSON,
  is_read: Boolean,
  read_at: Date,
  is_sent: Boolean,
  sent_at: Date,
  is_active: Boolean
}
```

### PushSubscription Model
```javascript
{
  id: UUID,
  user_id: UUID,
  user_email: String,
  endpoint: Text,
  keys: JSON { p256dh, auth },
  user_agent: Text,
  is_active: Boolean,
  last_used_at: Date
}
```

## Environment Variables

Add these to your `.env` file:

```bash
# Web Push Notifications (VAPID Keys)
# Generate new keys using: npx web-push generate-vapid-keys
VAPID_PUBLIC_KEY=your_public_key_here
VAPID_PRIVATE_KEY=your_private_key_here
VAPID_SUBJECT=mailto:admin@taskmanagement.com

# Client URL for notification links
CLIENT_URL=http://localhost:3000
APP_NAME=Task Management System
```

## Generating VAPID Keys

Run this command to generate new VAPID keys:
```bash
npx web-push generate-vapid-keys
```

## Client-Side Integration

### 1. Request Notification Permission

```javascript
async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    console.log('This browser does not support notifications');
    return false;
  }

  const permission = await Notification.requestPermission();
  return permission === 'granted';
}
```

### 2. Register Service Worker

Create a `service-worker.js` file:

```javascript
// service-worker.js
self.addEventListener('push', function(event) {
  const data = event.data.json();
  
  const options = {
    body: data.body,
    icon: data.icon || '/icon-192x192.png',
    badge: data.badge || '/badge-72x72.png',
    data: data.data,
    actions: data.actions || [],
    vibrate: [200, 100, 200],
    tag: data.data?.notificationId || 'default',
    requireInteraction: true
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  
  const urlToOpen = event.notification.data?.url || '/';
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function(clientList) {
        // Check if there's already a window open
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client.url === urlToOpen && 'focus' in client) {
            return client.focus();
          }
        }
        // Open new window
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});
```

### 3. Subscribe to Push Notifications

```javascript
async function subscribeToPushNotifications() {
  try {
    // Register service worker
    const registration = await navigator.serviceWorker.register('/service-worker.js');
    
    // Wait for service worker to be ready
    await navigator.serviceWorker.ready;
    
    // Get VAPID public key from server
    const response = await fetch('http://localhost:4000/api/v1/tms/notifications/push/public-key', {
      headers: {
        'Authorization': `Bearer ${yourAuthToken}`
      }
    });
    const { data } = await response.json();
    const publicKey = data.publicKey;
    
    // Subscribe to push notifications
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
    
    // Send subscription to server
    await fetch('http://localhost:4000/api/v1/tms/notifications/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${yourAuthToken}`
      },
      body: JSON.stringify({ subscription })
    });
    
    console.log('Successfully subscribed to push notifications');
    return true;
  } catch (error) {
    console.error('Failed to subscribe to push notifications:', error);
    return false;
  }
}

// Helper function to convert VAPID key
function urlBase64ToUint8Array(base64String) {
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
```

### 4. Fetch Notifications

```javascript
async function getNotifications(page = 1, limit = 20) {
  const response = await fetch(
    `http://localhost:4000/api/v1/tms/notifications?page=${page}&limit=${limit}`,
    {
      headers: {
        'Authorization': `Bearer ${yourAuthToken}`
      }
    }
  );
  
  const result = await response.json();
  return result.data;
}

async function getUnreadCount() {
  const response = await fetch(
    'http://localhost:4000/api/v1/tms/notifications/unread-count',
    {
      headers: {
        'Authorization': `Bearer ${yourAuthToken}`
      }
    }
  );
  
  const result = await response.json();
  return result.data.count;
}

async function markAsRead(notificationId) {
  await fetch(
    `http://localhost:4000/api/v1/tms/notifications/${notificationId}/read`,
    {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${yourAuthToken}`
      }
    }
  );
}
```

## React Example Component

```javascript
import React, { useEffect, useState } from 'react';

function NotificationManager() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isSubscribed, setIsSubscribed] = useState(false);

  useEffect(() => {
    checkSubscription();
    loadNotifications();
    loadUnreadCount();
  }, []);

  async function checkSubscription() {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      setIsSubscribed(!!subscription);
    }
  }

  async function loadNotifications() {
    const data = await getNotifications();
    setNotifications(data.data);
  }

  async function loadUnreadCount() {
    const count = await getUnreadCount();
    setUnreadCount(count);
  }

  async function handleSubscribe() {
    const hasPermission = await requestNotificationPermission();
    if (hasPermission) {
      const success = await subscribeToPushNotifications();
      setIsSubscribed(success);
    }
  }

  async function handleMarkAsRead(id) {
    await markAsRead(id);
    loadNotifications();
    loadUnreadCount();
  }

  return (
    <div className="notification-manager">
      <div className="notification-header">
        <h2>Notifications {unreadCount > 0 && `(${unreadCount})`}</h2>
        {!isSubscribed && (
          <button onClick={handleSubscribe}>
            Enable Push Notifications
          </button>
        )}
      </div>

      <div className="notification-list">
        {notifications.map(notification => (
          <div 
            key={notification.id}
            className={`notification-item ${notification.is_read ? 'read' : 'unread'}`}
            onClick={() => handleMarkAsRead(notification.id)}
          >
            <h3>{notification.title}</h3>
            <p>{notification.message}</p>
            <small>{new Date(notification.createdAt).toLocaleString()}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export default NotificationManager;
```

## Notification Flow

### Task Creation
1. Admin/Super Admin creates a task
2. Task is assigned to an employee
3. System sends:
   - Email notification to assigned employee
   - Push notification to assigned employee
   - Push notification to all super admins
4. Notification records are created in database

### Status Update
1. User updates task status
2. System detects status change
3. System sends:
   - Push notification to assigned employee
   - Push notification to all super admins
4. Notification records are created in database

### Task Reassignment
1. User changes task assignee
2. System sends:
   - Email notification to new assignee
   - Push notification to new assignee
4. Notification records are created in database

## Testing

### Test Push Notification
```bash
curl -X POST http://localhost:4000/api/v1/tms/notifications/push/test \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "title": "Test Notification",
    "message": "This is a test notification"
  }'
```

### Get Notifications
```bash
curl http://localhost:4000/api/v1/tms/notifications \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Troubleshooting

### Notifications not working?
1. Check if service worker is registered: `navigator.serviceWorker.getRegistration()`
2. Check notification permission: `Notification.permission`
3. Check browser console for errors
4. Verify VAPID keys are correctly set in .env
5. Check if subscription exists in database

### Push notifications not received?
1. Verify subscription is active in database
2. Check server logs for push errors
3. Ensure VAPID keys match between client and server
4. Test with the test endpoint first

## Browser Support
- Chrome/Edge: ✅ Full support
- Firefox: ✅ Full support
- Safari: ✅ iOS 16.4+ and macOS 13+
- Opera: ✅ Full support

## Security Notes
- VAPID keys should be kept secure
- Never expose VAPID private key to clients
- Use HTTPS in production (required for service workers)
- Validate user permissions before sending notifications
- Implement rate limiting to prevent notification spam

## Production Deployment
1. Generate production VAPID keys
2. Update .env with production keys
3. Set CLIENT_URL to production URL
4. Ensure HTTPS is enabled
5. Test notifications thoroughly
6. Monitor notification delivery rates
