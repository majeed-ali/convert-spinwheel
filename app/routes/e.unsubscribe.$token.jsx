import prisma from "../db.server";
import { shopIdFromToken } from "../services/broadcast.server";

// Unsubscribe link at the bottom of the emails you send from the admin panel.
// Opening the link only asks; the button (or a mail app's own unsubscribe button) makes the change,
// so link scanners in mail servers can't unsubscribe anyone by visiting it.

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function page(title, body) {
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>body{margin:0;background:#EFEFEF;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;color:#111}main{max-width:480px;margin:64px auto;padding:40px;background:#fff}h1{margin:0 0 12px;font-size:26px}p{margin:0 0 20px;font-size:16px;line-height:25px;color:#444}button{padding:14px 24px;border:0;background:#111;color:#fff;font:700 16px/20px inherit;cursor:pointer}</style>
</head><body><main><div style="font-weight:700;margin-bottom:32px">ConvertSpin</div><h1>${esc(title)}</h1>${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

async function findShop(token) {
  const shopId = shopIdFromToken(token);
  return shopId ? prisma.shop.findUnique({ where: { id: shopId }, select: { id: true, shopifyDomain: true, marketingOptOutAt: true } }) : null;
}

const TEST = page("This is a test email", "<p>Unsubscribe links work in the emails sent to your stores, not in tests.</p>");
const INVALID = page("This link doesn't work", "<p>It may have been copied incompletely. To stop these emails, reply to any of them and we'll remove you.</p>");

export const loader = async ({ params }) => {
  if (params.token === "test") return TEST;
  const shop = await findShop(params.token);
  if (!shop) return INVALID;
  if (shop.marketingOptOutAt) {
    return page("You're unsubscribed", `<p>${esc(shop.shopifyDomain)} no longer receives offers and news from ConvertSpin.</p>`);
  }
  return page(
    "Unsubscribe from offers and news?",
    `<p>${esc(shop.shopifyDomain)} will stop receiving offers and news from ConvertSpin. You'll still get notices about your wheel and your plan, such as when it pauses.</p>
<form method="post"><button type="submit">Unsubscribe</button></form>`,
  );
};

export const action = async ({ params }) => {
  if (params.token === "test") return TEST;
  const shop = await findShop(params.token);
  if (!shop) return INVALID;
  if (!shop.marketingOptOutAt) {
    await prisma.shop.update({ where: { id: shop.id }, data: { marketingOptOutAt: new Date() } });
  }
  return page("You're unsubscribed", `<p>${esc(shop.shopifyDomain)} no longer receives offers and news from ConvertSpin.</p>`);
};
