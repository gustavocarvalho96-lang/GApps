(() => {
  const form = document.querySelector("#atestado-form");
  const gerar = document.querySelector("#gerar");
  const imprimir = document.querySelector("#imprimir");
  const abrirPdf = document.querySelector("#abrir-pdf");
  const status = document.querySelector("#form-status");
  const idade = document.querySelector("#idade");
  const busca = document.querySelector("#cid-busca");
  const resultados = document.querySelector("#cid-resultados");
  const campoResultados = document.querySelector("#cid-resultados-campo");
  const statusCid = document.querySelector("#cid-status");
  const selecionado = document.querySelector("#cid-selecionado");
  const descricao = document.querySelector("#cid-descricao");
  const remover = document.querySelector("#cid-remover");
  let cid = "";
  let quadroImpressao;

  if (!window.ATESTADO_MODELO || !window.ATESTADO_CID10 || !window.PDFLib || !window.gerarAtestadoPdf) {
    status.textContent = "Não foi possível carregar o modelo ou o catálogo. Recarregue a página.";
    status.toggleAttribute("data-error", true);
    return;
  }

  function normalizar(texto) {
    return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  const catalogo = Object.entries(window.ATESTADO_CID10).map(([codigo, nome]) => {
    const codigoComPonto = codigo.length > 3 ? `${codigo.slice(0, 3)}.${codigo.slice(3)}` : codigo;
    return { codigo: codigo.toLowerCase(), rotulo: `${codigoComPonto} - ${nome.toLocaleUpperCase("pt-BR")}`, nome: normalizar(nome) };
  });

  function pesquisarCid() {
    const termo = normalizar(busca.value.trim());
    resultados.replaceChildren();
    campoResultados.hidden = true;
    if (termo.length < 2) {
      statusCid.textContent = "Digite pelo menos dois caracteres para buscar.";
      return;
    }

    const codigo = termo.replace(/[.\s]/g, "");
    const termos = termo.split(/\s+/);
    const porCodigo = [];
    const porDescricao = [];
    for (const entrada of catalogo) {
      if (entrada.codigo.startsWith(codigo)) {
        porCodigo.push(entrada);
      } else if (termos.every((palavra) => entrada.nome.includes(palavra) || entrada.codigo.includes(palavra.replace(".", "")))) {
        porDescricao.push(entrada);
      }
    }
    const limite = 100;
    const total = porCodigo.length + porDescricao.length;
    const opcoes = porCodigo.concat(porDescricao).slice(0, limite);
    resultados.append(...opcoes.map(({ rotulo }) => new Option(rotulo, rotulo)));
    resultados.selectedIndex = -1;
    campoResultados.hidden = !total;
    statusCid.textContent = total > limite
      ? `Exibindo os primeiros ${limite} de ${total} resultados. Refine a busca para ver outros códigos.`
      : total ? `${total} ${total === 1 ? "resultado" : "resultados"}. Selecione o CID para incluir no PDF.` : "Nenhum CID encontrado.";
  }

  function definirCid(valor) {
    if (valor !== cid) descartarImpressao();
    cid = valor;
    descricao.textContent = valor;
    selecionado.hidden = !valor;
  }

  busca.addEventListener("input", pesquisarCid);
  busca.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (!campoResultados.hidden) resultados.focus();
    }
  });
  resultados.addEventListener("change", () => definirCid(resultados.value));
  remover.addEventListener("click", () => {
    definirCid("");
    resultados.selectedIndex = -1;
    busca.focus();
  });

  function dataHoraSaoPaulo() {
    const partes = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date());
    const { year, month, day, hour, minute } = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
    return `${year}-${month}-${day}T${hour}:${minute}`;
  }

  function idadeNoAtendimento(nascimento, atendimento) {
    const [ano, mes, dia] = nascimento.split("-").map(Number);
    const [anoFinal, mesFinal, diaFinal] = atendimento.split("-").map(Number);
    const inicioMes = (totalMeses) => {
      const data = new Date(Date.UTC(ano, mes - 1 + totalMeses, 1));
      const ultimoDia = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + 1, 0)).getUTCDate();
      data.setUTCDate(Math.min(dia, ultimoDia));
      return data;
    };
    const dataFinal = Date.UTC(anoFinal, mesFinal - 1, diaFinal);
    let mesesTotais = (anoFinal - ano) * 12 + mesFinal - mes;
    if (inicioMes(mesesTotais) > dataFinal) mesesTotais -= 1;
    const anos = Math.floor(mesesTotais / 12);
    const meses = mesesTotais % 12;
    const dias = (dataFinal - inicioMes(mesesTotais)) / 86400000;
    return `${anos} ${anos === 1 ? "ano" : "anos"} ${meses} ${meses === 1 ? "mês" : "meses"} ${dias} ${dias === 1 ? "dia" : "dias"}`;
  }

  const nascimento = form.elements.nascimento;
  const atendimentoData = form.elements.atendimentoData;
  const dadosImportados = document.querySelector("#dados-importados");

  dadosImportados.addEventListener("invalid", () => {
    dadosImportados.open = true;
  }, true);

  function atualizarIdade() {
    const atendimento = atendimentoData.value.split("T")[0];
    const depoisDoAtendimento = Boolean(nascimento.value && atendimento && nascimento.value > atendimento);
    nascimento.setCustomValidity(depoisDoAtendimento ? "A data de nascimento deve ser anterior ou igual à data do atendimento." : "");
    idade.value = nascimento.value && atendimento && nascimento.validity.valid && atendimentoData.validity.valid
      ? idadeNoAtendimento(nascimento.value, atendimento)
      : "—";
  }

  nascimento.addEventListener("input", atualizarIdade);
  atendimentoData.addEventListener("input", atualizarIdade);
  for (const campo of [nascimento, atendimentoData]) {
    campo.min = campo.type === "date" ? "1900-01-01" : "1900-01-01T00:00";
    campo.max = campo.type === "date" ? "9999-12-31" : "9999-12-31T23:59";
  }

  const imagem = document.querySelector("#imagem-atendimento");
  const imagemStatus = document.querySelector("#imagem-status");
  const camposImportados = {
    paciente: "nome do paciente",
    cadastro: "cadastro",
    cpf: "CPF",
    nascimento: "data de nascimento",
    sexo: "sexo",
    telefone: "telefone",
    cns: "CNS",
    endereco: "endereço",
    atendimentoNumero: "nº de atendimento",
    atendimentoData: "data e hora do atendimento",
    atendimentoTipo: "tipo de atendimento",
    convenio: "convênio",
  };

  async function importarImagem(arquivo) {
    if (!arquivo || imagem.disabled || gerar.disabled) return;
    descartarImpressao();
    imagem.disabled = gerar.disabled = imprimir.disabled = true;
    imagemStatus.toggleAttribute("data-error", false);
    imagemStatus.textContent = "Carregando o leitor local…";
    try {
      const campos = await window.lerAtendimentoAtestado(arquivo, (mensagem) => {
        imagemStatus.textContent = mensagem;
      });
      if (!campos.paciente || Object.keys(campos).length < 2) {
        throw new Error("Não consegui identificar o paciente no print. Envie uma imagem nítida do cabeçalho do atendimento.");
      }

      const mudouPacienteOuAtendimento = ["paciente", "cpf", "cns", "cadastro", "atendimentoNumero"].some((campo) => {
        const comparar = (valor) => campo === "paciente"
          ? normalizar(valor.trim().replace(/\s+/g, " ")) : valor.replace(/\D/g, "");
        const atual = comparar(form.elements[campo].value);
        const importado = comparar(campos[campo] || "");
        return atual && importado && atual !== importado;
      });
      if (mudouPacienteOuAtendimento) {
        form.elements.dias.value = "";
        definirCid("");
        busca.value = "";
        pesquisarCid();
      }

      const faltantes = [];
      for (const [campo, rotulo] of Object.entries(camposImportados)) {
        const controle = form.elements[campo];
        const valor = campos[campo] || "";
        controle.value = controle.maxLength > 0 && valor.length > controle.maxLength ? "" : valor;
        if (!controle.value) faltantes.push(rotulo);
      }
      atualizarIdade();
      if (nascimento.validity.customError) {
        nascimento.value = "";
        atualizarIdade();
        faltantes.push(camposImportados.nascimento);
      }
      if (faltantes.length) dadosImportados.open = true;
      imagemStatus.textContent = faltantes.length
        ? `Imagem importada. Confira os dados e complete os campos em branco (${faltantes.join(", ")}).`
        : "Imagem importada. Confira os dados antes de baixar o PDF.";
    } catch (erro) {
      imagemStatus.toggleAttribute("data-error", true);
      imagemStatus.textContent = erro instanceof Error ? erro.message : "Não foi possível ler a imagem.";
    } finally {
      imagem.value = "";
      imagem.disabled = gerar.disabled = imprimir.disabled = false;
    }
  }

  if (window.lerAtendimentoAtestado) {
    imagem.disabled = false;
    imagem.addEventListener("change", () => void importarImagem(imagem.files[0]));
    document.addEventListener("paste", (event) => {
      const item = Array.from(event.clipboardData?.items || []).find((item) => item.type.startsWith("image/"));
      if (!item) return;
      const arquivo = item.getAsFile();
      if (!arquivo) return;
      event.preventDefault();
      void importarImagem(arquivo);
    });
  }

  function descartarImpressao() {
    if (!abrirPdf.hasAttribute("href")) return;
    quadroImpressao?.remove();
    quadroImpressao = undefined;
    URL.revokeObjectURL(abrirPdf.href);
    abrirPdf.removeAttribute("href");
    abrirPdf.hidden = true;
  }

  function imprimirPdf(url) {
    abrirPdf.href = url;
    abrirPdf.hidden = false;
    if (navigator.pdfViewerEnabled === false) {
      status.textContent = "Abra o PDF para imprimir pelo visualizador.";
      return;
    }

    const quadro = document.createElement("iframe");
    quadro.className = "quadro-impressao";
    quadro.title = "Atestado para impressão";
    quadro.tabIndex = -1;
    quadro.setAttribute("aria-hidden", "true");
    quadro.addEventListener("load", () => {
      // O visualizador nativo ainda pode estar preparando o PDF após o carregamento.
      setTimeout(() => {
        if (!quadro.isConnected) return;
        try {
          quadro.contentWindow.focus();
          quadro.contentWindow.print();
        } catch {
          status.textContent = "Abra o PDF para imprimir pelo visualizador.";
        }
      }, 1000);
    }, { once: true });
    quadro.src = url;
    quadroImpressao = quadro;
    document.body.append(quadro);
    status.textContent = "PDF preparado para impressão.";
  }

  form.addEventListener("input", descartarImpressao);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (gerar.disabled) return;
    atualizarIdade();
    if (!form.reportValidity()) return;
    const dados = Object.fromEntries(Array.from(new FormData(form), ([campo, valor]) => [
      campo, valor.trim().normalize("NFC"),
    ]));
    if (!dados.paciente) {
      form.elements.paciente.value = "";
      form.elements.paciente.reportValidity();
      return;
    }
    dados.emissao = dataHoraSaoPaulo();
    dados.idade = idade.value === "—" ? "" : idade.value;
    dados.cid = cid;
    const paraImprimir = event.submitter === imprimir;
    descartarImpressao();
    gerar.disabled = imprimir.disabled = true;
    status.toggleAttribute("data-error", false);
    status.textContent = "Gerando PDF…";

    try {
      const bytes = await window.gerarAtestadoPdf(dados);
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      if (paraImprimir) {
        imprimirPdf(url);
        return;
      }
      const link = document.createElement("a");
      link.href = url;
      link.download = "atestado.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = "PDF gerado para conferência e assinatura.";
    } catch (erro) {
      status.toggleAttribute("data-error", true);
      status.textContent = erro instanceof Error ? erro.message : "Não foi possível gerar o PDF.";
    } finally {
      gerar.disabled = imprimir.disabled = false;
    }
  });

  gerar.disabled = imprimir.disabled = false;
})();
