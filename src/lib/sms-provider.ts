export interface SendSmsInput {
  to: string;
  body: string;
}

export interface SendSmsResult {
  provider: "simulator" | "twilio";
  sid: string;
  status: "SENT" | "DELIVERED" | "FAILED";
  errorMessage?: string;
}

export interface SmsProvider {
  readonly name: "simulator" | "twilio";
  sendSms(input: SendSmsInput): Promise<SendSmsResult>;
}

/**
 * Normalizes a phone number string into a clean E.164-like format.
 */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (hasPlus) return `+${digits}`;
  // Default 10-digit US/Canada numbers to +1
  if (digits.length === 10) return `+1${digits}`;
  return `+${digits}`;
}

class SimulatorSmsProvider implements SmsProvider {
  readonly name = "simulator" as const;

  async sendSms({ to, body }: SendSmsInput): Promise<SendSmsResult> {
    if (!to || !body.trim()) {
      return {
        provider: this.name,
        sid: "",
        status: "FAILED",
        errorMessage: "Recipient phone number and message body are required.",
      };
    }

    const sid = `SIM-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    return {
      provider: this.name,
      sid,
      status: "DELIVERED",
    };
  }
}

class TwilioSmsProvider implements SmsProvider {
  readonly name = "twilio" as const;

  async sendSms({ to, body }: SendSmsInput): Promise<SendSmsResult> {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_PHONE_NUMBER;

    if (!accountSid || !authToken || !fromNumber) {
      return {
        provider: this.name,
        sid: "",
        status: "FAILED",
        errorMessage:
          "Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER) are not configured.",
      };
    }

    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
    const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const params = new URLSearchParams({
      To: to,
      From: fromNumber,
      Body: body,
    });

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });

      const data = (await response.json()) as {
        sid?: string;
        message?: string;
        status?: string;
      };

      if (!response.ok) {
        return {
          provider: this.name,
          sid: "",
          status: "FAILED",
          errorMessage: data.message || `Twilio API error (${response.status})`,
        };
      }

      return {
        provider: this.name,
        sid: data.sid ?? "",
        status: "SENT",
      };
    } catch (error) {
      return {
        provider: this.name,
        sid: "",
        status: "FAILED",
        errorMessage:
          error instanceof Error ? error.message : "Failed to reach Twilio API",
      };
    }
  }
}

export function getSmsProvider(): SmsProvider {
  const configured = (process.env.SMS_PROVIDER || "simulator").toLowerCase();
  if (configured === "twilio") {
    return new TwilioSmsProvider();
  }
  return new SimulatorSmsProvider();
}

export function getProviderStatus() {
  const configured = (process.env.SMS_PROVIDER || "simulator").toLowerCase();
  const twilioReady = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_PHONE_NUMBER
  );

  return {
    activeProvider: configured === "twilio" ? "twilio" : "simulator",
    twilioConfigured: twilioReady,
    fromNumber: process.env.TWILIO_PHONE_NUMBER || "+15550199999 (Simulator)",
  };
}
