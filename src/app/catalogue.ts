export const lyricGroups = {
  "Kinetic Type": [
    "Ship",
    "Fisheye",
    "Visual",
    "Fisheye Visual",
    "Wall",
    "Butter",
    "Slot Machine",
    "Silk",
  ],
  "Motion Scenes": [
    "Codestyle",
    "Codestyle Visual",
    "Branches",
    "Web",
    "Constellation",
  ],
  Magnetic: ["Record", "Magnetic Rose"],
  "Native Design": [
    "Native Design",
    "Native Design Money",
    "Native Design Map",
    "Native Design Notifications",
  ],
} as const;

export const lyricStyles = Object.values(lyricGroups).flat();
export const artworkStyles = [
  "Original",
  "Microdots",
  "Codestyle",
  "Headliner",
  "Stitch",
  "Pixel Art",
  "Halftone",
  "Point Cloud",
  "Liquid",
  "Mosaic",
] as const;
export const lightingEffects = [
  "Ambient Glow",
  "Bass Pulse",
  "Fluid Wave",
  "Spectrum Edge",
  "Orbit",
  "Aurora",
  "Beat Ripple",
  "Minimal Rim",
] as const;
export const modules = ["Lyrics", "Lighting", "Artwork"] as const;
