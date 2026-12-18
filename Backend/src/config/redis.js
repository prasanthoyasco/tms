import Redis from "ioredis";
import env from "./env.js";
import logger from "../utils/logger.js";
import eventBus from "../tms/events/eventBus.service.js";

const SSE_CHANNEL = "tms:sse:events";

let redisClient = null;
let subscriberClient = null;

export function getRedisClient() {
  if (!env.REDIS_URL) return null;
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    redisClient.on("error", (err) => {
      logger.warn("Redis client error", { message: err?.message });
    });
  }
  return redisClient;
}

export async function initRedisPubSub() {
  if (!env.REDIS_URL) return false;
  try {
    const pub = getRedisClient();
    if (pub.status === "wait") await pub.connect();

    subscriberClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
    });
    subscriberClient.on("error", (err) => {
      logger.warn("Redis subscriber error", { message: err?.message });
    });
    await subscriberClient.connect();
    await subscriberClient.subscribe(SSE_CHANNEL);

    subscriberClient.on("message", (channel, message) => {
      if (channel !== SSE_CHANNEL) return;
      try {
        const parsed = JSON.parse(message);
        eventBus.deliverLocal(parsed.userIds, parsed.eventName, parsed.payload);
      } catch {
        // ignore malformed message
      }
    });

    eventBus.setExternalPublisher(async (envelope) => {
      await pub.publish(SSE_CHANNEL, JSON.stringify(envelope));
    });

    logger.info("Redis pub/sub bridge initialized for SSE events");
    return true;
  } catch (err) {
    logger.warn("Redis pub/sub unavailable; continuing with in-memory event bus", {
      message: err?.message,
    });
    return false;
  }
}

export async function acquireDistributedLock(key, ttlMs = 15_000) {
  const client = getRedisClient();
  if (!client || client.status !== "ready") return true; // single-instance fallback
  try {
    const res = await client.set(key, String(process.pid), "PX", ttlMs, "NX");
    return res === "OK";
  } catch {
    return true;
  }
}

export async function releaseDistributedLock(key) {
  const client = getRedisClient();
  if (!client || client.status !== "ready") return;
  try {
    await client.del(key);
  } catch {
    // ignore
  }
}

export async function closeRedis() {
  const closers = [];
  if (subscriberClient) {
    closers.push(subscriberClient.quit().catch(() => {}));
    subscriberClient = null;
  }
  if (redisClient) {
    closers.push(redisClient.quit().catch(() => {}));
    redisClient = null;
  }
  await Promise.all(closers);
}
