# 🔔 Real-Time Task Notification System - Quick Start

## ✅ What's Been Implemented

### Backend Features
- ✅ **Web Push Notifications** using `web-push` library
- ✅ **Notification Database Models** (Notification & PushSubscription)
- ✅ **Push Notification Service** with comprehensive methods
- ✅ **Notification Management Service** for CRUD operations
- ✅ **REST API Endpoints** for all notification operations
- ✅ **Automatic Notifications** on:
  - Task Creation (notifies assignee + super admins)
  - Task Status Update (notifies assignee + super admins)
  - Task Reassignment (notifies new assignee)

### API Endpoints Created
```
GET    /api/v1/tms/notifications/push/public-key
POST   /api/v1/tms/notifications/push/subscribe
POST   /api/v1/tms/notifications/push/unsubscribe
POST   /api/v1/tms/notifications/push/test

GET    /api/v1/tms/notifications
GET    /api/v1/tms/notifications/unread-count
GET    /api/v1/tms/notifications/recent
GET    /api/v1/tms/notifications/stats
GET    /api/v1/tms/notifications/:id
PATCH  /api/v1/tms/notifications/:id/read
PATCH  /api/v1/tms/notifications/mark-all-read
DELETE /api/v1/tms/notifications/:id
DELETE /api/v1/tms/notifications
```

## 🚀 Quick Setup

### 1. Install Dependencies (Already Done)
```bash
npm install web-push
```

### 2. Generate VAPID Keys
```bash
npx web-push generate-vapid-keys
```

Copy the output and update your `.env` file with the generated keys.

### 3. Update Environment Variables
The `.env` file has been updated with default VAPID keys. **For production, generate new keys!**

```env
VAPID_PUBLIC_KEY=your_generated_public_key
VAPID_PRIVATE_KEY=your_generated_private_key
VAPID_SUBJECT=mailto:admin@taskmanagement.com
CLIENT_URL=http://localhost:3000
APP_NAME=Task Management System
```

### 4. Run Database Migrations
The models will auto-sync when you start the server:
```bash
npm run dev
```

This will create two new tables:
- `notifications` - Stores all notification records
- `push_subscriptions` - Stores user push subscription data

## 📁 Files Created

### Backend Files
```
src/tms/notification/
├── models/
│   ├── notification.model.js          # Notification database model
│   └── pushSubscription.model.js      # Push subscription model
├── service/
│   ├── notification.service.js        # Notification CRUD service
│   └── pushNotification.service.js    # Push notification service
├── controller/
│   └── notification.controller.js     # API controllers
└── routes/
    └── notification.routes.js         # API routes

Updated Files:
├── src/tms/task/service/task.service.js  # Added push notifications
├── src/tms/index.js                       # Added notification routes
└── .env                                   # Added VAPID keys & config
```

### Documentation Files
```
NOTIFICATION_SYSTEM.md    # Complete documentation
CLIENT_EXAMPLES.js        # Client-side implementation examples
README_NOTIFICATIONS.md   # This file
```

## 🧪 Testing

### 1. Start the Server
```bash
npm run dev
```

### 2. Test with cURL

**Get VAPID Public Key:**
```bash
curl http://localhost:4000/api/v1/tms/notifications/push/public-key \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Send Test Notification:**
```bash
curl -X POST http://localhost:4000/api/v1/tms/notifications/push/test \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"title":"Test","message":"Testing push notifications"}'
```

**Get Notifications:**
```bash
curl http://localhost:4000/api/v1/tms/notifications \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### 3. Test Task Creation
Create a task via your existing API and verify:
- Assigned employee receives push notification
- Super admins receive push notification
- Notification records are created in database

## 🎯 How It Works

### Task Creation Flow
```
1. Admin creates task via POST /api/v1/tms/tasks
2. Task service creates task in database
3. Task service triggers push notification service
4. Push notification service:
   - Creates notification record for assignee
   - Sends push notification to assignee's devices
   - Creates notification records for super admins
   - Sends push notifications to all super admin devices
5. Email notifications are also sent (existing functionality)
```

### Status Update Flow
```
1. User updates task status via PATCH /api/v1/tms/tasks/:id
2. Task service detects status change
3. Push notification service:
   - Creates notification record for assignee
   - Sends push notification to assignee
   - Creates notification records for super admins
   - Sends push notifications to super admins
```

## 📱 Client Integration

### Basic Setup (Vanilla JS)
```javascript
// 1. Register service worker
navigator.serviceWorker.register('/service-worker.js');

// 2. Request permission
await Notification.requestPermission();

// 3. Get VAPID key and subscribe
const response = await fetch('/api/v1/tms/notifications/push/public-key');
const { data } = await response.json();
const subscription = await registration.pushManager.subscribe({
  userVisibleOnly: true,
  applicationServerKey: urlBase64ToUint8Array(data.publicKey)
});

// 4. Send subscription to server
await fetch('/api/v1/tms/notifications/push/subscribe', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ subscription })
});
```

### React Integration
See `CLIENT_EXAMPLES.js` for:
- Complete service worker implementation
- NotificationService class
- useNotifications React hook
- NotificationBell component example

## 🔐 Security Notes

1. **VAPID Keys**: Keep private key secure, never expose to clients
2. **HTTPS Required**: Service workers require HTTPS in production
3. **Authentication**: All endpoints require valid JWT token
4. **User Permissions**: Notifications only sent to authorized users

## 📊 Database Schema

### Notifications Table
```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  user_email VARCHAR(255) NOT NULL,
  type ENUM('TASK_CREATED', 'TASK_ASSIGNED', 'TASK_STATUS_UPDATED', ...),
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  task_id UUID,
  project_id UUID,
  metadata JSON,
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  is_sent BOOLEAN DEFAULT FALSE,
  sent_at TIMESTAMP,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

### Push Subscriptions Table
```sql
CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  user_email VARCHAR(255) NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  keys JSON NOT NULL,
  user_agent TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  last_used_at TIMESTAMP,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

## 🐛 Troubleshooting

### Notifications not sending?
1. Check VAPID keys are set correctly
2. Verify user has active subscription
3. Check server logs for errors
4. Test with `/push/test` endpoint first

### Service worker not registering?
1. Ensure HTTPS (or localhost for development)
2. Check service-worker.js is in public folder
3. Check browser console for errors

### Database errors?
1. Ensure sequelize.sync() is called
2. Check database connection
3. Verify models are imported correctly

## 📚 Additional Resources

- **Full Documentation**: See `NOTIFICATION_SYSTEM.md`
- **Client Examples**: See `CLIENT_EXAMPLES.js`
- **Web Push API**: https://developer.mozilla.org/en-US/docs/Web/API/Push_API
- **VAPID Spec**: https://tools.ietf.org/html/rfc8292

## 🎉 Next Steps

1. **Generate Production VAPID Keys**
   ```bash
   npx web-push generate-vapid-keys
   ```

2. **Update .env with Production Keys**

3. **Implement Client-Side**
   - Copy service worker from CLIENT_EXAMPLES.js
   - Integrate notification service
   - Add notification UI component

4. **Test Thoroughly**
   - Test task creation notifications
   - Test status update notifications
   - Test on multiple devices/browsers

5. **Deploy**
   - Ensure HTTPS is enabled
   - Update CLIENT_URL in .env
   - Monitor notification delivery

## 💡 Features You Can Add

- [ ] Notification preferences (user can choose what to be notified about)
- [ ] Notification scheduling (send at specific times)
- [ ] Notification grouping (combine similar notifications)
- [ ] Rich notifications with images
- [ ] Sound customization
- [ ] Desktop vs mobile notification variants
- [ ] Notification analytics dashboard

---

**Need Help?** Check the full documentation in `NOTIFICATION_SYSTEM.md`
