const algoSelect = document.getElementById("algo");
const quantumInput = document.getElementById("quantum");
const randomizeBtn = document.getElementById("randomize");
const runBtn = document.getElementById("run");
const statusEl = document.getElementById("status");
const textarea = document.getElementById("processes");
const canvas = document.getElementById("gantt");
const ctx = canvas.getContext("2d");
const ticksEl = document.getElementById("ticks");
const metricsEl = document.getElementById("metrics");

const colors = ["#7cc8ff", "#ff9ec6", "#ffd173", "#8cf5cc", "#d3a8ff", "#ffb07d", "#9be0ff", "#a6f09f"];

function defaultWorkload() {
  return [
    ["P1", 0, 7, 2],
    ["P2", 2, 4, 1],
    ["P3", 3, 8, 3],
    ["P4", 5, 5, 2],
    ["P5", 7, 3, 1],
  ];
}

function formatWorkload(rows) {
  return rows.map((r) => r.join(",")).join("\n");
}

function parseInput() {
  const lines = textarea.value
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const procs = lines.map((line, i) => {
    const parts = line.split(/[\s,]+/).filter(Boolean);
    if (parts.length < 4) throw new Error(`line ${i + 1}: expected id,arrival,burst,priority`);

    const id = parts[0];
    const arrival = Number(parts[1]);
    const burst = Number(parts[2]);
    const priority = Number(parts[3]);

    if ([arrival, burst, priority].some((n) => Number.isNaN(n))) {
      throw new Error(`line ${i + 1}: numeric parse error`);
    }
    if (arrival < 0 || burst <= 0) {
      throw new Error(`line ${i + 1}: arrival >= 0 and burst > 0 required`);
    }

    return {
      id,
      arrival,
      burst,
      priority,
      remaining: burst,
      start: null,
      done: null,
    };
  });

  return procs;
}

function pushSegment(segments, pid, start, end) {
  if (end <= start) return;
  const last = segments[segments.length - 1];
  if (last && last.pid === pid && last.end === start) {
    last.end = end;
  } else {
    segments.push({ pid, start, end });
  }
}

function nonPreemptive(processes, chooser) {
  const p = processes.map((x) => ({ ...x }));
  const segments = [];
  let t = 0;

  while (p.some((x) => x.remaining > 0)) {
    const ready = p.filter((x) => x.remaining > 0 && x.arrival <= t);

    if (ready.length === 0) {
      const next = Math.min(...p.filter((x) => x.remaining > 0).map((x) => x.arrival));
      pushSegment(segments, "IDLE", t, next);
      t = next;
      continue;
    }

    const chosen = chooser(ready);
    if (chosen.start == null) chosen.start = t;
    const begin = t;
    t += chosen.remaining;
    chosen.remaining = 0;
    chosen.done = t;
    pushSegment(segments, chosen.id, begin, t);
  }

  return { processes: p, segments, makespan: t };
}

function simulateRR(processes, quantum) {
  const p = processes.map((x) => ({ ...x }));
  const segments = [];
  const queue = [];
  const seen = new Set();
  let t = 0;

  const enqueueArrivals = () => {
    p.filter((x) => x.remaining > 0 && x.arrival <= t && !seen.has(x.id))
      .sort((a, b) => a.arrival - b.arrival || a.id.localeCompare(b.id))
      .forEach((x) => {
        queue.push(x);
        seen.add(x.id);
      });
  };

  while (p.some((x) => x.remaining > 0)) {
    enqueueArrivals();

    if (queue.length === 0) {
      const next = Math.min(...p.filter((x) => x.remaining > 0).map((x) => x.arrival));
      pushSegment(segments, "IDLE", t, next);
      t = next;
      enqueueArrivals();
      continue;
    }

    const cur = queue.shift();
    if (cur.start == null) cur.start = t;

    const run = Math.min(quantum, cur.remaining);
    pushSegment(segments, cur.id, t, t + run);
    t += run;
    cur.remaining -= run;

    p.filter((x) => x.remaining > 0 && x.arrival <= t && !seen.has(x.id))
      .sort((a, b) => a.arrival - b.arrival || a.id.localeCompare(b.id))
      .forEach((x) => {
        queue.push(x);
        seen.add(x.id);
      });

    if (cur.remaining > 0) {
      queue.push(cur);
    } else {
      cur.done = t;
    }
  }

  return { processes: p, segments, makespan: t };
}

function runSimulation(procs) {
  const algo = algoSelect.value;

  if (algo === "FCFS") {
    return nonPreemptive(procs, (ready) =>
      [...ready].sort((a, b) => a.arrival - b.arrival || a.id.localeCompare(b.id))[0]
    );
  }

  if (algo === "SJF") {
    return nonPreemptive(procs, (ready) =>
      [...ready].sort((a, b) => a.burst - b.burst || a.arrival - b.arrival || a.id.localeCompare(b.id))[0]
    );
  }

  if (algo === "PRIO") {
    return nonPreemptive(procs, (ready) =>
      [...ready].sort((a, b) => a.priority - b.priority || a.arrival - b.arrival || a.id.localeCompare(b.id))[0]
    );
  }

  const q = Math.max(1, Number(quantumInput.value) || 1);
  return simulateRR(procs, q);
}

function drawGantt(result) {
  const { segments, makespan } = result;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#071121";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const pad = 30;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  const y = pad + 80;
  const barH = 86;
  const scale = makespan > 0 ? w / makespan : 1;

  ctx.fillStyle = "#dceaff";
  ctx.font = "13px Inter, sans-serif";
  ctx.fillText(`Gantt Chart | Makespan=${makespan.toFixed(2)}`, pad, 20);

  segments.forEach((seg) => {
    const x0 = pad + seg.start * scale;
    const x1 = pad + seg.end * scale;
    const bw = Math.max(1, x1 - x0);

    const c =
      seg.pid === "IDLE"
        ? "#374f73"
        : colors[Math.abs([...seg.pid].reduce((a, ch) => a + ch.charCodeAt(0), 0)) % colors.length];

    ctx.fillStyle = c;
    ctx.fillRect(x0, y, bw, barH);

    ctx.strokeStyle = "rgba(8,16,30,0.85)";
    ctx.strokeRect(x0, y, bw, barH);

    ctx.fillStyle = "#061220";
    ctx.font = "bold 12px Inter, sans-serif";
    ctx.fillText(seg.pid, x0 + 4, y + 16);

    ctx.fillStyle = "#dbe9ff";
    ctx.font = "11px Inter, sans-serif";
    ctx.fillText(`${seg.start}`, x0, y + barH + 16);
  });

  const last = segments[segments.length - 1];
  if (last) {
    const endX = pad + last.end * scale;
    ctx.fillStyle = "#dbe9ff";
    ctx.fillText(`${last.end}`, endX - 8, y + barH + 16);
  }

  ctx.strokeStyle = "rgba(145,190,245,0.35)";
  ctx.strokeRect(pad, y, w, barH);
}

function summarize(result) {
  const procs = result.processes;
  const metrics = procs.map((p) => {
    const tat = p.done - p.arrival;
    const wait = tat - p.burst;
    const resp = p.start - p.arrival;
    return { ...p, tat, wait, resp };
  });

  const avg = (arr, key) => arr.reduce((s, x) => s + x[key], 0) / arr.length;
  const busy = result.segments.filter((s) => s.pid !== "IDLE").reduce((s, seg) => s + (seg.end - seg.start), 0);
  const util = result.makespan > 0 ? (busy / result.makespan) * 100 : 0;

  ticksEl.textContent = metrics
    .map((m) => `${m.id}: wait=${m.wait.toFixed(2)}, turn=${m.tat.toFixed(2)}, resp=${m.resp.toFixed(2)}`)
    .join(" | ");

  metricsEl.innerHTML = [
    `Avg Wait: ${avg(metrics, "wait").toFixed(2)}`,
    `Avg Turnaround: ${avg(metrics, "tat").toFixed(2)}`,
    `Avg Response: ${avg(metrics, "resp").toFixed(2)}`,
    `CPU Utilization: ${util.toFixed(1)}%`,
    `Context Segments: ${result.segments.length}`,
    `Algorithm: ${algoSelect.value}`,
  ]
    .map((m) => `<span class="pill">${m}</span>`)
    .join("");
}

function randomWorkload() {
  const n = 5 + Math.floor(Math.random() * 4);
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    rows.push([
      `P${i + 1}`,
      Math.floor(Math.random() * 10),
      1 + Math.floor(Math.random() * 9),
      1 + Math.floor(Math.random() * 5),
    ]);
  }
  rows.sort((a, b) => a[1] - b[1]);
  textarea.value = formatWorkload(rows);
}

function run() {
  try {
    const procs = parseInput();
    const result = runSimulation(procs);
    drawGantt(result);
    summarize(result);
    statusEl.textContent = `Done (${algoSelect.value})`;
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
  }
}

randomizeBtn.addEventListener("click", randomWorkload);
runBtn.addEventListener("click", run);

textarea.value = formatWorkload(defaultWorkload());
run();
