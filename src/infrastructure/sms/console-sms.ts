import { isProduction } from "@/config/env";
import { env } from "@/config/env";
import { maskPhoneNumber } from "@/shared/phone";
import type { SmsService } from "@/infrastructure/sms/types";

/** Why: local/dev SMS stub without a vendor; never leaks OTP in production logs. */
export class ConsoleSmsService implements SmsService {
  async sendOtp(phoneNumber: string = "", code: string = ""): Promise<void> {
    const masked = maskPhoneNumber(phoneNumber);
    if (!isProduction() && env.smsDevLog) {
      console.info(`[SMS:console] OTP for ${masked}: ${code}`);
      return;
    }
    console.info(`[SMS:console] OTP queued for ${masked}`);
  }
}
