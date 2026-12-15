import nodemailer from "nodemailer";
import prisma from "../db.server";
import { EMAIL_TEMPLATES, renderEmail } from "./email-templates";

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST || "smtp.zeptomail.com";
  const port = parseInt(process.env.SMTP_PORT || "465", 10);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER || "emailapikey";
  const pass = process.env.SMTP_PASS || "";

  if (!pass) return null;

  transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
  return transporter;
}

/**
 * SMTP_FROM may be a bare address or "Name <address>", and hosting panels often keep
 * the surrounding quotes. SMTP_FROM_NAME wins; otherwise the name is ConvertSpin.
 */
export function getFromAddress() {
  const unquote = (v) => (v || "").trim().replace(/^["']+|["']+$/g, "").trim();
  const raw = unquote(process.env.SMTP_FROM) || "notifications@sirpisoftwares.com";
  const match = raw.match(/^(.*)<([^<>]+)>$/);
  return {
    name: unquote(process.env.SMTP_FROM_NAME) || unquote(match?.[1]) || "ConvertSpin",
    address: (match ? match[2] : raw).trim(),
  };
}

function openPixelUrl(logId) {
  const base = (process.env.SHOPIFY_APP_URL || "").replace(/\/+$/, "");
  return logId && base.startsWith("https://") ? `${base}/e/open/${logId}` : undefined;
}

async function updateLog(logId, data) {
  if (!logId) return;
  await prisma.emailLog.update({ where: { id: logId }, data }).catch((err) => {
    console.error("[ConvertSpin Email] Could not update the email log:", err);
  });
}

/** Sends one template and records it. Returns the nodemailer result, or null if it wasn't sent. */
async function deliver(template, { to, ...props }) {
  if (!to) return null;

  // Logging must never stop an email from going out.
  let logId = null;
  try {
    const { subject } = EMAIL_TEMPLATES[template].build(props);
    const log = await prisma.emailLog.create({
      data: { shopDomain: props.shopDomain, recipient: to, template, subject },
    });
    logId = log.id;
  } catch (err) {
    console.error("[ConvertSpin Email] Could not log the email:", err);
  }

  try {
    const transport = getTransporter();
    if (!transport) throw new Error("SMTP_PASS is not set on the server");

    const email = renderEmail(template, props, { pixelUrl: openPixelUrl(logId) });
    return await transport.sendMail({
      from: getFromAddress(),
      to,
      ...email,
      headers: {
        // ZeptoMail returns this reference in its bounce and open webhooks.
        ...(logId ? { "X-TM-CLIENT-REF": logId } : {}),
        // Lets mail apps show their own unsubscribe button, which posts to the same link.
        ...(props.unsubscribeUrl ? { "List-Unsubscribe": `<${props.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {}),
      },
    });
  } catch (error) {
    console.error(`[ConvertSpin Email] ${template} to ${props.shopDomain} failed:`, error);
    await updateLog(logId, { error: String(error?.message || error).slice(0, 500) });
    return null;
  }
}

export const sendCapWarningEmail = (props) => deliver("capWarning", props);
export const sendCapPausedEmail = (props) => deliver("capPaused", props);
export const sendMonthlyResetEmail = (props) => deliver("monthlyReset", props);
export const sendSubscriptionUpgradedEmail = (props) => deliver("planActivated", props);
export const sendAutoScaleTierEmail = (props) => deliver("autoScaleTier", props);
export const sendAutoScaleAnnouncementEmail = (props) => deliver("autoScaleAnnouncement", props);
export const sendBroadcastEmail = (props) => deliver("broadcast", props);

export function sendSampleEmail(template, to) {
  return deliver(template, { shopDomain: "your-store.myshopify.com", ...EMAIL_TEMPLATES[template].sample, to });
}
