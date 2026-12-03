import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }) => {
  const { shop, session, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // Webhook requests can trigger multiple times and after an app has already been uninstalled.
  // If this webhook already ran, the session may have been deleted previously.
  if (session) {
    await db.session.deleteMany({ where: { shop } });
  }

  // Reset shop plan to FREE and clear tokens on uninstall so reinstalls request approval again
  try {
    const existing = await db.shop.findUnique({ where: { shopifyDomain: shop } });
    if (existing) {
      const uninstalledAt = existing.uninstalledAt || new Date();
      await db.shop.update({
        where: { id: existing.id },
        data: {
          accessToken: null,
          currentPlan: "FREE",
          usageSubscriptionLineItemId: null,
          uninstalledAt,
        },
      });
      // Shopify can deliver this webhook more than once; keep one record per uninstall.
      if (!existing.uninstalledAt) {
        await db.uninstallRecord.create({
          data: { shopifyDomain: shop, installedAt: existing.createdAt, uninstalledAt },
        });
      }
    }
  } catch (err) {
    console.error(`[CS Webhook] Error updating shop on uninstall for ${shop}:`, err);
  }

  return new Response();
};
