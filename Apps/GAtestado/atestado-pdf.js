(() => {
  const diasPorExtenso = [
    "", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito",
    "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze",
  ];

  function dataBr(valor) {
    if (!valor) return "";
    const [data, hora] = valor.split("T");
    const dataFormatada = data.split("-").reverse().join("/");
    return hora ? `${dataFormatada} ${hora}` : dataFormatada;
  }

  async function gerarPdf(dados) {
    const { PDFDocument, StandardFonts } = window.PDFLib;
    const pdf = await PDFDocument.load(window.ATESTADO_MODELO);
    const [pagina] = pdf.getPages();
    const normal = await pdf.embedFont(StandardFonts.Helvetica);
    const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);

    function largura(texto, fonte, tamanho, campo) {
      try {
        return fonte.widthOfTextAtSize(texto, tamanho);
      } catch {
        throw new Error(`O campo ${campo} contém um caractere que o PDF não aceita.`);
      }
    }

    // Coordenadas em pontos a partir do canto inferior esquerdo do modelo.
    function escrever(campo, texto, x, y, limite, { tamanho = 9.96, fonte = negrito, centralizar = false } = {}) {
      if (!texto) return;
      const larguraDisponivel = limite - x;
      const larguraOriginal = largura(texto, fonte, tamanho, campo);
      const escala = Math.min(1, larguraDisponivel / larguraOriginal);
      const tamanhoFinal = tamanho * escala;
      if (tamanhoFinal < 7) {
        throw new Error(`O campo ${campo} ultrapassa o espaço do modelo. Reduza o texto.`);
      }
      const inicio = centralizar ? x + (larguraDisponivel - larguraOriginal * escala) / 2 : x;
      pagina.drawText(texto, { x: inicio, y, size: tamanhoFinal, font: fonte });
    }

    function escreverLinhas(campo, texto, x, y, limite, maxLinhas, tamanho, altura, fonte = normal) {
      if (!texto) return;
      const linhas = [];
      for (const paragrafo of texto.split(/\r?\n/)) {
        let linha = "";
        for (const palavra of paragrafo.trim().split(/\s+/)) {
          const candidata = linha ? `${linha} ${palavra}` : palavra;
          if (linha && largura(candidata, fonte, tamanho, campo) > limite - x) {
            linhas.push(linha);
            linha = palavra;
          } else {
            linha = candidata;
          }
        }
        linhas.push(linha);
      }
      if (linhas.length > maxLinhas) {
        throw new Error(`O campo ${campo} ultrapassa ${maxLinhas} linhas no PDF. Reduza o texto.`);
      }
      linhas.forEach((linha, indice) => {
        escrever(campo, linha, x, y - indice * altura, limite, { tamanho, fonte });
      });
    }

    escrever("Nome do paciente", dados.paciente, 134, 720, 547);
    escrever("Cadastro", dados.cadastro, 74, 702, 148);
    escrever("Nº de atendimento", dados.atendimentoNumero, 255, 702, 322);
    escrever("Data do atendimento", dataBr(dados.atendimentoData), 436, 702, 533, { centralizar: true });
    escrever("Tipo do atendimento", dados.atendimentoTipo, 131, 686, 268);
    escrever("Convênio", dados.convenio, 321, 686, 492);
    escrever("Nascimento", dataBr(dados.nascimento), 92, 669, 157);
    escrever("Idade", dados.idade, 197, 669, 351);
    escrever("Sexo", dados.sexo, 388, 669, 449);
    escrever("CPF", dados.cpf, 480, 669, 552);
    escrever("Telefone", dados.telefone, 131, 652.5, 237);
    escrever("CNS", dados.cns, 366, 652.5, 552);
    escrever("Endereço", dados.endereco, 81, 636.5, 553);

    escrever("Nome do paciente", dados.paciente, 125, 474, 552, { tamanho: 11 });
    escrever("Dias de afastamento", `${dados.dias} (${diasPorExtenso[Number(dados.dias)]})`, 96, 458, 193, { tamanho: 11 });
    escrever("Início do afastamento", dataBr(dados.afastamentoInicio || dados.atendimentoData), 355, 458, 452, { tamanho: 10 });
    if (dados.motivo) {
      const motivoCurto = largura(dados.motivo, negrito, 10, "Motivo do afastamento") <= 34;
      escrever("Motivo do afastamento", dados.motivo, motivoCurto ? 520 : 33, motivoCurto ? 458 : 444, 552, { tamanho: 10 });
    }
    escreverLinhas("CID-10", dados.cid, 54, 432, 552, 2, 11, 12, negrito);
    escreverLinhas("Observação", dados.observacao, 30, 368, 551, 6, 10, 12);

    const medico = dados.medicoCodigo ? `${dados.medico}  COD: ${dados.medicoCodigo}` : dados.medico;
    escrever("Nome do médico e código interno", medico, 302, 206.5, 537, { fonte: normal, centralizar: true });
    escrever("CRM e UF", dados.crm, 369, 190, 470, { fonte: normal, centralizar: true });
    escrever("Data do documento", dataBr(dados.emissao), 453, 149, 548, { fonte: normal, centralizar: true });

    return pdf.save();
  }

  window.gerarAtestadoPdf = gerarPdf;
})();
