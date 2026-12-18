// Quick test to verify VAPID keys are loaded correctly
import dotenv from 'dotenv';
import webPush from 'web-push';

dotenv.config();

console.log("🔍 Testing VAPID Key Configuration...\n");

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
const subject = process.env.VAPID_SUBJECT;

console.log("VAPID Configuration:");
console.log(`  Public Key: ${publicKey?.substring(0, 20)}...`);
console.log(`  Private Key: ${privateKey ? '***' + privateKey.substring(privateKey.length - 4) : 'NOT SET'}`);
console.log(`  Subject: ${subject}\n`);

if (!publicKey || !privateKey) {
  console.log("❌ VAPID keys not found in .env file!");
  process.exit(1);
}

try {
  // Set VAPID details
  webPush.setVapidDetails(
    subject || 'mailto:admin@example.com',
    publicKey,
    privateKey
  );
  
  console.log("✅ VAPID keys are valid and loaded successfully!");
  console.log("\n📝 Next steps:");
  console.log("   1. Restart the backend server");
  console.log("   2. Users reload frontend and re-subscribe");
  console.log("   3. Test push notifications\n");
  
  process.exit(0);
} catch (error) {
  console.log("❌ VAPID keys are invalid!");
  console.error("Error:", error.message);
  console.log("\n💡 Generate new keys with:");
  console.log("   npx web-push generate-vapid-keys\n");
  process.exit(1);
}
