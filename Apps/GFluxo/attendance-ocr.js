// Column positions relative to the outer edge of the "Primeiro Atendimento" table.
const ATTENDANCE_COLUMNS = {
  id: [0.018, 0.071],
  name: [0.078, 0.285],
  age: [0.291, 0.333],
  categories: [0.341, 0.707],
  header: [0.016, 0.707]
};

function findAttendanceTable(image) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1200 / image.width, 2400 / image.height);
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { width, height } = canvas;
  const { data } = context.getImageData(0, 0, width, height);
  const bars = [];
  let current = null;
  for (let y = 0; y < height; y++) {
    let first = -1;
    let last = -1;
    let blue = 0;
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (b - r < 35 || b - g < 20 || r > 95 || g > 120) continue;
      if (first < 0) first = x;
      last = x;
      blue++;
    }
    if (blue * 2 >= width * 0.55 && blue * 2 >= (last - first) * 0.7) {
      if (!current) {
        current = { top: y, bottom: y, x: first, width: last - first + 2 };
        bars.push(current);
      }
      current.bottom = y;
      if (last - first + 2 > current.width) {
        current.x = first;
        current.width = last - first + 2;
      }
    } else {
      current = null;
    }
  }
  const candidates = bars.filter((bar) => bar.bottom - bar.top >= 8 * bar.width / 560)
    .sort((a, b) => (b.bottom - b.top) - (a.bottom - a.top));
  // A crop can start directly at the gray column headings, with no blue title.
  for (let y = 0; y < Math.min(height, Math.ceil(width * 0.07)); y++) {
    let count = 0;
    let left = -1;
    let right = -1;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i] < 140 || data[i] > 210 || Math.abs(data[i] - data[i + 2]) > 18) continue;
      if (left < 0) left = x;
      right = x;
      count++;
    }
    if (count >= width * 0.75) {
      const outerWidth = (right - left + 1) / 0.984;
      candidates.push({ x: left - outerWidth * 0.016, width: outerWidth, scanFrom: 0 });
      break;
    }
  }
  for (const candidate of candidates) {
    const unit = candidate.width / 560;
    const column = (fraction) => Math.max(0, Math.min(width, Math.round(candidate.x + candidate.width * fraction)));
    let headerTop = -1;
    let headerBottom = -1;
    const scanFrom = candidate.scanFrom ?? candidate.bottom + Math.max(1, Math.round(3 * unit));
    const until = Math.min(height, scanFrom + Math.ceil(32 * unit));
    for (let y = scanFrom; y < until; y++) {
      let gray = 0;
      const left = column(0.08), right = column(0.70);
      for (let x = left; x < right; x++) {
        const i = (y * width + x) * 4;
        if (data[i] >= 140 && data[i] <= 210 && Math.abs(data[i] - data[i + 2]) <= 18) gray++;
      }
      if (gray >= (right - left) * 0.5) {
        if (headerTop < 0) headerTop = y;
        headerBottom = y;
      } else if (headerTop >= 0 && y - headerBottom > Math.max(2, 2 * unit)) {
        break;
      }
    }
    if (headerTop < 0 || headerBottom - headerTop < 7 * unit) continue;
    const top = headerBottom + Math.max(2, Math.round(2 * unit));
    const ink = (y, from, to) => {
      let count = 0;
      for (let x = column(from); x < column(to); x++) {
        if (data[(y * width + x) * 4] < 155) count++;
      }
      return count;
    };
    let lastInk = top;
    const gap = Math.max(14, Math.ceil(24 * unit));
    for (let y = top; y < height && y - lastInk < gap; y++) {
      if (ink(y, 0.025, 0.28) >= Math.max(3, 3 * unit)) lastInk = y;
    }
    if (lastInk - top < 3 * unit) continue;
    return {
      canvas, column, ink, unit, top, headerTop, headerBottom,
      bottom: Math.min(height, lastInk + Math.ceil(3 * unit))
    };
  }
  return null;
}

function attendanceCrop(table, field, options) {
  const [from, to] = ATTENDANCE_COLUMNS[field];
  const x = table.column(from);
  const width = table.column(to) - x;
  const y = field === "header" ? table.headerTop : table.top;
  const height = (field === "header" ? table.headerBottom : table.bottom) - y + 1;
  const scale = Math.min(options.scale / table.unit, 3500 / height, 3000 / width);
  const scaledWidth = Math.max(1, Math.round(width * scale));
  const scaledHeight = Math.max(1, Math.round(height * scale));
  const pad = 12;
  const canvas = document.createElement("canvas");
  canvas.width = scaledWidth + pad * 2;
  canvas.height = scaledHeight + pad * 2;
  const context = canvas.getContext("2d", { willReadFrequently: options.contrast });
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(table.canvas, x, y, width, height, pad, pad, scaledWidth, scaledHeight);
  if (options.contrast) {
    const pixels = context.getImageData(pad, pad, scaledWidth, scaledHeight);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = field === "header"
        ? (pixels.data[i] - 65) * 2.25
        : (pixels.data[i] - 150) * 2.75 + 65;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
    }
    context.putImageData(pixels, pad, pad);
  }
  return { canvas, pad, scale, y };
}

function attendanceLines(tsv, crop) {
  const lines = new Map();
  for (const entry of tsv.split("\n")) {
    const [level, page, block, paragraph, line, , left, top, width, height, confidence, text] = entry.split("\t");
    if (level !== "5" || !text?.trim()) continue;
    const key = [page, block, paragraph, line].join("/");
    if (!lines.has(key)) {
      const first = crop.y + (Number(top) - crop.pad) / crop.scale;
      lines.set(key, {
        top: first, bottom: first + Number(height) / crop.scale,
        left: Number(left), right: Number(left) + Number(width), words: [], confidence: []
      });
    }
    const row = lines.get(key);
    row.left = Math.min(row.left, Number(left));
    row.right = Math.max(row.right, Number(left) + Number(width));
    row.words.push(text.trim());
    row.confidence.push(Number(confidence));
  }
  return [...lines.values()].map((row) => ({
    top: row.top,
    bottom: row.bottom,
    width: (row.right - row.left) / crop.scale,
    text: row.words.join(" "),
    score: row.confidence.reduce((sum, value) => sum + value, 0) / row.words.length
  })).sort((a, b) => a.top - b.top);
}

function attendanceHasIdInk(table, line) {
  let dark = 0;
  for (let y = Math.max(table.top, Math.floor(line.top)); y <= Math.min(table.bottom, Math.ceil(line.bottom)); y++) {
    dark += table.ink(y, ...ATTENDANCE_COLUMNS.id);
  }
  return dark >= Math.max(4, 4 * table.unit * table.unit);
}

function mergeAttendanceNames(table, passes) {
  const found = [];
  for (const line of passes.flat().sort((a, b) => a.top - b.top)) {
    const name = sanitizeName(line.text).replace(/^[^\p{L}]+|[^\p{L}\p{M}]+$/gu, "");
    if (!/\p{L}{2,}/u.test(name)) continue;
    const sameLine = found.find((row) => Math.abs(row.top - line.top) <= 3 * table.unit);
    const quality = line.score + Math.min(30, name.length);
    if (!sameLine) found.push({ ...line, name, quality });
    else if (quality > sameLine.quality) Object.assign(sameLine, { ...line, name, quality });
  }
  const rows = [];
  for (const line of found) {
    const prior = rows.at(-1);
    if (attendanceHasIdInk(table, line)) {
      rows.push({ ...line, lines: [line] });
    } else if (prior && line.top - prior.bottom <= 8 * table.unit &&
               line.top - prior.top < 16 * table.unit) {
      prior.name += " " + line.name;
      prior.lines.push(line);
    }
  }
  return rows;
}

async function readAttendanceTable(worker, table, setStatus, signal) {
  async function recognize(field, options) {
    signal.throwIfAborted();
    const header = field === "header";
    const crop = attendanceCrop(table, field, options);
    try {
      await worker.setParameters({
        tessedit_pageseg_mode: header && !options.contrast ? "7" : "6",
        tessedit_char_whitelist: field === "age" ? "0123456789" : ""
      });
      const { data } = await worker.recognize(crop.canvas, {}, { text: true, tsv: true });
      return header ? data.text : attendanceLines(data.tsv, crop);
    } finally {
      crop.canvas.width = crop.canvas.height = 0;
    }
  }
  const isAttendanceHeader = (text) => {
    const header = normalizeLoose(text);
    return /\bPACIENTE\b/.test(header) && /\b(?:IDADE|SETOR|ESPECIALIDADE)\b/.test(header);
  };
  if (!isAttendanceHeader(await recognize("header", { scale: 7 })) &&
      !isAttendanceHeader(await recognize("header", { scale: 5, contrast: true }))) return null;
  setStatus("Lendo a coluna de pacientes…");
  let names = mergeAttendanceNames(table, [
    await recognize("name", { scale: 5 }),
    await recognize("name", { scale: 5, contrast: true }),
    await recognize("name", { scale: 7 })
  ]);
  if (!names.length) return [];
  setStatus("Conferindo idade e categorias por linha…");
  const ages = [
    await recognize("age", { scale: 5 }),
    await recognize("age", { scale: 5, contrast: true }),
    await recognize("age", { scale: 7, contrast: true })
  ];
  const categories = await recognize("categories", { scale: 5, contrast: true });
  try {
    setStatus("Carregando o leitor local de nomes…");
    names = await refineAttendanceNames(table, names, setStatus, signal);
  } catch {
    signal.throwIfAborted();
  }
  const aligned = (line, name) => Math.abs(line.top - name.top) <= 3.5 * table.unit;
  return names.map((name) => {
    const readAges = ages.map((pass) => pass.find((line) =>
      aligned(line, name) && line.score >= 35 && /^\d{1,3}$/.test(line.text) &&
      Number(line.text) <= 120 && (line.text.length > 1 || line.width <= 5 * table.unit)
    )).filter(Boolean);
    const age = readAges.find((line) =>
      line.score >= 60 && readAges.filter((other) => other.text === line.text).length >= 2
    );
    const labels = normalizeLoose(categories.filter((line) => aligned(line, name)).map((line) => line.text).join(" "));
    return {
      name: titleCaseName(name.name),
      age: age ? Number(age.text) : null,
      odonto: /\bODONTO(?:LOGIA)?\b/.test(labels),
      oncologico: /\b(?:ONCO|ONCOLOGIA|ONCOLOGIC[OA])\b/.test(labels),
      fastTrack: /\bFAST\s*TRACK\b/.test(labels),
      confidence: 75
    };
  });
}
