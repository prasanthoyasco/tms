# 🔔 Push Notification System - Complete Guide

## Current Status

✅ **Backend:** Configured with valid VAPID keys
✅ **Frontend:** Notification system implemented correctly
⚠️ **Action Required:** Follow steps below to make it work

## Quick Start - Make Push Notifications Work

### Step 1: Restart Backend (CRITICAL!)
```bash
cd Backend
# Stop current server (Ctrl+C if running)
npm start
```

**Why?** The backend needs to load the new VAPID keys from `.env`

### Step 2: Open Diagnostic Tool
1. Start your frontend dev server
2. Open browser to: `http://localhost:3000/push-test.html`
3. Follow the on-screen instructions

### Step 3: Test Step-by-Step

The diagnostic tool will guide you through:
1. ✅ Check Service Worker
2. ✅ Request Notification Permission
3. ✅ Create Push Subscription
4. ✅ Test Push Notification

## Files You Have

### Backend Files:
- ✅ `.env` - Updated with new VAPID keys
- ✅ `scripts/testVapidKeys.js` - Verify keys are valid
- ✅ `scripts/clearSubscriptions.js` - Clear old subscriptions
- ✅ `scripts/diagnoseNotifications.js` - Check notification system
- ✅ `PUSH_NOTIFICATION_FIX.md` - Detailed fix documentation

### Frontend Files:
- ✅ `public/sw.js` - Service worker (handles push notifications)
- ✅ `public/push-test.html` - **NEW! Interactive diagnostic tool**
- ✅ `src/context/NotificationContext.tsx` - Notification provider
- ✅ `src/components/NotificationBell.tsx` - Notification UI
- ✅ `PUSH_NOTIFICATION_TROUBLESHOOTING.md` - Troubleshooting guide

## How Push Notifications Work

### Flow:
1. **User grants permission** → Browser asks for notification permission
2. **Service worker subscribes** → Creates push subscription with VAPID key
3. **Frontend sends subscription to backend** → Saves in database
4. **Task is created** → Backend sends push notification
5. **Service worker receives push** → Shows browser notification
6. **User sees notification** → Both in-app (bell icon) and browser popup

### Current Implementation:

**Backend (`pushNotification.service.js`):**
- ✅ VAPID keys configured
- ✅ Web Push library setup
- ✅ Subscription management
- ✅ Notification sending logic
- ✅ Enhanced error logging

**Frontend (`NotificationContext.tsx`):**
- ✅ Auto-subscribes on login if permission granted
- ✅ Fetches VAPID key from backend
- ✅ Creates push subscription
- ✅ Sends subscription to backend
- ✅ Displays notifications in bell icon

**Service Worker (`sw.js`):**
- ✅ Handles push events
- ✅ Shows browser notifications
- ✅ Handles both JSON and text payloads
- ✅ Click handling to open app

## Common Issues & Solutions

### Issue: "Permission denied"
**Solution:**
1. Browser address bar → Click lock icon
2. Site settings → Notifications → Allow
3. Reload page

### Issue: "No subscription"
**Solution:**
1. Open `http://localhost:3000/push-test.html`
2. Click "Request Permission"
3. Click "Subscribe"
4. Enter your auth token
5. Should show "✅ Successfully subscribed!"

### Issue: "Test returns sent: 0, failed: 1"
**Causes:**
- Backend not restarted after VAPID key update
- Old subscription with old VAPID keys
- Network issues

**Solution:**
1. Restart backend
2. Clear subscriptions: `node scripts/clearSubscriptions.js`
3. Re-subscribe from frontend
4. Test again

## Testing Checklist

- [ ] Backend restarted with new VAPID keys
- [ ] Opened `push-test.html` in browser
- [ ] Service Worker shows "✅ Registered"
- [ ] Permission shows "✅ Granted"
- [ ] Subscription shows "✅ Active subscription"
- [ ] Test notification returns "sent: 1, failed: 0"
- [ ] Browser notification appears
- [ ] Create task → Employee receives notification

## Expected Behavior

### When Everything Works:

1. **Login as Employee:**
   - Notification permission prompt appears
   - Grant permission
   - Console shows: `[PushContext] ✅ Backend successfully notified of new subscription`

2. **Admin Creates Task:**
   - Backend logs: `✅ Created in-app notification`
   - Backend logs: `[PushService] ✅ Successfully sent to sub 1`
   - Employee sees: 🔔 Badge on bell icon
   - Employee sees: 📱 Browser push notification
   - Employee sees: 📧 Email notification

3. **Click Notification:**
   - Opens task in app
   - Marks notification as read
   - Badge count decreases

## Diagnostic Commands

### Backend:
```bash
# Test VAPID keys
node scripts/testVapidKeys.js

# Check notification system
node scripts/diagnoseNotifications.js

# Clear old subscriptions
node scripts/clearSubscriptions.js

# Test notification creation
node scripts/createTestTask.js
```

### Frontend:
```javascript
// In browser console

// Check service worker
navigator.serviceWorker.getRegistration()

// Check permission
Notification.permission

// Check subscription
navigator.serviceWorker.ready.then(reg => 
  reg.pushManager.getSubscription()
)

// Manual subscribe
// (Use the push-test.html tool instead)
```

### API Tests:
```bash
# Get VAPID key
GET http://localhost:4000/api/v1/tms/notifications/push/public-key

# Test push
POST http://localhost:4000/api/v1/tms/notifications/push/test
Authorization: Bearer YOUR_TOKEN
{
  "title": "Test",
  "message": "Testing"
}

# Get diagnostics
GET http://localhost:4000/api/v1/tms/notifications/push/diagnostics
Authorization: Bearer YOUR_TOKEN
```

## Next Steps

1. **Restart Backend** (if not done already)
2. **Open** `http://localhost:3000/push-test.html`
3. **Follow** the diagnostic tool instructions
4. **Test** by creating a task
5. **Verify** employee receives notification

## Support

If push notifications still don't work after following all steps:

1. Check `PUSH_NOTIFICATION_TROUBLESHOOTING.md` for detailed diagnostics
2. Use `push-test.html` to identify exact failure point
3. Check backend console logs for errors
4. Check browser console logs for errors
5. Verify you're using HTTPS or localhost (required for push notifications)

---

**Status:** Ready to test! 🚀

**Key File:** Open `http://localhost:3000/push-test.html` to diagnose and fix any issues.
