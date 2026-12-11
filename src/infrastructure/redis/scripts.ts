/** Why: OTP verify must be atomic so concurrent requests cannot reuse one code. */
export const OTP_VERIFY_LUA = `
local data = redis.call('HGETALL', KEYS[1])
if #data == 0 then
  return {0}
end

local code = nil
local attempts = 0
for i = 1, #data, 2 do
  if data[i] == 'code' then
    code = data[i + 1]
  elseif data[i] == 'attempts' then
    attempts = tonumber(data[i + 1]) or 0
  end
end

local maxAttempts = tonumber(ARGV[2])
if attempts >= maxAttempts then
  redis.call('DEL', KEYS[1])
  return {3, 0}
end

if code == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return {1, 0}
end

attempts = attempts + 1
if attempts >= maxAttempts then
  redis.call('DEL', KEYS[1])
  return {3, 0}
end

redis.call('HSET', KEYS[1], 'attempts', attempts)
return {2, maxAttempts - attempts}
`;

/** Why: claim cooldown before send so parallel OTP requests cannot bypass the limit. */
export const OTP_CLAIM_COOLDOWN_LUA = `
if redis.call('EXISTS', KEYS[1]) == 1 then
  local ttl = redis.call('TTL', KEYS[1])
  return {0, ttl}
end
redis.call('SET', KEYS[1], '1', 'EX', ARGV[1])
return {1, 0}
`;
