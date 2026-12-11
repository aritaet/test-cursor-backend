import { env } from "@/config/env";
import { ConsoleSmsService } from "@/infrastructure/sms/console-sms";
import { VendorPlaceholderSmsService } from "@/infrastructure/sms/vendor-placeholder";
import type { SmsService } from "@/infrastructure/sms/types";

/** Why: select SMS implementation once via env without touching call sites. */
export function createSmsService(): SmsService {
  if (env.smsProvider === "console") {
    return new ConsoleSmsService();
  }
  return new VendorPlaceholderSmsService();
}

export type { SmsService } from "@/infrastructure/sms/types";
