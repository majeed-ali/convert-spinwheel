import prisma from "../db.server";

const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

// Tracking pixel in ConvertSpin's own emails to merchants.
export const loader = async ({ params }) => {
  try {
    await prisma.emailLog.updateMany({ where: { id: params.id, openedAt: null }, data: { openedAt: new Date() } });
    await prisma.emailLog.updateMany({ where: { id: params.id }, data: { openCount: { increment: 1 } } });
  } catch (err) {
    console.error("[ConvertSpin Email] Open tracking error:", err);
  }
  return new Response(PIXEL, {
    headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0" },
  });
};
