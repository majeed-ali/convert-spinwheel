import prisma from "../db.server";
import { safeEqual } from "../services/admin-auth.server";

export const loader = async () => new Response("OK");

// ZeptoMail wraps values in arrays inconsistently between events.
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

function eventFields(type, detail) {
  const at = new Date(detail?.time || Date.now());
  const time = Number.isNaN(at.getTime()) ? new Date() : at;
  if (/bounce/.test(type)) {
    const reason = detail?.diagnostic_message || detail?.reason || (/soft/.test(type) ? "Soft bounce" : "Hard bounce");
    return { bouncedAt: time, bounceReason: String(reason).slice(0, 500) };
  }
  if (/click/.test(type)) return { clickedAt: time };
  if (/open/.test(type)) return { openedAt: time };
  if (/fbl|feedback|complaint/.test(type)) return { complainedAt: time };
  if (/deliver/.test(type)) return { deliveredAt: time };
  return null;
}

export const action = async ({ request, params }) => {
  const secret = process.env.ZEPTOMAIL_WEBHOOK_SECRET;
  const key = params.key || request.headers.get("Authorization");
  if (!secret || !safeEqual(key, secret)) {
    // ZeptoMail only accepts a URL that answers 200 to its unauthenticated test call,
    // so unverified requests are ignored rather than refused.
    return new Response("OK");
  }

  const payload = await request.json().catch(() => null);
  const eventNames = list(payload?.event_name).join(" ");

  for (const message of list(payload?.event_message)) {
    const info = message?.email_info || {};
    const reference = list(info.client_reference)[0];
    const recipient = list(info.to)[0]?.email_address;
    const address = list(recipient)[0]?.address;

    let log = reference ? await prisma.emailLog.findUnique({ where: { id: String(reference) } }) : null;
    if (!log && address) {
      log = await prisma.emailLog.findFirst({
        where: { recipient: { equals: String(address), mode: "insensitive" }, error: null },
        orderBy: { sentAt: "desc" },
      });
    }
    if (!log) continue;

    const events = list(message.event_data);
    for (const event of events.length ? events : [{}]) {
      const type = String(event.object || eventNames).toLowerCase();
      for (const detail of list(event.details).length ? list(event.details) : [{}]) {
        const fields = eventFields(type, detail);
        if (!fields) continue;
        // Keep the first time each thing happened.
        const fresh = Object.fromEntries(Object.entries(fields).filter(([key]) => !log[key]));
        if (Object.keys(fresh).length) {
          log = await prisma.emailLog.update({ where: { id: log.id }, data: fresh });
        }
      }
    }
  }

  return new Response("OK");
};
