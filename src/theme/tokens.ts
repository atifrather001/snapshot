// Design tokens taken from the shipped Snapshot bundle:
//  - Assets.car colour "snapshot_product_color" = rgb(8,122,203) => #087ACC
//  - Starter.snagtheme ThemeColors = #E80808, #60C447, #199CF4, #FBDF1B
//  - Resources/Fonts (OFL families shipped with the app): Montserrat,
//    Barlow Condensed, Noto Sans/Serif, Caveat, Cormorant Infant
export const brand = {
  blue: "#087ACC",
  blueHover: "#0A6BB0",
  bluePressed: "#085E9C",
  blueTint: "#E8F2FB",
  blueSoft: "#CFE5F7",
} as const;

export const themeColors = ["#E80808", "#60C447", "#199CF4", "#FBDF1B"] as const;

export const quickStyles = [
  "#FF594B", "#77369A", "#087ACC", "#60C447",
  "#FBDF1B", "#F58A1F", "#252B33", "#FFFFFF",
] as const;

export const ui = {
  window: "#F4F6F8",
  chrome: "#FBFCFD",
  panel: "#FFFFFF",
  canvas: "#2B3138",
  canvasDeep: "#22272D",
  rail: "#F7F9FB",
  border: "#E2E7EC",
  borderStrong: "#CBD3DB",
  text: "#1F242B",
  textMuted: "#6B7480",
  textFaint: "#98A2AD",
  shadow: "0 1px 2px rgba(20,28,38,.06), 0 8px 24px rgba(20,28,38,.08)",
  shadowLg: "0 18px 60px rgba(16,24,34,.18)",
} as const;

export const fonts = {
  ui: '"Montserrat", "Helvetica Neue", Arial, sans-serif',
  display: '"Barlow Condensed", "Montserrat", sans-serif',
  canvas: '"Noto Sans", "Helvetica Neue", Arial, sans-serif',
} as const;

export const canvasFonts = [
  "Noto Sans",
  "Montserrat",
  "Barlow Condensed",
  "Noto Serif",
  "Caveat",
  "Cormorant Infant",
] as const;
