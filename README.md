# Gaiguer 3D

## Estado atual para o próximo agente — 30/11/2026

**Leia esta seção primeiro: ela substitui os estados temporários descritos no histórico abaixo.**

- Branch ativa: `feat/calculadora-confiabilidade`. Código ainda sem commit/push ou deploy da aplicação. Há alterações preexistentes da usuária misturadas às desta sessão; preservar tudo.
- Firebase real **reativado** em `.env.local` com `NEXT_PUBLIC_DEMO_MODE=false`. Credenciais existentes preservadas; não exibir nem copiar segredos para README, chat ou commits.
- Causa do bloqueio de login confirmada: regras publicadas antigas só permitiam `users/{uid}/**` e negavam consultas a `admins` e `partnerAccess`; documento de administradora ausente.
- Corrigido: criado `admins/Nvr5XEc2EkUI2ZdjXttTUn99OTi1` com `active: true`, para a conta já proprietária dos dados. Nenhum produto ou preço foi alterado por scripts.
- A usuária aprovou explicitamente publicar `firestore.rules`. Publicação no projeto `gaiguer3d` concluída e compilação das regras aprovada pelo Firebase. Administradora gerencia seus dados; editores só acessam local vinculado, solicitações e consignações, conforme regras versionadas. Não tornar o banco público.
- Backup das regras anteriores: `.local-backup/firestore-before.rules` (ignorado pelo Git). Logs `firebase-debug*.log` também ignorados. Não publicar esses arquivos.
- Novo menu **Tabela de preços**: `src/components/price-sheet.tsx`. Seleção de produtos com preço positivo, nomes editáveis para exposição sem alterar o cadastro, texto abaixo da marca e impressão/PDF via navegador em A4 retrato. Somente nome e preço aparecem; custos, estoque, controles e dados da conta são ocultados na impressão.
- Catálogo real consultado: 56 produtos, somente `Rose Earring` com preço positivo (R$ 12,00); os outros 55 estavam com preço zero. Não inventar preços. O catálogo pode mudar; recarregar do Firestore.
- Objetivo imediato da usuária: calcular preços e preparar uma tabela para imprimir e deixar exposta. A tabela completa depende de preencher/confirmar preços; a lanterna ainda precisa do preço do LED, minutos de montagem e valor/hora.
- Validação final desta entrega: 16 testes, ESLint, TypeScript e build de produção passaram com Firebase reativado. Consulta remota confirmou que as regras publicadas são idênticas a `firestore.rules` e que a administradora está ativa.
- Falta validação interativa: reiniciar o servidor se necessário, abrir a URL indicada no terminal, entrar com a conta Google proprietária, conferir os produtos reais, salvar um preço aprovado e imprimir a prévia. A publicação das regras não equivale a um teste de login pelo navegador.
- Próximo agente: não reativar demonstração por padrão; continuar com Firebase e a tabela imprimível. Nível 2 segue adiado no backlog abaixo.


Aplicação para organizar produtos, consignações, locais parceiros e orçamentos do ateliê.

## Desenvolvimento

```bash
npm install
cp .env.example .env.local
npm run dev
```

Sem variáveis do Firebase, a aplicação funciona em modo de demonstração (os dados somem ao recarregar). Para persistência:

1. Crie um projeto no Firebase.
2. Habilite Google em **Authentication > Sign-in method**.
3. Crie o banco Firestore.
4. Preencha `.env.local` usando `.env.example`.
5. Publique as regras de [`firestore.rules`](./firestore.rules).

Na Vercel, cadastre as mesmas variáveis de ambiente antes do deploy.

### Login Google na Vercel

1. Em **Firebase Console > Authentication > Sign-in method**, habilite o Google.
2. Em **Authentication > Settings > Authorized domains**, adicione o domínio de produção da Vercel (por exemplo, `seu-app.vercel.app`) e qualquer domínio próprio usado pelo app.
3. Em **Vercel > Project > Settings > Environment Variables**, copie todas as variáveis da `.env.example` para Production e Preview e faça um novo deploy. Variáveis `NEXT_PUBLIC_*` são incorporadas durante o build.
4. Provisione o administrador e publique as regras conforme a seção de acessos abaixo.

Se o login falhar, a tela agora mostra o código do Firebase e instruções específicas para domínio não autorizado, provider desabilitado, chave inválida ou erro de rede.




vamo la
TO DO LIST
3) cadastrar preços
4) testar sistema
5) colocar tipos de usuarios disponiveis (Editor e administrador)
6) popup de javascript pra deletar produtos nao
7) melhroar UI dos combobox


## Administrador e Editor por local

O papel de administrador é lido de `admins/{uid}` no Firestore, com o campo booleano `active: true`. A antiga variável pública de e-mails não concede mais permissões.

Para ativar a mudança, antes de publicar o app:
1. Copie o UID da conta da Pam em Firebase Authentication.
2. No Console Firestore, crie `admins/UID_DA_PAM` com `active: true` (booleano). O ID precisa ser o mesmo UID que já possui os dados em `users/{uid}`.
3. Publique as regras de `firestore.rules` junto com esta versão do app. As regras antigas não oferecem o isolamento de Editor deste fluxo.

No app, abra **Locais → Gerenciar Editor** e informe o e-mail da conta Google do parceiro. Isso grava o vínculo sem enviar mensagens ou convites. Um e-mail tem um único local ativo. Remover o vínculo revoga o acesso; vincular outro local do mesmo ateliê substitui o anterior.

O Editor acessa apenas o local vinculado, suas consignações e suas solicitações. Não pode ler produtos globais, custos, filamentos, orçamentos nem outros locais. Uma conta sem vínculo fica na tela de espera.

O Editor pode solicitar um produto específico (nome, quantidade e detalhes) ou registrar itens para consignação. Ambos começam pendentes. Em **Pedidos dos locais**, a administradora aprova ou recusa:
- Registro de consignação aprovado gera uma consignação com o valor de venda definido pela administradora.
- Pedido aprovado fica aguardando produção; **Registrar envio** gera a consignação.
- A aprovação e a criação da consignação são atômicas, evitando envios duplicados.

As vendas são informadas como quantidade total vendida da consignação, incluindo a opção **Vendemos tudo**. Não alteram automaticamente o estoque global nem representam baixa financeira. Para detalhamento por produto, registre envios separados.

Consignações antigas que não possuam `placeId` continuam visíveis no painel administrativo, mas precisam ser associadas ao ID correto do local no Firestore antes de aparecer para o parceiro. Não há associação automática por nome.

## Calculadora de preço

Abra **Calculadora** no menu administrativo. Informe o peso e o tempo da mesa inteira, a quantidade de peças iguais e o lucro desejado (acréscimo percentual sobre o custo ou valor em reais por peça). Selecione um filamento para preencher seu preço por kg; esse valor continua editável.

Em **Configurações avançadas**, informe potência média, tarifa final em R$/kWh, valor e vida útil da impressora, falhas, taxas, trabalho ativo e custos adicionais. Os custos começam zerados, exceto a vida útil sugerida de 5.000 horas; ajuste os parâmetros à sua operação. Mão de obra é calculada por mesa; embalagem, custos fixos rateados e frete são informados por peça.

- Reserva de falhas: `(filamento + energia + desgaste) × F / (100 − F)`. Considera perda completa das tentativas que falham.
- Frete repassado não recebe acréscimo, mas suas taxas são compensadas. Frete como custo participa da base de lucro.
- Preço: `(custo + lucro + frete repassado) / (1 − taxas/100)`, arredondado para cima no centavo.
- A margem mostrada é o lucro após taxas dividido pelo preço final, incluindo frete.

Selecione um produto e clique em **Aplicar custo e preço ao produto** para salvar os valores e a memória de cálculo no Firestore. Ao selecionar esse produto novamente, os parâmetros salvos são restaurados (o preço histórico do filamento é preservado; selecionar o filamento novamente carrega o preço atual). Em demonstração, tudo permanece somente na sessão. A simulação não movimenta estoque.

A exclusão de locais com consignações, pedidos ou editores é bloqueada pela interface para preservar os vínculos. O carregamento administrativo aguarda todas as coleções e informa erros, sem exibir dados de demonstração em contas conectadas.

### Validação local

```bash
npm test # requer Node.js 22.6+ com suporte a strip-types
npm run lint
npx tsc --noEmit
npm run build
```

Os testes cobrem os cálculos, rateio por peça, frete, taxas, falhas e entradas inválidas. Login, permissões e gravação no Firebase precisam ser validados em um ambiente configurado.

## Próximas etapas — Nível 2 de melhorias

Backlog reservado para depois da validação do Nível 1 (calculadora e correções de confiabilidade). Estes itens ainda não estão implementados:

- Integrar estoque, produção e consignações com histórico de envios, vendas e devoluções.
- Registrar vendas por produto e acertos financeiros por parceiro: comissão, repasses e pagamentos pendentes.
- Completar o fluxo de orçamentos: edição, aprovação/recusa, conversão em produção e compartilhamento por WhatsApp/PDF.
- Melhorar a operação no celular, com busca e filtros de produtos, edição de locais e alertas de pendências no painel.
- Arquivar produtos e locais preservando o histórico e disponibilizar exportação dos dados.
- Separar componentes e serviços da página principal e ampliar testes de acesso de administradora/editor e dos fluxos de negócio.

Prioridade atual: testar e ajustar o Nível 1 antes de iniciar este backlog.

### Importação local do Bambu Studio

Na Calculadora, use **Importar do Bambu Studio** para consultar um `.gcode.3mf`/`.3mf` fatiado ou um `.gcode` com estimativas no cabeçalho. O arquivo é lido no navegador, sem upload, sem armazenamento no banco ou no armazenamento local. O seletor é limpo após a escolha, e a aplicação mantém apenas o resumo extraído durante a conferência. Aplicar ou descartar encerra essa consulta; o arquivo original no computador não é apagado.

Escolha uma placa, confira peso/tempo e informe quantos produtos finais iguais ela produz. Objetos podem ser partes de um mesmo produto, portanto essa quantidade nunca é inferida automaticamente. Materiais com consumo conhecido podem ser vinculados a filamentos cadastrados ou receber um preço manual. Para múltiplos materiais, o preço por kg aplicado é a média ponderada pelo peso; somente essa média e os parâmetros da calculadora são salvos ao aplicar ao produto. Campos ausentes exigem preenchimento; preços do Bambu Studio não são importados automaticamente.

Limites: arquivos até 100 MB; o 3MF deve conter `Metadata/slice_info.config` (somente esses metadados são descompactados), e o G-code deve conter estimativas nos primeiros 256 KB. Miniaturas de outras placas não significam que elas estejam fatiadas. Projetos sem estimativas e arquivos incompatíveis mostram uma mensagem sem alterar o cálculo atual.

## Resumo de continuidade para outra ferramenta

### Estado do trabalho

- Projeto local: `/Users/pam/www/gaiguer3d`; branch: `feat/calculadora-confiabilidade`.
- Alterações de código ainda sem commit ou deploy da aplicação. As regras do Firestore foram publicadas em 30/11/2026, após autorização explícita. Já havia alterações do usuário em `.env.example`, `README.md`, `firestore.rules`, `src/app/globals.css`, `src/app/page.tsx` e componentes não rastreados antes deste trabalho. Preservar tudo; não usar reset/checkout para desfazer.
- Stack: Next.js 16.3.3, React 19, TypeScript, Firebase Auth/Firestore. Ler `AGENTS.md` e os guias locais em `node_modules/next/dist/docs/` antes de editar Next.js.
- Prévia usada: `http://localhost:3010` (`npm run dev -- --port 3010`). A porta 3000 pertence a outro projeto. Conferir se o servidor continua ativo.
- `.env.local` configura Firebase real. Não expor suas variáveis. Gravações feitas na interface podem alterar o banco real.

### Implementado no Nível 1

- Calculadora no menu administrativo: filamento, energia, desgaste, reserva de falhas, mão de obra, custos fixos, embalagem, frete, taxas, lucro fixo ou acréscimo sobre custo e margem após taxas.
- Custo de LED e componentes comprados por produto (`componentsCost`), com montagem em minutos do lote multiplicados pelo valor/hora e divididos pelo número de produtos finais. Falhas incidem apenas sobre filamento, energia e desgaste, não sobre LED e montagem.
- Salva custo/preço e memória numérica em `products/{id}.pricing`. Novos campos recebem defaults ao abrir memórias antigas; componente ausente no cálculo equivale a zero.
- Botão “Usar parâmetros da Pam · A1”: máquina R$ 5.200, filamento R$ 120/kg, lucro de 35% sobre custo, embalagem zero. Estimativas editáveis: 100 W, R$ 1,10/kWh e vida útil de 5.000 h. Não altera falhas, taxas, LED ou montagem. Não confundir essas estimativas com medição ou tarifa exata.
- Importador Bambu Studio: leitura totalmente no navegador, usando fflate e fast-xml-parser. NÃO enviar/salvar arquivos, G-code, XML, miniaturas ou nomes no banco/storage. Apenas valores aplicados à calculadora podem ser salvos no produto. Arquivo original no computador não é apagado.
- Importa `Metadata/slice_info.config` de 3MF fatiado; aceita G-code com estimativas nos primeiros 256 KB. Limite de arquivo 100 MB, metadados 2 MB. Sem estimativas, informar erro/campo faltante em vez de assumir zero.
- Seleção de uma placa ou soma de todas as placas como um lote. Usuário confirma quantidade de produtos finais: número de objetos NÃO equivale a número de produtos. Soma incompleta de peso/tempo exige preenchimento manual. Materiais completos permitem seleção de filamento/preço por material e média ponderada por kg; essa média é persistida, não o detalhamento da importação.
- Correções do review: dados demo separados de contas conectadas, limpeza na troca de conta, carregamento/erro das coleções, centavos e mínimos nos formulários, trava contra clique duplicado em consignações, feedback de falha na importação de modelos, bloqueio pela interface de excluir locais com vínculos.
- Bloqueio de exclusão usa consultas no cliente: não é garantia transacional contra criação simultânea de vínculos. Arquivamento estrutural fica no Nível 2.

### Caso concreto da lanterna

- Arquivo externo: `/Users/pam/Documents/3D-Geral/FeiraGembPrecos/lanterna-natal.gcode.3mf`. Usuário substituiu o conteúdo no mesmo caminho; reler quando necessário.
- Arquivo correto: placa 1 PLA vermelho 93,70 g / 15.089 s; placa 2 PETG cinza 25,78 g / 3.806 s; placa 3 PLA verde 4,01 g / 1.240 s.
- As três placas formam UMA lanterna. Total: 123,49 g e 20.135 s (5h 35min 35s).
- Todos os materiais custam R$ 120/kg, total exato de filamento R$ 14,8188.
- Com parâmetros estimados acima: custo antes de LED/montagem/falhas R$ 21,2508139; preço com acréscimo de 35% R$ 28,69. Com 10% de falhas hipotéticas: preço R$ 31,88, ainda sem LED/montagem/taxas.
- Usuário confirmou LED e montagem, sem embalagem. PREÇO DO LED, MINUTOS DE MONTAGEM E VALOR/HORA AINDA NÃO INFORMADOS: não inventar valores. Campos estão disponíveis para preenchimento.
- Tarifa de referência consultada: https://www.enel.com.br/pt-saopaulo/Para_Voce/tarifa-energia-eletrica.html (TE + TUSD R$ 0,78938/kWh; R$ 1,10 é uma hipótese com adicionais, não tarifa oficial final).

### Arquivos principais e validação

- `src/lib/pricing.ts`: cálculo puro e defaults.
- `src/components/pricing-calculator.tsx`: interface, parâmetros da Pam e aplicação ao produto.
- `src/lib/bambu-import.ts`: parsing ZIP/XML/G-code e soma de placas.
- `src/components/bambu-import.tsx`: consulta local, seleção, conferência e aplicação.
- `src/app/page.tsx`: integração, CRUD e correções; `src/components/partner-workspace.tsx`: acesso de parceiros.
- Testes: `tests/pricing.test.ts` e `tests/bambu-import.test.ts` (16 casos na última atualização).
- Verificar com `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` (Node com strip-types).
- Leitura real do arquivo foi verificada. Ainda falta validação interativa no navegador e dos fluxos no Firebase; não alegar teste ponta a ponta.
- Próximo passo: usuário testar Calculadora → escolher produto → importar arquivo correto → somar todas as placas → informar 1 produto → preços R$ 120/kg → aplicar → parâmetros da Pam → preencher LED e montagem → conferir → salvar no produto.
- Nível 2 está no backlog acima e foi expressamente adiado: estoque/movimentações integrados, vendas por produto e acertos, orçamentos completos, melhorias mobile/busca, arquivamento/exportação, refatoração e ampliação dos testes.


### Histórico: modo temporário sem login (encerrado em 30/11/2026)

Durante os testes, Pam pediu um modo temporário para calcular preços. `NEXT_PUBLIC_DEMO_MODE=true` foi usado somente em `.env.local`. Em 30/11/2026 ela pediu a correção do Firebase, autorizou publicar as regras e o modo foi desativado (`false`). O exemplo também mantém `false`. Esse modo não inicializa Auth nem Firestore, mesmo com credenciais presentes. A tela de login e as regras continuam no código; dados reais permanecem preservados.

A calculadora, importação local e cadastros em memória funcionam sem login. Listas incluem exemplos de demonstração. Os valores aplicados aos produtos existem somente durante a sessão e são perdidos ao recarregar. Copie os preços necessários para sua tabela antes de sair.

Para reativar: definir `NEXT_PUBLIC_DEMO_MODE=false`, reiniciar `npm run dev` (ou refazer o build) e provisionar `admins/UID` com `active: true` e publicar as regras, conforme instruções acima. A tela de acesso agora mostra o código e a coleção de eventuais erros. Não abrir as regras do banco para contornar o login.
