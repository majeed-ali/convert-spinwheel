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
    colors: { backgroundColor: "#FFDD33", textColor: "#17130A", primaryColor: "#17130A", rimColor: "#17130A" },
    slices: ["#E8372C", "#FFFFFF", "#2456E6", "#FF9EC4", "#0B8457", "#FF8A1F"],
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
  rimColor: "#111111",
};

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
