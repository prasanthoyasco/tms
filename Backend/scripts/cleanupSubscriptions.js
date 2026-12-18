// Script to clean up corrupted push subscriptions
import PushSubscription from "../src/tms/notification/models/pushSubscription.model.js";

async function cleanupCorruptedSubscriptions() {
  try {
    console.log("🧹 Cleaning Up Corrupted Push Subscriptions...\n");
    
    const allSubscriptions = await PushSubscription.findAll();
    
    console.log(`Found ${allSubscriptions.length} total subscriptions\n`);
    
    let corrupted = 0;
    let valid = 0;
    
    for (const sub of allSubscriptions) {
      // Check if keys object has required properties
      if (!sub.keys || !sub.keys.auth || !sub.keys.p256dh) {
        console.log(`❌ Corrupted subscription: ${sub.id}`);
        console.log(`   User: ${sub.user_email}`);
        console.log(`   Keys: ${JSON.stringify(sub.keys)}`);
        console.log(`   Deactivating...`);
        
        await sub.update({ is_active: false });
        corrupted++;
      } else {
        console.log(`✅ Valid subscription: ${sub.id} (${sub.user_email})`);
        valid++;
      }
    }
    
    console.log(`\n${"=".repeat(70)}`);
    console.log(`\n📊 Summary:`);
    console.log(`   ✅ Valid: ${valid}`);
    console.log(`   ❌ Corrupted (deactivated): ${corrupted}`);
    console.log(`   📝 Total: ${allSubscriptions.length}\n`);
    
    if (corrupted > 0) {
      console.log("💡 Users with corrupted subscriptions need to:");
      console.log("   1. Clear browser data");
      console.log("   2. Reload the frontend");
      console.log("   3. Login again");
      console.log("   4. Grant notification permission");
    }
    
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error);
    process.exit(1);
  }
}

cleanupCorruptedSubscriptions();
