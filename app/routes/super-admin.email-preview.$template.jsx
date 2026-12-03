import { requireAdmin } from "../services/admin-auth.server";
import { EMAIL_TEMPLATES, renderSampleEmail } from "../services/email-templates";

export const loader = async ({ request, params }) => {
  requireAdmin(request);
  if (!Object.hasOwn(EMAIL_TEMPLATES, params.template)) return new Response("Not found", { status: 404 });
  return new Response(renderSampleEmail(params.template).html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
};
