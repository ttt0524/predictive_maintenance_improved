// Loads the results and connects the two views.

import { byId, loadResults, results } from "./results.js";
import { renderOverview } from "./overview.js";
import { drawChart, setReplayRuns, startReplay, stopReplay } from "./replay.js";

function showMessage(text) {
  byId("message").textContent = text;
  byId("message").hidden = false;
}

function showView(name) {
  for (const id of ["overview", "replay"]) {
    byId(id).hidden = id !== name;
    byId(`show-${id}`).setAttribute("aria-pressed", id === name);
  }
  if (name === "replay") drawChart(); // the chart has no size while hidden
  else stopReplay();
}

async function start() {
  try {
    await loadResults();
  } catch (error) {
    console.error(error);
    return showMessage("Could not load the results. Start the dashboard with “python cli.py dashboard”.");
  }
  const { runs } = results;
  if (runs.length === 0) return showMessage("These results contain no runs.");
  if (results.simulated) {
    showMessage("Simulated data: these runs are invented to demonstrate the dashboard, not measured on a machine.");
  }
  renderOverview(runs, (run) => {
    showView("replay");
    startReplay(runs.indexOf(run));
  });
  setReplayRuns(runs);
  byId("show-overview").addEventListener("click", () => showView("overview"));
  byId("show-replay").addEventListener("click", () => showView("replay"));
  byId("views").hidden = false;
  const view = new URLSearchParams(location.search).get("view");
  showView(view === "replay" ? "replay" : "overview");
}

start();
