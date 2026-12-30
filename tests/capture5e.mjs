import fs from "node:fs";
import { build } from "esbuild";
import { lyricStyles } from "../src/app/catalogue.ts";
import { label } from "../src/app/lyrics-renderer/fixture.ts";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
const tmp = path.resolve("src-tauri/target/evidence5e");
const motion = process.env.MOTION === "1";
const dir = motion
  ? path.join(tmp, "motion")
  : path.resolve(
      "sample/Phase-5E",
      process.env.REVIEW
        ? "review"
        : process.env.CHECKPOINT
          ? "checkpoint"
          : process.env.FINAL
            ? "final"
            : "styles",
    );
fs.mkdirSync(tmp, { recursive: true });
fs.mkdirSync(dir, { recursive: true });
const bundle = await build({
  stdin: {
    contents:
      'import {show} from "./stage.jsx";show(document.getElementById("root"))',
    resolveDir: path.resolve("tests"),
    loader: "jsx",
  },
  jsx: "automatic",
  bundle: true,
  write: false,
  define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
});
const css = ["app", "visual", "lyrics", "stage"]
  .map((x) => fs.readFileSync("src/app/" + x + ".css", "utf8"))
  .join("\n");
const html = path.join(tmp, "index.html");
fs.writeFileSync(
  html,
  "<!doctype html><meta charset=utf-8><style>" +
    css +
    "</style><div id=root></div><script>" +
    bundle.outputFiles[0].text.replaceAll("</script", "<\\/script") +
    "</script>",
);
for (const i of motion
  ? ["grid"]
  : process.env.REVIEW
    ? [13]
    : process.env.CHECKPOINT
      ? [13, 2, 1, 15]
      : lyricStyles.keys()) {
  for (const time of motion
    ? process.env.RETAKE
      ? [8400]
      : Array.from({ length: 48 }, (_, i) => 4000 + i * 100)
    : process.env.CHECKPOINT
      ? [4270, 5570, 7680]
      : [i === 13 || i === 14 ? 4100 : i === 8 || i === 9 ? 7480 : 5520]) {
    const file = motion
      ? path.join(dir, time + (process.env.RETAKE ? "-retake" : "") + ".png")
      : path.join(
          dir,
          String(i + 1).padStart(2, "0") +
            "-" +
            label(lyricStyles[i]).replaceAll(" ", "-") +
            (process.env.CHECKPOINT ? "-" + time : "") +
            ".png",
        );
    if (fs.existsSync(file)) continue;
    const r = spawnSync(
      process.env["ProgramFiles(x86)"] +
        "/Microsoft/Edge/Application/msedge.exe",
      [
        "--headless",
        "--no-first-run",
        "--disable-background-networking",
        "--user-data-dir=" + tmp + "/profile",
        motion ? "--window-size=960,640" : "--window-size=1600,900",
        "--force-device-scale-factor=1",
        "--virtual-time-budget=1500",
        "--screenshot=" + file,
        pathToFileURL(html).href + "#" + i + ":" + time,
      ],
      { timeout: 60000, windowsHide: true },
    );
    if (!fs.existsSync(file))
      throw Error(r.error || r.stderr?.toString().slice(-500));
    console.log(i, time, fs.statSync(file).size);
  }
}
