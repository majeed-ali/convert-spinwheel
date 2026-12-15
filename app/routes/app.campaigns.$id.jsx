import { useState } from "react";
import { useLoaderData, useSubmit, useNavigate, redirect } from "react-router";
import {
  Page,
  Card,
  Tabs,
  TextField,
  Select,
  Checkbox,
  RangeSlider,
  Button,
  Banner,
  BlockStack,
  InlineStack,
  Text,
  Badge,
  Grid,
  Box,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { DEFAULT_THEME, LEGACY_COLORS, MATCH_STORE, refreshOldLook, sliceColor } from "../services/wheel-designs";
import PopupPreview from "../components/popup-preview";
import { ColorField, DesignPicker } from "../components/design-fields";

function parseJsonField(value, fallback) {
  if (typeof value !== "string") {
    return value ?? fallback;
  }

  try {
    return JSON.parse(value || "{}");
  } catch (_error) {
    return fallback;
  }
}

export const loader = async ({ request, params }) => {
  const { session } = await authenticate.admin(request);
  const { id } = params;

  const campaign = await prisma.campaign.findFirst({
    where: { id, shop: { shopifyDomain: session.shop } },
    include: {
      segments: {
        orderBy: { position: "asc" },
      },
    },
  });

  if (!campaign) {
    throw new Response("Campaign Not Found", { status: 404 });
  }

  const triggers = parseJsonField(campaign.triggers, {});
  const look = refreshOldLook(parseJsonField(campaign.themeSettings, {}), campaign.segments);
  campaign.segments = look.segments;

  return JSON.parse(JSON.stringify({ campaign, triggers, themeSettings: look.theme }));
};

export const action = async ({ request, params }) => {
  const { session } = await authenticate.admin(request);
  const { id } = params;
  const formData = await request.formData();

  const owned = await prisma.campaign.findFirst({
    where: { id, shop: { shopifyDomain: session.shop } },
    select: { id: true },
  });
  if (!owned) throw new Response("Campaign Not Found", { status: 404 });

  const name = formData.get("name");
  const type = formData.get("type");
  const status = formData.get("status");
  const triggersJson = formData.get("triggers");
  const themeSettingsJson = formData.get("themeSettings");
  const segmentsJson = formData.get("segments");

  const segmentsData = JSON.parse(segmentsJson || "[]");

  // Delete existing segments & recreate with customCode field
  await prisma.$transaction([
    prisma.campaign.update({
      where: { id },
      data: {
        name,
        type,
        status,
        triggers: triggersJson,
        themeSettings: themeSettingsJson,
      },
    }),
    prisma.wheelSegment.deleteMany({ where: { campaignId: id } }),
    prisma.wheelSegment.createMany({
      data: segmentsData.map((seg, idx) => ({
        campaignId: id,
        label: seg.label || `Slice ${idx + 1}`,
        discountType: seg.discountType || "PERCENTAGE",
        discountValue: seg.discountValue || "10",
        customCode: seg.customCode ? seg.customCode.trim() : "",
        winProbability: parseFloat(seg.winProbability) || 10,
        hexColor: seg.hexColor || "#3B82F6",
        position: idx,
      })),
    }),
  ]);

  return Response.json({ success: true, message: "Campaign saved successfully!" });
};

export default function VisualWheelBuilder() {
  const { campaign, triggers: initialTriggers, themeSettings: initialTheme } = useLoaderData();
  const submit = useSubmit();
  const navigate = useNavigate();

  const [selectedTab, setSelectedTab] = useState(0);
  const [name, setName] = useState(campaign.name);
  const [type, setType] = useState(campaign.type);
  const [status, setStatus] = useState(campaign.status);

  // Segments State with customCode
  const [segments, setSegments] = useState(
    campaign.segments.length > 0
      ? campaign.segments
      : [
          { label: "10% OFF", discountType: "PERCENTAGE", discountValue: "10", customCode: "", winProbability: 40, hexColor: "#EF4444" },
          { label: "$5 OFF", discountType: "FIXED_AMOUNT", discountValue: "5", customCode: "", winProbability: 30, hexColor: "#3B82F6" },
          { label: "FREE SHIPPING", discountType: "FREE_SHIPPING", discountValue: "0", customCode: "", winProbability: 20, hexColor: "#10B981" },
          { label: "TRY AGAIN", discountType: "TRY_AGAIN", discountValue: "0", customCode: "", winProbability: 10, hexColor: "#6B7280" },
        ]
  );

  // Triggers State
  const [triggers, setTriggers] = useState({
    exitIntent: initialTriggers.exitIntent ?? true,
    scrollDepth: initialTriggers.scrollDepth ?? 50,
    timeDelay: initialTriggers.timeDelay ?? 5,
    recurrenceInterval: initialTriggers.recurrenceInterval ?? 15,
    pageUrlRules: initialTriggers.pageUrlRules ?? "",
    cartValueMin: initialTriggers.cartValueMin ?? 0,
  });

  // Appearance Settings
  const [theme, setTheme] = useState({
    ...DEFAULT_THEME,
    ...(initialTheme.design ? {} : LEGACY_COLORS),
    ...initialTheme,
  });
  const updateTheme = (changes) => setTheme((current) => ({ ...current, ...changes }));
  const matchesStore = theme.design === MATCH_STORE;

  const handleDesign = (key, colors) => {
    updateTheme({ design: key, ...colors });
    if (key !== MATCH_STORE) {
      setSegments((current) => current.map((seg, idx) => ({ ...seg, hexColor: sliceColor(key, idx) })));
    }
  };

  // Total probability check
  const totalProbability = segments.reduce((sum, s) => sum + (parseFloat(s.winProbability) || 0), 0);
  const isProbabilityValid = Math.abs(totalProbability - 100) < 0.1;

  const handleAddSegment = () => {
    if (segments.length >= 12) return;
    setSegments([
      ...segments,
      {
        label: `Reward ${segments.length + 1}`,
        discountType: "PERCENTAGE",
        discountValue: "10",
        customCode: "",
        winProbability: 0,
        hexColor: sliceColor(theme.design, segments.length),
      },
    ]);
  };

  const handleRemoveSegment = (index) => {
    if (segments.length <= 4) return;
    setSegments(segments.filter((_, idx) => idx !== index));
  };

  const handleSegmentChange = (index, field, value) => {
    const updated = [...segments];
    updated[index][field] = value;
    setSegments(updated);
  };

  const handleSave = () => {
    const formData = new FormData();
    formData.append("name", name);
    formData.append("type", type);
    formData.append("status", status);
    formData.append("triggers", JSON.stringify(triggers));
    formData.append("themeSettings", JSON.stringify(theme));
    formData.append("segments", JSON.stringify(segments));

    submit(formData, { method: "post" });
  };

  const tabs = [
    { id: "slices", content: "Wheel Slices & Coupon Codes (4-12)" },
    { id: "triggers", content: "Smart Triggers & Rules" },
    { id: "appearance", content: "Design" },
    { id: "copy", content: "Text" },
  ];

  return (
    <Page
      fullWidth
      title={`Visual Wheel Builder: ${name}`}
      backAction={{ content: "Campaigns", onAction: () => navigate("/app/campaigns") }}
      primaryAction={{
        content: "Save Campaign",
        onAction: handleSave,
        disabled: !isProbabilityValid,
      }}
    >
      <BlockStack gap="500">
        {!isProbabilityValid && (
          <Banner title="Invalid Total Probability" status="warning">
            <p>
              The sum of win probabilities across all slices must equal <strong>100%</strong>. Currently: <strong>{totalProbability.toFixed(1)}%</strong>
            </p>
          </Banner>
        )}

        <div className="cs-editor">
          <style>{`
            .cs-editor { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); }
            @media (min-width: 1000px) {
              .cs-editor { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
              .cs-editor-preview { position: sticky; top: 16px; }
            }
          `}</style>
          <div className="cs-editor-preview">
            <Card>
              <PopupPreview type={type} theme={theme} segments={segments} />
            </Card>
          </div>

          <div>
            <Card padding="0">
              <Tabs tabs={tabs} selected={selectedTab} onSelect={setSelectedTab}>
                <Box padding="500">
                  {selectedTab === 0 && (
                    <BlockStack gap="400">
                      <InlineStack align="space-between" blockAlign="center">
                        <Text variant="headingMd">Configure Wheel Slices & Discounts ({segments.length}/12)</Text>
                        <Button onClick={handleAddSegment} disabled={segments.length >= 12}>
                          + Add Slice
                        </Button>
                      </InlineStack>

                      {segments.map((seg, idx) => (
                        <Card key={idx} padding="400" background="bg-surface-secondary">
                          <BlockStack gap="300">
                            <InlineStack align="space-between">
                              <Badge>Slice #{idx + 1}</Badge>
                              {segments.length > 4 && (
                                <Button size="slim" tone="critical" onClick={() => handleRemoveSegment(idx)}>
                                  Remove
                                </Button>
                              )}
                            </InlineStack>

                            <Grid>
                              <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                <TextField
                                  label="Slice Label"
                                  value={seg.label}
                                  onChange={(val) => handleSegmentChange(idx, "label", val)}
                                  autoComplete="off"
                                />
                              </Grid.Cell>

                              <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                <Select
                                  label="Discount Type"
                                  options={[
                                    { label: "Percentage OFF", value: "PERCENTAGE" },
                                    { label: "Fixed Amount OFF", value: "FIXED_AMOUNT" },
                                    { label: "Free Shipping", value: "FREE_SHIPPING" },
                                    { label: "No Luck / Try Again", value: "TRY_AGAIN" },
                                  ]}
                                  value={seg.discountType}
                                  onChange={(val) => handleSegmentChange(idx, "discountType", val)}
                                />
                              </Grid.Cell>

                              <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                <TextField
                                  label="Discount Value (% or $)"
                                  value={seg.discountValue}
                                  onChange={(val) => handleSegmentChange(idx, "discountValue", val)}
                                  disabled={seg.discountType === "FREE_SHIPPING" || seg.discountType === "TRY_AGAIN"}
                                  autoComplete="off"
                                />
                              </Grid.Cell>

                              <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 12, lg: 12, xl: 12 }}>
                                <TextField
                                  label="Custom Coupon Code / Code Prefix (Optional)"
                                  value={seg.customCode || ""}
                                  onChange={(val) => handleSegmentChange(idx, "customCode", val)}
                                  placeholder="e.g. SAVE20 or WELCOME10 (Leave blank to generate unique single-use code)"
                                  helpText="If a custom coupon code is entered (e.g. SAVE20), winning customers will receive that exact code. If left blank, a unique single-use code is automatically generated in Shopify."
                                  autoComplete="off"
                                  disabled={seg.discountType === "TRY_AGAIN"}
                                />
                              </Grid.Cell>

                              <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                                <TextField
                                  label="Win Probability (%)"
                                  type="number"
                                  value={String(seg.winProbability)}
                                  onChange={(val) => handleSegmentChange(idx, "winProbability", val)}
                                  autoComplete="off"
                                />
                              </Grid.Cell>

                              <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                                <ColorField
                                  label="Color"
                                  value={seg.hexColor}
                                  onChange={(val) => handleSegmentChange(idx, "hexColor", val)}
                                  disabled={matchesStore}
                                  helpText={matchesStore ? "Taken from your store's theme" : undefined}
                                />
                              </Grid.Cell>
                            </Grid>
                          </BlockStack>
                        </Card>
                      ))}
                    </BlockStack>
                  )}

                  {selectedTab === 1 && (
                    <BlockStack gap="400">
                      <Text variant="headingMd">Smart Trigger & Targeting Rules</Text>

                      <Card padding="400">
                        <BlockStack gap="300">
                          <Checkbox
                            label="Exit Intent Trigger (Triggers when desktop cursor leaves viewport)"
                            checked={triggers.exitIntent}
                            onChange={(val) => setTriggers({ ...triggers, exitIntent: val })}
                          />

                          <TextField
                            label="Scroll Depth Threshold (%)"
                            type="number"
                            value={String(triggers.scrollDepth)}
                            onChange={(val) => setTriggers({ ...triggers, scrollDepth: parseInt(val) || 0 })}
                            helpText="Triggers popup when visitor scrolls X% of page height."
                            autoComplete="off"
                          />

                          <TextField
                            label="Time Delay (seconds)"
                            type="number"
                            value={String(triggers.timeDelay)}
                            onChange={(val) => setTriggers({ ...triggers, timeDelay: parseInt(val) || 0 })}
                            helpText="Seconds to wait before displaying the wheel popup."
                            autoComplete="off"
                          />

                          <TextField
                            label="Minimum Cart Value ($)"
                            type="number"
                            value={String(triggers.cartValueMin)}
                            onChange={(val) => setTriggers({ ...triggers, cartValueMin: parseFloat(val) || 0 })}
                            helpText="Only show wheel if cart total meets or exceeds this amount."
                            autoComplete="off"
                          />

                          <TextField
                            label="Spin Recurrence Interval (minutes after opt-in)"
                            type="number"
                            value={String(triggers.recurrenceInterval ?? 15)}
                            onChange={(val) => setTriggers({ ...triggers, recurrenceInterval: parseInt(val) || 0 })}
                            helpText="Once a customer submits an email, hide the popup for this many minutes (Default: 15 mins). If 0, the popup will show on every reload."
                            autoComplete="off"
                          />
                        </BlockStack>
                      </Card>
                    </BlockStack>
                  )}

                  {selectedTab === 2 && (
                    <BlockStack gap="500">
                      <BlockStack gap="300">
                        <Text variant="headingMd" as="h2">Choose a design</Text>
                        <DesignPicker value={theme.design} onChange={handleDesign} />
                        {matchesStore && (
                          <Text as="p" tone="subdued">
                            The popup takes its colors and fonts from your theme when it opens on your store. The preview uses plain black and white.
                          </Text>
                        )}
                      </BlockStack>

                      <BlockStack gap="300">
                        <Text variant="headingMd" as="h2">Customize</Text>
                        {!matchesStore && (
                          <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                            <ColorField label="Background" value={theme.backgroundColor} onChange={(val) => updateTheme({ backgroundColor: val })} />
                            <ColorField label="Text" value={theme.textColor} onChange={(val) => updateTheme({ textColor: val })} />
                            <ColorField label="Buttons" value={theme.primaryColor} onChange={(val) => updateTheme({ primaryColor: val })} />
                            <ColorField label="Wheel border" value={theme.rimColor} onChange={(val) => updateTheme({ rimColor: val })} />
                          </div>
                        )}
                        <RangeSlider
                          label="Corner rounding"
                          min={0}
                          max={24}
                          value={theme.cornerRadius}
                          onChange={(val) => updateTheme({ cornerRadius: val })}
                          suffix={theme.cornerRadius === 0 ? "Sharp" : `${theme.cornerRadius}px`}
                        />
                        <RangeSlider
                          label="Darkness behind the popup"
                          min={0}
                          max={95}
                          step={5}
                          value={theme.overlayOpacity}
                          onChange={(val) => updateTheme({ overlayOpacity: val })}
                          suffix={`${theme.overlayOpacity}%`}
                        />
                        <Select
                          label="Font"
                          options={[
                            { label: "Same as my store", value: "store" },
                            { label: "Sans serif (Helvetica)", value: "sans" },
                            { label: "Serif (Georgia)", value: "serif" },
                          ]}
                          value={theme.font}
                          onChange={(val) => updateTheme({ font: val })}
                        />
                        <Select
                          label="Floating button position"
                          options={[
                            { label: "Bottom left", value: "left" },
                            { label: "Bottom right", value: "right" },
                          ]}
                          value={theme.launcherPosition}
                          onChange={(val) => updateTheme({ launcherPosition: val })}
                        />
                        <Select
                          label="Display Mode"
                          options={[
                            { label: "Center Overlay Modal Pop-Up", value: "POPUP" },
                            { label: "Embedded Inline Wheel (App Block)", value: "EMBED" },
                            { label: "Slide-In Side Drawer (Half-Screen Left-to-Right)", value: "SLIDE_IN" },
                          ]}
                          value={type}
                          onChange={setType}
                        />
                      </BlockStack>
                    </BlockStack>
                  )}

                  {selectedTab === 3 && (
                    <BlockStack gap="400">
                      <TextField
                        label="Campaign Title"
                        value={theme.title}
                        onChange={(val) => setTheme({ ...theme, title: val })}
                        autoComplete="off"
                      />

                      <TextField
                        label="Subtitle / Description"
                        value={theme.subtitle}
                        onChange={(val) => setTheme({ ...theme, subtitle: val })}
                        autoComplete="off"
                      />

                      <TextField
                        label="Spin Button Text"
                        value={theme.buttonText}
                        onChange={(val) => setTheme({ ...theme, buttonText: val })}
                        autoComplete="off"
                      />

                      <TextField
                        label="Floating Launcher Button Text"
                        value={theme.floatingLauncherText}
                        onChange={(val) => setTheme({ ...theme, floatingLauncherText: val })}
                        autoComplete="off"
                      />

                      <TextField
                        label="Consent Text"
                        value={theme.gdprNotice}
                        onChange={(val) => setTheme({ ...theme, gdprNotice: val })}
                        autoComplete="off"
                      />

                      <TextField
                        label="Custom Launcher Icon SVG Code (Optional)"
                        value={theme.launcherSvg || ""}
                        onChange={(val) => setTheme({ ...theme, launcherSvg: val })}
                        placeholder='<svg viewBox="0 0 24 24" width="20" height="20">...</svg>'
                        helpText="Paste your own custom SVG code here to display your custom icon on the floating launcher button."
                        multiline={3}
                        autoComplete="off"
                      />

                      <Checkbox
                        label="Require Phone Number (SMS Lead Collection)"
                        checked={theme.requirePhone}
                        onChange={(val) => setTheme({ ...theme, requirePhone: val })}
                      />
                    </BlockStack>
                  )}
                </Box>
              </Tabs>
            </Card>
          </div>
        </div>
      </BlockStack>
    </Page>
  );
}
