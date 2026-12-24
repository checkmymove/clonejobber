// "On My Way": the text opens ready in the phone's own messages app, which sends it. Pure: tests import it.
import { normalizePhone } from "./phone";

export const ON_MY_WAY_MINUTES = [15, 30, 60, 90, 120] as const;

export function onMyWayMessage(companyName: string, companyPhone: string, minutes: number): string {
  return `Hello! This is ${companyName}. We are on our way and will arrive in approximately ${minutes} minutes. If you have any concerns you can call us at ${companyPhone}.`;
}

/** "?&body=" is the form both iPhone and Android read. */
export function smsHref(phone: string, message: string): string {
  return `sms:${normalizePhone(phone)}?&body=${encodeURIComponent(message)}`;
}
