import Redis from "ioredis";

import { env } from "@/config/env";

const globalForRedis = globalThis as unknown as { redis?: Redis };

/** Why: one shared Redis connection keeps Lua atomicity and rate limits consistent. */
export function getRedis(): Redis {
  if (!globalForRedis.redis) {
    globalForRedis.redis = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });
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
