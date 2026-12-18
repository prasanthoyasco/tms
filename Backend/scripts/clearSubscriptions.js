import PushSubscription from "../src/tms/notification/models/pushSubscription.model.js";

async function clearSubscriptions() {
  try {
    const result = await PushSubscription.update(
      { is_active: false },
      { where: {} }
    );
    console.log(`✅ Deactivated ${result[0]} subscriptions`);
    console.log("⚠️  Users need to re-subscribe with new VAPID keys");
    console.log("   1. Restart the backend server");
    console.log("   2. Users should reload the frontend");
    console.log("   3. Grant notification permission again");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error);
    process.exit(1);
  }
}

clearSubscriptions();
