import Redis from "ioredis";

import { env } from "@/config/env";

const globalForRedis = globalThis as unknown as { redis?: Redis };

/** Why: one shared Redis connection keeps Lua atomicity and rate limits consistent. */
export function getRedis(): Redis {
  if (!globalForRedis.redis) {
    const redis = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });
    // Why: without a listener, a down Redis floods the process with unhandled error events.
    redis.on("error", () => {});
    globalForRedis.redis = redis;
  }
  return globalForRedis.redis;
}

export async function ensureRedisConnected(): Promise<Redis> {
  const redis = getRedis();
  if (redis.status === "wait" || redis.status === "end") {
    await redis.connect();
  }
  return redis;
}
