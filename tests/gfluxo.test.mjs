import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const js = await readFile(new URL("../Apps/GFluxo/app.js", import.meta.url), "utf8");
const attendanceJs = await readFile(new URL("../Apps/GFluxo/attendance-ocr.js", import.meta.url), "utf8");
const attendanceNamesJs = await readFile(new URL("../Apps/GFluxo/attendance-names.js", import.meta.url), "utf8");
const functions = vm.runInNewContext(
  attendanceJs + "\n" + attendanceNamesJs + "\n" +
  js.slice(0, js.indexOf('$("localOcrBtn").onclick')) +
  "\n({ parsePatients, parseHospitalScreenshotText, compareRemainingPatients, mergeMultiPassResults, attendanceLines, mergeAttendanceNames, decodeAttendanceName, chooseAttendanceName })",
  { URL, document: {}, window: { location: { href: "https://example.test/GFluxo.html" } } }
);

test("OCR local lê idade, nomes e categorias da mesma linha", () => {
  const rows = functions.parseHospitalScreenshotText("481294 ÉRICA D’ÁVILA 34 FAST TRACK\nOLÍVIA LOPES 120 ODONTOLOGIA\nIDADE TEMPO 50");
  assert.equal(rows.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(rows[0])), { name: "Érica D’Ávila", age: 34, odonto: false, oncologico: false, fastTrack: true });
  assert.equal(rows[1].age, 120);
  assert.equal(rows[1].odonto, true);
  const merged = functions.mergeMultiPassResults([[], rows, rows]);
  assert.equal(merged[0].name, rows[0].name);
  assert.ok(merged[0].confidence < 96);
});

test("a fila preserva homônimos e a comparação exige correspondência individual", () => {
  const base = functions.parsePatients("Ana Maria;21\nAna Maria;30\nBruna Borges;50");
  assert.equal(base.length, 3);
  const result = functions.compareRemainingPatients(base, functions.parsePatients("ana maria;30\nBruna Borges;51"));
  assert.equal(result.matched.length, 1);
  assert.equal(result.matched[0].age, 30);
  assert.equal(result.uncertain.length, 2);
});

test("lê os nomes por posição e preserva o sobrenome que continua sem outro atendimento", () => {
  const tsv = [
    "5\t1\t1\t1\t1\t1\t12\t12\t50\t20\t72\tBeatriz",
    "5\t1\t1\t1\t1\t2\t65\t12\t30\t20\t83\tLima",
    "5\t1\t1\t2\t1\t1\t12\t62\t40\t20\t88\tIsabel",
    "5\t1\t1\t2\t1\t2\t55\t62\t42\t20\t92\tCosta",
    "5\t1\t1\t2\t2\t1\t12\t112\t50\t20\t67\tSilveira"
  ].join("\n");
  const lines = functions.attendanceLines(tsv, { scale: 5, pad: 12, y: 100 });
  assert.deepEqual(Array.from(lines, ({ top }) => top), [100, 110, 120]);
  const table = { unit: 1, top: 100, bottom: 128, ink: (y) => y < 115 ? 5 : 0 };
  const merged = functions.mergeAttendanceNames(table, [lines, lines]);
  assert.deepEqual(Array.from(merged, ({ name }) => name), ["Beatriz Lima", "Isabel Costa Silveira"]);
});

test("localiza a tabela quando o recorte começa no cabeçalho cinza", () => {
  const width = 565, height = 82;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  const paint = (left, top, right, bottom, gray) => {
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        pixels.fill(gray, (y * width + x) * 4, (y * width + x) * 4 + 3);
      }
    }
  };
  paint(7, 0, width, 14, 180);
  paint(20, 16, 38, 21, 90);
  paint(44, 16, 100, 21, 90);
  paint(20, 26, 38, 31, 90);
  paint(44, 26, 100, 31, 90);
  const canvas = {
    getContext: () => ({ drawImage() {}, getImageData: () => ({ data: pixels }) })
  };
  const find = vm.runInNewContext(attendanceJs + "\nfindAttendanceTable", {
    document: { createElement: () => canvas }
  });
  const table = find({ width, height });
  assert.equal(table.headerTop, 0);
  assert.equal(table.headerBottom, 13);
  assert.equal(table.top, 15);
  assert.ok(table.column(0.078) >= 41 && table.column(0.078) <= 44);
  assert.ok(table.bottom >= 30 && table.bottom <= 35);
});

test("o leitor latino preserva letras duplas somente quando separadas pelo marcador CTC", () => {
  const winningClasses = [0, 1, 1, 2, 0, 2, 1, 3];
  const output = {
    dims: [1, winningClasses.length, 4],
    data: winningClasses.flatMap((winner) => [0, 1, 2, 3].map((index) => index === winner ? 1 : 0))
  };
  assert.equal(functions.decodeAttendanceName(output, ["", "A", "L", " "]).name, "ALLA");
});

test("aceita uma grafia corroborada quando o primeiro leitor dividiu um nome em duas palavras", () => {
  const raw = "Bea triz Ferreira da Costa";
  const first = { name: "Beatriz Ferreira da Costa", score: 0.95 };
  const second = { name: "Beatriz Ferreira da Casta", score: 0.93 };
  assert.equal(functions.chooseAttendanceName([first, second], raw), first);
  assert.equal(functions.chooseAttendanceName([first, { name: "Beatriz Costa", score: 0.99 }], raw), undefined);
});
