// Plays runs back one after another, as if watching the machine live.

import {
  byId, element, hideTooltip, percent, results, seconds, showTooltip,
} from "./results.js";

const PAUSE_BETWEEN_RUNS_MS = 1000;
const MAX_FRAME_SECONDS = 0.25; // so a replay waits, not skips, while its tab is hidden
const CHART_HEIGHT = 380;
const MARGIN = { top: 40, right: 12, bottom: 40, left: 76 };

let runs = [];
let current = null; // run on the chart
let shown = 0; // number of its segments drawn so far
let session = 0; // increases on every start and stop, which ends the replay before it
let playing = false;

// ---------- Chart ----------

const scales = {
  linear: (value) => value,
  compressed: (value) => Math.sign(value) * Math.log10(1 + Math.abs(value)),
};

function niceStep(range) {
  const rough = range / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].find((factor) => factor * power >= rough) * power;
}

function axisTicks(low, high, scaleName) {
  if (scaleName === "compressed") {
    return [-10000, -1000, -100, -10, 0, 10, 100, 1000, 10000, 100000].filter(
      (tick) => tick >= low && tick <= high
    );
  }
  const step = niceStep(high - low);
  const ticks = [];
  for (let i = Math.ceil(low / step); i * step <= high; i++) ticks.push(i * step || 0); // || 0 turns -0 into 0
  return ticks;
}

const anomalousCount = () => current.flags.slice(0, shown).filter(Boolean).length;
const shareSoFar = () => (shown ? anomalousCount() / shown : 0);

export function drawChart() {
  const canvas = byId("replay-chart");
  const width = canvas.clientWidth;
  if (!current || width === 0) return;

  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(CHART_HEIGHT * ratio);
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);

  const styles = getComputedStyle(document.documentElement);
  const color = (name) => styles.getPropertyValue(name).trim();
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;

  // Fit the vertical scale to every bar shown so far, so no bar is ever cut off
  const scaleName = byId("replay-scale").value;
  const scale = scales[scaleName];
  const values = current.scores.slice(0, shown);
  const low = Math.min(-1, ...values);
  const high = Math.max(1, ...values);
  const y = (value) =>
    MARGIN.top + ((scale(high) - scale(value)) / (scale(high) - scale(low))) * plotHeight;

  context.fillStyle = color("--surface");
  context.fillRect(0, 0, width, CHART_HEIGHT);

  // Part of the image too, so a saved chart shows which run it is
  context.font = "600 14px system-ui, sans-serif";
  context.fillStyle = color("--text");
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  const note = results.simulated ? " (simulated data)" : "";
  context.fillText(`${current.label}: ${percent(shareSoFar())} of segments anomalous${note}`, 4, 18);

  context.font = "12px system-ui, sans-serif";
  context.textBaseline = "middle";
  context.textAlign = "right";
  for (const tick of axisTicks(low, high, scaleName)) {
    context.fillStyle = color("--line");
    context.fillRect(MARGIN.left, Math.round(y(tick)), plotWidth, 1);
    context.fillStyle = color("--text-secondary");
    context.fillText(tick.toLocaleString("en"), MARGIN.left - 8, y(tick));
  }

  const barWidth = plotWidth / current.scores.length;
  const zero = y(0);
  values.forEach((value, i) => {
    // At least 1px high, so that the direction stays visible at any scale
    const height = Math.max(1, Math.abs(y(value) - zero));
    context.fillStyle = color(value > 0 ? "--anomalous" : "--normal");
    context.fillRect(MARGIN.left + i * barWidth, value > 0 ? zero - height : zero, barWidth, height);
  });

  context.fillStyle = color("--text-secondary");
  context.textAlign = "center";
  const total = current.scores.length;
  for (const part of [0, 0.25, 0.5, 0.75, 1]) {
    context.textAlign = part === 0 ? "left" : part === 1 ? "right" : "center";
    context.fillText(
      `${percent(part, 0)} · ${(part * total * results.segmentSeconds).toFixed(1)} s`,
      MARGIN.left + part * plotWidth,
      CHART_HEIGHT - 20
    );
  }
  context.save();
  context.translate(10, MARGIN.top + plotHeight / 2);
  context.rotate(-Math.PI / 2);
  context.textAlign = "center";
  context.fillText("← normal | anomalous →", 0, 0);
  context.restore();

  const share = percent(shareSoFar());
  byId("live-share").textContent = share;
  byId("live-caption").textContent =
    `of segments anomalous ${shown < total ? "so far" : "in this run"} ` +
    `(${anomalousCount()} of ${shown}) · ${current.label}`;
  canvas.setAttribute("aria-label", `Segment scores of ${current.label}, ${share} anomalous`);
}

function showSegmentTooltip(event) {
  if (!current) return;
  const box = byId("replay-chart").getBoundingClientRect();
  const position = (event.clientX - box.left - MARGIN.left) / (box.width - MARGIN.left - MARGIN.right);
  const segment = Math.floor(position * current.scores.length);
  if (segment < 0 || segment >= shown) return hideTooltip();
  const score = current.scores[segment];
  showTooltip(
    event,
    score > 0 ? `Anomalous: ${results.features[current.drivers[segment]]}` : "Normal segment",
    `${Math.abs(score).toLocaleString("en", { maximumFractionDigits: 1 })} ${score > 0 ? "above" : "below"} the threshold`,
    `${percent(position, 0)} into the run (${seconds(segment)})`
  );
}

// ---------- Log and export ----------

function log(text, className) {
  const container = byId("log");
  container.append(element("div", className, text));
  container.scrollTop = container.scrollHeight;
}

function download(url, filename) {
  const link = element("a");
  link.href = url;
  link.download = filename;
  link.click();
}

function saveChart() {
  if (!current) return;
  const name = current.name.replace(/[^\w.-]+/g, "_");
  download(byId("replay-chart").toDataURL("image/png"), `${name}.png`);
}

function saveLog() {
  const lines = Array.from(byId("log").children, (line) => line.textContent);
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/plain" }));
  download(url, "replay-log.txt");
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Playback ----------

const nextFrame = () => new Promise(requestAnimationFrame);
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

// Resolves to false if the replay was stopped before the end of the run
async function playRun(run, isActive) {
  current = run;
  shown = 0;
  let logged = 0; // anomalous stretches in the log so far
  let position = 0; // seconds into the run
  let previous = await nextFrame();
  log(`Run of ${run.label}`, "log-run");
  while (shown < run.scores.length) {
    const now = await nextFrame();
    if (!isActive()) return false;
    const elapsed = Math.min((now - previous) / 1000, MAX_FRAME_SECONDS);
    previous = now;
    position += elapsed * Number(byId("replay-speed").value);
    shown = Math.min(Math.floor(position / results.segmentSeconds), run.scores.length);
    while (logged < run.stretches.length && run.stretches[logged].end <= shown) {
      const { start, end } = run.stretches[logged++];
      log(`${seconds(start)} to ${seconds(end)}: anomalous`, "log-anomaly");
    }
    drawChart();
  }
  log(`Classified as ${run.status}`);
  log(`${percent(run.share)} of segments anomalous; the limit is ${percent(results.shareLimit)}`);
  if (run.mainFeature) log(`Most frequent cause: ${run.mainFeature}`);
  return true;
}

// Resolves to true if the user wants to go on
function warn(run) {
  const dialog = byId("warning");
  byId("warning-text").textContent =
    `${percent(run.share)} of the segments in the run of ${run.label} were anomalous.`;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "continue"), { once: true });
  });
}

function setPlaying(value) {
  playing = value;
  byId("replay-stop").disabled = !value;
  byId("replay-start").textContent = value ? "Restart" : "Start";
}

export async function startReplay(index) {
  const thisSession = ++session;
  const isActive = () => session === thisSession;
  const queue = runs.slice(index);
  byId("replay-run").value = index;
  byId("log").replaceChildren();
  if (results.simulated) log("Simulated data");
  setPlaying(true);
  for (const [i, run] of queue.entries()) {
    if (!(await playRun(run, isActive))) return;
    if (run.status === "anomalous") {
      const goOn = await warn(run);
      if (!isActive()) return;
      if (!goOn) return stopReplay();
    } else if (i < queue.length - 1) {
      await wait(PAUSE_BETWEEN_RUNS_MS);
      if (!isActive()) return;
    }
  }
  log("All runs finished", "log-run");
  setPlaying(false);
}

export function stopReplay() {
  if (!playing) return;
  session++;
  setPlaying(false);
  log(`Stopped ${seconds(shown)} into the run`, "log-run");
  if (byId("warning").open) byId("warning").close();
}

export function setReplayRuns(newRuns) {
  runs = newRuns;
  current = runs[0];
  shown = current.scores.length;
  byId("log").replaceChildren();
  byId("replay-run").replaceChildren(
    ...runs.map((run, i) => {
      const option = element("option", "", `${run.label} (${percent(run.share)} anomalous)`);
      option.value = i;
      return option;
    })
  );
}

byId("replay-start").addEventListener("click", () => startReplay(Number(byId("replay-run").value)));
byId("replay-stop").addEventListener("click", stopReplay);
byId("replay-run").addEventListener("change", (event) => {
  stopReplay();
  current = runs[Number(event.target.value)];
  shown = current.scores.length;
  drawChart();
});
byId("replay-scale").addEventListener("change", drawChart);
byId("save-chart").addEventListener("click", saveChart);
byId("save-log").addEventListener("click", saveLog);
byId("replay-chart").addEventListener("pointermove", showSegmentTooltip);
byId("replay-chart").addEventListener("pointerleave", hideTooltip);
window.addEventListener("resize", drawChart);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", drawChart);
