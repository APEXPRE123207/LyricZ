export const frequencies = ["Off", "Low", "Medium", "High"] as const;
export const alignments = ["Start", "Center", "End"] as const;
export const colorModes = ["Album", "Custom"] as const;

export type EmojiFrequency = "off" | "low" | "medium" | "high" | "every";
export function iconStyle(style: string) {
  return [
    "Silk",
    "Codestyle Visual",
    "Visual",
    "Fisheye Visual",
    "Butter",
    "Slot Machine",
  ].includes(style);
}
export function wordFrequency(value: {
  style: string;
  styleIcons: boolean;
  frequency: EmojiFrequency;
}): EmojiFrequency {
  return iconStyle(value.style)
    ? value.styleIcons
      ? "every"
      : "off"
    : value.frequency;
}
export type Alignment = "start" | "center" | "end";
export type LyricColorMode = "album" | "custom";

export type Appearance = {
  style: string;
  amount: number;
  frequency: EmojiFrequency;
  font: string;
  size: number;
  weight: number;
  letterSpacing: number;
  lineSpacing: number;
  alignment: Alignment;
  opacity: number;
  color: string;
  inactiveColor: string;
  colorMode: LyricColorMode;
  speed: number;
  reduced: boolean;
};

export const defaultAppearance: Appearance = {
  style: "Ship",
  amount: 60,
  frequency: "off",
  font: "System sans",
  size: 32,
  weight: 680,
  letterSpacing: -25,
  lineSpacing: 116,
  alignment: "center",
  opacity: 100,
  color: "#ffffff",
  inactiveColor: "#dedee6",
  colorMode: "album",
  speed: 100,
  reduced: false,
};

const fontStacks: Record<string, string> = {
  "System sans": '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
  Georgia: 'Georgia, "Times New Roman", serif',
  Consolas: 'Consolas, "Cascadia Mono", monospace',
};

export function lyricFont(font: string): string {
  return fontStacks[font] ?? fontStacks["System sans"];
}
