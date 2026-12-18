# 🔍 Push Notification Troubleshooting Checklist

## Current Status Check

Run these checks in order to diagnose the issue:

### 1. Backend Server Status
- [ ] Backend server is running
- [ ] Backend restarted after VAPID key update
- [ ] Check backend console for VAPID key loading

**Test:**
```bash
# Check if backend is running
curl http://localhost:4000/api/v1/tms/notifications/push/public-key
```

**Expected:** Should return the new VAPID public key starting with `BHg8NYo1OFKA...`

### 2. Frontend Service Worker
Open browser DevTools → Console and check:

```javascript
// Check if service worker is registered
navigator.serviceWorker.getRegistration().then(reg => {
  console.log('Service Worker:', reg ? 'Registered ✅' : 'Not Registered ❌');
  if (reg) console.log('SW URL:', reg.active?.scriptURL);
});
```

**Expected:** Service Worker should be registered at `/sw.js`

### 3. Notification Permission
Check in browser console:

```javascript
console.log('Notification Permission:', Notification.permission);
```

**Expected:** `"granted"` ✅

**If "default" or "denied":**
1. Click the lock icon in address bar
2. Reset notification permission
3. Reload page
4. Grant permission when prompted

### 4. Push Subscription Status
Check in browser console:

```javascript
navigator.serviceWorker.ready.then(reg => {
  reg.pushManager.getSubscription().then(sub => {
    console.log('Push Subscription:', sub ? 'Active ✅' : 'None ❌');
    if (sub) {
      console.log('Endpoint:', sub.endpoint.substring(0, 50) + '...');
      console.log('Keys:', sub.toJSON().keys);
    }
  });
});
```

**Expected:** Should show active subscription with endpoint and keys

**If no subscription:**
```javascript
// Manually trigger subscription
import { useNotification } from './context/NotificationContext';
// In a React component:
const { subscribeToPush } = useNotification();
subscribeToPush();
```

### 5. Check Backend Database
Run this SQL query:

```sql
-- Check if user has active push subscriptions
SELECT 
    ps.id,
    ps.user_email,
    ps.is_active,
    ps.createdAt,
    LEFT(ps.endpoint, 50) as endpoint_preview
FROM push_subscriptions ps
JOIN endusers u ON ps.user_id = u.id
WHERE u.email = 'YOUR_EMAIL_HERE'
ORDER BY ps.createdAt DESC;
```

**Expected:** At least one active subscription

### 6. Test Push Notification
Using Postman or curl:

```bash
POST http://localhost:4000/api/v1/tms/notifications/push/test
Authorization: Bearer YOUR_TOKEN
Content-Type: application/json

{
  "title": "Test Push",
  "message": "Testing push notifications"
}
```

**Expected Response:**
```json
{
  "status": "success",
  "data": {
    "sent": 1,
    "failed": 0,
    "total": 1
  }
}
```

**If failed > 0:** Check backend console for error details

### 7. Check Browser Console Logs
Look for these logs when the page loads:

```
[PushContext] Initializing push subscription...
[PushContext] Service Worker is ready
[PushContext] Requesting VAPID public key...
[PushContext] VAPID key received: BHg8NYo1OFKA...
[PushContext] Calling pushManager.subscribe...
[PushContext] Subscription successful: https://fcm.googleapis.com/...
[PushContext] ✅ Backend successfully notified of new subscription
```

**If you see errors:** Note the exact error message

## Common Issues & Solutions

### Issue 1: "Service Worker not registered"
**Solution:**
1. Check `frontend/public/sw.js` exists
2. Clear browser cache (Ctrl+Shift+Delete)
3. Hard reload (Ctrl+Shift+R)

### Issue 2: "Notification permission denied"
**Solution:**
1. Browser settings → Site settings → Notifications
2. Remove site from blocked list
3. Reload and grant permission

### Issue 3: "No push subscription"
**Solution:**
```javascript
// In browser console
navigator.serviceWorker.ready.then(async reg => {
  const response = await fetch('http://localhost:4000/api/v1/tms/notifications/push/public-key');
  const data = await response.json();
  const publicKey = data.data.publicKey;
  
  // Convert VAPID key
  const urlBase64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };
  
  const subscription = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey)
  });
  
  console.log('Subscription created:', subscription.endpoint);
  
  // Send to backend
  await fetch('http://localhost:4000/api/v1/tms/notifications/push/subscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer YOUR_TOKEN'
    },
    body: JSON.stringify(subscription.toJSON())
  });
  
  console.log('✅ Subscription sent to backend');
});
```

### Issue 4: Backend returns "sent: 0, failed: 1"
**Check backend logs for:**
- Status Code 403 → VAPID key mismatch (restart backend)
- Status Code 410 → Subscription expired (re-subscribe)
- Status Code 401 → Invalid VAPID keys (regenerate keys)

**Solution:**
1. Restart backend server
2. Clear all subscriptions: `node scripts/clearSubscriptions.js`
3. Re-subscribe from frontend

### Issue 5: "VAPID key mismatch"
**Solution:**
1. Check `.env` file has correct keys
2. Restart backend server
3. Clear browser subscriptions
4. Re-subscribe

## Quick Fix Steps

If nothing works, do this:

### Backend:
```bash
cd Backend
# 1. Verify VAPID keys
node scripts/testVapidKeys.js

# 2. Clear old subscriptions
node scripts/clearSubscriptions.js

# 3. Restart server
npm start
```

### Frontend:
1. Open browser DevTools → Application
2. Clear site data (Storage → Clear site data)
3. Reload page (Ctrl+Shift+R)
4. Login
5. Grant notification permission
6. Check console for subscription logs

### Test:
```bash
# Create a test task
POST http://localhost:4000/api/v1/tms/tasks
{
  "title": "Test Task",
  "project_id": "PROJECT_ID",
  "assigned_to": "EMPLOYEE_ID"
}
```

**Expected:**
- Employee sees notification in bell icon ✅
- Browser push notification appears ✅

## Debug Mode

Add this to your browser console to see detailed logs:

```javascript
// Enable verbose logging
localStorage.setItem('debug', 'push:*');

// Then reload the page and check console
```

## Still Not Working?

1. **Check browser compatibility:**
   - Chrome/Edge: ✅ Supported
   - Firefox: ✅ Supported
   - Safari: ⚠️ Limited support
   - Mobile browsers: ⚠️ May not support

2. **Check HTTPS:**
   - Push notifications require HTTPS (or localhost)
   - If using IP address, it won't work

3. **Check firewall:**
   - Ensure browser can reach FCM servers
   - Check corporate firewall settings

4. **Check browser settings:**
   - Notifications enabled globally
   - Site not in blocked list

## Success Indicators

When everything works:

✅ Service worker registered
✅ Notification permission granted
✅ Push subscription active
✅ Backend test returns `sent: 1, failed: 0`
✅ Creating task sends notification
✅ Browser push notification appears
✅ In-app notification shows in bell icon

---

**Need help?** Check the backend console logs and browser console logs for specific error messages.
