import { useStageOptions, updateStage, rates } from "./lyrics-renderer/options";
import { Demo } from "./Demo";
import { NightSky } from "./lyrics-renderer/NightSky";
import { label } from "./lyrics-renderer/fixture";
import { useState, type ReactNode } from "react";
import { lyricStyles } from "./catalogue";
import {
  alignments,
  iconStyle,
  wordFrequency,
  frequencies,
  colorModes as lyricColorModes,
  type Alignment,
  type EmojiFrequency,
  type LyricColorMode,
} from "./lyricAppearance";
import { productionStyles, controls } from "./lyrics-renderer/registry";
import { fonts, motionModes, type Settings } from "./settings";
import { Choices, Color, Panel, Range, Select, Toggle } from "./ui";

const groups = [
  "All",
  "Kinetic Type",
  "Motion Scenes",
  "Magnetic",
  "Native Design",
] as const;
export function LyricsStudio({
  preview,
  value,
  motion,
  changeMotion,
  change,
}: {
  preview: ReactNode;
  value: Settings["lyrics"];
  motion: Settings["motion"];
  changeMotion: (value: Settings["motion"]) => void;
  change: (value: Settings["lyrics"]) => void;
}) {
  const options = useStageOptions();
  const [demo, setDemo] = useState(true);
  const [query, search] = useState("");
  const [filter, setFilter] = useState<(typeof groups)[number]>("All");
  const styles = productionStyles
    .filter(
      (style) =>
        (filter === "All" || style.category === filter) &&
        label(style.displayName)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .map((style) => style.displayName as (typeof lyricStyles)[number]);
  const patch = (values: Partial<Settings["lyrics"]>) =>
    change({ ...value, ...values });
  const frequency =
    frequencies.find((item) => item.toLowerCase() === value.frequency) ?? "Off";
  const alignment =
    alignments.find((item) => item.toLowerCase() === value.alignment) ??
    "Center";
  const colorMode =
    lyricColorModes.find((item) => item.toLowerCase() === value.colorMode) ??
    "Album";
  return (
    <>
      <div className="studio-top">
        <div className="stage-browser">
          <Panel className="preview lyrics-preview">
            <div className="preview-label">
              <span>{label(value.style)}</span>
              <button onClick={() => setDemo(!demo)}>
                {demo ? "Use live lyrics" : "Use demo lyrics"}
              </button>
            </div>
            <div className="sample">
              {value.style === "Constellation" && (
                <NightSky density={value.amounts.Constellation ?? 60} />
              )}
              {demo ? (
                <Demo
                  appearance={{
                    ...value,
                    frequency: wordFrequency(value),
                    amount: value.amounts[value.style] ?? 60,
                    reduced: motion === "Reduced",
                  }}
                />
              ) : (
                preview
              )}
            </div>
            <span className="preview-foot">
              {demo ? "Paper Harbour / Timed studio demo" : "Live playback"}
            </span>
          </Panel>
          <Panel title="Type collection">
            <input
              type="search"
              className="style-search"
              placeholder="Find a style"
              aria-label="Find a style"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {!styles.length && <p>No matching styles in this category.</p>}
            <Range
              label={controls[value.style] ?? "Intensity"}
              min={10}
              max={100}
              value={value.amounts[value.style] ?? 60}
              onChange={(amount) =>
                patch({ amounts: { ...value.amounts, [value.style]: amount } })
              }
            />
            {value.style === "Constellation" && (
              <p className="media-note">
                More stars fill the night sky and brighten the sparkle at each
                word.
              </p>
            )}
            <Choices
              label="Lyric categories"
              values={groups}
              value={filter}
              onChange={setFilter}
            />
            <Choices
              label="Available lyric styles"
              values={styles.map(label)}
              value={label(value.style)}
              onChange={(name) =>
                patch({ style: styles.find((s) => label(s) === name)! })
              }
            />
          </Panel>
        </div>
        <Panel title="Text and motion" className="controls">
          {iconStyle(value.style) ? (
            <Toggle
              label="Icons for matched words"
              checked={value.styleIcons}
              onChange={(styleIcons) => patch({ styleIcons })}
            />
          ) : (
            <Select
              label="Emoji frequency"
              options={frequencies}
              value={frequency}
              onChange={(name) =>
                patch({ frequency: name.toLowerCase() as EmojiFrequency })
              }
            />
          )}
          <Select
            label="Font"
            value={value.font}
            options={fonts}
            onChange={(font) => patch({ font })}
          />
          <Range
            label="Text size"
            min={16}
            max={72}
            unit=" px"
            value={value.size}
            onChange={(size) => patch({ size })}
          />
          <Range
            label="Font weight"
            min={300}
            max={900}
            step={10}
            unit=""
            value={value.weight}
            onChange={(weight) => patch({ weight })}
          />
          <Range
            label="Letter spacing"
            min={-80}
            max={180}
            step={5}
            unit=" ‰ em"
            value={value.letterSpacing}
            onChange={(letterSpacing) => patch({ letterSpacing })}
          />
          <Range
            label="Line spacing"
            min={105}
            max={190}
            step={1}
            value={value.lineSpacing}
            onChange={(lineSpacing) => patch({ lineSpacing })}
          />
          <Select
            label="Text alignment"
            options={alignments}
            value={alignment}
            onChange={(name) =>
              patch({ alignment: name.toLowerCase() as Alignment })
            }
          />
          <Range
            label="Text opacity"
            min={10}
            max={100}
            value={value.opacity}
            onChange={(opacity) => patch({ opacity })}
          />
          <Select
            label="Lyric colors"
            options={lyricColorModes}
            value={colorMode}
            onChange={(name) =>
              patch({ colorMode: name.toLowerCase() as LyricColorMode })
            }
          />
          {value.colorMode === "custom" && (
            <>
              <Color
                label="Primary text"
                value={value.color}
                onChange={(color) => patch({ color })}
              />
              <Color
                label="Active word"
                value={options.active}
                onChange={(active) => updateStage({ active })}
              />
              <Color
                label="Inactive lyric color"
                value={value.inactiveColor}
                onChange={(inactiveColor) => patch({ inactiveColor })}
              />
            </>
          )}
          <Range
            label="Vertical position"
            min={-12}
            max={12}
            value={options.vertical}
            onChange={(vertical) => updateStage({ vertical })}
          />
          <Select
            label="Animation limit"
            options={rates}
            value={options.rate}
            onChange={(rate) => updateStage({ rate })}
          />
          <Toggle
            label="Demo on visual windows when no track is playing"
            checked={options.offline}
            onChange={(offline) => updateStage({ offline })}
          />
          <Range
            label="Animation speed"
            min={50}
            max={200}
            value={value.speed}
            onChange={(speed) => patch({ speed })}
          />
          <Select
            label="Reduced motion"
            options={motionModes}
            value={motion}
            onChange={changeMotion}
          />
        </Panel>
      </div>
    </>
  );
}
