/**
 * Test Script for Notification System
 * Run this after starting the server to verify the notification system is working
 */

import fetch from 'node-fetch';

const API_BASE = 'http://localhost:4000/api/v1';
const AUTH_TOKEN = 'YOUR_JWT_TOKEN_HERE'; // Replace with actual token

const headers = {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${AUTH_TOKEN}`
};

async function testNotificationSystem() {
  console.log('🧪 Testing Notification System...\n');

  try {
    // Test 1: Get VAPID Public Key
    console.log('1️⃣ Testing VAPID Public Key endpoint...');
    const publicKeyResponse = await fetch(`${API_BASE}/tms/notifications/push/public-key`, {
      headers
    });
    const publicKeyData = await publicKeyResponse.json();
    
    if (publicKeyData.success) {
      console.log('✅ VAPID Public Key retrieved successfully');
      console.log(`   Key: ${publicKeyData.data.publicKey.substring(0, 20)}...`);
    } else {
      console.log('❌ Failed to get VAPID public key');
      console.log(`   Error: ${publicKeyData.error}`);
    }

    // Test 2: Get Notifications
    console.log('\n2️⃣ Testing Get Notifications endpoint...');
    const notificationsResponse = await fetch(`${API_BASE}/tms/notifications`, {
      headers
    });
    const notificationsData = await notificationsResponse.json();
    
    if (notificationsData.success) {
      console.log('✅ Notifications retrieved successfully');
      console.log(`   Total: ${notificationsData.data.total}`);
      console.log(`   Unread: ${notificationsData.data.unreadCount}`);
    } else {
      console.log('❌ Failed to get notifications');
      console.log(`   Error: ${notificationsData.error}`);
    }

    // Test 3: Get Unread Count
    console.log('\n3️⃣ Testing Unread Count endpoint...');
    const unreadResponse = await fetch(`${API_BASE}/tms/notifications/unread-count`, {
      headers
    });
    const unreadData = await unreadResponse.json();
    
    if (unreadData.success) {
      console.log('✅ Unread count retrieved successfully');
      console.log(`   Count: ${unreadData.data.count}`);
    } else {
      console.log('❌ Failed to get unread count');
      console.log(`   Error: ${unreadData.error}`);
    }

    // Test 4: Get Notification Stats
    console.log('\n4️⃣ Testing Notification Stats endpoint...');
    const statsResponse = await fetch(`${API_BASE}/tms/notifications/stats`, {
      headers
    });
    const statsData = await statsResponse.json();
    
    if (statsData.success) {
      console.log('✅ Notification stats retrieved successfully');
      console.log(`   Total: ${statsData.data.total}`);
      console.log(`   Unread: ${statsData.data.unread}`);
      console.log(`   Read: ${statsData.data.read}`);
      console.log(`   By Type:`, statsData.data.byType);
    } else {
      console.log('❌ Failed to get notification stats');
      console.log(`   Error: ${statsData.error}`);
    }

    console.log('\n✅ All tests completed!');
    console.log('\n📝 Next Steps:');
    console.log('   1. Create a task to test automatic notifications');
    console.log('   2. Update task status to test status change notifications');
    console.log('   3. Implement client-side push subscription');
    console.log('   4. Test push notifications on actual devices');

  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    console.log('\n💡 Make sure:');
    console.log('   1. Server is running (npm run dev)');
    console.log('   2. Database is connected');
    console.log('   3. AUTH_TOKEN is valid');
  }
}

// Run tests
testNotificationSystem();
