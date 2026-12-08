let attendanceNameModel;

function prepareAttendanceNameReader() {
  if (!attendanceNameModel) {
    attendanceNameModel = (async () => {
      const base = appAssetUrl("vendor/paddle-ocr/");
      const [ort, dictionaryResponse] = await Promise.all([
        import(base + "ort.wasm.min.mjs"),
        fetch(base + "ppocrv6_dict.json")
      ]);
      if (!dictionaryResponse.ok) throw new Error("Dicionário do leitor de nomes indisponível.");
      const dictionary = ["", ...await dictionaryResponse.json(), " "];
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = base;
      const model = await ort.InferenceSession.create(base + "rec-small-v6.onnx", { executionProviders: ["wasm"] });
      return { ort, model, dictionary };
    })().catch((error) => {
      attendanceNameModel = null;
      throw error;
    });
  }
  return attendanceNameModel;
}

function decodeAttendanceName(output, dictionary) {
  const [, steps, classes] = output.dims;
  if (classes !== dictionary.length) throw new Error("Dicionário incompatível com o leitor de nomes.");
  let previous = 0;
  let text = "";
  let confidence = 0;
  let count = 0;
  for (let step = 0; step < steps; step++) {
    const start = step * classes;
    let best = 0;
    for (let index = 1; index < classes; index++) {
      if (output.data[start + index] > output.data[start + best]) best = index;
    }
    if (best && best !== previous) {
      text += dictionary[best];
      confidence += output.data[start + best];
      count++;
    }
    previous = best;
  }
  return { name: sanitizeName(text), score: count ? confidence / count : 0 };
}

async function recognizeAttendanceName(reader, source, rect, smoothing) {
  const height = 48;
  const width = Math.min(960, Math.max(16, Math.round(height * rect.width / rect.height)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = smoothing;
  context.drawImage(source, rect.left, rect.top, rect.width, rect.height, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const size = width * height;
  const values = new Float32Array(size * 3);
  for (let pixel = 0; pixel < size; pixel++) {
    const offset = pixel * 4;
    values[pixel] = (pixels[offset + 2] - 127.5) / 127.5;
    values[size + pixel] = (pixels[offset + 1] - 127.5) / 127.5;
    values[size * 2 + pixel] = (pixels[offset] - 127.5) / 127.5;
  }
  const input = new reader.ort.Tensor("float32", values, [1, 3, height, width]);
  try {
    const result = await reader.model.run({ [reader.model.inputNames[0]]: input });
    const output = result[reader.model.outputNames[0]];
    try {
      return decodeAttendanceName(output, reader.dictionary);
    } finally {
      output.dispose();
    }
  } finally {
    input.dispose();
  }
}

function attendanceNameBounds(table, line, previous, next) {
  const pad = Math.max(1, Math.round(2 * table.unit));
  const left = table.column(ATTENDANCE_COLUMNS.name[0]);
  const right = table.column(ATTENDANCE_COLUMNS.name[1]);
  const min = previous ? Math.floor((previous.bottom + line.top) / 2) : table.top;
  const max = next ? Math.ceil((line.bottom + next.top) / 2) : table.bottom + 1;
  const top = Math.max(min, Math.floor(line.top) - pad);
  const bottom = Math.min(max, Math.ceil(line.bottom) + pad);
  if (bottom <= top || right <= left) return null;
  const context = table.canvas.getContext("2d");
  const width = right - left;
  const height = bottom - top;
  const pixels = context.getImageData(left, top, width, height).data;
  let firstInk = width;
  let lastInk = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < firstInk; x++) {
      if (pixels[(y * width + x) * 4] < 185) firstInk = x;
    }
    for (let x = lastInk + 1; x < width; x++) {
      if (pixels[(y * width + x) * 4] < 185) lastInk = x;
    }
  }
  const start = Math.max(0, firstInk - Math.max(1, Math.round(table.unit)));
  return lastInk < 0 ? null : {
    left: left + start, top, height, width: Math.min(width, lastInk + 1 + pad * 2) - start,
    leftMargin: start
  };
}

function chooseAttendanceName(readings, fallback, topAligned) {
  const words = (name) => name.split(" ").length;
  const fallbackWords = words(fallback);
  const minimum = fallbackWords === 1 ? 0.64 : 0.75;
  const candidates = readings.filter((reading) => {
    if (reading.score < minimum || !reading.name) return false;
    if (words(reading.name) >= fallbackWords) return true;
    // Tesseract sometimes splits one name in two; accept a full line corroborated by another crop.
    const letters = (name) => normalizeLoose(name).replace(/[^\p{L}]/gu, "").length;
    return reading.score >= 0.88 && letters(reading.name) >= letters(fallback) * 0.85 &&
      readings.some((other) => other !== reading && other.score >= 0.88 &&
        words(other.name) === words(reading.name) && levenshteinSimilarity(other.name, reading.name) >= 0.88);
  }).sort((a, b) => b.score - a.score);
  const [highest, alternative] = candidates;
  if (topAligned && candidates.includes(topAligned) && highest.score - topAligned.score <= 0.035) {
    return topAligned;
  }
  return alternative && highest.score - alternative.score < 0.025 &&
    alternative.name.length > highest.name.length ? alternative : highest;
}

async function refineAttendanceNames(table, names, setStatus, signal) {
  const reader = await prepareAttendanceNameReader();
  const lines = names.flatMap((row) => row.lines);
  const updated = new Map();
  for (const [index, line] of lines.entries()) {
    signal.throwIfAborted();
    setStatus(`Conferindo a grafia dos nomes (${index + 1}/${lines.length})…`);
    const bounds = attendanceNameBounds(table, line, lines[index - 1], lines[index + 1]);
    if (!bounds) continue;
    const first = await recognizeAttendanceName(reader, table.canvas, bounds, "low");
    const inset = Math.max(1, Math.round(table.unit));
    const narrow = { ...bounds, top: bounds.top + inset, height: bounds.height - inset * 2 };
    const second = await recognizeAttendanceName(reader, table.canvas, narrow.height >= 4 ? narrow : bounds, "high");
    const oneWord = !line.name.includes(" ");
    const readings = [first, second];
    if (!oneWord && normalizeLoose(first.name) !== normalizeLoose(second.name) && bounds.leftMargin &&
        bounds.height > 4 * inset) {
      // Include a little more space before the first letter while trimming the top edge.
      readings.push(await recognizeAttendanceName(reader, table.canvas, {
        ...bounds,
        left: bounds.left - inset,
        width: bounds.width + inset,
        top: bounds.top + inset,
        height: bounds.height - inset
      }, "low"));
    }
    if (oneWord && bounds.leftMargin) {
      readings.push(await recognizeAttendanceName(reader, table.canvas, {
        ...bounds, left: bounds.left - bounds.leftMargin, width: bounds.width + bounds.leftMargin
      }, "low"));
    }
    let topAligned;
    if (index === 0 && bounds.top > table.top && bounds.top - table.top <= 2 * inset &&
        [first, second].every(({ name }) => name.split(" ").length < line.name.split(" ").length)) {
      // The first row can use the whitespace next to the header as additional top padding.
      topAligned = await recognizeAttendanceName(reader, table.canvas, {
        ...bounds, top: Math.max(table.top, bounds.top - inset)
      }, "low");
      readings.push(topAligned);
    }
    const best = chooseAttendanceName(readings, line.name, topAligned);
    if (best) updated.set(line, best.name);
  }
  return names.map((row) => ({
    ...row,
    name: row.lines.map((line) => updated.get(line) || line.name).join(" ")
  }));
}
