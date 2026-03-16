const requiredHeaders = [
  "month",
  "patient_id",
  "agent",
  "attempted",
  "reached",
  "care_plan_created",
  "care_plan_sent",
  "care_plan_discussed",
  "followup_scheduled",
  "symptoms_reported",
  "refill_requested",
  "rpm_recommended",
  "hospitalized_recently",
  "escalated_to_provider",
  "verbatim_concern",
  "concern_category",
  "urgency",
  "notes_completed"
];

const kpiGrid = document.getElementById("kpiGrid");
const pipelineEl = document.getElementById("pipeline");
const funnelEl = document.getElementById("funnel");
const outcomesEl = document.getElementById("outcomes");
const agentTable = document.getElementById("agentTable");
const concernList = document.getElementById("concernList");
const concernCategory = document.getElementById("concernCategory");
const concernUrgency = document.getElementById("concernUrgency");
const clearConcern = document.getElementById("clearConcern");
const monthSelect = document.getElementById("monthSelect");
const csvCols = document.getElementById("csvCols");
const lastUpdated = document.getElementById("lastUpdated");

let allRows = [];
let currentMonth = "";

function parseCSV(text) {
  const rows = [];
  let row = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        i += 1;
      }
      row.push(current);
      if (row.some(cell => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      current = "";
      continue;
    }

    current += char;
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current);
    rows.push(row);
  }
  return rows;
}

function toBool(value) {
  if (!value) return false;
  const norm = String(value).trim().toLowerCase();
  return ["yes", "y", "true", "1", "t"].includes(norm);
}

function normalizeHeader(header) {
  return header.trim().toLowerCase();
}

function normalizeMonth(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (raw.length === 7 && raw.includes("-")) {
    return raw;
  }
  const date = new Date(raw);
  if (!Number.isNaN(date.getTime())) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    return `${date.getFullYear()}-${month}`;
  }
  return raw;
}

function groupBy(arr, keyFn) {
  return arr.reduce((acc, item) => {
    const key = keyFn(item);
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});
}

function renderKpi(label, value, helper = "") {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <h3>${label}</h3>
    <strong>${value}</strong>
    ${helper ? `<p>${helper}</p>` : ""}
  `;
  kpiGrid.appendChild(card);
}

function renderSteps(container, steps) {
  container.innerHTML = "";
  steps.forEach(step => {
    const div = document.createElement("div");
    div.className = "step";
    div.innerHTML = `<span>${step.label}</span><strong>${step.value}</strong>`;
    container.appendChild(div);
  });
}

function renderOutcomes(items) {
  outcomesEl.innerHTML = "";
  items.forEach(item => {
    const div = document.createElement("div");
    div.className = "card";
    div.innerHTML = `<h3>${item.label}</h3><strong>${item.value}</strong>`;
    outcomesEl.appendChild(div);
  });
}

function renderAgentTable(rows) {
  const table = document.createElement("table");
  table.innerHTML = `
    <thead>
      <tr>
        <th>Agent</th>
        <th>Attempts</th>
        <th>Reached</th>
        <th>Contact Rate</th>
        <th>Discussed</th>
        <th>Bookings</th>
        <th>Notes Done</th>
      </tr>
    </thead>
  `;

  const tbody = document.createElement("tbody");
  rows.forEach(row => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.agent}</td>
      <td>${row.attempts}</td>
      <td>${row.reached}</td>
      <td>${row.contactRate}</td>
      <td>${row.discussed}</td>
      <td>${row.bookings}</td>
      <td>${row.notes}</td>
    `;
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  agentTable.innerHTML = "";
  agentTable.appendChild(table);
}

function renderConcerns(rows) {
  concernList.innerHTML = "";
  if (!rows.length) {
    concernList.innerHTML = "<p>No concerns logged for this filter.</p>";
    return;
  }
  rows.forEach(row => {
    const div = document.createElement("div");
    div.className = "concern";
    div.innerHTML = `
      <div class="meta">
        ${row.month} · ${row.agent || "Unassigned"} · ${row.concern_category || "Uncategorized"} · ${row.urgency || "Unspecified"}
      </div>
      <div>${row.verbatim_concern}</div>
    `;
    concernList.appendChild(div);
  });
}

function updateFilters(concerns) {
  const categories = ["All categories", ...new Set(concerns.map(c => c.concern_category).filter(Boolean))];
  const urgencies = ["All urgency", ...new Set(concerns.map(c => c.urgency).filter(Boolean))];

  concernCategory.innerHTML = categories.map(c => `<option value="${c}">${c}</option>`).join("");
  concernUrgency.innerHTML = urgencies.map(u => `<option value="${u}">${u}</option>`).join("");
}

function filterConcerns(concerns) {
  const cat = concernCategory.value;
  const urg = concernUrgency.value;
  return concerns.filter(row => {
    const catOk = cat === "All categories" || row.concern_category === cat;
    const urgOk = urg === "All urgency" || row.urgency === urg;
    return catOk && urgOk;
  });
}

function renderCsvColumns() {
  csvCols.innerHTML = requiredHeaders.map(h => `<code>${h}</code>`).join(" ");
}

function buildDashboard(rows) {
  kpiGrid.innerHTML = "";

  const attempted = rows.filter(r => toBool(r.attempted)).length;
  const reached = rows.filter(r => toBool(r.reached)).length;
  const discussed = rows.filter(r => toBool(r.care_plan_discussed)).length;
  const bookings = rows.filter(r => toBool(r.followup_scheduled)).length;
  const symptoms = rows.filter(r => toBool(r.symptoms_reported)).length;
  const refills = rows.filter(r => toBool(r.refill_requested)).length;
  const rpm = rows.filter(r => toBool(r.rpm_recommended)).length;
  const hosp = rows.filter(r => toBool(r.hospitalized_recently)).length;
  const escalations = rows.filter(r => toBool(r.escalated_to_provider)).length;
  const uniquePatients = new Set(rows.map(r => r.patient_id)).size;
  const contactRate = attempted ? `${Math.round((reached / attempted) * 100)}%` : "0%";

  renderKpi("Patients Touched", uniquePatients, "unique patient IDs this month");
  renderKpi("Attempts", attempted, "calls or outreach attempts");
  renderKpi("Reached", reached, `Contact rate ${contactRate}`);
  renderKpi("Care Plans Discussed", discussed);
  renderKpi("Bookings", bookings, "follow-up appointments scheduled");
  renderKpi("Escalations", escalations, "sent to provider");

  const created = rows.filter(r => toBool(r.care_plan_created)).length;
  const sent = rows.filter(r => toBool(r.care_plan_sent)).length;

  renderSteps(pipelineEl, [
    { label: "Created", value: created },
    { label: "Sent", value: sent },
    { label: "Discussed", value: discussed },
    { label: "Follow-up Needed", value: bookings }
  ]);

  renderSteps(funnelEl, [
    { label: "Attempted", value: attempted },
    { label: "Reached", value: reached },
    { label: "Discussed", value: discussed }
  ]);

  renderOutcomes([
    { label: "Symptoms Reported", value: symptoms },
    { label: "Refills Requested", value: refills },
    { label: "RPM Recommended", value: rpm },
    { label: "Hospitalizations", value: hosp }
  ]);

  const byAgent = groupBy(rows, r => r.agent || "Unassigned");
  const agentRows = Object.keys(byAgent).sort().map(agent => {
    const items = byAgent[agent];
    const aAttempts = items.filter(r => toBool(r.attempted)).length;
    const aReached = items.filter(r => toBool(r.reached)).length;
    const aDiscussed = items.filter(r => toBool(r.care_plan_discussed)).length;
    const aBookings = items.filter(r => toBool(r.followup_scheduled)).length;
    const aNotes = items.filter(r => toBool(r.notes_completed)).length;
    const rate = aAttempts ? `${Math.round((aReached / aAttempts) * 100)}%` : "0%";
    return {
      agent,
      attempts: aAttempts,
      reached: aReached,
      contactRate: rate,
      discussed: aDiscussed,
      bookings: aBookings,
      notes: aNotes
    };
  });
  renderAgentTable(agentRows);

  const concerns = rows.filter(r => r.verbatim_concern && r.verbatim_concern.trim().length > 0);
  updateFilters(concerns);
  renderConcerns(filterConcerns(concerns));

  concernCategory.onchange = () => renderConcerns(filterConcerns(concerns));
  concernUrgency.onchange = () => renderConcerns(filterConcerns(concerns));
  clearConcern.onclick = () => {
    concernCategory.value = "All categories";
    concernUrgency.value = "All urgency";
    renderConcerns(filterConcerns(concerns));
  };

  lastUpdated.textContent = new Date().toLocaleString();
}

function normalizeRows(rows) {
  return rows.map(row => {
    const normalized = {};
    Object.keys(row).forEach(key => {
      normalized[key] = row[key];
    });
    normalized.month = normalizeMonth(row.month);
    return normalized;
  });
}

function setMonthOptions(rows) {
  const months = [...new Set(rows.map(r => r.month).filter(Boolean))].sort();
  monthSelect.innerHTML = months.map(m => `<option value="${m}">${m}</option>`).join("");
  monthSelect.disabled = months.length === 0;
  currentMonth = months[months.length - 1] || "";
  if (currentMonth) {
    monthSelect.value = currentMonth;
  }
}

function filterByMonth(rows, month) {
  if (!month) return rows;
  return rows.filter(r => r.month === month);
}

function hydrateDashboard(rows) {
  allRows = rows;
  setMonthOptions(rows);
  const filtered = filterByMonth(rows, currentMonth);
  buildDashboard(filtered);
}

function parseFile(text) {
  const rawRows = parseCSV(text);
  if (!rawRows.length) return [];
  const headers = rawRows[0].map(normalizeHeader);
  const missing = requiredHeaders.filter(h => !headers.includes(h));
  if (missing.length) {
    alert(`Missing required columns: ${missing.join(", ")}`);
    return [];
  }

  const data = rawRows.slice(1).map(row => {
    const obj = {};
    headers.forEach((header, idx) => {
      obj[header] = row[idx] ? row[idx].trim() : "";
    });
    return obj;
  });
  return normalizeRows(data);
}

function loadTemplateSample() {
  fetch("ccm_template.csv")
    .then(res => res.text())
    .then(text => {
      const rows = parseFile(text);
      if (rows.length) hydrateDashboard(rows);
    })
    .catch(() => {
      alert("Could not load the template CSV.");
    });
}

renderCsvColumns();

document.getElementById("fileInput").addEventListener("change", event => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const rows = parseFile(reader.result);
    if (rows.length) hydrateDashboard(rows);
  };
  reader.readAsText(file);
});

document.getElementById("loadSample").addEventListener("click", loadTemplateSample);

monthSelect.addEventListener("change", () => {
  currentMonth = monthSelect.value;
  const filtered = filterByMonth(allRows, currentMonth);
  buildDashboard(filtered);
});
