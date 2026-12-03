import { redirect } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getOrInitShop } from "../services/billing.server";
import { newCampaignData } from "../services/wheel-designs";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const shop = await getOrInitShop(session.shop, session.accessToken);

  const campaign = await prisma.campaign.create({
    data: newCampaignData(shop.id, `Spin Wheel Campaign #${Math.floor(100 + Math.random() * 900)}`),
  });

  return redirect(`/app/campaigns/${campaign.id}`);
};
