/* Referência: RENAME 2024, 2ª edição, Anexo I. Regras aprovadas no preview SUS. */

  var buildSusPrescription = (function () {

  const source = "https://bvsms.saude.gov.br/bvs/publicacoes/relacao_nacional_medicamentos_2024_2ed.pdf";

  const catalog = new Map();

  for (const entry of [
    ["aciclovir","200 mg","comprimido",133],
    ["aciclovir","50 mg/g (5%)","creme",133],
    ["aciclovir","250 mg","pó para solução injetável",133],
    ["amoxicilina","50 mg/mL","suspensão oral",135],
    ["amoxicilina","500 mg","cápsula",135],
    ["amoxicilina","500 mg","comprimido",135],
    ["amoxicilina + clavulanato de potássio","50 mg/mL + 12,5 mg/mL","suspensão oral",135],
    ["amoxicilina + clavulanato de potássio","500 mg + 125 mg","comprimido",135],
    ["azitromicina","500 mg","comprimido",135],
    ["azitromicina","40 mg/mL","pó para suspensão oral",135],
    ["cefalexina","500 mg","cápsula",138],
    ["cefalexina","500 mg","comprimido",138],
    ["cefalexina","50 mg/mL","suspensão oral",138],
    ["ciprofloxacino","250 mg","comprimido",138],
    ["ciprofloxacino","500 mg","comprimido",138],
    ["cloridrato de clindamicina","150 mg","cápsula",139],
    ["cloridrato de clindamicina","300 mg","cápsula",139],
    ["cloridrato de metoclopramida","10 mg","comprimido",140],
    ["cloridrato de metoclopramida","5 mg/mL","solução injetável",140],
    ["cloridrato de metoclopramida","4 mg/mL","solução oral",140],
    ["cloridrato de ondansetrona","4 mg","comprimido",141],
    ["cloridrato de ondansetrona","4 mg","comprimido orodispersível",141],
    ["cloridrato de ondansetrona","8 mg","comprimido",141],
    ["cloridrato de ondansetrona","8 mg","comprimido orodispersível",141],
    ["dipirona","500 mg","comprimido",143],
    ["dipirona","500 mg/mL","solução oral",143],
    ["dipirona","500 mg/mL","solução injetável",143],
    ["guaco (Mikania glomerata Spreng.)","0,5 a 5 mg de cumarina (dose diária)","tintura",147],
    ["guaco (Mikania glomerata Spreng.)","0,5 a 5 mg de cumarina (dose diária)","xarope",147],
    ["guaco (Mikania glomerata Spreng.)","0,5 a 5 mg de cumarina (dose diária)","solução oral",147],
    ["hidróxido de alumínio","230 mg","comprimido",147],
    ["hidróxido de alumínio","300 mg","comprimido",147],
    ["hidróxido de alumínio","60 mg/mL","suspensão oral",147],
    ["hipromelose","3 mg/mL (0,3%)","solução oftálmica",147],
    ["hipromelose","5 mg/mL (0,5%)","solução oftálmica",147],
    ["ibuprofeno","200 mg","comprimido",148],
    ["ibuprofeno","300 mg","comprimido",148],
    ["ibuprofeno","600 mg","cápsula",148],
    ["ibuprofeno","600 mg","comprimido",148],
    ["ibuprofeno","50 mg/mL","suspensão oral",148],
    ["ivermectina","6 mg","comprimido",148],
    ["lactulose","667 mg/mL","xarope",148],
    ["loratadina","1 mg/mL","xarope",149],
    ["loratadina","10 mg","comprimido",149],
    ["maleato de dexclorfeniramina","2 mg","comprimido",149],
    ["maleato de dexclorfeniramina","0,4 mg/mL","solução oral",149],
    ["maleato de dexclorfeniramina","0,4 mg/mL","xarope",149],
    ["metronidazol","100 mg/g (10%)","gel vaginal",150],
    ["metronidazol","250 mg","comprimido",150],
    ["metronidazol","400 mg","comprimido",150],
    ["nitrofurantoína","100 mg","cápsula",150],
    ["nitrofurantoína","5 mg/mL","suspensão oral",150],
    ["óleo mineral","-","óleo para uso oral",150],
    ["omeprazol","10 mg","cápsula",151],
    ["omeprazol","20 mg","cápsula",151],
    ["paracetamol","200 mg/mL","solução oral",151],
    ["paracetamol","500 mg","comprimido",151],
    ["permetrina","10 mg/g (1%) 10 mg/mL (1%)","loção",151],
    ["permetrina","50 mg/g (5%) 50 mg/mL (5%)","loção",151],
    ["prednisona","5 mg","comprimido",151],
    ["prednisona","20 mg","comprimido",151],
    ["sais para reidratação oral","cloreto de sódio, glicose anidra, cloreto de potássio, citrato de sódio diidratado","pó para solução oral",152],
    ["sulfametoxazol + trimetoprima","40 mg/mL + 8 mg/mL","suspensão oral",153],
    ["sulfametoxazol + trimetoprima","80 mg/mL + 16 mg/mL","solução injetável",153],
    ["sulfametoxazol + trimetoprima","400 mg + 80 mg","comprimido",153]
  ]) {
    const entries = catalog.get(entry[0]) || [];
    entries.push(entry);
    catalog.set(entry[0], entries);
  }

  const inventory = new Map([
    ["Amoxicilina 500mg",{"status":"listed","match":["amoxicilina"]}],
    ["Amoxicilina + clavulanato 875/125mg",{"status":"different","match":["amoxicilina + clavulanato de potássio"]}],
    ["Azitromicina 500mg",{"status":"listed","match":["azitromicina"]}],
    ["Cefalexina 500mg",{"status":"listed","match":["cefalexina"]}],
    ["Cefuroxima 500mg",{"status":"missing","match":[]}],
    ["Ciprofloxacino 500mg",{"status":"listed","match":["ciprofloxacino"]}],
    ["Clindamicina 300mg",{"status":"listed","match":["cloridrato de clindamicina"]}],
    ["Doxiciclina 100mg",{"status":"missing","match":[]}],
    ["Levofloxacino 750mg",{"status":"missing","match":[]}],
    ["Metronidazol 400mg",{"status":"listed","match":["metronidazol"]}],
    ["Nitrofurantoína 100mg",{"status":"listed","match":["nitrofurantoína"]}],
    ["Sulfametoxazol + trimetoprima 800/160mg",{"status":"different","match":["sulfametoxazol + trimetoprima"]}],
    ["Escopolamina + dipirona",{"status":"missing","match":[]}],
    ["Diclofenaco sodico 50mg",{"status":"missing","match":[]}],
    ["Paracetamol + codeína 500/30mg",{"status":"missing","match":[]}],
    ["Tansulosina 0,4mg",{"status":"missing","match":[]}],
    ["Simeticona 75mg/ml",{"status":"missing","match":[]}],
    ["Lactulose 667mg/ml",{"status":"listed","match":["lactulose"]}],
    ["Óleo mineral",{"status":"review","match":["óleo mineral"]}],
    ["Bisacodil 5mg",{"status":"missing","match":[]}],
    ["Dipirona 500mg",{"status":"listed","match":["dipirona"]}],
    ["Dimenidrinato",{"status":"missing","match":[]}],
    ["Soro de reidratação",{"status":"review","match":["sais para reidratação oral"]}],
    ["Saccharomyces boulardii 200mg",{"status":"missing","match":[]}],
    ["Colchicina 0,5mg",{"status":"missing","match":[]}],
    ["Prednisona 20mg",{"status":"listed","match":["prednisona"]}],
    ["Fosfomicina 3g",{"status":"missing","match":[]}],
    ["Loratadina 10mg",{"status":"listed","match":["loratadina"]}],
    ["Acetilcisteína 40mg/ml",{"status":"missing","match":[]}],
    ["Carmelose sódica (lágrima artificial)",{"status":"missing","match":[]}],
    ["Tobramicina colírio 0,3%",{"status":"missing","match":[]}],
    ["Ciprofloxacino colírio 0,3%",{"status":"different","match":["ciprofloxacino"]}],
    ["Valaciclovir 1g",{"status":"missing","match":[]}],
    ["Gabapentina 300mg",{"status":"missing","match":[]}],
    ["Aciclovir creme",{"status":"review","match":["aciclovir"]}],
    ["Aciclovir 200mg",{"status":"listed","match":["aciclovir"]}],
    ["Betaistina 16mg",{"status":"missing","match":[]}],
    ["Dimenidrinato + piridoxina",{"status":"missing","match":[]}],
    ["Diosmina + hesperidina 450/50mg",{"status":"missing","match":[]}],
    ["Lidocaína + corticoide (pomada retal)",{"status":"missing","match":[]}],
    ["Epitelizante oftálmico (retinol + aminoácidos)",{"status":"missing","match":[]}],
    ["Carmelose sódica",{"status":"missing","match":[]}],
    ["Cetorolaco trometamol 5mg/ml (colírio)",{"status":"missing","match":[]}],
    ["Omeprazol 20mg",{"status":"review","match":["omeprazol"]}],
    ["Hidróxido de alumínio",{"status":"review","match":["hidróxido de alumínio"]}],
    ["Domperidona 10mg",{"status":"missing","match":[]}],
    ["Ivermectina 6mg",{"status":"listed","match":["ivermectina"]}],
    ["Hidroxizine 25mg",{"status":"missing","match":[]}],
    ["Permetrina 5%",{"status":"review","match":["permetrina"]}],
    ["Metoclopramida 10mg",{"status":"listed","match":["cloridrato de metoclopramida"]}],
    ["Naproxeno 550mg",{"status":"missing","match":[]}],
    ["Mesilato de diidroergotamina 1mg + dipirona 350mg + cafeína 100mg",{"status":"missing","match":[]}],
    ["Sumatriptana 25mg",{"status":"missing","match":[]}],
    ["Paracetamol 500mg",{"status":"listed","match":["paracetamol"]}],
    ["Diosmina 450mg + Hesperidina 50mg",{"status":"missing","match":[]}],
    ["Hidratante corporal",{"status":"other","match":[]}],
    ["Meia elástica compressiva 20-30 mmHg",{"status":"other","match":[]}],
    ["Ciclobenzaprina 5mg",{"status":"missing","match":[]}],
    ["Tramadol 50mg",{"status":"missing","match":[]}],
    ["Ondansetrona 4mg",{"status":"listed","match":["cloridrato de ondansetrona"]}],
    ["Cetoprofeno 100mg",{"status":"missing","match":[]}],
    ["Ibuprofeno 400mg",{"status":"different","match":["ibuprofeno"]}],
    ["Acetilcisteína xarope 40mg/ml",{"status":"missing","match":[]}],
    ["Ambroxol xarope",{"status":"missing","match":[]}],
    ["Dexclorfeniramina 2mg",{"status":"listed","match":["maleato de dexclorfeniramina"]}],
    ["Koide D xarope",{"status":"missing","match":[]}],
    ["Escopolamina + paracetamol",{"status":"missing","match":[]}]
  ]);

  const references = {
    guaco: 'https://www.gov.br/saude/pt-br/composicao/sectics/plantas-medicinais-e-fitoterapicos',
    colicaRenal: 'https://saude.curitiba.pr.gov.br/images/DUE/C%C3%93LICA%20RENAL.pdf#page=1',
    dengue: 'https://sisaps.saude.gov.br/sistemas/esusaps/docs/manual/PEC/PEC_16_suporte_decisaoclinica_dengue/',
    dor: 'https://linhasdecuidado.saude.gov.br/portal/dor-lombar/unidade-de-atencao-primaria/planejamento-assistencial/index.php/',
    constipacao: 'https://itu.sp.gov.br/wp-content/uploads/2023/12/Protocolo-Proctologia.pdf#page=20',
    ocular: 'https://bvsms.saude.gov.br/sindrome-do-olho-seco/',
    zoster: 'https://www.gov.br/saude/pt-br/assuntos/saude-de-a-z/h/herpes/tratamento',
    cistite: 'https://www.gov.br/anvisa/pt-br/assuntos/servicosdesaude/ebook_AntimicrobianosnaPraticaClnica_GuiaparaAPS.pdf#page=26',
    escabiose: 'https://goias.gov.br/saude/wp-content/uploads/sites/34/vigilancia-em-saude/notas-tecnicas/2025/Nota_Tecnica_Escabiose.pdf#page=1',
    enxaqueca: 'https://www.gov.br/saude/pt-br/composicao/sectics/daf/uso-racional-de-medicamentos/publicacoes/uso_racional_medicamentos_temas_selecionados.pdf/%40%40download/file#page=59',
    diarreia: 'https://www.gov.br/saude/pt-br/assuntos/saude-de-a-z/d/dda/'
  };
  const expectorante = {
    drug:'guaco (Mikania glomerata Spreng.)', form:'xarope', reference:'guaco',
    note:'Opção expectorante para tosse produtiva, quando indicada. A faixa de cumarina na RENAME descreve a dose diária de referência do fitoterápico. Confira a concentração do produto antes de definir a posologia.'
  };
  const aine = {
    drug:'ibuprofeno', form:'comprimido', reference:'dor',
    note:'Opção de AINE oral para dor musculoesquelética aguda, quando indicada. Avaliar contraindicações a AINEs, incluindo suspeita de dengue.'
  };
  const lubrificante = {
    drug:'hipromelose', form:'solução oftálmica', reference:'ocular',
    note:'Opção para lubrificação ocular. A indicação se limita à lubrificação.'
  };
  const criseEnxaqueca = {
    drug:'ibuprofeno', form:'comprimido', reference:'enxaqueca',
    note:'Opção para crise de enxaqueca quando um AINE for apropriado. Reavaliar a intensidade da crise e contraindicações antes de escolher o tratamento.'
  };
  const alternatives = {
    'Acetilcisteína 40mg/ml': [expectorante],
    'Acetilcisteína xarope 40mg/ml': [expectorante],
    'Ambroxol xarope': [expectorante],
    'Diclofenaco sodico 50mg': [
      {...aine, scopes:['Dor Aguda','Receita livre']},
      {
        drug:'ibuprofeno', strength:'600 mg', form:'comprimido', reference:'colicaRenal',
        scopes:['Cólica renal'],
        note:'Opção de AINE oral prevista no fluxo de cólica renal de Curitiba. Avalie função renal, contraindicações e sinais de infecção ou complicação antes de selecionar.'
      }
    ],
    'Cetoprofeno 100mg': [aine],
    'Dimenidrinato': [{
      drug:'cloridrato de metoclopramida', form:'comprimido', reference:'dengue', scopes:['Dengue'],
      note:'Opção para náuseas ou vômitos conforme a linha de cuidado do e-SUS APS. Vômitos persistentes exigem reavaliação.'
    }],
    'Bisacodil 5mg': [{
      drug:'lactulose', form:'xarope', reference:'constipacao',
      note:'Opção de laxante osmótico para constipação. A receita atual já inclui lactulose. Reveja o esquema antes de adicionar outro item.'
    }],
    'Carmelose sódica (lágrima artificial)': [lubrificante],
    'Carmelose sódica': [lubrificante],
    'Valaciclovir 1g': [{
      drug:'aciclovir', form:'comprimido', reference:'zoster',
      note:'Opção oral para herpes-zóster quando indicada. Defina o esquema próprio do aciclovir conforme o perfil clínico e a função renal. Confira se o protocolo já contém aciclovir.'
    }],
    'Fosfomicina 3g': [{
      drug:'nitrofurantoína', strength:'100 mg', form:'cápsula', reference:'cistite',
      note:'Opção para cistite não complicada, quando indicada. A presença de febre ou dor lombar exige avaliação de possível infecção alta.'
    }],
    'Hidroxizine 25mg': [{
      drug:'maleato de dexclorfeniramina', form:'comprimido', reference:'escabiose',
      note:'Opção para alívio do prurido na escabiose. O tratamento antiparasitário é avaliado à parte.'
    }],
    'Naproxeno 550mg': [criseEnxaqueca],
    'Mesilato de diidroergotamina 1mg + dipirona 350mg + cafeína 100mg': [criseEnxaqueca],
    'Sumatriptana 25mg': [criseEnxaqueca],
    'Saccharomyces boulardii 200mg': [{
      drug:'sais para reidratação oral', form:'pó para solução oral', reference:'diarreia', support:true,
      note:'Rever o plano de hidratação conforme o grau de desidratação. Esta é uma medida de suporte com finalidade diferente da do probiótico.'
    }]
  };

  function resolveRx(name, protocol) {
    return (alternatives[name] || []).find(candidate =>
      !protocol || !candidate.scopes || candidate.scopes.includes(protocol)
    );
  }

  function formatPresentation([name,strength,form]) {
    return [name,strength === '-' ? '' : strength,form].filter(Boolean).join(' · ');
  }

  const presentationChanges = {
    'Amoxicilina + clavulanato 875/125mg': ['500 mg + 125 mg','comprimido'],
    'Sulfametoxazol + trimetoprima 800/160mg': ['400 mg + 80 mg','comprimido'],
    'Ibuprofeno 400mg': ['600 mg','comprimido'],
    'Aciclovir creme': ['50 mg/g (5%)','creme'],
    'Hidróxido de alumínio': ['60 mg/mL','suspensão oral'],
    'Permetrina 5%': ['50 mg/g (5%) 50 mg/mL (5%)','loção'],
    'Omeprazol 20mg': ['20 mg','cápsula'],
    'Óleo mineral': ['-','óleo para uso oral'],
    'Soro de reidratação': [null,'pó para solução oral']
  };

  return function buildSusPrescription(text, protocol) {
    const review = [];
    const seen = new Set();
    const existing = new Set([...text.matchAll(/^(.+?) ----/gm)].flatMap(([,name]) => {
      const row = inventory.get(name);
      return row?.status === 'listed' ? row.match : [];
    }));
    const segments = text.trim().split(/(?=^Uso [^:\n]+:[ \t]*$)/m);
    const output = segments.map(segment => {
      const lines = segment.trim().split('\n');
      const heading = /^Uso [^:]+:/.test(lines[0]) ? lines.shift() : '';
      const blocks = lines.join('\n').trim().split(/\n\s*\n/);
      const items = [];
      for (const block of blocks) {
        const match = /^(.+?) ----/.exec(block);
        if (!match) {
          if (block) items.push(block);
          continue;
        }
        const name = match[1];
        const row = inventory.get(name);
        if (row && ['listed','other'].includes(row.status)) {
          items.push(block);
          continue;
        }
        const plan = resolveRx(name, protocol);
        const presentation = presentationChanges[name];
        const drug = plan?.drug || (presentation && row?.match[0]);
        if (!drug) {
          review.push({text:name + ' · Rever este item no protocolo.'});
          continue;
        }
        const [strength,form] = plan ? [plan.strength,plan.form] : presentation;
        const entries = (catalog.get(drug) || []).filter(item =>
          item[2] === form && (!strength || item[1] === strength)
        );
        if (!entries.length) {
          review.push({text:name + ' · Conferir apresentação.'});
          continue;
        }
        const key = JSON.stringify(entries);
        if (!seen.has(key) && !(plan && existing.has(drug))) {
          seen.add(key);
          const presentationText = entries.length === 1
            ? formatPresentation(entries[0])
            : [drug,form,entries.map(item => item[1]).join(' / ')].join(' · ');
          items.push((plan?.support ? 'Suporte · ' : '') + presentationText + '\n' +
            (plan?.support ? 'Definir plano de hidratação.' : 'Dose: ___ | Frequência: ___ | Duração: ___'));
        }
        review.push({
          text:name + ' → ' + drug + (plan ? '. ' + plan.note : ' · Confirmar posologia para esta apresentação.'),
          href:plan ? references[plan.reference] : source + '#page=' + (entries[0][3] + 1)
        });
      }
      return items.length ? [heading,items.join('\n\n')].filter(Boolean).join('\n') : '';
    }).filter(Boolean).join('\n\n');
    return {text:output,review};
  };

})();
