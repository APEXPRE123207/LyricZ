import { lyricGroups } from "../catalogue.ts";

export const controls: Record<
  (typeof lyricGroups)[keyof typeof lyricGroups][number],
  string
> = {
  Record: "Grooves",
  "Magnetic Rose": "Particle density",
  "Native Design": "Scroll distance",
  "Native Design Money": "Ticker travel",
  "Native Design Map": "Camera travel",
  "Native Design Notifications": "Stack travel",
  Codestyle: "Cursor strength",
  "Codestyle Visual": "Trace density",
  Branches: "Twigs",
  Web: "Connections",
  Constellation: "Star density",
  Ship: "Perspective",
  Fisheye: "Curvature",
  Visual: "Ribbon height",
  "Fisheye Visual": "Lens depth",
  Wall: "Poster scale",
  Butter: "Soft glow",
  "Slot Machine": "Reel travel",
  Silk: "Wave height",
};
const parameters = [
  "font",
  "size",
  "weight",
  "letterSpacing",
  "lineSpacing",
  "alignment",
  "opacity",
  "color",
  "inactiveColor",
  "colorMode",
  "speed",
  "frequency",
] as const;

export type StyleDefinition = {
  id: string;
  displayName: string;
  category: keyof typeof lyricGroups | "Foundation";
  status: "available" | "planned";
  control?: string;
  customization: readonly (typeof parameters)[number][];
  layout: "three-line" | "overlay" | "deferred";
  animation: "playback-relative" | "decorative" | "deferred";
  wordTiming: "authentic" | "line-only" | "deferred";
  emoji: "inline" | "custom placement" | "unsupported" | "deferred";
  reducedMotion: "static" | "simplified" | "deferred";
  backend: "dom" | "canvas" | "webgl" | "deferred";
};

export const referenceStyle = {
  id: "reference",
  displayName: "Reference renderer",
  category: "Foundation",
  status: "available",
  customization: parameters,
  layout: "three-line",
  animation: "playback-relative",
  wordTiming: "authentic",
  emoji: "inline",
  reducedMotion: "static",
  backend: "dom",
} as const satisfies StyleDefinition;

export const productionStyles: readonly StyleDefinition[] = (
  Object.entries(lyricGroups) as Array<
    [keyof typeof lyricGroups, readonly (keyof typeof controls)[]]
  >
).flatMap(([category, styles]) =>
  styles.map((displayName) => ({
    ...referenceStyle,
    id: displayName.toLowerCase().replaceAll(" ", "-"),
    displayName,
    control: controls[displayName],
    category,
    status: "available",
    backend:
      category === "Magnetic"
        ? "webgl"
        : ["Branches", "Constellation", "Web", "Native Design Map"].includes(
              displayName,
            )
          ? "canvas"
          : "dom",
  })),
);

export const styleRegistry: readonly StyleDefinition[] = [
  referenceStyle,
  ...productionStyles,
];
