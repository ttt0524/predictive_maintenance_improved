// Loading detection results, plus helpers shared by the views.

// Filled by loadResults; the format is described in grinder/detector.py
export const results = { runs: [], simulated: false, segmentSeconds: 0, shareLimit: 0, features: [] };

export const byId = (id) => document.getElementById(id);
export const percent = (share, digits = 1) => `${(share * 100).toFixed(digits)}%`;
export const seconds = (segments) => `${(segments * results.segmentSeconds).toFixed(2)} s`;

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---------- Data ----------

// "2024.02.15_02.29.09_Name" -> "15 Feb 02:29:09"; other names stay as they are
function runLabel(name) {
  const match = name.match(/^\d{4}\.(\d\d)\.(\d\d)_(\d\d)\.(\d\d)\.(\d\d)/);
  if (!match) return name;
  const [, month, day, ...time] = match;
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return `${Number(day)} ${months[month - 1]} ${time.join(":")}`;
}

// Consecutive anomalous segments, as { start, end } with end exclusive
function findStretches(flags) {
  const stretches = [];
  flags.forEach((flagged, i) => {
    if (!flagged) return;
    if (i > 0 && flags[i - 1]) stretches[stretches.length - 1].end = i + 1;
    else stretches.push({ start: i, end: i + 1 });
  });
  return stretches;
}

// The feature that most often deviated furthest among the anomalous segments
function mainFeature(flags, drivers, features) {
  const counts = features.map((_, i) => flags.filter((flag, j) => flag && drivers[j] === i).length);
  const highest = Math.max(...counts);
  return highest ? features[counts.indexOf(highest)] : null;
}

function parseRun(run, threshold, features) {
  // Distance from the threshold: above 0 is anomalous, below 0 is normal
  const scores = run.scores.map((score) => score - threshold);
  const flags = scores.map((score) => score > 0);
  return {
    label: runLabel(run.name),
    name: run.name,
    status: run.status,
    share: run.anomalous_share,
    drivers: run.drivers,
    mainFeature: mainFeature(flags, run.drivers, features),
    scores,
    flags,
    stretches: findStretches(flags),
  };
}

export async function loadResults() {
  const response = await fetch("results.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`results.json: ${response.status}`);
  const file = await response.json();
  Object.assign(results, {
    simulated: file.simulated,
    segmentSeconds: file.segment_seconds,
    shareLimit: file.share_limit,
    features: file.features,
    runs: file.runs.map((run) => parseRun(run, file.segment_threshold, file.features)),
  });
}

// ---------- Tooltip ----------

export function showTooltip(event, value, ...lines) {
  const tooltip = byId("tooltip");
  tooltip.replaceChildren(
    element("strong", "", value),
    ...lines.map((line) => element("span", "", line))
  );
  tooltip.hidden = false;
  const { width, height } = tooltip.getBoundingClientRect();
  tooltip.style.left = `${Math.max(4, Math.min(event.clientX + 14, innerWidth - width - 8))}px`;
  tooltip.style.top = `${Math.max(4, Math.min(event.clientY + 14, innerHeight - height - 8))}px`;
}

export function hideTooltip() {
  byId("tooltip").hidden = true;
}
