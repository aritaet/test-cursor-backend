import { env } from "@/config/env";
import type { SessionRecord } from "@/domain/auth/types";
import { createSessionId } from "@/infrastructure/crypto/session-id";
import { ensureRedisConnected } from "@/infrastructure/redis/client";
import { redisKeys } from "@/infrastructure/redis/keys";

type CreateSessionInput = {
  userId: string;
  ip?: string;
  userAgent?: string;
};

/** Why: server-side Redis sessions with sliding TTL + absolute max limit CoC of auth state. */
export async function createSession(input: CreateSessionInput): Promise<string> {
  const redis = await ensureRedisConnected();
  const sessionId = createSessionId();
  const now = new Date().toISOString();
  const record: SessionRecord = {
    userId: input.userId,
    createdAt: now,
    lastSeenAt: now,
    ip: input.ip,
    userAgent: input.userAgent,
  };

  const pipeline = redis.pipeline();
  pipeline.set(
    redisKeys.session(sessionId),
    JSON.stringify(record),
    "EX",
    env.sessionSlidingTtlSeconds,
  );
  pipeline.sadd(redisKeys.userSessions(input.userId), sessionId);
  pipeline.expire(redisKeys.userSessions(input.userId), env.sessionAbsoluteTtlSeconds);
  await pipeline.exec();

  return sessionId;
}

/** Why: sliding renewal while enforcing absolute session lifetime from createdAt. */
export async function touchSession(sessionId: string = ""): Promise<SessionRecord | null> {
  const redis = await ensureRedisConnected();
  const key = redisKeys.session(sessionId);
  const raw = await redis.get(key);
  if (!raw) return null;

  const record = JSON.parse(raw) as SessionRecord;
  const createdAtMs = Date.parse(record.createdAt);
  const ageSeconds = Math.floor((Date.now() - createdAtMs) / 1000);
  if (ageSeconds >= env.sessionAbsoluteTtlSeconds) {
    await destroySession(sessionId, record.userId);
    return null;
  }

  record.lastSeenAt = new Date().toISOString();
  const remainingAbsolute = env.sessionAbsoluteTtlSeconds - ageSeconds;
  const ttl = Math.min(env.sessionSlidingTtlSeconds, remainingAbsolute);
  await redis.set(key, JSON.stringify(record), "EX", ttl);
  return record;
}

export async function getSession(sessionId: string = ""): Promise<SessionRecord | null> {
  return touchSession(sessionId);
}

export async function destroySession(
  sessionId: string = "",
  userId: string = "",
): Promise<void> {
  const redis = await ensureRedisConnected();
  const pipeline = redis.pipeline();
  pipeline.del(redisKeys.session(sessionId));
  pipeline.del(redisKeys.passwordReset(sessionId));
  if (userId) {
    pipeline.srem(redisKeys.userSessions(userId), sessionId);
  }
  await pipeline.exec();
}

/** Why: password reset must invalidate other sessions while keeping the current one. */
export async function invalidateOtherSessions(
  userId: string = "",
  keepSessionId: string = "",
): Promise<void> {
  const redis = await ensureRedisConnected();
  const setKey = redisKeys.userSessions(userId);
  const sessionIds = await redis.smembers(setKey);
  if (sessionIds.length === 0) return;

  const pipeline = redis.pipeline();
  for (const id of sessionIds) {
    if (id === keepSessionId) continue;
    pipeline.del(redisKeys.session(id));
    pipeline.del(redisKeys.passwordReset(id));
    pipeline.srem(setKey, id);
  }
  await pipeline.exec();
}

export async function grantPasswordResetPermission(sessionId: string = ""): Promise<void> {
  const redis = await ensureRedisConnected();
  await redis.set(
    redisKeys.passwordReset(sessionId),
    "1",
    "EX",
    env.passwordResetFlagTtlSeconds,
  );
}

/** Why: consume the one-time reset flag atomically so reset cannot be replayed. */
export async function consumePasswordResetPermission(
  sessionId: string = "",
): Promise<boolean> {
  const redis = await ensureRedisConnected();
  const key = redisKeys.passwordReset(sessionId);
  const result = await redis.getdel(key);
  return result === "1";
}
