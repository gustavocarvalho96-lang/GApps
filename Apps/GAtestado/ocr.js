(() => {
  // Os rótulos delimitam os valores quando há mais de um campo na mesma linha.
  const rotulos = [
    ["paciente", "Nome\\s*do\\s*Paciente"],
    ["cadastro", "Cadastro"],
    ["atendimentoNumero", "N[º°o0.]*\\s*(?:de|do)?\\s*atendimento"],
    ["atendimentoData", "Data\\s*do\\s*Atendimento"],
    ["atendimentoTipo", "Tipo\\s*do\\s*Atendimento"],
    ["convenio", "Conv[eêé]nio"],
    ["nascimento", "Data\\s*de\\s*Nas(?:c(?:imento)?)?\\.?"],
    ["idade", "Idade"],
    ["sexo", "Sexo"],
    ["cpf", "CPF"],
    ["telefone", "Telefone(?:\\s*do\\s*Paciente)?"],
    ["cns", "CNS(?:\\s*do\\s*Paciente)?"],
    ["endereco", "Endere[çc]o"],
  ];
  const campos = new RegExp(`(?<!\\p{L})(?:${rotulos.map(([campo, rotulo]) =>
    `(?<${campo}>${rotulo})`).join("|")})(?!\\p{L})`, "giu");

  function dataIso(valor, comHora) {
    const match = valor.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})\b(?:\s+(\d{1,2})\s*[:h.]\s*(\d{2}))?/);
    if (!match || (comHora && match[0] !== valor)) return "";
    const [, dia, mes, ano, hora, minuto] = match;
    const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
    if (+ano < 1900 || data.getUTCMonth() !== +mes - 1 || data.getUTCDate() !== +dia) return "";
    const iso = `${ano}-${mes.padStart(2, "0")}-${dia.padStart(2, "0")}`;
    if (!comHora) return iso;
    if (hora === undefined || +hora > 23 || +minuto > 59) return "";
    return `${iso}T${hora.padStart(2, "0")}:${minuto}`;
  }

  function limparValor(campo, valor) {
    switch (campo) {
      case "paciente":
        return /^[\p{L}][\p{L}\s.'’\-]+$/u.test(valor) && valor.split(/\s+/).length > 1 ? valor : "";
      case "cadastro":
        return /^\d{2,25}$/.test(valor) ? valor : "";
      case "atendimentoNumero": {
        const compacto = valor.replace(/\s/g, "");
        return /^\d{2,15}(?:\/\d{4})?$/.test(compacto) ? compacto : "";
      }
      case "atendimentoData":
        return dataIso(valor, true);
      case "nascimento":
        return dataIso(valor, false);
      case "sexo": {
        if (/^(feminino|f)$/i.test(valor)) return "Feminino";
        if (/^(masculino|m)$/i.test(valor)) return "Masculino";
        return /^n[ãa]o informado$/i.test(valor) ? "Não informado" : "";
      }
      case "cpf": {
        const digitos = valor.replace(/[.\-\s]/g, "");
        const grupos = digitos.match(/^(\d{3})(\d{3})(\d{3})(\d{2})$/);
        return grupos ? `${grupos[1]}.${grupos[2]}.${grupos[3]}-${grupos[4]}` : "";
      }
      case "cns": {
        const digitos = valor.replace(/\s/g, "");
        return /^\d{15}$/.test(digitos) ? digitos : "";
      }
      case "telefone": {
        if (!/^[\d\s()\-+]+$/.test(valor)) return "";
        const digitos = valor.replace(/\D/g, "");
        if (digitos.length >= 8 && digitos.length <= 13) return valor;
        return "";
      }
      case "idade":
        return "";
      default:
        return valor;
    }
  }

  function extrairCampos(texto) {
    const dados = {};
    for (const linha of texto.normalize("NFC").split(/\r?\n/)) {
      const marcadores = Array.from(linha.matchAll(campos));
      for (let i = 0; i < marcadores.length; i++) {
        const marcador = marcadores[i];
        const campo = Object.keys(marcador.groups).find((nome) => marcador.groups[nome] !== undefined);
        const valor = linha.slice(marcador.index + marcador[0].length, marcadores[i + 1]?.index)
          .replace(/^[\s:;|!/"“”‘’—–-]+|[\s|!"“”‘’—–]+$/g, "").replace(/\s+/g, " ");
        const limpo = limparValor(campo, valor);
        if (limpo && !dados[campo]) dados[campo] = limpo;
      }
      if (dados.paciente && dados.endereco) break;
    }
    return dados;
  }

  function prepararImagem(imagem) {
    const escala = Math.min(1600 / imagem.naturalWidth, 2600 / imagem.naturalHeight);
    const width = Math.max(1, Math.round(imagem.naturalWidth * escala));
    const height = Math.max(1, Math.round(imagem.naturalHeight * escala));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(imagem, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height);
    const { data } = pixels;
    const tinta = new Uint8Array(width * height);
    for (let i = 0; i < tinta.length; i++) {
      const px = i * 4;
      tinta[i] = data[px] + data[px + 1] + data[px + 2] < 510 ? 1 : 0;
    }

    // Apaga traços longos das caixas sem cortar as letras no interior.
    function apagarLinhas(quantidade, comprimento, passoLinha, passoPixel, minimo) {
      for (let linha = 0; linha < quantidade; linha++) {
        let inicio = 0;
        const base = linha * passoLinha;
        for (let fim = 0; fim <= comprimento; fim++) {
          if (fim < comprimento && tinta[base + fim * passoPixel]) continue;
          if (fim - inicio >= minimo) {
            for (let pos = inicio; pos < fim; pos++) {
              const px = (base + pos * passoPixel) * 4;
              data[px] = data[px + 1] = data[px + 2] = 255;
            }
          }
          inicio = fim + 1;
        }
      }
    }

    apagarLinhas(height, width, width, 1, Math.max(30, width * 0.075));
    apagarLinhas(width, height, 1, width, Math.max(18, width * 0.018));
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  }

  const recursos = new URL("../GFluxo/vendor/", document.currentScript.src);
  async function carregarLeitor() {
    if (window.Tesseract) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("tesseract.min.js", recursos);
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error("Não foi possível carregar o leitor de imagens."));
      };
      document.head.append(script);
    });
  }

  async function lerAtendimento(arquivo, progresso) {
    if (location.protocol === "file:") {
      throw new Error("Abra a versão online do GApps para usar a leitura de imagens.");
    }
    if (!arquivo.type.startsWith("image/") || arquivo.type === "image/svg+xml" || arquivo.size > 12 * 1024 * 1024) {
      throw new Error("Escolha uma imagem de até 12 MB, como PNG ou JPEG.");
    }

    const url = URL.createObjectURL(arquivo);
    let worker;
    let canvas;
    try {
      const imagem = new Image();
      imagem.src = url;
      try {
        await imagem.decode();
      } catch {
        throw new Error("Não foi possível abrir a imagem. Tente um arquivo PNG ou JPEG.");
      }
      canvas = prepararImagem(imagem);
      await carregarLeitor();
      worker = await window.Tesseract.createWorker("por", 1, {
        workerPath: new URL("worker.min.js", recursos).href,
        corePath: new URL("tesseract-core", recursos).href,
        langPath: new URL("tessdata", recursos).href,
        workerBlobURL: false,
        logger: ({ status, progress }) => {
          if (status === "recognizing text") progresso(`Lendo imagem… ${Math.round(progress * 100)}%`);
        },
      });
      await worker.setParameters({ tessedit_pageseg_mode: "6" });
      const { data } = await worker.recognize(canvas);
      return extrairCampos(data.text);
    } finally {
      URL.revokeObjectURL(url);
      if (canvas) canvas.width = canvas.height = 0;
      await worker?.terminate();
    }
  }

  window.lerAtendimentoAtestado = lerAtendimento;
})();
