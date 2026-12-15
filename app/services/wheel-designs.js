// Ready-made popup looks. Picking one sets the popup colors and recolors every slice.
export const WHEEL_DESIGNS = {
  black: {
    name: "Black",
    colors: { backgroundColor: "#0B0B0B", textColor: "#FFFFFF", primaryColor: "#FFFFFF", rimColor: "#FFFFFF" },
    slices: ["#FFFFFF", "#1F1F1F"],
  },
  white: {
    name: "White",
    colors: { backgroundColor: "#FFFFFF", textColor: "#111111", primaryColor: "#111111", rimColor: "#111111" },
    slices: ["#111111", "#EDEDED"],
  },
  colorful: {
    name: "Colorful",
    colors: { backgroundColor: "#FFFFFF", textColor: "#1C1B2E", primaryColor: "#1C1B2E", rimColor: "#FFFFFF" },
    slices: ["#FF7A66", "#FFC84A", "#5CCBA8", "#62B6F3", "#AE9BFA", "#FF9EC6"],
  },
  gold: {
    name: "Green and gold",
    colors: { backgroundColor: "#10241C", textColor: "#F5EEDB", primaryColor: "#D9B25F", rimColor: "#D9B25F" },
    slices: ["#D9B25F", "#1D3D30"],
  },
  rose: {
    name: "Rose",
    colors: { backgroundColor: "#F6E3DE", textColor: "#3B1518", primaryColor: "#8E2736", rimColor: "#8E2736" },
    slices: ["#8E2736", "#EDC3BC"],
  },
};

/** Design key meaning "take the colors and fonts from the store's theme". */
export const MATCH_STORE = "store";

export const sliceColor = (designKey, index) => {
  const slices = (WHEEL_DESIGNS[designKey] || WHEEL_DESIGNS.black).slices;
  return slices[index % slices.length];
};

export const DEFAULT_THEME = {
  title: "Spin to win a discount",
  subtitle: "Enter your email for a chance to win up to 20% off.",
  buttonText: "Spin the wheel",
  floatingLauncherText: "Spin to win",
  launcherSvg: "",
  requirePhone: false,
  gdprNotice: "By spinning, you agree to receive marketing updates.",
  design: "black",
  ...WHEEL_DESIGNS.black.colors,
  cornerRadius: 0,
  font: "store",
  overlayOpacity: 70,
  launcherPosition: "left",
};

// Campaigns saved before designs existed keep their own colors.
export const LEGACY_COLORS = {
  design: "custom",
  backgroundColor: "#FFFFFF",
  textColor: "#111111",
  primaryColor: "#4F46E5",
  rimColor: "#FFFFFF",
};

// Earlier multicolor looks. Each slice is paired by position with the Colorful slice that replaces it.
const OLD_LOOKS = [
  {
    designs: [undefined, "custom"],
    colors: { backgroundColor: "#FFFFFF", textColor: "#111111", primaryColor: "#4F46E5", rimColor: "#111111" },
    slices: ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#6B7280"],
  },
  {
    designs: ["colorful"],
    colors: { backgroundColor: "#FFDD33", textColor: "#17130A", primaryColor: "#17130A", rimColor: "#17130A" },
    slices: ["#E8372C", "#FF8A1F", "#0B8457", "#2456E6", "#FFFFFF", "#FF9EC4"],
  },
];

/**
 * Shows campaigns still on an old multicolor default in today's Colorful design.
 * Slices the merchant recolored leave the campaign untouched, and so does any other color they chose.
 */
export function refreshOldLook(theme, segments) {
  const upper = (color) => String(color || "").toUpperCase();
  const old = OLD_LOOKS.find(
    (look) => look.designs.includes(theme.design) && segments.length > 0 && segments.every((s) => look.slices.includes(upper(s.hexColor))),
  );
  if (!old) return { theme, segments };

  const { colors, slices } = WHEEL_DESIGNS.colorful;
  const isDefault = (key) => !theme[key] || upper(theme[key]) === old.colors[key];
  const refreshed = { ...theme, design: "colorful" };
  // The new text and button colors are only safe on the new background, not on one the merchant chose.
  if (isDefault("backgroundColor") || upper(theme.backgroundColor) === colors.backgroundColor) {
    refreshed.backgroundColor = colors.backgroundColor;
    if (isDefault("textColor")) refreshed.textColor = colors.textColor;
    if (isDefault("primaryColor")) refreshed.primaryColor = colors.primaryColor;
  }
  if (isDefault("rimColor")) refreshed.rimColor = refreshed.backgroundColor;
  return {
    theme: refreshed,
    segments: segments.map((s) => ({ ...s, hexColor: slices[old.slices.indexOf(upper(s.hexColor))] })),
  };
}

const DEFAULT_SLICES = [
  ["10% OFF", "PERCENTAGE", "10", 35],
  ["15% OFF", "PERCENTAGE", "15", 25],
  ["$5 OFF", "FIXED_AMOUNT", "5", 20],
  ["FREE SHIPPING", "FREE_SHIPPING", "0", 10],
  ["20% OFF", "PERCENTAGE", "20", 5],
  ["TRY AGAIN", "TRY_AGAIN", "0", 5],
];

/** Prisma data for a new campaign. */
export function newCampaignData(shopId, name) {
  return {
    shopId,
    name,
    type: "POPUP",
    status: "ACTIVE",
    isABTest: false,
    triggers: JSON.stringify({ exitIntent: true, scrollDepth: 50, timeDelay: 5, pageUrlRules: [], cartValueMin: 0 }),
    themeSettings: JSON.stringify(DEFAULT_THEME),
    segments: {
      create: DEFAULT_SLICES.map(([label, discountType, discountValue, winProbability], position) => ({
        label,
        discountType,
        discountValue,
        winProbability,
        hexColor: sliceColor("black", position),
        position,
      })),
    },
  };
}
