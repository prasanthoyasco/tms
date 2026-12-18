# 🚀 Push Notifications - Production Setup

## Important: Your Backend is on Render.com

**Backend URL:** `https://tms-be-kst3.onrender.com`

This means:
- ✅ HTTPS is already enabled (required for push notifications)
- ✅ Backend is accessible from anywhere
- ⚠️ You need to restart the Render service to load new VAPID keys

## Critical Steps for Production

### 1. Restart Render Backend Service

The new VAPID keys in `.env` won't be loaded until you restart:

**Option A: Via Render Dashboard**
1. Go to https://dashboard.render.com
2. Find your `tms-be-kst3` service
3. Click "Manual Deploy" → "Clear build cache & deploy"
4. Wait for deployment to complete

**Option B: Via Git Push** (if connected to GitHub)
```bash
cd Backend
git add .env
git commit -m "Update VAPID keys for push notifications"
git push
```

**Option C: Update Environment Variables**
1. Go to Render Dashboard → Your Service
2. Environment → Add/Edit variables:
   - `VAPID_PUBLIC_KEY` = `BHg8NYo1OFKA6aIhLVWN5C_Wf7zZ1s8uLawkILwjXpbWoW1OwuT3X_Tsxqs8D3tnsUo3Ni2JPQJ2eJYgQKfX9s8`
   - `VAPID_PRIVATE_KEY` = `5_bnvhXBUXBWGXlBlsQZoLQKIJRNAg2k7mJaV-qnLXE`
   - `VAPID_SUBJECT` = `mailto:admin@taskmanagement.com`
3. Save → Service will auto-restart

### 2. Clear Old Subscriptions

**Option A: Via API** (Recommended for production)
```bash
# You'll need to run this from a machine with database access
# Or create an admin endpoint to clear subscriptions
```

**Option B: Direct Database Access**
```sql
UPDATE push_subscriptions SET is_active = false;
```

### 3. Test Backend is Running with New Keys

```bash
# Test VAPID key endpoint
curl https://tms-be-kst3.onrender.com/api/v1/tms/notifications/push/public-key
```

**Expected Response:**
```json
{
  "status": "success",
  "data": {
    "publicKey": "BHg8NYo1OFKA6aIhLVWN5C_Wf7zZ1s8uLawkILwjXpbWoW1OwuT3X_Tsxqs8D3tnsUo3Ni2JPQJ2eJYgQKfX9s8"
  }
}
```

### 4. Use the Diagnostic Tool

Open your frontend and navigate to `/push-test.html`

The tool is already configured to use your production backend:
- API URL: `https://tms-be-kst3.onrender.com/api/v1/tms`

### 5. Test Push Notifications

```bash
POST https://tms-be-kst3.onrender.com/api/v1/tms/notifications/push/test
Authorization: Bearer YOUR_TOKEN
Content-Type: application/json

{
  "title": "Test Push",
  "message": "Testing production push notifications"
}
```

## Production Checklist

- [ ] Updated VAPID keys in Render environment variables
- [ ] Restarted Render service
- [ ] Verified new VAPID key is returned by `/push/public-key` endpoint
- [ ] Cleared old push subscriptions
- [ ] Opened `/push-test.html` on frontend
- [ ] Granted notification permission
- [ ] Created new subscription
- [ ] Test endpoint returns `sent: 1, failed: 0`
- [ ] Created a task → employee receives notification

## Important Notes for Production

### HTTPS Requirement
✅ **Already satisfied** - Render provides HTTPS by default

### CORS Configuration
Make sure your backend allows requests from your frontend domain:

```javascript
// In your backend CORS config
const allowedOrigins = [
  'http://localhost:3000',
  'https://your-frontend-domain.com', // Add your frontend URL
];
```

### Environment Variables
Ensure these are set in Render:
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`
- `CLIENT_URL` (your frontend URL for notification links)

### Service Worker Scope
Your service worker must be served from the same origin as your frontend.

## Troubleshooting Production Issues

### Issue: "Failed to fetch VAPID key"
**Cause:** Backend not restarted or CORS issue

**Solution:**
1. Check Render logs for errors
2. Verify VAPID keys are in environment variables
3. Check CORS allows your frontend domain

### Issue: "Subscription failed"
**Cause:** Old subscription with old VAPID keys

**Solution:**
1. Clear browser data
2. Re-subscribe with new keys

### Issue: "Push notification not received"
**Cause:** Render service might be sleeping (free tier)

**Solution:**
1. Upgrade to paid tier for always-on service
2. Or ping the service to wake it up before sending notifications

## Quick Test Commands

```bash
# 1. Check backend is alive
curl https://tms-be-kst3.onrender.com/api/v1/tms/notifications/push/public-key

# 2. Test push (replace TOKEN)
curl -X POST https://tms-be-kst3.onrender.com/api/v1/tms/notifications/push/test \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test","message":"Testing"}'

# 3. Check diagnostics (replace TOKEN)
curl https://tms-be-kst3.onrender.com/api/v1/tms/notifications/push/diagnostics \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Next Steps

1. **Update VAPID keys in Render** (Environment Variables)
2. **Restart the service** (Manual Deploy or Git Push)
3. **Wait for deployment** (Check Render logs)
4. **Test VAPID key endpoint** (Should return new key)
5. **Open `/push-test.html`** on your frontend
6. **Subscribe** and test

---

**Status:** Waiting for Render service restart with new VAPID keys 🚀
