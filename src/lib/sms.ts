/**
 * SMS provider abstraction.
 * - Development: logs to console (always works)
 * - Production: set SMS_PROVIDER=twilio + Twilio credentials
 *   or SMS_PROVIDER=sparrowsms for Nepal (custom endpoint)
 */

export type SmsPayload = {
  to: string;
  body: string;
  /** Optional metadata for logging */
  context?: Record<string, string>;
};

export type SmsResult = {
  ok: boolean;
  provider: string;
  messageId?: string;
  error?: string;
};

function normalizePhone(to: string) {
  const digits = to.replace(/[^\d+]/g, "");
  return digits;
}

async function sendViaConsole(payload: SmsPayload): Promise<SmsResult> {
  console.log("[SMS:console]", {
    to: payload.to,
    body: payload.body,
    context: payload.context,
  });
  return {
    ok: true,
    provider: "console",
    messageId: `console-${Date.now()}`,
  };
}

async function sendViaTwilio(payload: SmsPayload): Promise<SmsResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) {
    return {
      ok: false,
      provider: "twilio",
      error: "Missing TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER",
    };
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
  const body = new URLSearchParams({
    To: normalizePhone(payload.to),
    From: from,
    Body: payload.body,
  });

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization:
          "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    const data = (await res.json()) as { sid?: string; message?: string };
    if (!res.ok) {
      return {
        ok: false,
        provider: "twilio",
        error: data.message || `HTTP ${res.status}`,
      };
    }
    return { ok: true, provider: "twilio", messageId: data.sid };
  } catch (e) {
    return {
      ok: false,
      provider: "twilio",
      error: e instanceof Error ? e.message : "Twilio request failed",
    };
  }
}

/** Sparrow SMS (Nepal) — set SPARROW_TOKEN + SPARROW_FROM */
async function sendViaSparrow(payload: SmsPayload): Promise<SmsResult> {
  const token = process.env.SPARROW_TOKEN;
  const from = process.env.SPARROW_FROM || "ClinicCMS";
  if (!token) {
    return { ok: false, provider: "sparrowsms", error: "Missing SPARROW_TOKEN" };
  }

  const url = new URL("https://api.sparrowsms.com/v2/sms/");
  url.searchParams.set("token", token);
  url.searchParams.set("from", from);
  url.searchParams.set("to", normalizePhone(payload.to).replace(/^\+/, ""));
  url.searchParams.set("text", payload.body);

  try {
    const res = await fetch(url.toString());
    const data = (await res.json()) as { response_code?: number; response?: string };
    if (data.response_code !== 200) {
      return {
        ok: false,
        provider: "sparrowsms",
        error: data.response || "Sparrow SMS failed",
      };
    }
    return { ok: true, provider: "sparrowsms", messageId: data.response };
  } catch (e) {
    return {
      ok: false,
      provider: "sparrowsms",
      error: e instanceof Error ? e.message : "Sparrow request failed",
    };
  }
}

export async function sendSms(payload: SmsPayload): Promise<SmsResult> {
  if (!payload.to?.trim() || !payload.body?.trim()) {
    return { ok: false, provider: "none", error: "to and body required" };
  }

  const provider = (process.env.SMS_PROVIDER || "console").toLowerCase();

  if (provider === "twilio") return sendViaTwilio(payload);
  if (provider === "sparrowsms" || provider === "sparrow") {
    return sendViaSparrow(payload);
  }
  return sendViaConsole(payload);
}

export function appointmentReminderBody(opts: {
  patientName: string;
  doctorName: string;
  when: string;
  clinicName?: string;
}) {
  const clinic = opts.clinicName || "Clinic CMS";
  return `${clinic}: Reminder — ${opts.patientName}, appointment with ${opts.doctorName} on ${opts.when}. Please arrive 10 min early. Reply if you need to reschedule.`;
}

export function appointmentConfirmationBody(opts: {
  patientName: string;
  doctorName: string;
  when: string;
  clinicName?: string;
}) {
  const clinic = opts.clinicName || "OrthoCare Kathmandu";
  return `${clinic}: Hi ${opts.patientName}, your appointment is confirmed for ${opts.when} with ${opts.doctorName}. Call +977-1-4414141 if you need to reschedule.`;
}

export function appointmentCancellationBody(opts: {
  patientName: string;
  doctorName: string;
  when: string;
  clinicName?: string;
}) {
  const clinic = opts.clinicName || "OrthoCare Kathmandu";
  return `${clinic}: Hi ${opts.patientName}, your appointment with ${opts.doctorName} on ${opts.when} has been cancelled. Call +977-1-4414141 to reschedule.`;
}
