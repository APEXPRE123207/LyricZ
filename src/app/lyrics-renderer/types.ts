import type { ComponentType } from "react";
import type { Annotation, Line, LyricsDocument } from "../../platform/lyrics";
import type { Palette } from "../../platform/media";
import type { Appearance } from "../lyricAppearance";
import type { Frame } from "./timeline";
import type { StyleDefinition } from "./registry";

export type RendererProps = {
  document: LyricsDocument;
  appearance: Appearance;
  palette?: Palette;
  viewport: { width: number; height: number };
  reduced: boolean;
  timingAvailable: boolean;
  annotations: ReadonlyMap<number, readonly Annotation[]>;
  previous?: Line;
  current?: Line;
  next?: Line;
  activeWord: number;
  sample: (now: number) => Frame;
  compact: boolean;
};

export type Renderer = {
  definition: StyleDefinition;
  render: ComponentType<RendererProps>;
};
