import logger from "../../utils/logger.js";

/**
 * In-memory SSE client registry keyed by userId.
 * Supports optional external pub/sub bridge (e.g. Redis in Phase 8.3) via setPublisher().
 */
const clientsByUser = new Map(); // Map<string, Set<import('express').Response>>
let externalPublisher = null;

function writeSse(res, eventName, payload) {
  try {
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    // Client disconnected
  }
}

const eventBus = {
  setExternalPublisher(fn) {
    externalPublisher = fn;
  },

  addClient(userId, res) {
    const key = String(userId);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    if (!clientsByUser.has(key)) {
      clientsByUser.set(key, new Set());
    }
    clientsByUser.get(key).add(res);

    writeSse(res, "connected", {
      userId: key,
      timestamp: new Date().toISOString(),
    });

    const heartbeat = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
      }
    }, 25_000);
    if (typeof heartbeat.unref === "function") {
      heartbeat.unref();
    }

    const cleanup = () => {
      clearInterval(heartbeat);
      const set = clientsByUser.get(key);
      if (set) {
        set.delete(res);
        if (set.size === 0) clientsByUser.delete(key);
      }
    };

    res.on("close", cleanup);
    res.on("error", cleanup);

    return cleanup;
  },

  deliverLocal(targetUserIds, eventName, payload) {
    if (!targetUserIds) {
      for (const set of clientsByUser.values()) {
        for (const res of set) {
          writeSse(res, eventName, payload);
        }
      }
      return;
    }

    const uniqueIds = new Set(targetUserIds.map(String));
    for (const uid of uniqueIds) {
      const set = clientsByUser.get(uid);
      if (!set) continue;
      for (const res of set) {
        writeSse(res, eventName, payload);
      }
    }
  },

  emitToUsers(userIds, eventName, payload) {
    if (!Array.isArray(userIds) || userIds.length === 0) return;
    if (externalPublisher) {
      externalPublisher({ userIds: userIds.map(String), eventName, payload }).catch(
        (err) => {
          logger.warn("External SSE publisher failed, falling back to local delivery", {
            message: err?.message,
          });
          this.deliverLocal(userIds, eventName, payload);
        }
      );
      return;
    }
    this.deliverLocal(userIds, eventName, payload);
  },

  broadcast(eventName, payload) {
    if (externalPublisher) {
      externalPublisher({ userIds: null, eventName, payload }).catch(() => {
        this.deliverLocal(null, eventName, payload);
      });
      return;
    }
    this.deliverLocal(null, eventName, payload);
  },

  getConnectionCount() {
    let total = 0;
    for (const set of clientsByUser.values()) total += set.size;
    return total;
  },

  closeAll() {
    for (const set of clientsByUser.values()) {
      for (const res of set) {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
    }
    clientsByUser.clear();
  },
};

export default eventBus;
