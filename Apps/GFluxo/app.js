const OCR_PASSES = [
  { id: "base", label: "Base", scale: 1.6, grayscale: false, contrast: 1.15, threshold: null },
  { id: "gray", label: "Cinza", scale: 2.0, grayscale: true, contrast: 1.8, threshold: null },
  { id: "binary", label: "Binario", scale: 2.2, grayscale: true, contrast: 2.25, threshold: 170 }
];
const MAX_IMAGE_BYTES = 12_000_000;
const MAX_IMAGE_PIXELS = 24_000_000;
const MAX_WORK_PIXELS = 9_000_000;

const state = {
  legendInput: "",
  rawInput: "",
  ocrStatus: "Cole o print com Ctrl+V, arraste a imagem ou escolha o arquivo.",
  ocrBusy: false,
  ocrLog: "",
  includeFastTrack: true,
  generatedImageDataUrl: "",
  rotationStartIndex: 0,
  showLegend: false,
  showUpload: false,
  showReadingSummary: false,
  verificationMode: false,
  verificationResults: [],
  leftPanelOrder: ["legend", "upload"],
  verificationBase: []
};

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "gfluxo.localState.v1";
const PERSISTED_FIELDS = [
  "legendInput",
  "rawInput",
  "includeFastTrack",
  "rotationStartIndex",
  "showLegend",
  "showUpload",
  "showReadingSummary",
  "leftPanelOrder"
];
const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]
  );
const setHtml = (id, html) => {
  $(id).innerHTML = html;
};
const APP_BASE_URL = new URL(".", document.currentScript?.src || window.location.href).href;
const appAssetUrl = (path) => new URL(path, APP_BASE_URL).href;
let persistTimer = null;
let reading = null;
let exportVersion = 0;
let exporting = false;

function getPersistableState() {
  return PERSISTED_FIELDS.reduce(
    (snapshot, field) => {
      snapshot[field] = state[field];
      return snapshot;
    },
    { savedAt: new Date().toISOString() }
  );
}

function formatSavedTime(date) {
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function setSaveStatus(message) {
  const target = $("saveStatus");
  if (target) target.textContent = message;
}

function saveLocalState(showFeedback = false) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(getPersistableState()));
    const message = `Salvo neste computador as ${formatSavedTime(new Date())}`;
    setSaveStatus(message);
    if (showFeedback) showToast("Salvo neste computador");
  } catch {
    setSaveStatus("Salvamento local indisponivel");
    if (showFeedback) showToast("Nao consegui salvar");
  }
}

function scheduleLocalSave() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => saveLocalState(false), 250);
}

function restoreLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return;
    for (const field of PERSISTED_FIELDS.filter((key) => key !== "leftPanelOrder")) {
      if (typeof saved[field] === typeof state[field]) state[field] = saved[field];
    }
    state.rotationStartIndex = Math.max(0, Math.trunc(state.rotationStartIndex)) || 0;
    if (Array.isArray(saved.leftPanelOrder) && saved.leftPanelOrder.indexOf("upload") < saved.leftPanelOrder.indexOf("legend") && saved.leftPanelOrder.includes("upload")) {
      state.leftPanelOrder = ["upload", "legend"];
    }
    state.ocrStatus = saved.savedAt
      ? `Dados restaurados deste computador (${formatSavedTime(new Date(saved.savedAt))}).`
      : "Dados restaurados deste computador.";
  } catch {
    state.ocrStatus = "Nao consegui restaurar o salvamento local.";
  }
}

function resetTemplate() {
  discardReading();
  invalidateExport();
  Object.assign(state, {
    legendInput: "",
    rotationStartIndex: 0,
    showLegend: false,
    showUpload: false,
    showReadingSummary: false,
    verificationMode: false,
    verificationResults: [],
    verificationBase: [],
    leftPanelOrder: ["legend", "upload"],
    ocrLog: "",
    ocrStatus: "Template limpo."
  });
}

function showToast(message) {
  let toast = $("actionToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "actionToast";
    toast.className = "action-toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 1600);
}

function normalizeText(value) {
  return (value || "")
    .replace(/\u00A0/g, " ")
    .replace(/[|\\/_*~=`^]+/g, " ")
    .replace(/[“”"`]+/g, " ")
    .replace(/[\[\]{}<>]+/g, " ")
    .replace(/[,:;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function sanitizeName(value) {
  return String(value ?? "").normalize("NFC").replace(/[^\p{L}\p{M} .’'-]+/gu, " ").replace(/\s+/g, " ").trim();
}
function titleCaseName(value) {
  return sanitizeName(value)
    .toLowerCase()
    .replace(/(^|[ ’'-])\p{L}/gu, (match) => match.toUpperCase())
    .trim();
}
function normalizeLoose(value) {
  return sanitizeName(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}
function isTruthyFlag(value, accepted = []) {
  const normalized = normalizeLoose(value).toLowerCase();
  return ["sim", "s", ...accepted].includes(normalized);
}
function nameLooksSuspicious(name) {
  const safe = sanitizeName(name);
  if (!safe || safe.length < 6 || safe.split(" ").filter(Boolean).length < 2) return true;
  return /(\bTrack\b|\bOutros\b|\bClinica\b|\bMedica\b|\bOdontologia\b|\bPaciente\b|\bIdade\b|\bTempo\b|\bAtendimento\b|\bEspecialidade\b|\bSetor\b)/i.test(
    safe
  );
}
function levenshteinSimilarity(a, b) {
  const s1 = normalizeLoose(a);
  const s2 = normalizeLoose(b);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  const matrix = Array.from({ length: s1.length + 1 }, () => Array(s2.length + 1).fill(0));
  for (let i = 0; i <= s1.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= s2.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= s1.length; i++) {
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  const maxLen = Math.max(s1.length, s2.length);
  return maxLen ? 1 - matrix[s1.length][s2.length] / maxLen : 0;
}
function parseOfficeConfig(text) {
  const base = Array.from({ length: 9 }, (_, idx) => ({
    id: String(idx + 1),
    name: "",
    active: false
  }));
  const map = new Map(base.map((item) => [item.id, item]));
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      const [key, ...rest] = line.split("=");
      const id = (key || "").trim();
      if (!map.has(id)) return;
      let name = rest.join("=").trim();
      let active = true;
      if (name.startsWith("!")) {
        active = false;
        name = name.slice(1).trim();
      }
      map.set(id, { id, name, active: active && Boolean(name) });
    });
  return base.map((item) => map.get(item.id) || item);
}
function serializeOfficeConfig(offices) {
  return offices
    .map((office) => {
      const name = office.name.trim();
      if (!name) return "";
      return `${office.id}=${office.active ? name : `!${name}`}`;
    })
    .filter(Boolean)
    .join("\n");
}
function parsePatients(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [name = "", age = "", onc = "", odonto = "", confidence = "100", fastTrack = "nao"] =
        line.split(";").map((p) => p.trim());
      const parsedAge = /^\d{1,3}$/.test(age) && Number(age) <= 120 ? Number(age) : null;
      const parsedConfidence = confidence && Number(confidence);
      return {
        id: `${index}-${name || "paciente"}`,
        name: sanitizeName(name),
        age: parsedAge,
        oncologico: isTruthyFlag(onc, ["onco", "oncologico", "oncológico"]),
        odonto: isTruthyFlag(odonto, ["odonto"]),
        fastTrack: isTruthyFlag(fastTrack, ["fasttrack", "fast track", "ft"]),
        confidence: Number.isFinite(parsedConfidence) ? Math.max(0, Math.min(100, parsedConfidence)) : 100
      };
    }).filter((patient) => /\p{L}/u.test(patient.name));
}
function distributePatients(patients, offices, startIndex = 0) {
  if (!offices.length) return { assigned: [], odonto: patients.filter((p) => p.odonto) };
  const activePatients = patients.filter((p) => !p.odonto);
  const odonto = patients.filter((p) => p.odonto);
  const assigned = activePatients.map((patient, idx) => ({
    ...patient,
    consultorio: offices[(startIndex + idx) % offices.length]
  }));
  return { assigned, odonto };
}
function extractCandidateFromLine(line) {
  const normalized = normalizeText(line);
  const withoutId = normalized.replace(/^\d{3,}\s+/, "");
  const category = /\b(?:FAST\s*TRACK|ODONTO(?:LOGIA)?|ONCOL[OÓ]GIC[OA]|ONCOLOGIA|ONCO|CL[IÍ]NICA M[EÉ]DICA|OUTROS)\b/i;
  const ageMatch = withoutId.match(/\b(120|1[01]\d|\d{1,2})(?:\s+anos?)?(?=\s|$)/i);
  const label = withoutId.match(category);
  const end = Math.min(ageMatch?.index ?? Infinity, label?.index ?? Infinity);
  if (end === Infinity && withoutId === normalized) return null;
  const rawName = withoutId.slice(0, end === Infinity ? undefined : end).trim();
  if (!/^[\p{L}\p{M} .’'-]+$/u.test(rawName)) return null;
  const name = titleCaseName(rawName);
  if (nameLooksSuspicious(name)) return null;
  const metadata = normalizeLoose(withoutId.slice(rawName.length));
  return {
    name,
    age: ageMatch && (!label || ageMatch.index < label.index) ? Number(ageMatch[1]) : null,
    odonto: /\bODONTO(?:LOGIA)?\b/.test(metadata),
    oncologico: /\b(?:ONCO|ONCOLOGIA|ONCOLOGIC[OA])\b/.test(metadata),
    fastTrack: /\bFAST\s*TRACK\b/.test(metadata)
  };
}

function parseHospitalScreenshotText(ocrText) {
  return ocrText.split("\n").map(extractCandidateFromLine).filter(Boolean);
}

function patientKey(patient) {
  return normalizeLoose(patient.name) + "|" + (patient.age ?? "");
}

function mergeMultiPassResults(passResults) {
  // Anchor the order to a single pass and use agreement only to mark rows for review.
  const reference = passResults.reduce((best, pass) => pass.length > best.length ? pass : best, []);
  const passesByKey = passResults.map((pass) => {
    const rows = new Map();
    for (const patient of pass) {
      const key = patientKey(patient);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(patient);
    }
    return rows;
  });
  const occurrences = new Map();
  return reference.map((patient) => {
    const key = patientKey(patient);
    const occurrence = occurrences.get(key) || 0;
    occurrences.set(key, occurrence + 1);
    const votes = passesByKey.filter((pass) => {
      const row = pass.get(key)?.[occurrence];
      return row && row.odonto === patient.odonto && row.fastTrack === patient.fastTrack &&
        row.oncologico === patient.oncologico;
    });
    return { ...patient, confidence: votes.length === passResults.length ? 99 : 75 };
  });
}

function compareRemainingPatients(previousAssigned, currentDetected) {
  const group = (patients) => {
    const names = new Map();
    for (const patient of patients) {
      const name = normalizeLoose(patient.name);
      if (!names.has(name)) names.set(name, []);
      names.get(name).push(patient);
    }
    return names;
  };
  const previous = group(previousAssigned);
  const current = group(currentDetected);
  const matched = [];
  const uncertain = [];
  const used = new Set();
  for (const patient of previousAssigned) {
    const name = normalizeLoose(patient.name);
    const candidates = current.get(name) || [];
    const sameName = previous.get(name);
    const sameAge = candidates.filter((row) => patient.age !== null && patient.age === row.age);
    const uniqueAge = sameName.filter((row) => row.age === patient.age).length === 1;
    const uniqueName = sameName.length === 1 && candidates.length === 1;
    const candidate = uniqueName ? candidates[0] : uniqueAge && sameAge.length === 1 ? sameAge[0] : null;
    if (candidate && !used.has(candidate) && !nameLooksSuspicious(candidate.name) &&
        (patient.age === null || candidate.age === null || patient.age === candidate.age)) {
      used.add(candidate);
      matched.push(patient);
    } else if (candidates.length ||
        currentDetected.some((row) =>
          normalizeLoose(row.name).split(" ")[0] === name.split(" ")[0] &&
          levenshteinSimilarity(patient.name, row.name) >= 0.88
        )) {
      uncertain.push(patient);
    }
  }
  return { matched, uncertain };
}

function getComputedData() {
  const officeConfig = parseOfficeConfig(state.legendInput);
  const consultorios = officeConfig
    .filter((office) => office.active && office.name.trim())
    .map((office) => office.id);
  const legend = officeConfig.filter((office) => office.active && office.name.trim());
  const patients = parsePatients(state.rawInput);
  const visiblePatients = patients.filter(
    (patient) => state.includeFastTrack || !patient.fastTrack
  );
  const distributed = distributePatients(visiblePatients, consultorios, state.rotationStartIndex);
  const previewColumns =
    distributed.assigned.length <= 8
      ? [distributed.assigned]
      : [
          distributed.assigned.slice(0, Math.ceil(distributed.assigned.length / 2)),
          distributed.assigned.slice(Math.ceil(distributed.assigned.length / 2))
        ];
  return {
    officeConfig,
    consultorios,
    legend,
    patients,
    visiblePatients,
    assigned: distributed.assigned,
    odonto: distributed.odonto,
    unassignedCount: visiblePatients.length - distributed.assigned.length - distributed.odonto.length,
    previewColumns
  };
}

function moveLeftSection(id, direction) {
  const index = state.leftPanelOrder.indexOf(id);
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || targetIndex < 0 || targetIndex >= state.leftPanelOrder.length) return;
  const next = [...state.leftPanelOrder];
  const [item] = next.splice(index, 1);
  next.splice(targetIndex, 0, item);
  state.leftPanelOrder = next;
  render();
}

function collapseButton(open, label, helper, onClickCode) {
  return `<button class="btn collapse" data-action="${onClickCode}"><span class="collapse-main">${open ? "⌄" : "›"} ${escapeHtml(label)}</span>${helper ? `<span class="collapse-helper">${escapeHtml(helper)}</span>` : ""}</button>`;
}
function moveButtons(id) {
  const index = state.leftPanelOrder.indexOf(id);
  return `<div class="move-buttons"><button class="btn" data-move="${id}:up" ${index <= 0 ? "disabled" : ""}>↑</button><button class="btn" data-move="${id}:down" ${index === state.leftPanelOrder.length - 1 ? "disabled" : ""}>↓</button></div>`;
}

function renderLeftSections(data) {
  const sections = state.leftPanelOrder
    .map((sectionId) => {
      if (sectionId === "legend") {
        const offices = data.officeConfig
          .map(
            (office) => `
              <div class="office-row">
                <div class="office-id ${office.active ? "on" : "off"}" data-office-toggle="${office.id}">${office.id}</div>
                <input class="input office-name" data-office-name="${office.id}" value="${escapeHtml(office.name)}" placeholder="Nome ${office.id}" />
              </div>`
          )
          .join("");
        return `<div class="section"><div class="section-head">${collapseButton(state.showLegend, "Configuração dos consultórios", "", "toggleLegend")}${moveButtons("legend")}</div>${state.showLegend ? `<div class="stack"><div class="hint">Ative e nomeie só os consultórios em uso.</div><div class="office-grid">${offices}</div></div>` : ""}</div>`;
      }
      if (sectionId === "upload") {
        return `<div class="section"><div class="section-head">${collapseButton(state.showUpload, "Enviar print", "", "toggleUpload")}${moveButtons("upload")}</div>${
          state.showUpload
            ? `
              <div id="dropzone" class="dropzone">
                <input id="mainFile" type="file" accept="image/*" hidden />
                <button class="btn" data-action="chooseMain">Escolher imagem</button>
                <div class="hint">Arraste um print aqui ou cole com Ctrl+V.</div>
              </div>`
            : ""
        }</div>`;
      }
      return "";
    })
    .join("");
  setHtml("leftSections", sections);
}

function renderPreview(data) {
  const officeCount = data.consultorios.length;
  $("rotateLabel").textContent = officeCount ? data.consultorios[state.rotationStartIndex % officeCount] : "-";
  $("exportBtn").disabled = exporting || state.ocrBusy || data.unassignedCount > 0 ||
    !(data.assigned.length || data.odonto.length);
  setHtml(
    "legendPreview",
    data.legend.length
      ? data.legend
          .map(
            (office) =>
              `<div class="legend-item"><strong>${office.id}</strong><span>=</span><span>${escapeHtml(office.name)}</span></div>`
          )
          .join("")
      : data.unassignedCount > 0 || !data.odonto.length
        ? `<div class="status error">Ative consultórios na lateral.</div>`
        : ""
  );
  $("legendPreview").classList.toggle("hidden", !data.legend.length && !data.unassignedCount && Boolean(data.odonto.length));
  $("patientColumns").className = `patient-columns ${data.previewColumns.length > 1 ? "two" : ""}`;
  setHtml(
    "patientColumns",
    data.previewColumns
      .map(
        (columnPatients) =>
          `<div class="patient-list">${columnPatients.map((patient) => `<div class="patient-row"><div class="patient-name">${escapeHtml(patient.name.toUpperCase())}</div><div class="room">${escapeHtml(patient.consultorio)}</div></div>`).join("")}</div>`
      )
      .join("")
  );
  setHtml(
    "odontoPreview",
    data.odonto.length
      ? `<div class="odonto"><div class="odonto-title">Odontologia</div><div class="stack" style="gap:6px">${data.odonto.map((patient) => `<div class="odonto-row"><span>${escapeHtml(patient.name)}</span><span style="color:var(--muted)">${escapeHtml(patient.age ?? "")}</span></div>`).join("")}</div></div>`
      : ""
  );
  const flagged = [...data.assigned, ...data.odonto].filter(
    (patient) => patient.confidence < 96 || nameLooksSuspicious(patient.name)
  );
  $("flagWarning").classList.toggle("hidden", !flagged.length);
}

function renderVerification() {
  const panel = $("verificationPanel");
  panel.classList.toggle("hidden", !state.verificationMode);
  if (!state.verificationMode) return;
  const rows = state.verificationResults.map(({ name, consultorio, uncertain }) =>
    '<div class="verification-result' + (uncertain ? ' warn' : '') + '"><div>' +
    escapeHtml(name) + (uncertain ? ' · Conferir identidade' : '') +
    '</div><div class="verification-room">' + escapeHtml(consultorio) + '</div></div>'
  ).join("");
  setHtml("verificationPanel",
    '<strong>Comparar duas filas</strong><div class="hint">' + escapeHtml(state.ocrStatus) + '</div>' +
    '<input id="verificationFile" type="file" accept="image/*" hidden />' +
    '<div class="actions"><button class="btn" data-action="chooseVerification">Escolher segunda imagem</button></div>' +
    (rows ? '<div class="stack">' + rows + '</div>' : '')
  );
}

function renderReadingSummary() {
  const box = $("readingSummary");
  box.classList.toggle("hidden", !state.ocrLog);
  setHtml(
    "readingSummary",
    state.ocrLog
      ? `${collapseButton(state.showReadingSummary, "Resumo das leituras", "Abrir / fechar", "toggleReading")}${state.showReadingSummary ? `<textarea id="ocrLog" class="input" rows="7">${escapeHtml(state.ocrLog)}</textarea>` : ""}`
      : ""
  );
}

function renderTop() {
  $("fastTrackBtn").classList.toggle("off", !state.includeFastTrack);
  $("verificationBtn").classList.toggle("off", !state.verificationMode);
  $("fastTrackBtn").setAttribute("aria-pressed", state.includeFastTrack);
  $("verificationBtn").setAttribute("aria-pressed", state.verificationMode);
  $("downloadLink").classList.toggle("hidden", !state.generatedImageDataUrl);
  $("copyBtn").classList.toggle("hidden", !state.generatedImageDataUrl);
  $("downloadLink").href = state.generatedImageDataUrl || "#";
}

function render() {
  const data = getComputedData();
  renderTop();
  renderLeftSections(data);
  renderPreview(data);
  renderVerification();
  renderReadingSummary();
  updateReadingView();
  if ($("rawInput").value !== state.rawInput) $("rawInput").value = state.rawInput;
  attachDynamicListeners();
}

function refreshComputedView() {
  const data = getComputedData();
  renderTop();
  renderPreview(data);
}

function attachDynamicListeners() {
  document.querySelectorAll("[data-action]").forEach((el) => {
    el.onclick = () => runAction(el.dataset.action);
  });
  document.querySelectorAll("[data-move]").forEach((el) => {
    el.onclick = () => {
      const [id, direction] = el.dataset.move.split(":");
      moveLeftSection(id, direction);
      scheduleLocalSave();
    };
  });
  document.querySelectorAll("[data-office-toggle]").forEach((el) => {
    el.onclick = () => {
      const data = getComputedData();
      const next = data.officeConfig.map((item) =>
        item.id === el.dataset.officeToggle ? { ...item, active: !item.active } : item
      );
      state.legendInput = serializeOfficeConfig(next);
      invalidateExport();
      scheduleLocalSave();
      render();
    };
  });
  document.querySelectorAll("[data-office-name]").forEach((el) => {
    el.oninput = () => {
      const data = getComputedData();
      const next = data.officeConfig.map((item) =>
        item.id === el.dataset.officeName
          ? { ...item, name: el.value, active: el.value.trim() ? true : item.active }
          : item
      );
      state.legendInput = serializeOfficeConfig(next);
      invalidateExport();
      const officeRow = el.closest(".office-row");
      const officeId = officeRow?.querySelector(".office-id");
      if (officeId) {
        officeId.classList.toggle("on", Boolean(el.value.trim()));
        officeId.classList.toggle("off", !el.value.trim());
      }
      scheduleLocalSave();
      refreshComputedView();
    };
  });
  const rawInput = $("rawInput");
  if (rawInput)
    rawInput.oninput = () => {
      state.rawInput = rawInput.value;
      invalidateExport();
      scheduleLocalSave();
      refreshComputedView();
      updateReadingView();
    };
  const ocrLog = $("ocrLog");
  if (ocrLog)
    ocrLog.oninput = () => {
      state.ocrLog = ocrLog.value;
    };
  const mainFile = $("mainFile");
  if (mainFile) mainFile.onchange = () => selectImage(mainFile.files?.[0]);
  const verificationFile = $("verificationFile");
  if (verificationFile)
    verificationFile.onchange = () =>
      selectImage(verificationFile.files?.[0], true);
  const dropzone = $("dropzone");
  if (dropzone) {
    dropzone.ondragover = (event) => {
      event.preventDefault();
      dropzone.classList.add("drag");
    };
    dropzone.ondragleave = (event) => {
      event.preventDefault();
      dropzone.classList.remove("drag");
    };
    dropzone.ondrop = (event) => {
      event.preventDefault();
      dropzone.classList.remove("drag");
      selectImage(event.dataTransfer.files?.[0]);
    };
  }
}

function runAction(action) {
  if (action === "toggleLegend") state.showLegend = !state.showLegend;
  if (action === "toggleUpload") state.showUpload = !state.showUpload;
  if (action === "toggleReading") state.showReadingSummary = !state.showReadingSummary;
  if (action === "chooseMain") {
    $("mainFile")?.click();
    return;
  }
  if (action === "chooseVerification") {
    $("verificationFile")?.click();
    return;
  }
  scheduleLocalSave();
  render();
}

function loadImageFromDataURL(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Falha ao abrir imagem."));
    img.src = dataUrl;
  });
}
function preprocessImage(img, options) {
  const { grayscale = false, contrast = 1, threshold = null } = options;
  const scale = Math.min(options.scale, Math.sqrt(MAX_WORK_PIXELS / (img.width * img.height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    if (grayscale) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray;
      g = gray;
      b = gray;
    }
    r = (r - 128) * contrast + 128;
    g = (g - 128) * contrast + 128;
    b = (b - 128) * contrast + 128;
    if (threshold !== null) {
      const val = (r + g + b) / 3 > threshold ? 255 : 0;
      r = val;
      g = val;
      b = val;
    }
    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}
function invalidateExport() {
  exportVersion += 1;
  state.generatedImageDataUrl = "";
  $("exportError").classList.add("hidden");
}

function discardReading() {
  const previous = reading;
  reading = null;
  previous?.controller?.abort();
  if (previous) URL.revokeObjectURL(previous.url);
  state.ocrBusy = false;
  $("reviewInput").value = "";
  updateReadingView();
}

function updateReadingView() {
  $("imageReview").classList.toggle("hidden", !reading);
  if (!reading) {
    $("readingImage").removeAttribute("src");
    $("openReadingImage").removeAttribute("href");
    return;
  }
  $("readingImage").src = reading.url;
  $("openReadingImage").href = reading.url;
  $("imageReviewLabel").textContent = reading.verification ? "Revisar segunda imagem" : "Revisar print da fila";
  $("reviewStatus").textContent = reading.status;
  $("reviewFields").classList.toggle("hidden", !reading.hasRows);
  $("applyOcrBtn").textContent = reading.verification
    ? "Comparar com a base"
    : state.rawInput.trim() ? "Substituir lista atual" : "Aplicar à lista";
  for (const id of ["localOcrBtn", "applyOcrBtn", "reviewInput"]) {
    $(id).disabled = state.ocrBusy;
  }
}

function selectImage(file, verification = false) {
  if (!file) return;
  if (verification && !state.verificationBase.length) return;
  if (!file.type.startsWith("image/") || file.size > MAX_IMAGE_BYTES) {
    showToast("Escolha uma imagem de até 12 MB.");
    return;
  }
  discardReading();
  reading = { url: URL.createObjectURL(file), verification, status: "Print selecionado." };
  if (verification) state.verificationResults = [];
  render();
  void readSelectedImage();
}

async function readLocally(img, setStatus, signal) {
  if (!window.Tesseract) throw new Error("A leitura local não carregou. Reabra o GFluxo.");
  if (location.protocol === "file:") {
    throw new Error("Abra o GFluxo em um servidor local ou na versão hospedada para ler imagens.");
  }
  let worker;
  let currentPass;
  const results = [];
  const table = findAttendanceTable(img);
  try {
    setStatus("Carregando o leitor local…");
    worker = await Tesseract.createWorker(table ? "por" : "por+eng", 1, {
      workerPath: appAssetUrl("vendor/worker.min.js"),
      corePath: appAssetUrl("vendor/tesseract-core"),
      langPath: appAssetUrl("vendor/tessdata"),
      workerBlobURL: false,
      logger: (message) => {
        if (currentPass && message.status === "recognizing text") {
          setStatus("Leitura " + currentPass.label + " · " + Math.round(message.progress * 100) + "%");
        }
      },
      errorHandler: (error) => {
        if (!signal.aborted) setStatus(String(error));
      }
    });
    if (table) {
      const rows = await readAttendanceTable(worker, table, setStatus, signal);
      if (rows) return { rows, log: "Tabela Primeiro Atendimento · " + rows.length + " linha(s)" };
      await worker.setParameters({ tessedit_pageseg_mode: "3", tessedit_char_whitelist: "" });
    }
    for (const pass of OCR_PASSES) {
      signal.throwIfAborted();
      currentPass = pass;
      setStatus("Leitura " + pass.label + "…");
      const canvas = preprocessImage(img, pass);
      try {
        const result = await worker.recognize(canvas);
        results.push(parseHospitalScreenshotText(result.data.text || ""));
      } finally {
        canvas.width = canvas.height = 0;
      }
    }
  } finally {
    if (table) table.canvas.width = table.canvas.height = 0;
    await worker?.terminate();
  }
  return {
    rows: mergeMultiPassResults(results),
    log: results.map((rows, index) => OCR_PASSES[index].label + " · " + rows.length + " linha(s)").join("\n")
  };
}

function serializePatient(patient) {
  return [patient.name, patient.age ?? "", patient.oncologico ? "sim" : "não",
    patient.odonto ? "sim" : "não", patient.confidence, patient.fastTrack ? "sim" : "não"].join(";");
}

async function readSelectedImage() {
  const job = reading;
  if (!job || state.ocrBusy) return;
  state.ocrBusy = true;
  job.controller = new AbortController();
  const setStatus = (message) => {
    if (reading !== job) throw new DOMException("Leitura descartada.", "AbortError");
    job.status = message;
    $("reviewStatus").textContent = message;
  };
  render();
  try {
    setStatus("Preparando leitura local…");
    const img = await loadImageFromDataURL(job.url);
    if (reading !== job) return;
    if (img.naturalWidth * img.naturalHeight > MAX_IMAGE_PIXELS) {
      throw new Error("Imagem grande demais. Recorte a área da fila e tente novamente.");
    }
    // The worker logger can outlive this job, so it updates only the current review.
    const { rows, log } = await readLocally(img, (message) => {
      if (reading === job) setStatus(message);
    }, job.controller.signal);
    if (reading !== job) return;
    state.ocrLog = log;
    if (!rows.length) {
      job.status = "Nenhuma linha legível encontrada. Tente outra leitura ou edite a lista manualmente.";
      return;
    }
    $("reviewInput").value = rows.map(serializePatient).join("\n");
    job.hasRows = true;
    job.status = rows.length + " linha(s). Confira os dados no print antes de aplicar.";
    if (rows.some((row) => row.confidence < 96)) {
      job.status += " As linhas com confiança abaixo de 96 precisam de atenção.";
    }
  } catch (error) {
    if (reading === job) job.status = error.message || "Falha na leitura da imagem.";
  } finally {
    if (reading === job) {
      state.ocrBusy = false;
      render();
    }
  }
}

$("localOcrBtn").onclick = readSelectedImage;
$("discardOcrBtn").onclick = () => {
  discardReading();
  render();
};
$("applyOcrBtn").onclick = () => {
  if (!reading?.hasRows || state.ocrBusy) return;
  const rows = parsePatients($("reviewInput").value);
  if (!rows.length) {
    reading.status = "Inclua ao menos um nome válido.";
    updateReadingView();
    return;
  }
  if (reading.verification) {
    const { matched, uncertain } = compareRemainingPatients(state.verificationBase, rows);
    state.verificationResults = [...matched, ...uncertain.map((row) => ({ ...row, uncertain: true }))];
    state.ocrStatus = matched.length + " correspondência(s) e " + uncertain.length + " identidade(s) a conferir.";
  } else {
    state.rawInput = rows.map(serializePatient).join("\n");
    invalidateExport();
    scheduleLocalSave();
    showToast(rows.length + " linha(s) aplicadas à lista");
  }
  discardReading();
  render();
};

$("closeAllBtn").onclick = () => {
  state.showLegend = false;
  state.showUpload = false;
  state.showReadingSummary = false;
  scheduleLocalSave();
  render();
};
$("rotateBtn").onclick = () => {
  const data = getComputedData();
  state.rotationStartIndex = data.consultorios.length
    ? (state.rotationStartIndex + 1) % data.consultorios.length
    : 0;
  invalidateExport();
  scheduleLocalSave();
  render();
};
$("fastTrackBtn").onclick = () => {
  state.includeFastTrack = !state.includeFastTrack;
  invalidateExport();
  scheduleLocalSave();
  render();
};
$("saveNowBtn").onclick = () => saveLocalState(true);
$("clearTemplateBtn").onclick = () => {
  resetTemplate();
  saveLocalState(false);
  render();
  showToast("Template limpo");
};
$("verificationBtn").onclick = () => {
  const data = getComputedData();
  if (reading?.verification) discardReading();
  if (!state.verificationMode && data.unassignedCount) {
    showToast("Ative consultórios para distribuir a fila antes de comparar.");
    return;
  }
  if (!state.verificationMode && !data.assigned.length && !data.odonto.length) {
    showToast("Carregue uma fila com pacientes antes de comparar.");
    return;
  }
  state.verificationMode = !state.verificationMode;
  state.verificationResults = [];
  state.verificationBase = state.verificationMode
    ? [...data.assigned, ...data.odonto.map((row) => ({ ...row, consultorio: "Odontologia" }))]
    : [];
  state.ocrStatus = `Base com ${state.verificationBase.length} paciente(s). Cole ou escolha a segunda imagem.`;
  render();
};
$("clearBtn").onclick = () => {
  discardReading();
  invalidateExport();
  Object.assign(state, {
    rawInput: "",
    ocrLog: "",
    verificationResults: [],
    verificationBase: [],
    verificationMode: false,
    ocrStatus: "Lista limpa."
  });
  saveLocalState(false);
  render();
  showToast("Lista limpa");
};
$("exportBtn").onclick = async () => {
  const data = getComputedData();
  if (exporting || data.unassignedCount || !(data.assigned.length || data.odonto.length)) return;
  const version = exportVersion;
  exporting = true;
  $("exportBtn").disabled = true;
  $("exportError").classList.add("hidden");
  try {
    if (!window.html2canvas) throw new Error("html2canvas nao carregou. Reabra o app.");
    const target = $("preview");
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const rect = target.getBoundingClientRect();
    const canvas = await html2canvas(target, {
      backgroundColor: "#f4f7fb",
      scale: 2,
      useCORS: true,
      logging: false,
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height)
    });
    if (version !== exportVersion) return;
    state.generatedImageDataUrl = canvas.toDataURL("image/png");
    showToast("PNG gerado");
  } catch (error) {
    if (version !== exportVersion) return;
    $("exportError").textContent = error instanceof Error ? error.message : "Falha ao gerar o PNG.";
    $("exportError").classList.remove("hidden");
    showToast("Falha ao gerar PNG");
  } finally {
    exporting = false;
    refreshComputedView();
  }
};
$("copyBtn").onclick = async () => {
  if (!state.generatedImageDataUrl) return;
  try {
    const blob = await (await fetch(state.generatedImageDataUrl)).blob();
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
    state.ocrStatus = "PNG copiado.";
    showToast("PNG copiado");
  } catch {
    state.ocrStatus = "Copia bloqueada pelo navegador. Use o botao Baixar PNG.";
    showToast("Copia bloqueada");
  }
  render();
};
$("downloadLink").onclick = () => {
  showToast("Download iniciado");
};
window.addEventListener("paste", (event) => {
  const items = Array.from(event.clipboardData?.items || []);
  const imageItem = items.find((item) => item.type.startsWith("image/"));
  if (!imageItem) return;
  const file = imageItem.getAsFile();
  if (!file) return;
  event.preventDefault();
  selectImage(file, state.verificationMode);
});

window.addEventListener("beforeunload", () => saveLocalState(false));

restoreLocalState();
render();
scheduleLocalSave();
