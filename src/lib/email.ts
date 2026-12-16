import nodemailer from "nodemailer";
import { getAppStrings, uiLanguage } from "./appStrings";
import { fillString } from "./reportStrings";

export interface SendOtpResult {
  success: boolean;
  delivered: boolean;
  error?: string;
}

/**
 * Checks if real SMTP configuration is provided in environment variables.
 */
export function isSmtpConfigured(): boolean {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER || process.env.GMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD;

  return Boolean(user && pass && (host || process.env.GMAIL_USER));
}

/**
 * Sends a real OTP verification email using Nodemailer.
 * Falls back gracefully with informative details if SMTP is not set up.
 */
export async function sendOtpEmail(toEmail: string, code: string, language: string): Promise<SendOtpResult> {
  const cleanEmail = toEmail.trim().toLowerCase();
  const t = getAppStrings(language).email;
  const lang = uiLanguage(language);
  const dir = lang === "he" ? "rtl" : "ltr";

  const host = process.env.SMTP_HOST || (process.env.GMAIL_USER ? "smtp.gmail.com" : "");
  const port = parseInt(process.env.SMTP_PORT || (host === "smtp.gmail.com" ? "465" : "587"), 10);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER || process.env.GMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD;
  const from = process.env.SMTP_FROM || `"${t.sender} 🕵️‍♂️" <${user || "support@chatwrapped.co.il"}>`;

  if (!user || !pass || !host) {
    console.warn("[Email OTP] SMTP credentials not fully configured in environment. Skipping network send.");
    return {
      success: true,
      delivered: false,
      error: "לא הוגדרו פרטי שרת דואר (SMTP) בסביבת המערכת.",
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user,
        pass,
      },
    });

    const htmlContent = `
<!DOCTYPE html>
<html dir="${dir}" lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>${t.heading}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; direction: ${dir}; }
    .container { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; padding: 32px; border: 1px solid #e2e8f0; box-shadow: 0 4px 20px rgba(0,0,0,0.06); text-align: center; }
    .badge { display: inline-block; background-color: #0284c7; color: #ffffff; font-weight: bold; font-size: 14px; padding: 6px 14px; border-radius: 9999px; margin-bottom: 16px; }
    h1 { font-size: 22px; color: #0f172a; margin: 0 0 12px 0; font-weight: 800; }
    p { font-size: 15px; line-height: 1.6; color: #475569; margin: 0 0 20px 0; }
    .code-box { background: #f0f9ff; border: 2px dashed #0284c7; border-radius: 14px; padding: 18px 24px; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #0369a1; display: inline-block; margin: 10px 0 24px 0; }
    .footer { font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 16px; margin-top: 20px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="badge">🕵️‍♂️ ${t.badge}</div>
    <h1>${t.heading}</h1>
    <p>${t.intro}</p>
    
    <div>${t.codeLabel}</div>
    <div class="code-box">${code}</div>

    <p>${t.validity}</p>
    
    <div class="footer">
      ${t.footer}
    </div>
  </div>
</body>
</html>
    `;

    const textContent = `${fillString(t.subject, { code })}\n${t.validity}`;

    await transporter.sendMail({
      from,
      to: cleanEmail,
      subject: `🕵️‍♂️ ${fillString(t.subject, { code })}`,
      text: textContent,
      html: htmlContent,
    });

    console.log(`[Email OTP] Real verification email successfully sent to ${cleanEmail}`);
    return {
      success: true,
      delivered: true,
    };
  } catch (err: any) {
    console.error(`[Email OTP] Failed to send email to ${cleanEmail}:`, err);
    return {
      success: false,
      delivered: false,
      error: err.message || "שגיאה בשליחת הודעת המייל דרך שרת ה-SMTP",
    };
  }
}
