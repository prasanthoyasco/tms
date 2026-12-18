import PushSubscription from "../src/tms/notification/models/pushSubscription.model.js";

async function reactivateSubscriptions() {
  const result = await PushSubscription.update(
    { is_active: true },
    { where: {} }
  );
  console.log(`✅ Reactivated ${result[0]} subscriptions`);
  process.exit(0);
}

reactivateSubscriptions().catch(console.error);
