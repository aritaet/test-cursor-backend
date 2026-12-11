import type Redis from "ioredis";

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
};

/** Why: fixed-window counters with TTL give predictable Retry-After for clients. */
export async function consumeRateLimit(
  redis: Redis,
  key: string,
  limit: number = 1,
  windowSeconds: number = 60,
): Promise<RateLimitResult> {
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSeconds);
  }

  const ttl = await redis.ttl(key);
  const retryAfterSeconds = ttl > 0 ? ttl : windowSeconds;

  if (count > limit) {
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, limit - count),
  };
}

/** Why: read remaining lockout without incrementing (password lockout checks). */
export async function getKeyTtlSeconds(redis: Redis, key: string): Promise<number> {
  const ttl = await redis.ttl(key);
  return ttl > 0 ? ttl : 0;
}
