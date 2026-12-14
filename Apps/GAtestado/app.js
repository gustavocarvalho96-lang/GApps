(() => {
  const form = document.querySelector("#atestado-form");
  const gerar = document.querySelector("#gerar");
  const status = document.querySelector("#form-status");
  const idade = document.querySelector("#idade");
  const busca = document.querySelector("#cid-busca");
  const resultados = document.querySelector("#cid-resultados");
  const campoResultados = document.querySelector("#cid-resultados-campo");
  const statusCid = document.querySelector("#cid-status");
  const selecionado = document.querySelector("#cid-selecionado");
  const descricao = document.querySelector("#cid-descricao");
  const remover = document.querySelector("#cid-remover");
  const campoAutorizacao = document.querySelector("#cid-autorizacao-campo");
  const autorizacao = document.querySelector("#cid-autorizacao");
  let cid = "";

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
    return { codigo: codigo.toLowerCase(), rotulo: `${codigoComPonto} - ${nome}`, nome: normalizar(nome) };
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
    if (valor !== cid) autorizacao.checked = false;
    cid = valor;
    descricao.textContent = valor;
    selecionado.hidden = campoAutorizacao.hidden = !valor;
    autorizacao.required = Boolean(valor);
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
  const emissao = form.elements.emissao;
  emissao.value = dataHoraSaoPaulo();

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
  for (const campo of [nascimento, atendimentoData, form.elements.afastamentoInicio, emissao]) {
    campo.min = campo.type === "date" ? "1900-01-01" : "1900-01-01T00:00";
    campo.max = campo.type === "date" ? "9999-12-31" : "9999-12-31T23:59";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (gerar.disabled) return;
    atualizarIdade();
    if (!form.reportValidity()) return;
    const dados = Object.fromEntries(Array.from(new FormData(form), ([campo, valor]) => [
      campo, valor.trim().normalize("NFC"),
    ]));
    for (const campo of ["paciente", "medico", "crm"]) {
      if (!dados[campo]) {
        form.elements[campo].value = "";
        form.elements[campo].reportValidity();
        return;
      }
    }
    dados.idade = idade.value === "—" ? "" : idade.value;
    dados.cid = cid;
    gerar.disabled = true;
    status.toggleAttribute("data-error", false);
    status.textContent = "Gerando PDF…";

    try {
      const bytes = await window.gerarAtestadoPdf(dados);
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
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
      gerar.disabled = false;
    }
  });

  gerar.disabled = false;
})();
