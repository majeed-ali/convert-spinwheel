// Every email ConvertSpin sends. Each template returns a subject, a preheader and a list of
// content blocks; renderEmail() turns the blocks into matching HTML and plain-text versions.
// No server imports, so the admin panel can preview them.
import { AUTO_SCALE_PLAN, PLAN_TIERS } from "./plans";

const MAX_PRICE = `$${AUTO_SCALE_PLAN.cappedAmount.toFixed(2)}`;
const num = (n) => Number(n || 0).toLocaleString("en-US");
const usd = (n) => `$${Number(n || 0).toFixed(2)}`;
const adminUrl = (shopDomain, path = "") =>
  `https://${shopDomain}/admin/apps/${(typeof process === "undefined" ? "" : process.env.SHOPIFY_API_KEY) || "convertspin"}/app${path}`;

/** Where the button of a custom email can lead. Custom links are kept as typed. */
export const BUTTON_LINKS = {
  app: { label: "Open ConvertSpin", path: "" },
  autoscale: { label: "Turn on Auto-Scale", path: "?upgrade=AUTO" },
  billing: { label: "Plans and usage", path: "/billing" },
};

export const buttonHref = (shopDomain, link) =>
  Object.hasOwn(BUTTON_LINKS, link) ? adminUrl(shopDomain, BUTTON_LINKS[link].path) : link;

// Stores already at the top tier have nothing bigger to move to.
const canScale = (limit) => limit < AUTO_SCALE_PLAN.monthlyImpressions;

export const EMAIL_TEMPLATES = {
  capWarning: {
    name: "80% of impressions used",
    when: "Sent once when a store reaches 80% of its monthly impressions.",
    sample: { currentImpressions: 804, limit: 1000, leadsCount: 37, nextPlanName: "Starter Plan", nextPlanPrice: 2.99 },
    build: ({ shopDomain, currentImpressions, limit, leadsCount = 0, nextPlanName, nextPlanPrice }) => ({
      subject: `${num(limit - currentImpressions)} spin wheel impressions left this cycle`,
      preheader: `Your wheel pauses at ${num(limit)} impressions.`,
      heading: "Almost out of impressions",
      blocks: [
        { usage: { value: currentImpressions, limit } },
        {
          text: `At ${num(limit)} impressions the wheel pauses on ${shopDomain} until your next 30-day cycle starts. It has collected ${num(leadsCount)} ${leadsCount === 1 ? "lead" : "leads"} so far this cycle.`,
        },
        ...(canScale(limit)
          ? [
              {
                text: `Turn on Auto-Scale to keep it running. The next tier is ${nextPlanName} at ${usd(nextPlanPrice)}, and you never pay more than ${MAX_PRICE} per 30 days.`,
              },
              { button: { label: "Keep my wheel running", url: adminUrl(shopDomain, "?upgrade=AUTO") } },
            ]
          : [{ button: { label: "View usage", url: adminUrl(shopDomain, "/billing") } }]),
      ],
    }),
  },

  capPaused: {
    name: "Wheel paused",
    when: "Sent once when a store uses all of its monthly impressions.",
    sample: { currentImpressions: 1000, limit: 1000, leadsCount: 46, nextPlanName: "Starter Plan", nextPlanPrice: 2.99 },
    build: ({ shopDomain, currentImpressions, limit, leadsCount = 0, nextPlanName, nextPlanPrice }) => ({
      subject: "Your spin wheel is paused",
      preheader: `It reached ${num(limit)} impressions and has stopped showing to visitors.`,
      heading: "Your spin wheel is paused",
      blocks: [
        { usage: { value: currentImpressions, limit } },
        {
          text: `The wheel on ${shopDomain} used all its impressions, so new visitors no longer see it. It collected ${num(leadsCount)} ${leadsCount === 1 ? "lead" : "leads"} this cycle and starts again when your next 30-day cycle begins.`,
        },
        ...(canScale(limit)
          ? [
              {
                text: `To restart it now, turn on Auto-Scale. The next tier is ${nextPlanName} at ${usd(nextPlanPrice)}, and you never pay more than ${MAX_PRICE} per 30 days.`,
              },
              { button: { label: "Restart my wheel", url: adminUrl(shopDomain, "?upgrade=AUTO") } },
              { note: "Charges appear on your Shopify bill. You can cancel anytime." },
            ]
          : [{ button: { label: "View usage", url: adminUrl(shopDomain, "/billing") } }]),
      ],
    }),
  },

  monthlyReset: {
    name: "New 30-day cycle",
    when: "Sent when a store's 30-day cycle restarts.",
    sample: { freeLimit: 1000 },
    build: ({ shopDomain, freeLimit = 1000 }) => ({
      subject: `${num(freeLimit)} new spin wheel impressions`,
      preheader: "A new 30-day cycle has started.",
      heading: "A new cycle has started",
      blocks: [
        { usage: { value: 0, limit: freeLimit } },
        {
          text: `Your impressions on ${shopDomain} are back to zero, and your active campaigns can show to visitors again.`,
        },
        { button: { label: "Open ConvertSpin", url: adminUrl(shopDomain) } },
      ],
    }),
  },

  planActivated: {
    name: "Plan activated",
    when: "Sent when a store moves to a fixed-price plan.",
    sample: { planName: "Growth Plan", planPrice: 9.99, impressionLimit: 50000 },
    build: ({ shopDomain, planName, planPrice, impressionLimit }) => ({
      subject: `${planName} is active`,
      preheader: `You now have ${num(impressionLimit)} impressions per 30 days.`,
      heading: `Your ${planName} is active`,
      blocks: [
        { text: `Thank you for upgrading. Your new allowance on ${shopDomain} is ready to use.` },
        {
          rows: [
            ["Impressions", `${num(impressionLimit)} per 30 days`],
            ["Price", `${usd(planPrice)} per 30 days`],
          ],
        },
        { button: { label: "Open ConvertSpin", url: adminUrl(shopDomain) } },
      ],
    }),
  },

  autoScaleTier: {
    name: "Auto-Scale moved up a tier",
    when: "Sent when an Auto-Scale store reaches a higher price tier.",
    sample: { tierName: "Basic Plan", tierPrice: 5.99, impressionLimit: 20000, currentImpressions: 5001 },
    build: ({ shopDomain, tierName, tierPrice, impressionLimit, currentImpressions }) => ({
      subject: `Your spin wheel moved up to ${tierName}`,
      preheader: `This cycle's total is now ${usd(tierPrice)}.`,
      heading: `Your wheel moved up to ${tierName}`,
      blocks: [
        { usage: { value: currentImpressions, limit: impressionLimit } },
        {
          text: `Traffic on ${shopDomain} passed your last tier, so Auto-Scale moved you up and the wheel kept running.`,
        },
        {
          rows: [
            ["Tier", tierName],
            ["Total this cycle", usd(tierPrice)],
            ["Most you can pay", `${MAX_PRICE} per 30 days`],
          ],
        },
        { button: { label: "View usage and billing", url: adminUrl(shopDomain, "/billing") } },
        { note: "Usage returns to zero every 30 days, so quieter months cost less." },
      ],
    }),
  },

  broadcast: {
    name: "Your own message",
    when: "Written and sent by you from the Send an email panel, to the stores you choose.",
    sample: {
      subject: "20% off Auto-Scale this month",
      heading: "A thank-you from ConvertSpin",
      message: "Thanks for using ConvertSpin on your store.\n\nThis is where your message appears. Blank lines start new paragraphs.",
      buttonLabel: "Open ConvertSpin",
      buttonLink: "app",
    },
    build: ({ shopDomain, subject, heading, message = "", buttonLabel, buttonLink }) => ({
      subject,
      preheader: String(message).split("\n")[0].slice(0, 120),
      heading: heading || subject,
      blocks: [
        ...String(message)
          .split(/\n\s*\n/)
          .map((paragraph) => paragraph.trim())
          .filter(Boolean)
          .map((text) => ({ text })),
        ...(buttonLabel && buttonLink ? [{ button: { label: buttonLabel, url: buttonHref(shopDomain, buttonLink) } }] : []),
      ],
    }),
  },

  autoScaleAnnouncement: {
    name: "Auto-Scale announcement",
    when: "Sent once to Free stores, only when you press Send.",
    sample: { impressionsThisCycle: 640 },
    build: ({ shopDomain, impressionsThisCycle = 0 }) => ({
      subject: "Keep your spin wheel running past 1,000 impressions",
      preheader: `Pay only for the volume you reach, up to ${MAX_PRICE} per 30 days.`,
      heading: "Your wheel can keep going",
      blocks: [
        {
          text: `On the Free plan, your wheel on ${shopDomain} pauses after 1,000 impressions. With Auto-Scale it keeps going, and you pay only for the volume you reach.`,
        },
        {
          rows: Object.values(PLAN_TIERS).map((t) => [
            `Up to ${num(t.monthlyImpressions)} impressions`,
            t.price ? usd(t.price) : "Free",
          ]),
        },
        {
          text: `Turning it on costs nothing, and the total never goes above ${MAX_PRICE} per 30 days.${
            impressionsThisCycle > 0 ? ` Your wheel has been shown ${num(impressionsThisCycle)} times this cycle.` : ""
          }`,
        },
        { button: { label: "Turn on Auto-Scale", url: adminUrl(shopDomain, "?upgrade=AUTO") } },
        { note: "This is a one-time notice. If you do nothing, you stay on the Free plan." },
      ],
    }),
  },
};

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Keeps store addresses from breaking across lines at their hyphens.
const prose = (v) => esc(v).replace(/[\w-]+\.myshopify\.com/g, '<span style="white-space:nowrap;">$&</span>');

const FONT = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
const INK = "#111111";
const MUTED = "#6B6B6B";
const LINE = "#E4E4E4";

const row = (html, padding = "0 40px 24px") =>
  `<tr><td class="cs-pad" style="padding:${padding};${FONT}color:${INK};">${html}</td></tr>`;

function usageHtml({ value, limit }) {
  const percent = Math.min(100, Math.round((value / limit) * 100));
  const cell = (width, color) =>
    width > 0 ? `<td width="${width}%" height="8" bgcolor="${color}" style="height:8px;line-height:8px;font-size:0;">&nbsp;</td>` : "";
  return `<div style="font-size:52px;line-height:56px;font-weight:700;letter-spacing:-2px;">${num(value)}</div>
<div style="font-size:15px;line-height:22px;color:${MUTED};padding:2px 0 16px;">of ${num(limit)} impressions this cycle</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cell(percent, INK)}${cell(100 - percent, LINE)}</tr></table>`;
}

function blockHtml(block) {
  if (block.usage) return row(usageHtml(block.usage), "0 40px 28px");
  if (block.text) {
    return row(`<p style="margin:0;font-size:16px;line-height:25px;">${prose(block.text).replace(/\n/g, "<br>")}</p>`, "0 40px 20px");
  }
  if (block.note) return row(`<p style="margin:0;font-size:13px;line-height:20px;color:${MUTED};">${esc(block.note)}</p>`);
  if (block.rows) {
    const rows = block.rows
      .map(
        ([label, value]) => `<tr>
<td style="padding:13px 0;border-top:1px solid ${LINE};${FONT}font-size:15px;line-height:20px;color:${MUTED};">${esc(label)}</td>
<td align="right" style="padding:13px 0 13px 16px;border-top:1px solid ${LINE};${FONT}font-size:15px;line-height:20px;font-weight:700;color:${INK};">${esc(value)}</td></tr>`,
      )
      .join("");
    return row(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:1px solid ${LINE};">${rows}</table>`,
      "4px 40px 24px",
    );
  }
  if (block.button) {
    return row(
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${INK}" style="background:${INK};">
<a href="${esc(block.button.url)}" style="display:inline-block;padding:16px 28px;${FONT}font-size:16px;line-height:20px;font-weight:700;color:#FFFFFF;text-decoration:none;">${esc(block.button.label)}</a>
</td></tr></table>`,
      "8px 40px 28px",
    );
  }
  return "";
}

function blockText(block) {
  if (block.usage) return `${num(block.usage.value)} of ${num(block.usage.limit)} impressions this cycle`;
  if (block.rows) return block.rows.map(([label, value]) => `${label}: ${value}`).join("\n");
  if (block.button) return `${block.button.label}: ${block.button.url}`;
  return block.text || block.note || "";
}

export function renderEmail(templateKey, props, { pixelUrl } = {}) {
  const { subject, preheader, heading, blocks } = EMAIL_TEMPLATES[templateKey].build(props);
  const footer = `You're receiving this because ConvertSpin is installed on ${props.shopDomain}.`;
  const unsubscribe = props.unsubscribeUrl
    ? ` <a href="${esc(props.unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline;">Unsubscribe from offers and news</a>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<style>@media (max-width:520px){.cs-pad{padding-left:24px!important;padding-right:24px!important}.cs-outer{padding:0!important}.cs-h1{font-size:28px!important;line-height:33px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#EFEFEF;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EFEFEF"><tr><td class="cs-outer" align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:560px;background:#FFFFFF;">
<tr><td class="cs-pad" bgcolor="${INK}" style="background:${INK};padding:28px 40px 36px;${FONT}color:#FFFFFF;">
<div style="font-size:15px;line-height:20px;font-weight:700;padding-bottom:44px;">ConvertSpin</div>
<h1 class="cs-h1" style="margin:0;font-size:34px;line-height:39px;font-weight:700;letter-spacing:-0.8px;color:#FFFFFF;">${esc(heading)}</h1>
</td></tr>
<tr><td height="36" style="height:36px;line-height:36px;font-size:0;">&nbsp;</td></tr>
${blocks.map(blockHtml).join("\n")}
<tr><td class="cs-pad" style="padding:20px 40px 28px;border-top:1px solid ${LINE};${FONT}font-size:13px;line-height:20px;color:${MUTED};">${prose(footer)} Questions? Reply to this email.${unsubscribe}</td></tr>
</table>
</td></tr></table>
${pixelUrl ? `<img src="${esc(pixelUrl)}" width="1" height="1" alt="" style="display:block;border:0;">` : ""}
</body>
</html>`;

  const text = [
    heading,
    ...blocks.map(blockText),
    `${footer} Questions? Reply to this email.`,
    ...(props.unsubscribeUrl ? [`Unsubscribe from offers and news: ${props.unsubscribeUrl}`] : []),
  ].join("\n\n");
  return { subject, html, text };
}

export function renderSampleEmail(templateKey) {
  return renderEmail(templateKey, { shopDomain: "your-store.myshopify.com", ...EMAIL_TEMPLATES[templateKey].sample });
}
