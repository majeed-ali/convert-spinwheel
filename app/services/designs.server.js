import prisma from "../db.server";
import { ensureDefaultCampaign } from "./billing.server";
import { MATCH_STORE, WHEEL_DESIGNS, sliceColor } from "./wheel-designs";

/** Restyles one of the shop's campaigns. Text, prizes and odds are left alone. */
export async function applyDesign(shopDomain, campaignId, design) {
  if (design !== MATCH_STORE && !Object.hasOwn(WHEEL_DESIGNS, design)) {
    return { ok: false, designMessage: "That design doesn't exist" };
  }

  let id = campaignId;
  if (!id) {
    const shop = await prisma.shop.findUnique({ where: { shopifyDomain: shopDomain } });
    id = (await ensureDefaultCampaign(shop.id)).id;
  }

  const campaign = await prisma.campaign.findFirst({
    where: { id, shop: { shopifyDomain: shopDomain } },
    include: { segments: { orderBy: { position: "asc" } } },
  });
  if (!campaign) return { ok: false, designMessage: "Campaign not found" };

  let theme = {};
  try {
    theme = JSON.parse(campaign.themeSettings || "{}");
  } catch (_error) {
    // Unreadable settings are replaced by the design's own.
  }

  const matchStore = design === MATCH_STORE;
  const themeSettings = JSON.stringify({ ...theme, design, ...(matchStore ? {} : WHEEL_DESIGNS[design].colors) });
  await prisma.$transaction([
    prisma.campaign.update({ where: { id }, data: { themeSettings } }),
    ...(matchStore
      ? []
      : campaign.segments.map((segment, index) =>
          prisma.wheelSegment.update({ where: { id: segment.id }, data: { hexColor: sliceColor(design, index) } }),
        )),
  ]);

  const name = matchStore ? "Match my store" : WHEEL_DESIGNS[design].name;
  return { ok: true, designMessage: `${name} design applied` };
}
