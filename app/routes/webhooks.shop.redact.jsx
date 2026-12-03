import { verifyShopifyHmac } from "../services/hmac.server";
import prisma from "../db.server";

export const loader = async () => {
  return new Response("OK", { status: 200 });
};

export const action = async ({ request }) => {
  const { valid, payload, shopDomain } = await verifyShopifyHmac(request);
  if (!valid) {
    return new Response("Bad Request", { status: 400 });
  }

  console.log(`[GDPR Webhook] shop/redact received for ${shopDomain}`, payload);

  try {
    if (shopDomain) {
      await prisma.shop.deleteMany({ where: { shopifyDomain: shopDomain } });
      await prisma.emailLog.deleteMany({ where: { shopDomain } });
    }
  } catch (error) {
    console.error("[GDPR Webhook] Redact shop error:", error);
  }

  return new Response("OK", { status: 200 });
};
