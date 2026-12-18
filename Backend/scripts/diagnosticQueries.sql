-- ============================================================
-- DIAGNOSTIC SQL QUERIES FOR EMPLOYEE NOTIFICATIONS
-- Run these queries to diagnose notification issues
-- ============================================================

-- 1. CHECK EMPLOYEE-USER MAPPING
-- This shows if your new employee has a User account
-- ============================================================
SELECT 
    e.id as employee_id,
    e.name as employee_name,
    e.email as employee_email,
    e.is_active as employee_active,
    u.id as user_id,
    u.username,
    u.role as user_role,
    u.is_active as user_active,
    CASE 
        WHEN u.id IS NULL THEN '❌ NO USER ACCOUNT'
        WHEN u.email != e.email THEN '⚠️ EMAIL MISMATCH'
        WHEN NOT u.is_active THEN '⚠️ USER INACTIVE'
        ELSE '✅ OK'
    END as status
FROM employees e
LEFT JOIN endusers u ON e.email = u.email
WHERE e.is_active = true
ORDER BY e.createdAt DESC;

-- 2. CHECK NOTIFICATIONS FOR EMPLOYEE
-- This shows if notifications are being created for the employee
-- ============================================================
SELECT 
    n.id as notification_id,
    n.type,
    n.title,
    n.message,
    n.user_email,
    n.is_sent,
    n.is_read,
    n.createdAt,
    u.role as user_role,
    u.username,
    t.title as task_title
FROM notifications n
JOIN endusers u ON n.user_id = u.id
LEFT JOIN tasks t ON n.task_id = t.id
WHERE u.role = 'employee'
ORDER BY n.createdAt DESC
LIMIT 20;

-- 3. CHECK PUSH SUBSCRIPTIONS FOR EMPLOYEE
-- This shows if the employee has active push subscriptions
-- ============================================================
SELECT 
    ps.id as subscription_id,
    ps.user_email,
    ps.is_active,
    ps.createdAt,
    ps.last_used_at,
    LEFT(ps.endpoint, 60) as endpoint_preview,
    LEFT(ps.user_agent, 50) as browser,
    u.role,
    u.username,
    CASE 
        WHEN NOT ps.is_active THEN '⚠️ INACTIVE'
        WHEN ps.last_used_at IS NULL THEN '⚠️ NEVER USED'
        ELSE '✅ ACTIVE'
    END as status
FROM push_subscriptions ps
JOIN endusers u ON ps.user_id = u.id
WHERE u.role = 'employee'
ORDER BY ps.createdAt DESC;

-- 4. COMPARE SUPER ADMIN VS EMPLOYEE NOTIFICATIONS
-- This shows the difference between admin and employee notifications
-- ============================================================
SELECT 
    u.role,
    u.email,
    COUNT(n.id) as total_notifications,
    SUM(CASE WHEN n.is_sent THEN 1 ELSE 0 END) as sent_count,
    SUM(CASE WHEN NOT n.is_sent THEN 1 ELSE 0 END) as not_sent_count,
    SUM(CASE WHEN n.is_read THEN 1 ELSE 0 END) as read_count,
    MAX(n.createdAt) as latest_notification
FROM endusers u
LEFT JOIN notifications n ON u.id = n.user_id
WHERE u.is_active = true
GROUP BY u.id, u.role, u.email
ORDER BY u.role, u.email;

-- 5. CHECK RECENT TASK ASSIGNMENTS
-- This shows recent tasks and if notifications were created
-- ============================================================
SELECT 
    t.id as task_id,
    t.title as task_title,
    t.status,
    t.createdAt as task_created,
    e.name as assigned_to_employee,
    e.email as employee_email,
    u.id as user_id,
    u.role as user_role,
    n.id as notification_id,
    n.is_sent as notification_sent,
    CASE 
        WHEN u.id IS NULL THEN '❌ NO USER ACCOUNT FOR EMPLOYEE'
        WHEN n.id IS NULL THEN '❌ NO NOTIFICATION CREATED'
        WHEN NOT n.is_sent THEN '⚠️ NOTIFICATION NOT SENT'
        ELSE '✅ NOTIFICATION SENT'
    END as status
FROM tasks t
JOIN employees e ON t.assigned_to = e.id
LEFT JOIN endusers u ON e.email = u.email
LEFT JOIN notifications n ON t.id = n.task_id AND n.user_id = u.id
WHERE t.createdAt > NOW() - INTERVAL 7 DAY
ORDER BY t.createdAt DESC
LIMIT 20;

-- 6. CHECK PUSH SUBSCRIPTION COUNTS BY ROLE
-- This shows how many subscriptions each role has
-- ============================================================
SELECT 
    u.role,
    COUNT(DISTINCT u.id) as total_users,
    COUNT(ps.id) as total_subscriptions,
    SUM(CASE WHEN ps.is_active THEN 1 ELSE 0 END) as active_subscriptions,
    SUM(CASE WHEN NOT ps.is_active THEN 1 ELSE 0 END) as inactive_subscriptions
FROM endusers u
LEFT JOIN push_subscriptions ps ON u.id = ps.user_id
WHERE u.is_active = true
GROUP BY u.role
ORDER BY u.role;

-- 7. FIND SPECIFIC EMPLOYEE (REPLACE EMAIL)
-- Replace 'employee@example.com' with your employee's email
-- ============================================================
SELECT 
    'EMPLOYEE' as record_type,
    e.id,
    e.name,
    e.email,
    e.is_active,
    e.createdAt
FROM employees e
WHERE e.email = 'employee@example.com'

UNION ALL

SELECT 
    'USER' as record_type,
    u.id,
    u.username,
    u.email,
    u.is_active,
    u.createdAt
FROM endusers u
WHERE u.email = 'employee@example.com'

UNION ALL

SELECT 
    'NOTIFICATION' as record_type,
    n.id,
    n.title,
    n.user_email,
    n.is_sent,
    n.createdAt
FROM notifications n
WHERE n.user_email = 'employee@example.com'
ORDER BY createdAt DESC
LIMIT 10;

-- 8. CHECK FOR ORPHANED NOTIFICATIONS
-- Notifications without valid users
-- ============================================================
SELECT 
    n.id,
    n.user_id,
    n.user_email,
    n.type,
    n.title,
    n.createdAt,
    '❌ USER NOT FOUND' as issue
FROM notifications n
LEFT JOIN endusers u ON n.user_id = u.id
WHERE u.id IS NULL
ORDER BY n.createdAt DESC
LIMIT 20;

-- 9. CHECK VAPID KEY USAGE
-- See which subscriptions might be using old keys
-- ============================================================
SELECT 
    DATE(createdAt) as subscription_date,
    COUNT(*) as subscriptions_created,
    SUM(CASE WHEN is_active THEN 1 ELSE 0 END) as still_active
FROM push_subscriptions
GROUP BY DATE(createdAt)
ORDER BY subscription_date DESC;

-- 10. QUICK HEALTH CHECK
-- Overall system health
-- ============================================================
SELECT 
    'Total Employees' as metric,
    COUNT(*) as count
FROM employees
WHERE is_active = true

UNION ALL

SELECT 
    'Employees with User Accounts',
    COUNT(DISTINCT e.id)
FROM employees e
JOIN endusers u ON e.email = u.email
WHERE e.is_active = true AND u.is_active = true

UNION ALL

SELECT 
    'Total Notifications (Last 7 Days)',
    COUNT(*)
FROM notifications
WHERE createdAt > NOW() - INTERVAL 7 DAY

UNION ALL

SELECT 
    'Employee Notifications (Last 7 Days)',
    COUNT(*)
FROM notifications n
JOIN endusers u ON n.user_id = u.id
WHERE u.role = 'employee' AND n.createdAt > NOW() - INTERVAL 7 DAY

UNION ALL

SELECT 
    'Active Push Subscriptions',
    COUNT(*)
FROM push_subscriptions
WHERE is_active = true

UNION ALL

SELECT 
    'Employee Push Subscriptions',
    COUNT(*)
FROM push_subscriptions ps
JOIN endusers u ON ps.user_id = u.id
WHERE u.role = 'employee' AND ps.is_active = true;
