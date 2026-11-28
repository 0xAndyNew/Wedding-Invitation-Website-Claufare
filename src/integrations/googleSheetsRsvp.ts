import { WEDDING_INFO } from "@/data/weddingData";
import type { GuestWish } from "@/types/wedding";

export interface SubmitRsvpResult {
  ok: boolean;
  savedToCloud: boolean;
}

/**
 * Sends guest wishes & RSVP attendance directly to a free Google Sheets Apps Script Web App URL
 * if configured in SQLite or `NEXT_PUBLIC_GOOGLE_SHEETS_WEBHOOK_URL`.
 */
export async function submitWishToGoogleSheets(
  wish: GuestWish,
  customWebhookUrl?: string,
): Promise<SubmitRsvpResult> {
  const endpoint = (customWebhookUrl ?? WEDDING_INFO.googleSheetsWebhookUrl).trim();
  if (!endpoint) {
    return { ok: true, savedToCloud: false };
  }

  try {
    await fetch(endpoint, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timestamp: new Date().toISOString(),
        guestName: wish.guestName,
        relation: wish.relation,
        attending: wish.attending,
        guestCount: wish.guestCount,
        message: wish.message,
      }),
    });
    return { ok: true, savedToCloud: true };
  } catch {
    return { ok: true, savedToCloud: false };
  }
}
