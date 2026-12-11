import { maskPhoneNumber } from "@/shared/phone";
import type { SmsService } from "@/infrastructure/sms/types";

/**
 * Why: plug-in point for a real SMS vendor (Kavenegar, Twilio, etc.).
 * Replace `sendOtp` with the vendor SDK call and keep masking in logs.
 */
export class VendorPlaceholderSmsService implements SmsService {
  async sendOtp(phoneNumber: string = "", _code: string = ""): Promise<void> {
    throw new Error(
      `SMS vendor not configured (phone=${maskPhoneNumber(phoneNumber)}). Set SMS_PROVIDER=console or implement VendorPlaceholderSmsService.`,
    );
  }
}
