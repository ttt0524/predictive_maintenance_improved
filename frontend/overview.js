// All runs in sequence: how much of each was anomalous, and where.

import { byId, element, hideTooltip, percent, results, seconds, showTooltip } from "./results.js";

const PROFILE_BINS = 20;
const MAX_LISTED_STRETCHES = 5;
const AVERAGED_RUNS = 5;

function svgElement(tag, attributes) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

// Mean share of anomalous segments per part of the run; every run counts equally
function positionProfile(runs) {
  return Array.from({ length: PROFILE_BINS }, (_, bin) => {
    const shares = runs.map(({ flags }) => {
      const start = Math.floor((bin * flags.length) / PROFILE_BINS);
      const end = Math.max(start + 1, Math.floor(((bin + 1) * flags.length) / PROFILE_BINS));
      return flags.slice(start, end).filter(Boolean).length / (end - start);
    });
    return shares.reduce((sum, share) => sum + share, 0) / shares.length;
  });
}

// Average share of each run and the ones just before it; null until there are enough
function movingAverage(runs) {
  return runs.map((_, i) => {
    if (i + 1 < AVERAGED_RUNS) return null;
    const recent = runs.slice(i + 1 - AVERAGED_RUNS, i + 1);
    return recent.reduce((sum, run) => sum + run.share, 0) / recent.length;
  });
}

const binRange = (bin) => `${(bin * 100) / PROFILE_BINS}–${((bin + 1) * 100) / PROFILE_BINS}%`;

function renderTiles(runs, profile, averages) {
  const peak = Math.max(...profile);
  const latest = averages[averages.length - 1];
  // The average has been above the limit ever since the run after this one
  const lastWithin = averages.findLastIndex((average) => average === null || average <= results.shareLimit);
  byId("run-count").textContent = runs.length;
  byId("latest-average").textContent = latest === null ? `Needs ${AVERAGED_RUNS} runs` : percent(latest);
  byId("above-since").textContent = runs[lastWithin + 1]?.label ?? "Not above";
  byId("worst-position").textContent = peak ? binRange(profile.indexOf(peak)) : "None";
}

function renderTrend(runs, averages) {
  const highest = Math.max(results.shareLimit, ...runs.map((run) => run.share)) * 1.05 || 1;
  const x = (i) => ((i + 0.5) / runs.length) * 100;
  const y = (share) => 100 - (share / highest) * 100;
  const line = svgElement("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  line.append(
    svgElement("line", { class: "limit", x1: 0, x2: 100, y1: y(results.shareLimit), y2: y(results.shareLimit) }),
    svgElement("polyline", { class: "average", points: averages.flatMap((a, i) => (a === null ? [] : `${x(i)},${y(a)}`)).join(" ") })
  );
  const columns = runs.map((run, i) => {
    const column = element("div", "trend-run");
    const dot = element("i", run.status === "anomalous" ? "dot anomalous" : "dot");
    dot.style.top = `${y(run.share)}%`;
    column.append(dot);
    column.addEventListener("pointermove", (event) =>
      showTooltip(
        event,
        `${percent(run.share)} anomalous`,
        `${run.label}, ${run.status}`,
        ...(averages[i] === null ? [] : [`Average of the last ${AVERAGED_RUNS}: ${percent(averages[i])}`])
      )
    );
    column.addEventListener("pointerleave", hideTooltip);
    return column;
  });
  byId("trend").replaceChildren(line, ...columns);
  byId("trend-top").textContent = percent(highest, 0);
  byId("trend-first").textContent = runs[0].label;
  byId("trend-last").textContent = runs[runs.length - 1].label;
  byId("limit-label").textContent = percent(results.shareLimit);
}

function renderProfile(profile) {
  const peak = Math.max(...profile);
  byId("profile-max").textContent = percent(peak);
  byId("profile").replaceChildren(
    ...profile.map((share, bin) => {
      const column = element("div");
      const bar = element("i");
      bar.style.height = peak ? `${(share / peak) * 100}%` : "0";
      column.append(bar);
      column.addEventListener("pointermove", (event) =>
        showTooltip(event, `${percent(share)} anomalous`, `${binRange(bin)} of the run`, "Average of all runs")
      );
      column.addEventListener("pointerleave", hideTooltip);
      return column;
    })
  );
}

function renderStrip(run) {
  const strip = svgElement("svg", {
    class: "strip",
    viewBox: `0 0 ${run.flags.length} 1`,
    preserveAspectRatio: "none",
    "aria-hidden": "true",
  });
  for (const { start, end } of run.stretches) {
    strip.append(svgElement("rect", { x: start, width: end - start, height: 1 }));
  }
  strip.addEventListener("pointermove", (event) => {
    const box = strip.getBoundingClientRect();
    const position = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 0.9999);
    const segment = Math.floor(position * run.flags.length);
    showTooltip(
      event,
      run.flags[segment] ? `Anomalous: ${results.features[run.drivers[segment]]}` : "Normal segment",
      `${percent(segment / run.flags.length, 0)} into the run (${seconds(segment)})`,
      run.label
    );
  });
  strip.addEventListener("pointerleave", hideTooltip);
  return strip;
}

function renderRuns(runs, onReplay) {
  const maxShare = Math.max(...runs.map((run) => run.share));
  byId("runs").replaceChildren(
    ...runs.map((run) => {
      const row = element("button", "row run");
      row.type = "button";
      row.setAttribute("aria-pressed", "false");
      row.setAttribute("aria-label", `${run.label}, ${percent(run.share)} anomalous, ${run.status}`);
      const share = element("span", "share");
      const track = element("span");
      const bar = element("i");
      bar.style.width = maxShare ? `${(run.share / maxShare) * 100}%` : "0";
      track.append(bar);
      share.append(track, element("b", "", percent(run.share)));
      row.append(element("span", "label", run.label), renderStrip(run), share);
      row.addEventListener("click", () => {
        for (const other of byId("runs").children) other.setAttribute("aria-pressed", other === row);
        renderDetail(run, onReplay);
      });
      return row;
    })
  );
}

function renderDetail(run, onReplay) {
  const total = run.flags.length;
  const count = run.flags.filter(Boolean).length;
  const longest = [...run.stretches].sort((a, b) => b.end - b.start - (a.end - a.start));
  const nodes = [
    element("h2", "", `Run of ${run.label}`),
    element(
      "p",
      "",
      `Classified as ${run.status}. ${count} of ${total} segments anomalous (${percent(run.share)}), over ${seconds(total)}.`
    ),
  ];
  if (longest.length) {
    nodes.push(element("p", "", `Most frequent cause of anomalies: ${run.mainFeature}.`));
    const list = element("ul");
    for (const { start, end } of longest.slice(0, MAX_LISTED_STRETCHES)) {
      const position = `${percent(start / total, 0)}–${percent(end / total, 0)} of the run`;
      list.append(element("li", "", `${seconds(start)} to ${seconds(end)} (${position})`));
    }
    const hiddenCount = longest.length - MAX_LISTED_STRETCHES;
    if (hiddenCount > 0) list.append(element("li", "", `and ${hiddenCount} shorter or equal`));
    nodes.push(element("p", "", "Longest anomalous stretches:"), list);
  }
  const replay = element("button", "", "Replay this run");
  replay.type = "button";
  replay.addEventListener("click", () => onReplay(run));
  nodes.push(replay);
  byId("detail").replaceChildren(...nodes);
  byId("detail").hidden = false;
}

function renderTable(runs) {
  byId("table-body").replaceChildren(
    ...runs.map((run) => {
      const total = run.flags.length;
      const first = run.stretches[0];
      const last = run.stretches[run.stretches.length - 1];
      const row = element("tr");
      for (const text of [
        run.label,
        run.status,
        seconds(total),
        percent(run.share),
        run.mainFeature ?? "–",
        first ? `${percent(first.start / total, 0)} into the run` : "–",
        last ? `${percent((last.end - 1) / total, 0)} into the run` : "–",
      ]) {
        row.append(element("td", "", text));
      }
      return row;
    })
  );
}

// onReplay is called with a run when the user asks to replay it
export function renderOverview(runs, onReplay) {
  const profile = positionProfile(runs);
  const averages = movingAverage(runs);
  byId("detail").hidden = true;
  renderTiles(runs, profile, averages);
  renderTrend(runs, averages);
  renderProfile(profile);
  renderRuns(runs, onReplay);
  renderTable(runs);
}
