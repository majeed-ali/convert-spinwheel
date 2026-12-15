import crypto from "crypto";
import prisma from "../db.server";
import { getImpressionLimit, getTierForCount, normalizePlanKey } from "./plans";
import { BUTTON_LINKS } from "./email-templates";
import { sendBroadcastEmail, sendCapPausedEmail } from "./email.server";

// Emails from the admin panel go out one at a time, in the background, with a short pause
// between them so the mail server's rate limits are never hit.
const DELAY_BETWEEN_EMAILS_MS = 400;
const DAY_MS = 24 * 60 * 60 * 1000;
// A paused store gets at most one reminder in this many days.
export const REMINDER_GAP_DAYS = 3;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const AUDIENCES = {
  all: "All installed stores",
  free: "Free plan",
  paused: "Paused (used all their impressions)",
  autoscale: "Auto-Scale",
  paid: "Fixed-price plans",
};

const isPaused = (shop) => (shop.monthlyImpressionsCount || 0) >= getImpressionLimit(shop);

const IN_AUDIENCE = {
  all: () => true,
  free: (shop) => normalizePlanKey(shop.currentPlan) === "FREE",
  paused: isPaused,
  autoscale: (shop) => normalizePlanKey(shop.currentPlan) === "AUTO",
  paid: (shop) => !["FREE", "AUTO"].includes(normalizePlanKey(shop.currentPlan)),
};

/** Stores that still have the app installed and an email address to write to. */
async function reachableShops() {
  const sessions = await prisma.session.findMany({ where: { isOnline: false }, select: { shop: true }, distinct: ["shop"] });
  return prisma.shop.findMany({
    where: { shopifyDomain: { in: sessions.map((s) => s.shop) }, uninstalledAt: null, contactEmail: { not: null } },
    orderBy: { monthlyImpressionsCount: "desc" },
  });
}

/** Offers and news skip stores that unsubscribed. */
async function audienceShops(audience) {
  const shops = await reachableShops();
  return shops.filter((shop) => !shop.marketingOptOutAt && IN_AUDIENCE[audience](shop));
}

export async function countAudiences() {
  const shops = (await reachableShops()).filter((shop) => !shop.marketingOptOutAt);
  return Object.fromEntries(Object.keys(AUDIENCES).map((key) => [key, shops.filter(IN_AUDIENCE[key]).length]));
}

/* ---------- Unsubscribe links ---------- */

const signature = (shopId) =>
  crypto.createHmac("sha256", process.env.SHOPIFY_API_SECRET || "").update(`unsubscribe:${shopId}`).digest("hex").slice(0, 32);

export function unsubscribeUrl(shopId) {
  const base = (process.env.SHOPIFY_APP_URL || "").replace(/\/+$/, "");
  return `${base}/e/unsubscribe/${shopId}.${signature(shopId)}`;
}

/** The shop id from a link, or null when the link was altered. */
export function shopIdFromToken(token) {
  const [shopId, sig] = String(token || "").split(".");
  if (!shopId || !sig || !process.env.SHOPIFY_API_SECRET) return null;
  const expected = signature(shopId);
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? shopId : null;
}

/* ---------- Your own message ---------- */

/** Checks the form and returns the email fields, or an error to show. */
export function readMessage(formData) {
  const field = (name) => String(formData.get(name) || "").trim();
  const message = {
    audience: field("audience"),
    subject: field("subject"),
    heading: field("heading"),
    message: field("message").replace(/\r\n/g, "\n"),
    buttonLabel: field("buttonLabel"),
    buttonLink: field("buttonLink") === "custom" ? field("buttonUrl") : field("buttonLink"),
  };

  if (!Object.hasOwn(AUDIENCES, message.audience)) return { error: "Choose who receives the email." };
  if (!message.subject || message.subject.length > 150) return { error: "Add a subject of up to 150 characters." };
  if (!message.message || message.message.length > 5000) return { error: "Add a message of up to 5,000 characters." };
  if (message.buttonLink === "none") message.buttonLink = "";
  if (message.buttonLink && !Object.hasOwn(BUTTON_LINKS, message.buttonLink) && !/^https:\/\/\S+$/.test(message.buttonLink)) {
    return { error: "The button link must start with https://" };
  }
  if (message.buttonLink && !message.buttonLabel) return { error: "Add the text for the button." };
  return { message };
}

// One send at a time. It lives in memory: a server restart stops it, and the delivery log shows how far it got.
let job = null;

export function broadcastStatus() {
  return job && { ...job };
}

export async function startBroadcast(message) {
  if (job?.running) return { error: "An email is still being sent. Wait for it to finish." };

  const shops = await audienceShops(message.audience);
  if (shops.length === 0) return { error: "No store in this group can be emailed." };

  job = { running: true, subject: message.subject, audience: AUDIENCES[message.audience], total: shops.length, sent: 0, failed: 0, startedAt: new Date() };
  const current = job;

  (async () => {
    for (const shop of shops) {
      const ok = await sendBroadcastEmail({
        ...message,
        to: shop.contactEmail,
        shopDomain: shop.shopifyDomain,
        unsubscribeUrl: unsubscribeUrl(shop.id),
      }).catch(() => null);
      if (ok) current.sent++;
      else current.failed++;
      await sleep(DELAY_BETWEEN_EMAILS_MS);
    }
  })()
    .catch((err) => console.error("[ConvertSpin Broadcast] Stopped:", err))
    .finally(() => {
      current.running = false;
      current.finishedAt = new Date();
    });

  return { total: shops.length };
}

export async function sendBroadcastTest(message, to) {
  const base = (process.env.SHOPIFY_APP_URL || "").replace(/\/+$/, "");
  return Boolean(
    await sendBroadcastEmail({ ...message, to, shopDomain: "your-store.myshopify.com", unsubscribeUrl: `${base}/e/unsubscribe/test` }),
  );
}

/* ---------- Paused stores ---------- */

async function lastReminders() {
  const rows = await prisma.emailLog.groupBy({ by: ["shopDomain"], where: { template: "capPaused", error: null }, _max: { sentAt: true } });
  return new Map(rows.map((row) => [row.shopDomain, row._max.sentAt]));
}

/** Paused stores with an email address, each with when it was last told. Service notices ignore unsubscribes. */
export async function pausedStores() {
  const [shops, reminded] = await Promise.all([reachableShops(), lastReminders()]);
  const cutoff = Date.now() - REMINDER_GAP_DAYS * DAY_MS;
  return shops
    .filter(isPaused)
    .map((shop) => {
      const lastSent = reminded.get(shop.shopifyDomain) || null;
      return { shop, lastSent, due: !lastSent || new Date(lastSent).getTime() < cutoff };
    });
}

async function remind(shop) {
  const limit = getImpressionLimit(shop);
  const next = getTierForCount(limit + 1);
  const ok = await sendCapPausedEmail({
    to: shop.contactEmail,
    shopDomain: shop.shopifyDomain,
    currentImpressions: shop.monthlyImpressionsCount || 0,
    limit,
    leadsCount: await prisma.lead.count({ where: { shopId: shop.id, convertedAt: { gte: new Date(shop.billingCycleStartDate) } } }),
    nextPlanName: next.name,
    nextPlanPrice: next.price,
  });
  return Boolean(ok);
}

export async function remindPausedStore(shopId) {
  const entry = (await pausedStores()).find(({ shop }) => shop.id === shopId);
  if (!entry) return { error: "This store isn't paused, or has no email address." };
  return (await remind(entry.shop)) ? { message: `Reminder sent to ${entry.shop.contactEmail}.` } : { error: "The reminder was not sent. The delivery log shows why." };
}

// Sent while the page waits, so each click stays well under proxy timeouts.
export const REMINDER_BATCH_SIZE = 50;

/** Reminds paused stores not reminded in the last few days, busiest first. */
export async function remindAllPausedStores() {
  const waiting = (await pausedStores()).filter((entry) => entry.due);
  const due = waiting.slice(0, REMINDER_BATCH_SIZE);
  let sent = 0;
  for (const { shop } of due) {
    if (await remind(shop)) sent++;
    await sleep(DELAY_BETWEEN_EMAILS_MS);
  }
  const left = waiting.length - due.length;
  return { message: `Reminder sent to ${sent} of ${due.length} paused store(s).${left > 0 ? ` ${left} more waiting: click again to continue.` : ""}` };
}
