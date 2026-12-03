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

  console.log(`[GDPR Webhook] customers/redact received for ${shopDomain}`, payload);

  try {
    const customerEmail = payload?.customer?.email;
    const customerPhone = payload?.customer?.phone;

    if ((customerEmail || customerPhone) && shopDomain) {
      const dbShop = await prisma.shop.findUnique({ where: { shopifyDomain: shopDomain } });
      if (dbShop) {
        await prisma.lead.deleteMany({
          where: {
            shopId: dbShop.id,
            // Only values we were given: an undefined filter would match every lead.
            OR: [
              ...(customerEmail ? [{ email: customerEmail }] : []),
              ...(customerPhone ? [{ phone: customerPhone }] : []),
            ],
          },
        });
      }
    }
  } catch (error) {
    console.error("[GDPR Webhook] Redact customer error:", error);
  }

  return new Response("OK", { status: 200 });
};
