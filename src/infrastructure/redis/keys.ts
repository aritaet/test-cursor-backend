/** Why: single source of Redis key patterns prevents typos across rate-limit/session code. */
export const redisKeys = {
  otpCode: (phone: string) => `otp:code:${phone}`,
  otpCooldown: (phone: string) => `otp:cooldown:${phone}`,
  otpRlPhoneHour: (phone: string) => `otp:rl:phone:hour:${phone}`,
  otpRlPhoneDay: (phone: string) => `otp:rl:phone:day:${phone}`,
  otpRlIpHour: (ip: string) => `otp:rl:ip:${ip}`,
  identifyRlIp: (ip: string) => `identify:rl:ip:${ip}`,
  identifyRlPhone: (phone: string) => `identify:rl:phone:${phone}`,
  loginFail: (phone: string) => `login:fail:${phone}`,
  loginRlIp: (ip: string) => `login:rl:ip:${ip}`,
  session: (sessionId: string) => `session:${sessionId}`,
  userSessions: (userId: number) => `user:sessions:${userId}`,
  passwordReset: (sessionId: string) => `auth:reset:${sessionId}`,
  paymentRate: (bucket: string, subject: string) => `pay:rl:${bucket}:${subject}`,
};
