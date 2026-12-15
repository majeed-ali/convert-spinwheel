import { useEffect, useState } from "react";
import { useFetcher, useNavigate } from "react-router";
import { Badge, BlockStack, Button, Card, InlineStack, Select, Text } from "@shopify/polaris";
import { MATCH_STORE, WHEEL_DESIGNS, refreshOldLook } from "../services/wheel-designs";

function parseTheme(campaign) {
  try {
    return refreshOldLook(JSON.parse(campaign?.themeSettings || "{}"), campaign?.segments || []).theme;
  } catch (_error) {
    return {};
  }
}

// A small drawing of the popup in the design's own colors.
function Thumbnail({ design }) {
  const frame = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "18px",
    height: "150px",
    padding: "0 16px",
    border: "1px solid #D4D4D4",
  };

  if (!design) {
    return (
      <div style={{ ...frame, background: "#FFFFFF", textAlign: "center" }}>
        <Text as="span" tone="subdued">Copies the colors and fonts of your store automatically</Text>
      </div>
    );
  }

  const { colors, slices } = design;
  const wedges = Array.from({ length: 6 }, (_, i) => `${slices[i % slices.length]} ${i * 60}deg ${(i + 1) * 60}deg`);
  const bar = (width, height, background, opacity = 1) => <span style={{ display: "block", width, height, background, opacity }} />;

  return (
    <div aria-hidden="true" style={{ ...frame, background: colors.backgroundColor }}>
      <span
        style={{
          flex: "none",
          width: "100px",
          height: "100px",
          borderRadius: "50%",
          border: `3px solid ${colors.rimColor}`,
          background: `conic-gradient(${wedges.join(",")})`,
        }}
      />
      <span style={{ display: "grid", gap: "8px" }}>
        <span style={{ color: colors.textColor, fontSize: "15px", fontWeight: 700, lineHeight: 1.2 }}>Spin to win</span>
        {bar("84px", "4px", colors.textColor, 0.5)}
        {bar("84px", "20px", colors.primaryColor)}
      </span>
    </div>
  );
}

export default function DesignGallery({ campaigns }) {
  const fetcher = useFetcher();
  const navigate = useNavigate();
  // Live campaigns first, so a click changes what visitors see.
  const sorted = [...campaigns].sort((a, b) => (b.status === "ACTIVE") - (a.status === "ACTIVE"));
  const [picked, setPicked] = useState(null);
  const campaign = sorted.find((c) => c.id === picked) || sorted[0];
  const current = parseTheme(campaign).design;
  const saving = fetcher.state !== "idle" ? fetcher.formData?.get("design") : null;

  useEffect(() => {
    if (fetcher.data?.designMessage) window.shopify?.toast?.show(fetcher.data.designMessage, { isError: fetcher.data.ok === false });
  }, [fetcher.data]);

  const designs = [[MATCH_STORE, { name: "Match my store" }], ...Object.entries(WHEEL_DESIGNS)];

  return (
    <Card padding="500">
      <BlockStack gap="400">
        <InlineStack align="space-between" blockAlign="end" gap="300">
          <BlockStack gap="100">
            <Text variant="headingLg" as="h2">Spin wheel designs</Text>
            <Text as="p" tone="subdued">Pick a look for your wheel. Your text, prizes and win chances stay the same.</Text>
          </BlockStack>
          <InlineStack gap="300" blockAlign="end">
            {sorted.length > 1 && (
              <Select
                label="Campaign"
                options={sorted.map((c) => ({ label: c.status === "ACTIVE" ? c.name : `${c.name} (draft)`, value: c.id }))}
                value={campaign.id}
                onChange={setPicked}
              />
            )}
            {campaign && <Button onClick={() => navigate(`/app/campaigns/${campaign.id}`)}>Customize</Button>}
          </InlineStack>
        </InlineStack>

        <div style={{ display: "grid", gap: "24px 20px", gridTemplateColumns: "repeat(auto-fill, minmax(min(250px, 100%), 1fr))" }}>
          {designs.map(([key, design]) => (
            <BlockStack key={key} gap="200">
              <Thumbnail design={key === MATCH_STORE ? null : design} />
              <InlineStack align="space-between" blockAlign="center">
                <Text as="h3" variant="headingSm">{design.name}</Text>
                {current === key ? (
                  <Badge tone="success">In use</Badge>
                ) : (
                  <Button
                    size="slim"
                    accessibilityLabel={`Use the ${design.name} design`}
                    loading={saving === key}
                    disabled={Boolean(saving)}
                    onClick={() =>
                      fetcher.submit({ intent: "applyDesign", design: key, campaignId: campaign?.id || "" }, { method: "post" })
                    }
                  >
                    Use design
                  </Button>
                )}
              </InlineStack>
            </BlockStack>
          ))}
        </div>
      </BlockStack>
    </Card>
  );
}
