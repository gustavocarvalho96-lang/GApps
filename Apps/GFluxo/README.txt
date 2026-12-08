GFluxo — fila de atendimento

Abra GFluxo.html na raiz do GApps. O arquivo abrir_app.bat também abre essa página.
Para transportar o aplicativo, mantenha GFluxo.html, Apps/GFluxo e Apps/Shared na mesma
estrutura de pastas. A versão hospedada dá acesso ao Menu.

Leitura de prints
1. Configure os consultórios em uso.
2. Cole um print, arraste-o para “Enviar print” ou escolha a imagem.
3. Confira as linhas no painel de revisão e clique em “Aplicar à lista”.
4. Gere o PNG quando a distribuição estiver pronta. Use “Editar lista de pacientes”
   para corrigir ou montar a fila manualmente.

Nos prints do painel “Primeiro Atendimento”, o leitor procura a tabela e lê a coluna
Paciente separadamente, com uma segunda leitura de grafia pelo PaddleOCR no navegador.
Pode colar só a tabela, desde que inclua o cabeçalho cinza.
Confira a grafia e preencha as idades que ficarem em branco.
Quando as letras estiverem pequenas, amplie a tabela antes de tirar o print.

A leitura local usa Tesseract e arquivos incluídos no projeto. Para usar sem internet,
com Node.js instalado, execute na raiz: node Apps/GFluxo/servir-local.mjs
Abra http://127.0.0.1:8765/GFluxo.html. A abertura direta por file:// oferece edição
manual e exportação. A fila salva no navegador é específica de cada endereço de acesso.

O botão de verificação congela a distribuição exibida. Depois de revisar a segunda
imagem, clique em “Comparar com a base”. Homônimos sem identificação suficiente,
idades divergentes e grafias semelhantes aparecem como casos a conferir.

As configurações e a lista aplicada são salvas automaticamente neste navegador.
O disquete força o salvamento. A lixeira limpa a lista salva. Os prints e resultados
de revisão ficam apenas na sessão aberta. O indicador de confiança abaixo de 96
sinaliza linhas que merecem atenção e não representa uma probabilidade calibrada.
