# Gestão Escolar (Edu_REDE)

O Edu_REDE é o sistema da Livraria Editora Adventista, de Valentino Canguele, adaptado a um **Colégio Adventista**.
O site, o painel, o KanGest, a app e as ligações entre eles ficaram iguais. Mudaram os dados e a lógica:

- o **site** é da escola;
- o **painel** serve a equipa da escola e, em «A minha escola», os alunos, os encarregados e os professores;
- o **KanGest** é a administração e a gestão (tesouraria e caixa).

Este documento diz o que corresponde a quê, como estão os dados, quem pode o quê, como se calculam as notas, e o que falta
fazer para pôr a escola no ar.

## 1. O mapa: Livraria → Escola

| Na Livraria | Na escola | Onde |
|---|---|---|
| Lojas físicas (`physical_stores`) | Escolas e campus | `turmas.escola_id`, `alunos.escola_id`, `pagamentos_escolares.escola_id` |
| Clientes | Alunos e encarregados de educação | `alunos`, `encarregados`, `aluno_encarregados` |
| Encomendas | Matrículas e confirmações | `matriculas` (via `escola_matricular`) |
| Pagamentos das encomendas | Propinas, taxas, multas e outras cobranças | `cobrancas`, `pagamentos_escolares` (recibos REC-ANO-000001) |
| Colportores | Professores | `professores`, `atribuicoes`, `horarios` |
| Registo das igrejas (painel › Igreja) | Preceptoria: os alunos por igreja e o registo das igrejas | `alunos.igreja_id`, `alunos.igreja_outra`; ver §13 |
| Catálogo de livros | Plano curricular | `classes`, `cursos`, `disciplinas`, `plano_curricular` |
| KanGest (caixa da loja) | Tesouraria da escola | fase 3, ver §7 |
| Loja online | Loja da escola: produtos da escola, uniformes, material, comestíveis e livros | as vendas continuam no circuito das encomendas; ver §11 |
| Rastrear encomenda (`/track`) | «A sua encomenda» (`/encomenda`) | ver §14 |
| Colecções, colportagem, envios e devoluções, comunidade de leitores, espaço da igreja | Saíram do site (Fase A) | ver §14 |
| App móvel | A app da escola: alunos, encarregados, professores e equipa | `appAndroid.ts`, `PortaDaApp` |

A escola junta-se aos módulos da Livraria que servem a uma escola (encomendas, stock, loja, KanGest). A loja da escola
(§11) é a loja da Livraria, com dois tipos de produto a mais e a regra dos comestíveis. O que era só da Livraria saiu do
site na Fase A (§14).

## 2. A base de dados

Tudo está numa migração: [`supabase/migrations/20261205100000_gestao_escolar.sql`](../supabase/migrations/20261205100000_gestao_escolar.sql).
É testada em PGlite por [`scripts/pglite/gestao-escolar.mjs`](../scripts/pglite/gestao-escolar.mjs) (113 verificações, que correm no CI).

### Referência

Estas tabelas lêem-se e escrevem-se directamente, com as regras RLS.

- **`escola_configuracoes`**: tem uma só linha, com:
  - o nome da escola;
  - o dia de vencimento da propina (10 por omissão);
  - a multa por atraso (10 %) e os dias de tolerância (0);
  - o peso do exame na classificação final (0,4).
- **`anos_lectivos`**: por exemplo «2026/2027». Só um está activo de cada vez. Criar um ano cria logo os três **`trimestres`**,
  cada um com estado `aberto`/`fechado` e com `notas_publicadas`.
- **`classes`**: já traz as classes da Iniciação à 13.ª, com a escala, os pesos e as regras de transição (ver §4).
- **`cursos`** (II ciclo) e **`disciplinas`**: já trazem as 19 disciplinas habituais.
- **`plano_curricular`**: diz que disciplinas tem cada classe (e curso), com:
  - a carga semanal;
  - `com_exame`;
  - `nuclear`;
  - a ordem.
- **`professores`**, **`turmas`** (classe, curso, turno, sala, lugares, director de turma), **`atribuicoes`** (quem dá cada
  disciplina em cada turma) e **`horarios`**. Um gatilho recusa tempos sobrepostos na mesma turma e um professor em duas
  turmas à mesma hora.
- **`alunos`**: o número de processo, no formato `ANO/00001`, é dado sozinho. Os **`encarregados`** ficam ligados aos alunos
  por **`aluno_encarregados`**, que guarda o parentesco e qual é o encarregado principal. Irmãos partilham o mesmo encarregado.
- **`precos`**: para cada ano e classe, a propina mensal, a taxa de matrícula e a taxa de confirmação.

### Movimento

O movimento só se escreve pelas funções `escola_*`. A API só o pode ler.

| Função | Quem | O que faz |
|---|---|---|
| `escola_matricular(aluno, turma, tipo, desconto, motivo, data)` | secretaria | Cria a matrícula, a taxa (de matrícula ou de confirmação) e as propinas mensais desde o mês da matrícula até ao fim do ano, com o desconto. Recusa se a turma está cheia, se o aluno já está matriculado no ano ou se faltam os preços. |
| `escola_anular_matricula(id, motivo)` | secretaria | Anula as cobranças por pagar (as que já têm pagamentos ficam). |
| `escola_mudar_turma(id, turma)` | secretaria | Só para uma turma do mesmo ano, classe e curso, e com lugar. |
| `escola_ligar_conta(tipo, id, email)` | secretaria (pedagógico para professores) | Liga a conta do site à ficha. Com o email vazio, desliga. |
| `escola_registar_pagamento(aluno, valor, método, referência, cobranças?, …)` | tesouraria | Emite o recibo e paga primeiro as cobranças que venceram primeiro. Transferência, depósito e Multicaixa precisam do comprovativo, e um comprovativo não se repete. |
| `escola_anular_pagamento(id, motivo)` | tesouraria | O recibo fica, marcado como anulado. O dinheiro volta a ficar em dívida. Deixa um alerta na auditoria. |
| `escola_lancar_cobranca(aluno, tipo, descrição, valor, vencimento)` | tesouraria | Para uniforme, material, exame ou outro. |
| `escola_isentar_cobranca(id, motivo)` | direcção | |
| `escola_aplicar_multas(data)` | tesouraria (e o agendador, todos os dias às 06:15) | A multa é uma por propina vencida. |
| `escola_lancar_notas(turma, disciplina, trimestre, [...])` | professor da disciplina ou pedagógico | Recebe MAC, NPP e NPT. O trimestre tem de estar aberto. Mudar notas depois de publicadas fica na auditoria. |
| `escola_lancar_exames(turma, disciplina, [...])` | o mesmo | Só para disciplinas `com_exame` e com o 3.º trimestre aberto. |
| `escola_trimestre(ano, n, estado, publicar)` | direcção ou pedagógico | Abre ou fecha o trimestre, e publica ou retira as notas aos alunos e encarregados. |
| `escola_registar_aula(turma, disciplina, data, tempo, sumário, presenças)` | professor da disciplina ou pedagógico | É o livro de ponto. Registar de novo corrige a aula e não apaga as faltas justificadas. |
| `escola_justificar_falta(aula, matrícula, justificação)` | secretaria, pedagógico ou director de turma | |
| `escola_fechar_turma(turma)` | direcção | Grava «transita» ou «não transita» e dá as matrículas por concluídas. Precisa do 3.º trimestre fechado e da pauta completa. |
| `escola_boletim(matrícula)`, `escola_pauta(turma, trimestre?)`, `escola_horario(turma)`, `escola_minha_area()` | conforme o caso | Só leitura. |

Tudo o que mexe em dinheiro, notas e contas fica na auditoria, através de `private.audit_write`.

## 3. Quem pode o quê

Há cinco permissões novas, que se dão no painel em *Utilizadores*. Estão em [`lib/permissions.js`](../app/web/src/lib/permissions.js),
em `private.permission_keys()` e em [`functions/app/permissions.ts`](../supabase/functions/app/permissions.ts). O teste
`permissions.test.js` confere que as três listas são iguais.

| Permissão | Área | Vê no painel |
|---|---|---|
| `escola_secretaria` | Secretaria | Alunos (escreve), turmas, notas e pautas (só leitura) |
| `escola_tesouraria` | Tesouraria | Alunos (só leitura), tesouraria |
| `escola_pedagogico` | Área pedagógica | Turmas, professores, plano curricular, notas (lança), trimestres |
| `escola_direccao` | Direcção | Tudo para ver; anos lectivos, isenções, fecho do ano, definições |
| `escola_preceptoria` | Preceptoria | Os alunos por igreja (muda a igreja de cada um) e o registo das igrejas (escreve); ver §13 |

A secretaria e a direcção também vêem a Preceptoria e mudam a igreja dos alunos, mas só lêem o registo das igrejas.
`manage_church_registry` («Registo das igrejas») escreve no registo sem ver os alunos. As chaves da colportagem
(`manage_colporteurs`, `colportagem_missao`) continuam na base e no servidor, mas o painel já não as oferece
(`CHAVES_RETIRADAS`, em `lib/permissions.js`).

O administrador tem tudo. Sem conta na equipa, a pessoa só vê «A minha escola»:

- **professor**: as turmas e disciplinas que dá, lançar notas, registar aulas e ver a pauta. O director de turma também
  justifica faltas;
- **aluno** e **encarregado**: as notas, só dos trimestres que a direcção publicou, as faltas, as propinas, os recibos e o horário.

As regras RLS aplicam isto na base de dados. Por exemplo, `escola_nota_visivel` esconde as notas de um trimestre não publicado,
e um professor só vê os alunos das suas turmas.

## 4. As notas (sistema angolano)

- Em cada trimestre: **MAC** (avaliação contínua), **NPP** (prova do professor) e **NPT** (prova trimestral).
- **MT** (média do trimestre) é a média ponderada de MAC, NPP e NPT com os pesos da classe (1/1/1 por omissão), com as
  casas decimais da classe (2 por omissão).
- **MFD** (média final da disciplina) é a média das três MT, arredondada às unidades (ou a uma casa, se a classe o pede).
- **CF** (classificação final) é a MFD, ou, nas disciplinas com exame, `MFD × (1 − peso) + exame × peso` (o peso da
  classe ou, sem ele, o da escola: 0,4 por omissão), arredondada.
- O **exame de recurso** e o **limite de faltas** estão no motor de avaliação (§18).
- **Escala**: 0–10 no primário (positiva a partir de 5); 0–20 da 7.ª classe em diante (positiva a partir de 10).
- **Transita** quem cumpre as três condições:
  - não passou do limite de faltas injustificadas numa disciplina (se a classe tem limite);
  - não tem negativa numa disciplina nuclear (se a classe o pede, como por omissão);
  - tem até `max_negativas` negativas.

  As classes de fim de ciclo (6.ª, 9.ª, 12.ª e 13.ª) não admitem nenhuma negativa.
- Tudo isto se muda em *Gestão escolar › Regras de avaliação* (§18) e, o peso do exame da escola, nas definições.

O site repete as contas em [`lib/motorDeAvaliacao.js`](../app/web/src/lib/motorDeAvaliacao.js) para o simulador e para
mostrar a MT antes de gravar. A base de dados volta a calcular tudo.

## 5. Os ecrãs

- **Painel › Escola › Gestão escolar** ([`components/admin/escola/`](../app/web/src/components/admin/escola)) tem uma vista por área:
  - Alunos;
  - Matrículas (ver §20);
  - Turmas e professores;
  - Salas e Cargas horárias (ver §20);
  - Tesouraria (receber, caixa do dia, devedores, preços e multas);
  - Notas e pautas;
  - Cursos do ensino médio (ver §17);
  - Plano curricular;
  - Regras de avaliação (ver §18);
  - Ano lectivo;
  - Estado e configuração: o que está pronto e o que falta em cada módulo, e o KanGest (ver §21).
- **Painel › Escola › Gestão escolar › Pré-inscrições**: os pedidos do site (ver §9).
- **Painel › Escola › Gestão escolar › Avisos**: os avisos aos encarregados e por onde saiu cada um (ver §10).
- **/oferta-formativa** e **/pre-inscricao**: o site público da escola (ver §9).
- **/escola**, «A minha escola» ([`pages/EscolaPage.jsx`](../app/web/src/pages/EscolaPage.jsx)), aparece no menu da conta só a quem tem lá alguma coisa.
  O aluno e o encarregado têm lá o portal do aluno ([`components/escola/portal/`](../app/web/src/components/escola/portal), ver §16).
- Partes comuns ([`components/escola/`](../app/web/src/components/escola)):
  - a grelha de notas;
  - o registo da aula;
  - o boletim;
  - a pauta, que se imprime em A4 deitado;
  - o horário;
  - o recibo, em talão de 80 mm.

Quase toda a lógica está nas funções `escola_*`, chamadas por `supabase.rpc`. O Edge Function `app` só tem as rotas
que precisam do servidor: a sincronização do KanGest (§8), a pré-inscrição do site (§9) e o envio dos avisos aos
encarregados (§10).

## 6. Pôr a escola no ar (fase 0)

O Edu_REDE já não aponta para a infraestrutura da Livraria: tem `project_id`, `.env.example`, os fluxos do GitHub, a
predefinição do KanGest e os scripts próprios. Falta isto:

1. **Criar um projecto Supabase novo** para a escola e ligá-lo com `supabase link --project-ref <ref-da-escola>`.
2. **Aplicar as migrações** com `supabase db push`, incluindo a `20261205100000_gestao_escolar`.
3. **Publicar o Edge Function** com `supabase functions deploy app --project-ref <ref-da-escola>`.
4. **Configurar o site**: em `app/web/.env`, pôr `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os do projecto novo
   e, para publicar desta máquina, `VITE_SITE_URL` com o endereço da escola.
5. **Definir as variáveis do repositório** no GitHub (*Settings › Secrets and variables › Actions › Variables*):
   `SITE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` e `KANGEST_SITE_PADRAO`.
   Sem elas, a vigia, o ensaio de restauro e a cópia de segurança não correm, de propósito. Sem `SITE_URL`, o deploy
   pára no primeiro passo: é o endereço que o build recebe (`VITE_SITE_URL`, em `lib/canonicalHost.js`) para o
   canonical, o sitemap, o `www` que volta ao endereço principal, as ligações que abrem na app e o endereço do Painel
   de Gestão (`gestao.<domínio>`). `scripts/deploy-site.sh` pede também `SITE_URL` e `CLOUDFLARE_PAGES_PROJECT`.
   - **A autenticação do projecto novo**: `SUPABASE_PROJECT_REF=… VITE_SUPABASE_PUBLISHABLE_KEY=… SITE_URL=https://…
     NOME_DA_ESCOLA="…" bash scripts/configurar-auth.sh`. Põe o endereço da escola (com o `www` e o `gestao.`) nos
     destinos autorizados e o nome da escola nos emails de conta (`supabase/auth/`, com `{SITE_URL}` e `{NOME}`).
6. **Desligar o GitHub Actions** até o passo 5 estar feito, ou pelo menos o deploy da Cloudflare e do Supabase.
   Os segredos herdados da Livraria não servem aqui.
7. **Primeiros dados**, no painel, como administrador:
   1. dar as permissões escola_* à equipa;
   2. criar o ano lectivo;
   3. rever o plano curricular de cada classe;
   4. definir os preços;
   5. criar as turmas e os professores;
   6. matricular os alunos.
8. **Marca da escola: nome, logotipo e contactos.** Escrevem-se no painel, em **Configurações**: *Marca* (nome da
   escola, slogan), *Imagens* (logotipo, emblema, favicon) e *Contactos* (email, telefone, WhatsApp, morada). Nada disto
   está escrito no código. Chegam a todo o lado:
   - no site, ao cabeçalho, ao rodapé, aos títulos das páginas e à app instalada (manifesto);
   - no painel, à barra lateral e aos relatórios;
   - aos documentos da escola, com o cabeçalho `CabecalhoDaEscola`: recibos de propinas, boletins e pautas;
   - aos emails, SMS, notificações e assistente, pelo Edge Function;
   - à página estática e às de partilha, quando o pós-build (`seo-catalogo.mjs`) lê as definições.

   Detalhes:
   - O nome oficial dos documentos pode ser outro, em *Escola → Direcção → Definições*.
   - Sem nada no painel, valem as omissões do **Colégio Adventista do Huambo** (pedido do dono a 6/12: «trocar o
     logotipo por este e usar também estas cores amarelo, azul, laranja do jeito que está o logotipo»): o nome
     (`lib/brand.js` e `functions/app/marca.ts`), o lema «Educação Adventista, rumo à excelência», a morada da Rua Bié
     e o logotipo da escola (o disco com o nome à volta; `public/logo-colegio.png`). O disco tem fundo branco próprio e
     serve nos fundos claros e nos escuros. Nos ícones pequenos (favicon, menu do painel, ícone da app do telemóvel)
     fica o **emblema**: o mesmo disco sem as letras, que aí não se leem (`public/logo-icon.png`). Os dois e os ícones
     saem de `scripts/logotipo-do-colegio.py`; ver docs/IMAGENS.md.
   - O emblema troca-se em *Configurações → Imagens → Emblema* (migração `20261206231000_emblema_da_escola`): imagem
     quadrada, 512 × 512, fundo transparente. Vai logo para os espaços pequenos do site (e para o separador do
     navegador, se não houver favicon) e, na compilação seguinte, para o ícone da app do telemóvel (docs/APPS.md).
     Sem emblema, conta o logotipo do painel; sem os dois, o emblema de omissão.
   - Os emails, sem logotipo no painel, vão buscar o disco ao próprio site (`SITE_URL` + `/logo-colegio.png`) e põem o
     nome da escola ao lado. As faixas de imagem no topo só aparecem com o segredo `EMAIL_ASSETS_URL` da função, que
     aponta para `media/email` do projecto da escola. Já não usam o projecto da Livraria.
   - **As cores são as do logotipo** (medidas no original) e ficam em `CORES_DO_LOGOTIPO` (`lib/brand.js`):

     | Cor | Hex | Onde |
     |---|---|---|
     | Azul | `#083d87` | cor principal: botões, ligações, preços, gráficos (`primary`, `marca`) |
     | Azul-marinho | `#052757` | barra de topo, rodapé, faixas escuras, barra do telemóvel (`escuro`) |
     | Amarelo | `#f9b61e` | destaques sobre o escuro: realces, etiquetas, linhas das faixas (`dourado`) |
     | Laranja | `#f68b1f` | com o amarelo, no degradê das faixas do logotipo (`faixa-do-logotipo`): os filetes do cabeçalho e do rodapé, os botões dos diapositivos |

     Mudam-se em *Configurações → Marca*, nos campos **Cor Principal**, **Cor de destaque** e **Cor do Tema Mobile**;
     o laranja vai sempre com o amarelo. O botão **Usar as cores do logotipo** repõe as três.

     A migração `20261207090000_cor_de_destaque` criou a coluna `site_settings.highlight_color` e trocou as cores que
     tinham ficado da Livraria. A `20261208100000_logotipo_e_cores_do_colegio` passa as definições que ainda tinham as
     omissões anteriores (as cores da Educação Adventista, o nome «Colégio Adventista», o lema, a morada de Luanda e os
     logotipos antigos de omissão) às do colégio (`scripts/pglite/logotipo-do-colegio.mjs`).

     Uma cor escolhida pela escola fica como está (`scripts/pglite/cor-de-destaque.mjs`). O servidor (`/settings`) e
     os emails usam as mesmas cores de origem. Sobre o azul o texto é branco; sobre o amarelo e o laranja é azul-marinho,
     porque o branco não se lê neles.

     No **KanGest Escola**, o jogo de cores de origem é o **«Colégio Adventista (azul e amarelo)»** (`educacao` em
     `src/lib/cores.ts` e em `services/aparencia.rs`). Vale enquanto a escola não escolher outro em *Configurações →
     Aparência*. O verde-petróleo do KanGest continua na lista.

     Depois de ligado ao site, aparece também **«As cores do site»**: a cor principal e a de destaque do painel do site
     (`site_settings.primary_color` e `highlight_color`; vazias, as do logotipo). Vêm em cada volta da sincronização
     (`cores_do_site` na resposta de `POST /kangest/sinc`, `coresDoSiteParaOKanGest` em `kangestSinc.ts`), ficam no
     KanGest (`site.cores` na tabela `config`, `services/aparencia.rs`) e, com esse jogo escolhido, o KanGest muda
     sozinho quando o site muda de cores (o ecrã é avisado com `cores-do-site`). Escolher outro jogo continua possível.

   O endereço do site já vem do `SITE_URL` (acima). A app do telemóvel tem identidade própria: o identificador
   `ao.edurede.escola` (iPhone, Android, login, notificações, ligações do site e lista de endereços do Auth), e o
   endereço e o nome da escola entram na compilação com o `SITE_URL` e o `NOME_DA_ESCOLA` (`scripts/app-da-escola.mjs`,
   docs/APPS.md). Ainda falta, quando houver domínio: os domínios do widget do Turnstile (no Cloudflare) e a lista de
   domínios das capas no KanGest. O `https://livrariaadventista.ao` que fica no `index.html` é só a
   marca que o pós-build troca pelo `SITE_URL`. Os endereços antigos da Livraria (`HOSTS_HERDADOS`, em
   `lib/imageUrl.js`) continuam a contar como do próprio site, porque os dados copiados guardam as capas com eles.

## 7. Fases

| Fase | Estado |
|---|---|
| 0. Separar da infraestrutura da Livraria | feito |
| 1. Base de dados da escola (alunos, matrículas, propinas, turmas, notas, faltas) | feito, com testes |
| 2. Painel da escola e «A minha escola» | feito, com testes |
| 3. KanGest como administração e tesouraria da escola: ver §8 | feito, com testes: modo escolar por omissão, a escola do KanGest no site e as notas e as faltas do site nas pautas do KanGest |
| 4. Site público da escola: textos, oferta formativa e pré-inscrições (também no KanGest): ver §9 | feito, com testes |
| 5. Avisos: SMS e email aos encarregados (propina a vencer, notas publicadas, faltas), com os canais que o sistema já tem: ver §10 | feito, com testes |
| A. Apagar do site o que era só da Livraria: ver §14 | feito, com testes |
| Preceptoria: os alunos por igreja: ver §13 | feito, com testes |
| B. Site de colégio: página inicial, menu, notícias e calendário: ver §15 | feito, com testes |
| C. Portal da família (como o PowerSchool) em «A minha escola»: ver §16 | feito, com testes |
| D. Sala de aula (como o Google Classroom): trabalhos, materiais, entregas e correcção: ver §23 | feito, com testes |
| E. Comunicação (como o ClassDojo): mensagens e avisos da turma | por fazer |
| Cursos do ensino médio, por inteiro (criar, mudar, apagar, no site e no KanGest): ver §17 | feito, com testes |
| Motor de avaliação: as regras de cada classe, o exame de recurso, o limite de faltas e o simulador: ver §18 | feito, com testes |
| Os cursos, as regras de avaliação e o recurso do site no KanGest: ver §19 | feito, com testes |
| A gestão académica por inteiro: matrículas, salas, cargas horárias, apagar e copiar turmas (site e KanGest): ver §20 | feito, com testes |
| O estado da escola num olhar: a configuração de cada módulo e a ligação ao KanGest: ver §21 | feito, com testes |
| A demonstração com o painel da administração e uma escola inteira de exemplo (558 alunos, o ano anterior fechado com as regras angolanas): ver §12 | feito, com testes |
| As exportações (Excel e CSV) e as impressões das listas do painel: alunos, matrículas, turmas, pautas, cargas horárias, horários, devedores e caixa: ver §22 | feito, com testes |

## 8. O KanGest na escola

O KanGest já tem um **modo de gestão escolar** completo (`src/pages/Escola.tsx`, `src-tauri/src/services/escola*.rs`), com:

- propinas facturadas como avenças mensais, isentas de IVA (M21), com recibo e a conta corrente do encarregado;
- devedores por turma, cobrança, multas e avisos;
- processo do aluno, declarações numeradas, transferências e passagem de ano;
- notas, pautas, faltas e horários;
- o portal dos encarregados, servido pelo próprio KanGest da escola;
- a importação das listas de alunos e de turmas a partir de folhas de cálculo.

No Edu_REDE, a instalação do KanGest já começa em «Escola e colégio» (`Setup.tsx`). As lojas continuam a poder escolher-se.

**Numa escola, o KanGest não vende produtos** (pedido do dono a 19/12; `lib/modos.ts`, `vendeProdutos`). No modo escola:

- **saem do menu** a Gestão de Stock, a Loja online, a Caixa e Fechos do POS, as notas de encomenda, os orçamentos, as
  guias de transporte e o quadro das propostas, a sugestão de encomendas, as comissões de vendedores, a fidelização e
  as opções de venda (`lib/menu.ts`: `modos: ["loja"]` em cada item ou grupo; `menuDoModo` dá o menu de cada tipo). O
  grupo «Vendas» chama-se **«Facturação e recibos»** e o «Site e loja» chama-se **«Site da escola»**;
- **o POS e a loja online não abrem** (`App.tsx`, `SoQuemVende`: um favorito ou uma ligação antiga leva ao início), e a
  pesquisa global, o assistente e o painel deixam de os oferecer;
- **o botão principal é «Abrir caixa»**: a **caixa da escola** (Escola → Caixa, `pages/escola/Caixa.tsx`,
  `escola.caixa` em `services/escola.rs`). Por aluno do ano: se a **matrícula** está paga, paga em parte, por pagar ou
  sem factura; as **propinas em dívida**; os outros emolumentos e as multas por pagar; o total a receber; e
  **«Receber»**, que abre o recibo ao encarregado com as facturas em aberto dele. Filtra-se por turma, por procura e
  por «Matrícula por pagar», «Matrícula paga» ou «Com valores a receber», e imprime-se a lista. Quem não é gestor
  começa aqui, em vez do POS;
- **fica tudo o que cobra**: as propinas, os emolumentos, as facturas e facturas-recibo, as notas de crédito e de
  débito, os recibos e os estornos, as avenças, as compras e os pagamentos a fornecedores, a tesouraria, as finanças, o
  SAF-T e os Recursos Humanos. A loja da escola (uniformes, material, comestíveis) gere-se no painel do site.

**KanGest Escola.** A edição chama-se **KanGest Escola** e tem identidade própria, para nunca se misturar com o KanGest
Livraria nem com o oficial no mesmo computador:

| O quê | Valor |
|---|---|
| Nome e janela | `KanGest Escola` (`tauri.conf.json`) |
| Identificador (pasta da base de dados) | `ao.edurede.kangest` |
| Cofre das senhas (Windows, macOS) | `ao.edurede.kangest` (`segredos.rs`) |
| Pasta dos documentos | `Documentos/KanGest Escola` |
| Instalador e Release | `KanGest-Escola_<versão>_…`, Release `kangest-escola-v…`, workflow **KanGest Escola** (`kangest-escola.yml`) |
| Menu da ligação ao site | **Site da escola** → Internet, Ligação ao site (a Loja online só no modo loja) |

O que vem da compilação (variáveis do repositório, passadas pelo `kangest-escola.yml`):

- `KANGEST_SITE_PADRAO`: o servidor da escola (a Edge Function) que um KanGest novo conhece;
- `SITE_URL` → `KANGEST_SITE_PUBLICO`: o site público da escola. Dele vêm as **actualizações**
  (`<SITE_URL>/kangest/actualizacoes`), os favoritos do navegador e as ligações de ajuda e contacto do ecrã de entrada.
  Sem ele, um endereço reservado que nunca resolve: o KanGest Escola nunca vai buscar versões ao site da Livraria. O
  instalador não se gera sem `SITE_URL` e `KANGEST_SITE_PADRAO`;
- `KANGEST_ACTUALIZACOES_RECURSO` (opcional): a mesma publicação noutro endereço, por exemplo o `.pages.dev`;
- a chave das actualizações da escola: a variável `KANGEST_ESCOLA_CHAVE_ACTUALIZACOES` (a pública, embutida) e os
  segredos `KANGEST_ESCOLA_ACTUALIZACOES_PRIVADA` e `_SENHA` (gerar um par novo com `npx tauri signer generate`; nunca
  usar o da Livraria).

**A licença.** Não muda: a licença gratuita da edição (`licenca.rs`, `NIFS_DA_LIVRARIA`) é só para as empresas da
Livraria. A escola usa a licença normal do KanGest (30 dias de experiência e depois a licença do servidor de licenças).
Uma licença da edição para a escola é decisão do produtor do KanGest.

**Quem faz o quê.**

- O **KanGest** é a administração e a tesouraria com valor fiscal: as facturas e os recibos certificados (AGT) e o SAF-T.
- O **site** é o portal (alunos, encarregados e professores) e o trabalho pedagógico (notas, faltas, pautas).

A escola escolhe **um** sítio para receber o dinheiro, para não haver dois recibos para o mesmo pagamento:

- **com o KanGest** (um posto com «Manda na escola»), as facturas do KanGest recebem-se lá e a tesouraria do site só
  as mostra;
- **sem o KanGest**, a tesouraria do site lança as cobranças e emite os recibos internos (REC-…).

**A escola do KanGest no site.** Vai pelo mesmo canal assinado e selado dos postos (`/kangest/sinc`,
docs/KANGEST-SINCRONIZACAO.md), no campo `escola` da volta:

| Onde | O quê |
|---|---|
| KanGest `src-tauri/src/sinc/escola.rs` | Em modo escola, junta até 200 registos por volta, por esta ordem: anos lectivos, turmas, alunos (com o encarregado, a entidade que paga), matrículas, as facturas da escola (as propinas das avenças das matrículas e os emolumentos e multas de `escola_cobrancas`), com o total e o que falta pagar, e os recibos delas (os RC, com o que pagaram de cada factura, e as facturas-recibo FR), com a forma de pagamento e a anulação. Só segue o que nunca foi ou mudou. |
| KanGest migração `0085_escola_para_o_site.sql` | `escola_enviados`: o que o site respondeu a cada registo, com a versão. `espera` e `erro` tentam outra vez cada vez mais tarde, `recusada` um dia depois, `nao_manda` pára a escola uma hora. |
| KanGest Escola → Configuração | O cartão «A escola no site»: o que está no site, o que espera e o que foi recusado, e «Enviar sozinho» (desligar neste computador; ligar tenta já). |
| Site `kangestSinc.ts`, `limparEscolaKanGest` | Só os campos de cada tipo, com os textos limpos e cortados. |
| Site `index.ts` | Um posto sem «Manda na escola» recebe `nao_manda`; o que manda passa os registos a `public.kangest_escola_do_posto`. |
| Site migração `20261206090000_kangest_escola` | `kangest_posto` e `kangest_id` nas tabelas da escola; a recepção (a classe pelo nome ou pelo número; o telefone do encarregado no formato do site; o n.º de processo liga um aluno que o site já tinha); os gatilhos que deixam só de leitura o que veio do KanGest. |
| Site migração `20261206210000_kangest_classe_nova` | A classe de uma turma que o site não tem cria-se (abaixo). |
| Site migração `20261206220000_kangest_recibos` | Os recibos do KanGest em `pagamentos_escolares`, um por aluno (abaixo); a recepção passa os recibos a `private.kangest_escola_recibo` e o resto à de antes (`private.kangest_escola_do_posto_registos`), pela ordem em que vieram. |
| Painel → Configurações → KanGest → Postos | «Manda na escola (alunos, matrículas e propinas)»: só um posto de cada vez. |

**Só de leitura, enquanto o KanGest manda.** No site, o que veio do KanGest não se muda nem se apaga (a ficha do
aluno, os encarregados, as matrículas, as turmas, os anos e as facturas): muda-se no KanGest e chega na volta seguinte.
Um aluno do KanGest não se matricula no site, as facturas dele não se recebem, não se isentam e não se lançam no site,
os recibos do KanGest não se anulam no site,
e as multas do site não pegam nelas (o KanGest tem as suas). Ficam no site: ligar as contas do site do aluno e dos
encarregados, as notas, as faltas, as pautas e o fecho do ano (a matrícula pode passar a concluída). As notas, os
exames e as faltas seguem também para o KanGest, para as pautas impressas lá (abaixo). Os ecrãs da secretaria e da
tesouraria dizem-no e escondem o que não se pode fazer; a base recusa na mesma.

Se a escola desligar «Manda na escola», o site volta a mandar no que já chegou (passa a mudar-se e a cobrar-se no
site). Ligado outra vez, o KanGest volta a mandar e escreve por cima.

**Os recibos do KanGest, um a um.** Depois das facturas, o KanGest manda os recibos delas: os RC (com o que pagaram
de cada factura da escola; as linhas de outras vendas ficam de fora) e as facturas-recibo FR de um emolumento pago na
hora, que são o seu próprio recibo. Cada um leva o número, a hora (de Luanda), a forma de pagamento (a do maior
pagamento: numerário, transferência, Multicaixa, TPA ou outra) e, se foi anulado, o motivo. No site ficam em
`pagamentos_escolares` (origem «kangest»), **um por aluno**: o recibo da mãe que pagou as propinas de dois irmãos fica
nos dois, com o mesmo número e a parte de cada um. O encarregado vê-os em «A minha escola»; a tesouraria na conta do
aluno e na caixa do dia, marcados «KanGest», e imprime a cópia (o talão diz que o documento fiscal é o do KanGest). O
que está pago em cada factura continua a vir da factura; as linhas do recibo só dizem qual pagou o quê. Um recibo de
uma factura que ainda não chegou ao site espera por ela. Enquanto o KanGest manda, um recibo dele não se anula nem se
muda no site: anula-se lá, e a anulação chega na volta seguinte (fica no site, anulado, no registo de segurança).

**Uma turma de uma classe que o site não tem.** O site procura a classe pelo nome e depois pelo número à frente
(«7.ª classe» é a de ordem 7); a iniciação e o pré-escolar, sem número, são a ordem 0. Se não houver nenhuma, cria-a
com o nome do KanGest e as regras de nota do nível, como as de base (até à 6.ª de 0 a 10, positiva a partir de 5; da
7.ª em diante de 0 a 20, a partir de 10; sem negativas nas classes de exame, 6.ª, 9.ª, 12.ª e 13.ª), e fica no registo
de segurança. A área pedagógica acerta-a e junta-lhe o plano curricular no painel. Uma classe sem número nenhum
continua recusada, com o caminho (Escola → Plano → Classes): o site não sabe onde a pôr.

Testes: `scripts/pglite/kangest-escola.mjs` e `kangest-recibos.mjs` (a base), `kangestSinc.test.ts` e
`KanGestPostos.test.jsx` (o site) e `cargo test sinc::escola` (o KanGest).

### As notas e as faltas do site nas pautas do KanGest

Os professores lançam no site, como sempre: as notas (MAC, NPP e NPT), os exames e as faltas do livro de ponto. Para a
secretaria imprimir no KanGest as pautas, os boletins e o mapa de aproveitamento, o site manda-os ao posto que manda na
escola. Migração [`20261206200000_kangest_notas_e_faltas.sql`](../supabase/migrations/20261206200000_kangest_notas_e_faltas.sql),
testada por [`scripts/pglite/kangest-notas-e-faltas.mjs`](../scripts/pglite/kangest-notas-e-faltas.mjs).

- **Por matrícula, a fotografia completa.** Os gatilhos das notas, dos exames, das presenças (só quando entra, sai ou
  muda uma falta), das aulas (a data ou a disciplina) e das matrículas (quando passam a ser do KanGest) marcam a
  matrícula em `private.escola_pedagogico_mudou`. Nas novidades de cada volta (`public.kangest_escola_novidades`, fluxo
  `pedagogico`, com o cursor e o `mais`), seguem as matrículas marcadas desse posto, cada uma com tudo: as disciplinas do
  plano da classe (com o exame e a «nuclear»), as notas de cada trimestre, os exames e as faltas por disciplina e dia,
  com os tempos lectivos, o tipo (injustificada se alguma o for) e as justificações. Leva também o que se apagou, e
  mandá-la duas vezes não estraga nada. Só as matrículas que vieram do KanGest (as outras não têm para onde ir).
- **Sem sinal em tempo real**: uma pauta gravada seriam dezenas. Chegam na volta seguinte (2 minutos).
- **No KanGest** (migração `0087_notas_e_faltas_do_site.sql`, `sinc/escola.rs`): as disciplinas pelo nome, depois pela
  sigla (criadas se faltarem) e no plano da turma, se lá não estavam; as notas, os exames e as faltas do site ficam
  marcadas (`do_site`). O que saiu do site sai do KanGest; o que a secretaria lançou no KanGest fica, a não ser que o
  site mande o mesmo (o mesmo trimestre, o mesmo exame, a mesma disciplina no mesmo dia): aí fica o do site. O recurso
  lançado no KanGest fica, mesmo que o exame saia do site; o lançado no site (§18) vem também e manda (§19).
- **Só de leitura no KanGest.** Em Escola → Notas e Faltas, as do site aparecem «Do site», sem se poderem mudar (o
  recurso, sim). A base recusa na mesma: «veio do site (lançou-a o professor no painel); muda-se lá». As pautas e o
  resumo das faltas contam as faltas por tempos (as do KanGest são de um tempo).
- Um erro nesta parte nunca impede a volta: o KanGest fica com o cursor que tinha e tenta na seguinte.

Testes: `scripts/pglite/kangest-notas-e-faltas.mjs` (a base), `kangestSinc.test.ts` (o servidor), `cargo test
notas_e_as_faltas` (o KanGest).

## 9. O site da escola: oferta formativa e pré-inscrições

Migração [`20261206120000_escola_pre_inscricoes.sql`](../supabase/migrations/20261206120000_escola_pre_inscricoes.sql),
testada por [`scripts/pglite/escola-pre-inscricoes.mjs`](../scripts/pglite/escola-pre-inscricoes.mjs).

### A oferta formativa (/oferta-formativa)

- Mostra as classes por ciclo, com as disciplinas e a carga semanal de cada uma: as comuns e, no II ciclo, as de cada curso.
  As disciplinas com exame vão marcadas.
- Vem toda de `escola_oferta_publica()`, que qualquer visitante pode chamar. O `anon` continua sem ler o plano e os
  preços directamente.
- **As classes que a escola tem** marcam-se em *Plano curricular › Classes e avaliação*, no campo «No site»
  (`classes.na_oferta`). As outras não aparecem na oferta nem no formulário.
- **Os preços** (propina mensal e taxa de matrícula) só aparecem se a direcção os ligar. São os do ano das pré-inscrições.

### As pré-inscrições (/pre-inscricao)

- O encarregado preenche, sem conta:
  - o aluno: nome, data de nascimento, sexo;
  - a classe e, no II ciclo, o curso;
  - o campus, se houver mais do que um;
  - se é a primeira vez ou uma transferência (na transferência, a escola anterior é obrigatória);
  - as necessidades especiais;
  - o encarregado: nome, parentesco, telefone e email.
- O pedido segue pela Edge Function (`POST /escola/pre-inscricao`), que trata do limite por IP (4 por minuto), do isco
  para robôs, do Turnstile e dos tamanhos ([`preInscricao.ts`](../supabase/functions/app/preInscricao.ts)).
- A seguir vai a `escola_pre_inscrever` (só service role), que confere tudo outra vez:
  - as pré-inscrições estão abertas;
  - o telefone é de Angola;
  - a idade fica entre 2 e 100 anos;
  - a classe está na oferta;
  - o curso é obrigatório no II ciclo.
- Recusa o mesmo aluno, com o mesmo telefone e no mesmo ano, se já houver um pedido em aberto. Irmãos podem ser
  pré-inscritos, até 6 pedidos em aberto por telefone.
- Cada pedido recebe um número `PI-ANO-00001`.
- A secretaria, a direcção e o administrador recebem um aviso (`escola_pre_inscricao`), por push e email, dentro do
  horário de funcionamento. O aviso abre a lista.

### Tratar no painel (Gestão escolar › Pré-inscrições)

- A secretaria liga ou manda WhatsApp à família, escreve a nota interna e muda o estado: contactada, aceite, recusada ou
  desistiu (`escola_pre_inscricao_tratar`).
- **«Passar a aluno»** (`escola_pre_inscricao_converter`, só a secretaria):
  - cria a ficha do aluno, com o número de processo;
  - liga-a ao encarregado. O mesmo telefone é o mesmo encarregado, por isso os irmãos ficam com o mesmo; sem um com esse
    telefone, cria-se um novo;
  - abre a ficha do aluno para a matrícula, que se faz como sempre.

  A conversão fica na auditoria.
- **Com o KanGest a mandar na escola**, o site não converte: as pré-inscrições seguem para o KanGest e a secretaria
  matricula lá (ver «No KanGest», a seguir). Pode continuar a mudar aqui o estado e a nota interna, que o KanGest recebe.
- Só a secretaria e a direcção (e o administrador) lêem as pré-inscrições, porque são dados de menores. A direcção pode
  apagar as recusadas e as desistidas.

### As definições (Ano lectivo › Definições da escola › No site)

- Pré-inscrições abertas ou fechadas.
- O ano lectivo das pré-inscrições. Vazio quer dizer o ano activo.
- A nota no topo do formulário: as datas e os documentos a trazer. Com as pré-inscrições fechadas, é o que o site mostra.
- Mostrar ou não os preços na oferta formativa.

### Onde aparece no site

- No diapositivo «Matrículas» da página inicial, que leva à pré-inscrição.
- No rodapé, na coluna «A escola».
- No menu «Ajuda» e no menu do telemóvel.
- No sitemap.
- Na política de privacidade, na secção «A escola».

### No KanGest (Escola → Pré-inscrições do site)

Migração [`20261206180000_kangest_pre_inscricoes.sql`](../supabase/migrations/20261206180000_kangest_pre_inscricoes.sql),
testada por [`scripts/pglite/kangest-pre-inscricoes.mjs`](../scripts/pglite/kangest-pre-inscricoes.mjs).

- **Chegam com a sincronização**, só ao posto que manda na escola, nas novidades de cada volta, como as encomendas da
  loja (`public.kangest_escola_novidades`; [KANGEST-SINCRONIZACAO.md §7](KANGEST-SINCRONIZACAO.md)). Vem só o que mudou
  desde o cursor `pre_inscricoes`, com o ano, a classe, o curso e o campus pelos nomes (não pelos ids do site).
- **As apagadas também seguem**, só com o id (`private.escola_pre_inscricoes_apagadas`), para a cópia do KanGest não
  guardar dados de menores que o site já não tem. Ao desligar ou trocar o posto, a cópia apaga-se.
- **No KanGest** (migração `0086_pre_inscricoes_do_site.sql`, `sinc/escola.rs`, `services/escola_pre_inscricoes.rs`,
  `src/pages/escola/PreInscricoes.tsx`): a lista das que estão em aberto (ou todas), com a procura pelo aluno, pelo
  encarregado, pelo telefone ou pelo número, e os dados todos. As novas avisam no computador (não na primeira cópia).
- **«Matricular»** abre a matrícula do KanGest com o aluno, o encarregado e a turma da classe pedida já preenchidos, no
  ano lectivo da pré-inscrição (pelo nome) ou no escolhido. O número fica na ficha (`alunos.pre_inscricao`), com as
  necessidades especiais, a escola anterior, as observações e o parentesco, se a ficha não os tinha. Uma pré-inscrição é
  de um aluno só.
- **«Já é aluno» no site, sozinho**: o aluno segue para o site com o número da pré-inscrição, e o site passa-a a
  convertida, ligada a ele (`public.kangest_escola_pre_inscricoes_convertidas`, no registo de segurança). Uma já ligada a
  outro aluno não muda.
- O estado e a nota interna mudam-se no site; no KanGest só se lê a cópia.

Testes: `scripts/pglite/kangest-pre-inscricoes.mjs` (a base), `kangestSinc.test.ts` (o servidor), `cargo test
pre_inscric` (o KanGest).

## 10. Os avisos aos encarregados

A migração [`20261206150000_escola_avisos`](../supabase/migrations/20261206150000_escola_avisos.sql) e o envio em
[`escolaAvisos.ts`](../supabase/functions/app/escolaAvisos.ts) (testes em
[`scripts/pglite/escola-avisos.mjs`](../scripts/pglite/escola-avisos.mjs) e `escolaAvisos.test.ts`).

### O que a escola avisa

| Aviso | Quando | A quem |
|---|---|---|
| Propina a vencer | Às 8 h, N dias antes do vencimento (3 por omissão, de 1 a 15) | Ao encarregado principal; sem principal marcado, a todos |
| Propina em atraso | Às 8 h do dia seguinte ao vencimento, uma vez; só as que venceram na última semana | Ao encarregado principal; sem principal marcado, a todos |
| Notas publicadas | Quando a direcção publica o trimestre, a cada aluno com notas nele, com as negativas («Negativas: Matemática (8).») | A todos os encarregados |
| Faltas | Às 17 h 30, as faltas por justificar do dia, uma mensagem por aluno com as disciplinas. Olha também os dois dias antes, para as aulas registadas no dia seguinte | A todos os encarregados |
| Trabalho por entregar | De hora a hora, uma vez, quando um trabalho da sala de aula passa do prazo sem entrega (§23) | A todos os encarregados |

- Só alunos activos, e só encarregados com «Recebe os avisos da escola» (na ficha do aluno › Encarregados; sim por
  omissão).
- Cada aviso tem uma chave (tipo, aluno ou cobrança, dia ou trimestre, encarregado). Correr os geradores outra vez,
  retirar e voltar a publicar as notas, ou um dia sem agendador, nunca repete um aviso.
- Uma falta justificada antes das 17 h 30 já não sai. Um atraso não é falta.

### Por onde sai

- **No sino do site**: logo, a quem tem conta ligada (`customer_notifications`, tipo `escola`). Abre «A minha escola» no
  educando certo, nas propinas ou nas notas (`/escola?aluno=…&aba=propinas`).
- **Email**: o do encarregado ou, sem ele, o da conta. Com o botão «Abrir «A minha escola»» para quem tem conta.
- **Push**: para os aparelhos da conta.
- **SMS** (pela PRO2SMS, como os outros avisos): só se a escola a ligar nas definições e a integração estiver ligada.
  Chega a quem não tem email nem conta, mas cada SMS é paga e conta para o teto diário. Vai sem acentos, com o nome da
  escola no início, em duas partes no máximo; a ligação só vai a quem tem conta.

O agendador `escola-avisos` (de 5 em 5 minutos) chama `POST /cron/escola-avisos` só entre as 7 h e as 21 h de Luanda e
só quando há avisos por enviar. O que fica pronto à noite (notas publicadas às 22 h, por exemplo) sai às 7 h. O que não
sair em 3 dias fica dado por perdido. Os avisos ficam 13 meses.

### No painel

- **Ano lectivo › Definições da escola › Avisos aos encarregados** (a direcção): ligar ou desligar cada tipo, os dias
  de antecedência da propina e a SMS.
- **Gestão escolar › Avisos** (toda a equipa da escola): os avisos dos últimos 30 dias, com o texto, o aluno, o
  encarregado e o estado: por enviar, enviado (e por onde: email, SMS, push, sino) ou não saiu (e porquê). «Não saiu»
  quer dizer que a família não tem email, conta nem SMS: a secretaria tem de ligar.
- A direcção pode **preparar já** os avisos de hoje (propinas, faltas ou trabalhos) sem esperar pelo agendador
  (`escola_gerar_avisos`).

### Para funcionar

- Os segredos `email_queue_url` e `email_queue_token` no Vault, e `EMAIL_QUEUE_TOKEN` no Edge Function: os mesmos dos
  outros avisos.
- Um fornecedor de email em Configurações, e o push configurado, para esses canais.
- Para a SMS: a chave `PRO2SMS_API_KEY`, a integração ligada em Integrações › PRO2SMS (com o teto diário) e a SMS ligada
  nas definições da escola.

## 11. A loja da escola

A loja online continua, agora como **loja da escola**: o título por omissão do catálogo é «Loja da escola» (muda-se em
Configurações › Catálogo e loja, «Título do hero»), e o menu «Loja» e a página inicial abrem pelas secções da escola. Cada secção é um tipo de produto
(`app/web/src/lib/productTypes.js`; a lista das secções é `LOJA_DA_ESCOLA`, em `lib/catalogCategories.js`), e abre a loja
filtrada por esse tipo (`/shop?tipo=…`):

| Secção | Tipo | Código | O que é |
|---|---|---|---|
| Produtos da escola | `escola` | ESC-001 | Com o nome e o emblema da escola: agendas, mochilas, garrafas, cadernos |
| Uniformes | `uniforme` | UNI-001 | Com tamanhos (variantes), como já eram |
| Material escolar | `papelaria` | MAT-001 | Cadernos, canetas e papelaria |
| Material didáctico | `didatico` | DID-001 | Para aprender em casa e na sala |
| Comestíveis e lanches | `alimentar` | ALI-001 | O que se compra para o intervalo |
| Livros e manuais | `livro` | LIV-001 | Manuais e livros de leitura |

Os outros tipos da Livraria (bíblias, lições, música, vestuário, desbravadores) continuam a existir, a seguir a estes.
Um produto novo entra no painel (Produtos › Novo), escolhendo o tipo; o código sai sozinho, com o prefixo do tipo.

**Os comestíveis levantam-se na escola.** Não vão por entrega ao domicílio:

- a página do produto diz «Disponível — levanta-se na escola» e «Levanta-se na escola.» em vez do prazo de entrega;
- com um comestível no carrinho, o levantamento é a única entrega oferecida, já escolhida, com a razão escrita; escolhe-se
  o campus (as lojas físicas são os campus, §1);
- o servidor recusa outra entrega (`supabase/functions/app/checkoutRules.ts`, `soNaEscolaForaDoLevantamento`), com
  «Os comestíveis levantam-se na escola: escolha o levantamento e o campus onde os vai buscar.».

Só os livros, as bíblias e as lições têm editora: os outros produtos já não ficam com «Livraria Adventista» por omissão,
e a migração tira-a aos que a tinham ficado (`20261206233000_loja_da_escola.sql`).

Os testes: `scripts/pglite/loja-da-escola.mjs` (tipos, códigos, editora), `checkoutRules.test.ts` (a regra do servidor),
`productTypes.test.js` e `catalogCategories.test.js`, e o teste de ponta a ponta «loja da escola» em `e2e/compra.spec.js`
(o lanche: da página do produto ao levantamento).

Para pôr no ar: aplicar a migração `20261206233000_loja_da_escola.sql` e publicar de novo a Edge Function `app`.

## 12. A demonstração (sem Supabase)

Para ver o site antes de haver o projecto Supabase da escola há uma **demonstração**: o build verdadeiro do site, com
a loja falsa dos testes de ponta a ponta (`app/web/e2e/lojaFalsa.js` e `escolaFalsa.js`) a responder no próprio
navegador, em vez do Supabase (`app/web/demo/`). Tem produtos de exemplo de todas as secções da loja da escola
(`demo/produtos.js`), a oferta formativa, as pré-inscrições e «A minha escola». Uma barra no canto deixa ver o site como
visitante, como encarregada de educação (Joana Kiala, com dois educandos), como professora (Marta Chissola, 7.ª A) ou
como a **administração** da escola (Helena Sacatepe, `administracao@demonstracao.invalid`, papel `admin`, com as quatro
áreas da gestão escolar e as configurações). Os dados são inventados e ficam no navegador: as encomendas duram enquanto
o separador estiver aberto, e nada chega a nenhum servidor. A demonstração não aparece nas pesquisas (`noindex`).

### O painel da administração, com uma escola inteira

A conta da administração abre o painel em Escola › Gestão escolar › Estado e configuração, sobre uma escola de exemplo
inteira: o Colégio Adventista do Huambo com **558 alunos matriculados** em 2026/2027 (22 turmas, da Iniciação à 13.ª
classe, com os cursos de Ciências Físicas e Biológicas, Ciências Económicas e Jurídicas e Informática), 30 professores,
20 salas, os horários, as cargas horárias, os preços, as propinas com pagamentos em dia e em atraso (e as multas), os
recibos, as notas do 1.º trimestre (fechado e publicado) e parte das do 2.º, as aulas e as faltas dos últimos dias,
dois pedidos de justificação, avisos aos encarregados, pré-inscrições do site e dois postos do KanGest. O ano anterior,
2025/2026, está fechado com as **regras angolanas** do motor de avaliação (§18): as notas dos três trimestres, os
exames da 6.ª, 9.ª, 12.ª e 13.ª classes, os exames de recurso e o fecho de cada turma, com quem transitou, quem não
transitou, os finalistas e as transferências. O estado da escola (§21) mostra o que falta de propósito: uma turma sem
director, duas sem horário, um professor acima da carga máxima.

Aí as tabelas e as funções da escola respondem numa **base de dados verdadeira que corre no navegador**: o Postgres em
WebAssembly (PGlite 0.2.17, carregado do jsDelivr só nesta conta) com as migrações reais (as mesmas regras RLS e as
mesmas funções `escola_*` do Supabase) e um instantâneo dos dados. Tudo o que o painel faz funciona: matricular,
receber pagamentos e imprimir o recibo, lançar notas, ver e imprimir pautas, fechar trimestres. A base fica guardada no
IndexedDB do navegador entre visitas; o botão **Recomeçar** da barra repõe a escola de exemplo tal como veio. A primeira
abertura leva uns segundos (o aviso no topo mostra o progresso); as seguintes, um segundo ou dois. Só um separador de
cada vez usa a base.

- `demo/escola/dados.sql`: a escola de exemplo, gerada com as funções da escola (matricular, registar o pagamento,
  lançar notas e exames, fechar as turmas…), com um gerador de números fixo: sai sempre igual.
- `scripts/pglite/demonstracao.mjs`: corre as migrações e o `dados.sql` (uns 25 segundos), confere a escola, tira o
  instantâneo (`demo/escola/instantaneo.js`: o conteúdo das tabelas que o `dados.sql` mudou, em texto do COPY, e as
  sequências), repõe-no numa base nova e confere que ficou igual, e faz os pedidos do painel com a API verdadeira
  (`src/lib/escolaApi.js`) e o supabase-js pelo PostgREST pequeno da demonstração (`demo/escola/postgrest.js`):
  leituras, escritas, erros e as regras RLS (71 verificações). Com uma pasta de saída, escreve os dois ficheiros que o
  build publica: `migracoes.sql.gz` (0,6 MB) e `dados.json.gz` (1,7 MB).
- `demo/escola/base.js`: no navegador, abre a base (da primeira vez, corre as migrações e repõe o instantâneo, em poucos
  segundos), e responde aos pedidos do supabase-js como a conta que entrou.
- `demo/ligar.js`: na conta da administração, manda para a base as tabelas da gestão escolar e as funções `escola_*`;
  as notícias, os eventos e as funções do site público continuam na escola falsa, como para os visitantes.

Publicada em **https://edu-rede-demonstracao.valentinocanguele.workers.dev**, um Worker da conta Cloudflare
(`demo/worker.mjs`). Também se pode publicar no Pages. Para a refazer:

```bash
# A escola de exemplo (uma vez, e sempre que mudarem as migrações ou o dados.sql; precisa do PGlite, ver base.mjs):
PGLITE_MODULE=… node scripts/pglite/demonstracao.mjs supabase/migrations app/web/demo/escola/gerado
cd app/web
VITE_SUPABASE_URL=https://supabase.e2e.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_demonstracao \
  npx vite build --config demo/vite.config.js          # → dist/demo
# No Pages (com o wrangler autenticado): npx wrangler@4 pages deploy ../../dist/demo --project-name=edu-rede --branch=demonstracao
# Num Worker: node demo/worker.mjs ../../dist/demo <saída> demo/lista-do-worker.txt, e o PUT do worker.js (ver o ficheiro).
```

Ou tudo de uma vez (gerar a escola de exemplo, o build, o worker e o envio): `PGLITE_MODULE=… CLOUDFLARE_ACCOUNT_ID=… bash
app/web/demo/publicar.sh`.

O build da demonstração recusa outro Supabase que não o falso (`demo/vite.config.js`) e pára se faltar a escola de
exemplo (`demo/escola/gerado/`, fora do git); vai para `dist/demo`, à parte do `dist/app/web` que o deploy do site
publica. Os dois ficheiros da escola vão para `/assets` com a versão no nome: uma escola de exemplo nova começa, nos
navegadores, numa base nova (e as antigas apagam-se).

## 13. A Preceptoria: os alunos por igreja

O registo das igrejas da Livraria (campos, distritos, igrejas e pastores) ficou, dentro de um módulo novo do painel:
**Escola › Preceptoria** (`/admin?tab=preceptoria`). Serve para saber de que igreja é cada aluno.

- **Resumo**: os alunos activos com igreja do registo, com outra igreja e sem igreja; por campo, por distrito e por
  igreja (com raparigas e rapazes); as outras igrejas (fora do registo); e o que falta completar no registo, por província.
  Cada número leva à lista dos alunos.
- **Alunos**: a turma do ano activo e a igreja de cada um, com filtros (igreja, sem igreja, outra igreja, turma,
  estado) e exportação para Excel. A igreja muda-se um a um («Mudar») ou de vários de uma vez (escolhem-se e
  «Igreja dos N escolhidos»): uma igreja do registo, o nome de outra que lá não está, ou nenhuma.
- **Igrejas, Distritos, Pastores, Campos, Importar**: o registo, como era na Livraria. Na lista das igrejas, a
  coluna «Alunos» diz quantos alunos activos tem cada uma.

Para dar acesso: em *Utilizadores*, a permissão **Preceptoria** (`escola_preceptoria`).

Na base (migração `20261207100000_escola_preceptoria.sql`):

- `alunos.igreja_id` (uma igreja do registo; apagar a igreja deixa o aluno sem igreja) e `alunos.igreja_outra` (o nome de
  outra, até 120 letras). Nunca as duas ao mesmo tempo (`alunos_uma_igreja`). O KanGest não as manda, por isso mudam-se
  no site mesmo nos alunos que vêm do KanGest;
- `escola_preceptoria_alunos()`: a lista dos alunos com a turma do ano activo e a igreja, sem a ficha toda (nem saúde nem
  contactos);
- `escola_aluno_igreja(aluno, igreja, outra)`: muda a igreja de um aluno;
- as duas pedem a Preceptoria, a secretaria ou a direcção. O registo escreve-se com `escola_preceptoria` ou
  `manage_church_registry` (`private.can_edit_church_registry()`) e lê-se também pela secretaria e pela direcção.

Testes: `scripts/pglite/escola-preceptoria.mjs` (a base), `lib/preceptoria.test.js` e `PreceptoriaTab.test.jsx` (o painel).

Por fazer: mostrar a igreja na ficha do aluno e no KanGest, e perguntá-la na pré-inscrição.

## 14. Fase A: o que saiu do site

Saiu de vez o que era só da Livraria: as **colecções**, a **colportagem** (candidatura, área do colportor, «Ser
colportor», entregas por colportores), o **rastreio** com o mapa da entrega, **envios e devoluções**, a **comunidade de
leitores** e o **espaço da igreja** dos pastores (`/igreja`, com os convites, que servia as candidaturas a colportor).
Os endereços antigos levam a páginas da escola (`App.jsx`), e o mapa do site e o SEO só têm as
páginas da escola (`scripts/seo-paginas.mjs`).

- **«A sua encomenda»** (`/encomenda`): o estado de uma compra da loja da escola, o pagamento (a referência da
  transferência), a confirmação da recepção e o cancelamento. `/track`, `/rastreio` e `/rastrear` levam para lá, e os
  emails e SMS do servidor já apontam para `/encomenda`. A rota do servidor continua a ser `POST /track`.
- **A app** (`/app` e `PortaDaApp`): é dos alunos, dos encarregados, dos professores e da equipa. O servidor recusa as
  outras contas com o código `fora_da_escola` (`appAndroid.ts`); a página e a porta da app convidam à pré-inscrição.
- **A publicidade**: os modelos prontos são da escola (matrículas, professores, produto em destaque, campanha, dia
  aberto, app, aviso), e o rosto é uma fotografia carregada.
- **A pesquisa do site** só sugere páginas da escola.
- A mensagem de boas-vindas do cabeçalho passa a «Matrículas e pré-inscrições» onde ainda tinha o texto da Livraria
  (migração `20261207110000_boas_vindas_da_escola.sql`).

**Ainda na base e no servidor** (só o administrador lá chega, e nada do site os chama): as tabelas e as rotas da
colportagem (`colporteurs`, relatórios, consignações, entregas), as permissões `manage_colporteurs` e
`colportagem_missao`, o canal de SMS «colporteurs» (desligado e escondido) e os plugins nativos do Trajeto em
`app/mobile`. Uma migração de limpeza pode apagá-los mais tarde, com os testes PGlite da colportagem.

## 15. Fase B: o site de colégio

O site passa a abrir como o de um colégio: a escola primeiro e a loja escolar depois.

- **A página inicial** (`HomePage.jsx`): o carrossel; o **acesso rápido** (pré-inscrição, «A minha escola», calendário e
  oferta formativa, `home/AcessoRapido.jsx`); **a nossa escola**, com o lema do painel (`settings.tagline`) e três
  pilares; **as notícias e os próximos eventos** (`home/NoticiasEEventos.jsx`, que se esconde enquanto não houver nem
  umas nem outros); **a loja escolar** (uma fila de produtos e os atalhos para os uniformes, o material e a cantina); e a
  faixa das **matrículas e pré-inscrições**, nas cores das faixas do logotipo. Os três espaços de publicidade da inicial
  continuam (`inicio-topo`, `inicio-meio`, `inicio-fim`).
- **O menu** (`header/MegaMenu.jsx`): Início · A escola (sobre, oferta formativa, pré-inscrição, campus, materiais,
  perguntas frequentes, contacto, WhatsApp) · Notícias · Calendário · A minha escola · Loja escolar. No telemóvel, o
  menu lateral, a folha «Categorias» da barra de baixo e o rodapé têm as mesmas entradas; a pesquisa do site também
  encontra as notícias e o calendário.
- **As notícias** (`/noticias`, `/noticias/<endereço>`; `/noticia/<endereço>` leva para lá): notícias, comunicados,
  eventos e conquistas, com filtro por categoria e «Ver mais notícias». Cada notícia tem a fotografia, o texto (as linhas
  que começam por `## ` são subtítulos e as que começam por `- ` são listas), a partilha por WhatsApp, Facebook e
  ligação, os dados estruturados (`NewsArticle`) e «Mais notícias». Uma notícia só aparece depois de publicada e com a
  data de publicação já chegada: dá para agendar.
- **O calendário escolar** (`/calendario`; `/calendario-escolar` e `/agenda` levam para lá): o mês em grelha, com os
  tipos de evento por cor e um filtro, a lista do mês e o calendário em `.ics` para descarregar ou juntar ao calendário do
  telemóvel. O início e o fim do ano lectivo e dos trimestres entram sozinhos, a partir de «Gestão escolar › Ano lectivo».
- **No painel**, «Escola › Site da escola» (`admin/siteEscola/`): as notícias (rascunho, agendada, publicada; em
  destaque; a fotografia carrega-se ou escolhe-se da galeria) e os eventos (dia ou vários dias, hora, local; os internos
  só se vêem no painel). Escrevem a direcção, a secretaria e quem tem o «Marketing» (`siteDaEscola` em
  `lib/adminSections.js`, `private.escola_pode_o_site()` na base).

**Na base** (migração `20261208090000_site_do_colegio.sql`, testes em `scripts/pglite/site-do-colegio.mjs`): as tabelas
`escola_noticias` e `escola_eventos`, que o site não lê directamente, e as funções públicas `escola_noticias_publicas`
(de 50 em 50, por data), `escola_noticia` (uma, com as três seguintes) e `escola_calendario_publico` (no máximo 400
dias, com o ano lectivo e os trimestres).

**SEO** (`scripts/seo-paginas.mjs` e `scripts/seo-catalogo.mjs`): `/noticias` e `/calendario` são páginas fixas do mapa
do site, e cada notícia publicada entra no mapa e tem a sua página de partilha (`noticias/<endereço>.html`, com a
fotografia em cartão grande). Se a base não responder às notícias, o site sai na mesma, sem elas no mapa.

**O assistente do site** pode ligar às notícias e ao calendário (`chatEngine.ts`).

**Testes de ponta a ponta**: `e2e/site-da-escola.spec.js` (a inicial, o menu, as notícias, o calendário e o painel da
secretaria), no computador e no telemóvel.

## 16. Fase C: o portal da família

«A minha escola» passa a ter, para o aluno e para o encarregado, um portal à maneira do PowerSchool
(`components/escola/portal/PortalDoAluno.jsx`). No topo, um cartão por educando, com as iniciais e a turma (e, ao
professor que também é encarregado, «As minhas turmas»). Por baixo, o cabeçalho do aluno (processo, turma, ano,
parentesco e a direcção de turma) e sete separadores:

- **Resumo** (`ResumoDoAluno.jsx`): primeiro o que pede atenção, e cada alerta abre o separador onde se resolve. São as
  propinas vencidas, as faltas por justificar e os pedidos de justificação à espera. Depois vêm quatro números (a
  presença, as faltas por justificar, a dívida com a próxima propina, a situação do ano) e as aulas de hoje, pelo
  horário. A seguir, os comunicados e os próximos eventos do site (Fase B). Ao encarregado aparece ainda o interruptor
  dos avisos da escola (propinas, notas, faltas).
- **Notas**: o boletim, só com os trimestres publicados.
- **Faltas** (`FaltasDoAluno.jsx`): a presença do ano, por disciplina, e as faltas e os atrasos um a um. O encarregado
  pede ali a **justificação de uma falta**, com o motivo, e vê o estado do pedido: à espera, aceite, ou recusado com a
  resposta do director de turma. Um pedido recusado pode pedir-se outra vez.
- **Propinas**: o que está por pagar e os recibos.
- **Horário**: o horário da turma.
- **Percurso** (`PercursoDoAluno.jsx`): cada ano na escola, com a classe, a turma, o resultado e a média. O boletim de
  cada ano abre por baixo.
- **Professores** (`ProfessoresDoAluno.jsx`): a direcção de turma e quem dá cada disciplina.

Os avisos da escola abrem o portal no educando e no separador certos (`/escola?aluno=<id>&aba=faltas|notas|propinas`).

**O director de turma** recebe no sino cada pedido de justificação. O aviso abre `/escola?turma=<id>&aba=faltas`, isto
é, a turma em «Faltas da turma». Os pedidos aparecem em cima, com o motivo. **Aceitar** justifica a falta com o motivo
dado. **Recusar** pede o porquê, e o encarregado vê-o e recebe um aviso. As faltas com pedido têm a marca «Pedido do
encarregado». Justificar a falta à mão também aceita o pedido que estiver à espera. A secretaria e a área pedagógica
também podem responder.

**Na base** (migração `20261209090000_portal_da_familia.sql`, testes em `scripts/pglite/portal-da-familia.mjs`):

- a tabela `escola_justificacoes` (um pedido por falta; quem a lê é quem vê a matrícula);
- o gatilho que acerta o pedido quando a falta muda: justificada fica aceite; deixar de ser falta apaga o pedido;
- `escola_pedir_justificacao`, só pelo encarregado do aluno e só de uma falta por justificar; avisa o director de
  turma;
- `escola_responder_justificacao`, pelo director de turma, a secretaria ou a área pedagógica; avisa o encarregado;
- `escola_os_meus_avisos`, para o encarregado ligar ou desligar os avisos;
- `escola_portal`, com tudo de um aluno de uma vez: a matrícula com a direcção de turma, os professores, a assiduidade
  com os registos e os pedidos, o percurso com o resultado de cada ano, e os avisos.

O aviso das faltas (§10) passa a dizer ao encarregado que pode pedir a justificação em «A minha escola».

**As contas do portal** (presença, alertas, aulas do dia, próxima propina) estão em `lib/portalDaFamilia.js`, com
testes unitários. A página tem os seus em `pages/EscolaPage.test.jsx`.

**Testes de ponta a ponta**: em `e2e/escola.spec.js`, no computador e no telemóvel.

- A encarregada vê o resumo, as notas, as propinas e o horário.
- Pede a justificação de uma falta; a directora de turma recusa-a; a encarregada vê a resposta e pode pedir outra vez.
- A encarregada vê o percurso, com o boletim do ano passado, e os professores.
- A encarregada desliga os avisos.
- A directora de turma aceita um pedido.

## 17. Os cursos do ensino médio

Os cursos do II ciclo do secundário (da 10.ª classe em diante) têm a sua vista no painel: **Gestão escolar › Cursos do
ensino médio** (`components/admin/escola/CursosPanel.jsx`, migração `20261210090000_cursos_do_ensino_medio`).

**Cada curso** tem:

- o nome e a sigla (o nome fica sem espaços a mais e a sigla em maiúsculas);
- o tipo: o ensino geral, até à 12.ª classe; o técnico-profissional e a formação de professores, até à 13.ª (escolher o
  tipo acerta a classe final, que se pode mudar);
- a coordenação, um professor activo;
- as vagas da 10.ª classe em cada ano (vazio: sem número);
- a ordem na oferta formativa;
- para o site, a descrição e as saídas (os cursos superiores e as profissões a que leva);
- se está activo.

**No painel**, a lista mostra de cada curso o tipo, as classes, a coordenação, as turmas e os alunos do ano (com as
vagas), as disciplinas no plano (que abrem o plano curricular já nesse curso: `?vista=plano&curso=<id>`) e as
pré-inscrições por tratar (`escola_cursos_resumo`). Por cima, os cursos activos, as turmas e os alunos do ano e as
pré-inscrições por tratar. A secretaria e a direcção vêem; só a área pedagógica cria, muda e apaga.

**Apagar** (`escola_apagar_curso`) só se faz a um curso sem turmas (de nenhum ano) e sem pré-inscrições por tratar. O
plano curricular do curso sai com ele. Um curso com turmas desactiva-se: as turmas e o percurso dos alunos ficam, mas o
curso deixa de aparecer no site e nas turmas novas.

**No plano curricular**, cada classe só oferece os cursos que chegam a ela: a 13.ª classe é dos cursos técnicos e da
formação de professores.

**No site** (`/oferta-formativa`), o II ciclo abre com «Os cursos»: um cartão por curso activo, pela ordem escolhida,
com o tipo, as classes, a descrição, as saídas e as vagas. Na pré-inscrição, a 13.ª classe só oferece os cursos que
chegam lá.

**Os testes**: `scripts/pglite/cursos-do-ensino-medio.mjs` (o arrumar dos campos, as permissões, apagar e desactivar,
o resumo, a oferta do site), `CursosPanel.test.jsx`, `escolaPublica.test.js` e a oferta formativa em
`e2e/escola.spec.js`.

## 18. O motor de avaliação

As contas com que cada classe chega à classificação final e ao resultado do ano são regras da classe, escolhidas no
painel em **Gestão escolar › Regras de avaliação** (`components/admin/escola/AvaliacaoPanel.jsx`, migração
`20261211090000_motor_de_avaliacao`). Valem nas pautas, nos boletins, no portal da família, no fecho do ano e no
KanGest. Por omissão, as contas ficam como estavam (§4).

| Regra | O que faz | Por omissão |
|---|---|---|
| Escala e positiva | 0–10 ou 0–20, e a nota a partir da qual é positiva | 0–10 e 5 até à 6.ª; 0–20 e 10 depois |
| Pesos de MAC, NPP e NPT | A MT é a média ponderada; uma componente com peso 0 não faz falta | 1/1/1 |
| Casas decimais da MT | 0, 1 ou 2 | 2 |
| MFD | Às unidades ou com uma casa | Às unidades |
| Peso do exame | O da classe; vazio é o da escola (definições) | O da escola (0,4) |
| Negativas que transitam | Mais do que estas, não transita | 2 (0 nas classes de exame) |
| Nuclear reprova | Uma negativa numa disciplina nuclear (plano curricular) não deixa transitar | Sim |
| Faltas que reprovam | Faltas injustificadas numa disciplina a partir das quais o aluno não transita | 0: sem limite |
| Recurso até | Quem acaba o ano com 1 até este número de negativas, sem faltas a mais, vai a recurso às disciplinas negativas | 2 |
| A nota do recurso | Entra no lugar do exame (numa disciplina sem exame é a CF) ou é a CF | No lugar do exame |

Ao gravar, pode passar-se as mesmas regras a todas as classes do ciclo. A secretaria vê as regras; mudam-nas a área
pedagógica e a direcção.

**O simulador**, na mesma vista, faz as contas de uma disciplina com as regras da classe escolhida: as MAC, NPP e NPT
de cada trimestre, o exame, o recurso e as faltas, e mostra a MT, a MFD, a CF antes e depois do recurso, as faltas e o
resultado (com o motivo e se pode ir a recurso).

**O resultado do ano** (`private.escola_resultado`) diz a situação, o **motivo** de não transitar (faltas a mais,
negativa numa nuclear, negativas a mais) e, a quem pode ir a recurso, as disciplinas. Cada disciplina traz a CF antes
do recurso, o recurso, as faltas injustificadas e se passaram do limite.

**O exame de recurso** lança-se em **Notas e pautas › Lançar notas › Exame de recurso** (área pedagógica) e em «A minha
escola» (o professor da disciplina), depois de fechado o 3.º trimestre (`escola_lancar_recursos`). Só aparecem os
alunos que podem ir a recurso a essa disciplina (ou que já têm a nota). Fica a melhor das classificações, a de antes
ou a do recurso; uma nota apagada tira o recurso. Se o ano da turma já foi fechado, o resultado da matrícula refaz-se.
O recurso segue para o KanGest com as notas e os exames (`recursos` no fluxo `pedagogico`).

**Nas pautas e nos boletins**, a CF com recurso tem a marca «R» e a disciplina com faltas a mais a marca «F»; a pauta
final diz o motivo e o recurso de cada aluno, e em baixo as regras da classe. O boletim tem a coluna do recurso quando
há, as faltas a mais em cada disciplina, o motivo e as disciplinas a que o aluno pode ir a recurso.

**Os testes**: `scripts/pglite/motor-de-avaliacao.mjs` (as contas com cada regra, o recurso e as permissões, o
boletim, a pauta e o KanGest), `motorDeAvaliacao.test.js` (as mesmas contas no navegador), `AvaliacaoPanel.test.jsx` e
`LancarRecursos.test.jsx`.

## 19. Os cursos e as regras de avaliação no KanGest

O KanGest que manda na escola do site (§8) recebe do site os cursos do ensino médio (§17) e as regras de avaliação de
cada classe (§18), e faz as pautas, os boletins e os resultados com as mesmas contas do site. As turmas do II ciclo do
KanGest dizem o seu curso, que vai ao site com a turma.

**No site** (migração `20261212090000_kangest_cursos_e_regras`, testada por `scripts/pglite/kangest-cursos-e-regras.mjs`):

- **A fotografia académica.** Nas novidades de cada volta vem o fluxo `academico`: os cursos (nome, sigla, tipo, classe
  final, coordenação, vagas, activo e ordem) e as classes com as regras (`private.escola_regras_json`, com o peso do
  exame da escola quando a classe não tem o seu). Vem com uma versão (o md5 da fotografia): o KanGest guarda-a no
  cursor e, enquanto nada mudar, a lista vem vazia. Mudar uma regra, um curso ou o peso do exame da escola muda a
  versão, e a fotografia vem outra vez inteira. Nunca pede mais (`mais.academico` é sempre falso).
- **O curso das turmas.** Uma turma do KanGest pode trazer `curso` (o nome ou a sigla, sem olhar a maiúsculas; o nome
  ganha, depois o curso activo). Vazio tira o curso à turma; sem a chave (um KanGest antigo), fica o que estava. Um
  curso que o site não tem deixa a turma sem curso.

**No KanGest** (migração `0088_cursos_e_regras_do_site.sql`, `sinc/escola.rs` `aplicar_academico`):

- `escola_cursos`: os do site chegam marcados (`do_site`) e mudam-se lá; um curso do KanGest com o nome de um do site
  passa a ser o do site; os do site que lá saíram saem daqui (as turmas que os tinham ficam sem curso). Os do KanGest
  (antes de ligar, ou os que o site não tem) criam-se, desactivam-se e apagam-se em **Escola → Plano da turma ›
  Cursos** (`services/escola_academica.rs`); um curso com turmas não se apaga, desactiva-se.
- `escola_regras_do_site`: as regras de cada classe, substituídas a cada fotografia nova (o peso do exame em %).
  Ver em **Plano da turma › Regras de avaliação**.
- **O curso da turma** escolhe-se no formulário da turma, só da 10.ª classe em diante; a turma leva-o ao site (as das
  outras classes não mudam de versão).
- **As contas** (`escola_pedagogica.rs`, `Regras`): uma turma cuja classe está nas regras do site (pelo nome, sem olhar
  a maiúsculas, ou pelo número: «7.ª classe» é a 7.ª) usa as do site: a escala e a positiva da classe, a MT só com
  todas as componentes que têm peso e com as casas da classe, a MFD às unidades ou com uma casa, a CF com a MFD exacta,
  o recurso no lugar do exame (ou como CF) e a melhor das duas CF, a nuclear que reprova ou não, as negativas e o
  limite de faltas da classe. A pauta final diz também quem pode ir a recurso. Uma turma de uma classe que o site não
  tem, ou um KanGest sem site, fica com a configuração da escola e as contas de sempre (§8).
- **O recurso do site** chega com as notas (`recursos` no fluxo `pedagogico`), marcado (`exames.recurso_do_site`): não
  se muda no KanGest («a nota do recurso veio do site») e sai quando sai do site. Os recursos lançados no KanGest
  ficam. Uma classe sem recurso no site recusa um recurso novo lançado aqui.
- **Desligar do site** apaga as regras (as pautas voltam às da configuração) e deixa os cursos como do KanGest.
- Um erro nesta parte nunca impede a volta: fica a versão que havia e tenta na seguinte.

**Os testes**: `scripts/pglite/kangest-cursos-e-regras.mjs` (a base), `kangestSinc.test.ts` (o servidor), `cargo test
os_cursos_as_regras` (a sincronização), `cargo test as_regras_de_avaliacao` (as pautas, o recurso e os cursos de ponta
a ponta) e `cargo test com_as_regras_do_site` (as contas).

## 20. A gestão académica por inteiro

O que faltava para a secretaria e a área pedagógica fazerem o ano lectivo sem sair do painel: as salas, a carga de cada
professor, apagar o que se criou por engano, copiar as turmas de um ano para o seguinte, o mapa das cargas horárias e
as matrículas do ano numa vista só.

**Na base de dados** (migração `20261213090000_gestao_academica`, testada por `scripts/pglite/gestao-academica.mjs`):

- **As salas** (`public.salas`): o nome (único por campus, sem olhar a maiúsculas), o tipo (sala de aula, laboratório,
  informática, biblioteca, ginásio, auditório, oficina, outra), os lugares, o campus e se está activa. Lêem todas as
  contas da equipa; mudam a secretaria, a área pedagógica e a direcção.
- **A sala da turma e a de cada tempo do horário** (`turmas.sala_id`, `horarios.sala_id`). O texto `sala` fica (é o
  que o KanGest manda e o que os ecrãs antigos mostram): escolhida a sala, o texto passa a ser o nome dela; escrito só
  o nome, a sala é a desse nome (de preferência no mesmo campus). As salas que já estavam escritas passaram a salas.
  Apagar uma sala deixa as turmas e os tempos com o nome escrito, sem sala escolhida. A sala de uma turma do KanGest
  muda-se lá (nem pela lista nem pelo nome).
- **Uma sala não tem duas aulas ao mesmo tempo** no mesmo ano lectivo («A sala … já tem aula da turma … a essa hora.»),
  como já não tinham a turma e o professor.
- **A carga máxima do professor** (`professores.carga_maxima`, tempos por semana; 0 = sem limite).
- **Apagar** com mensagens claras, tudo numa transacção:
  - `escola_apagar_disciplina`: só a que nunca se usou (tira-a do plano curricular); a que já tem professores, horário,
    aulas ou notas desactiva-se.
  - `escola_apagar_professor`: só o que não é director de turma, não coordena um curso, nunca deu aulas e não dá
    disciplinas.
  - `escola_apagar_turma`: só a do site (a do KanGest apaga-se lá), sem matrículas (mesmo anuladas) nem aulas; saem com
    ela as atribuições e o horário.
- **Copiar as turmas** (`escola_copiar_turmas`): de um ano para outro, a classe, o curso, o nome, o turno, a sala e os
  lugares. As que o ano de chegada já tem (a mesma classe, curso, nome e campus) e as do KanGest ficam. A área pedagógica pode
  copiar também o director de turma e os professores de cada disciplina (só os activos); a secretaria copia sem eles.
- **O mapa das cargas horárias** (`escola_cargas_horarias`): de cada turma, os tempos do plano curricular, os já
  marcados no horário e as disciplinas sem professor (e o mesmo por disciplina); de cada professor, os tempos que lhe
  foram dados, os marcados no horário, as turmas e as disciplinas, contra a carga máxima; de cada sala, os tempos
  ocupados e as turmas que a têm, com as que não cabem nela (mais alunos ou mais lugares do que a sala).
- **As salas vão ao KanGest** na fotografia académica (§19): nome, tipo, lugares, activa e campus.

**No painel** (Gestão escolar):

- **Matrículas**: os números do ano (activas, alunos novos, confirmações, lugares livres, anuladas), a ocupação de cada
  classe, e a lista com filtros (classe, turma, estado, tipo, nome ou processo). A secretaria matricula (escolhe um
  aluno activo sem matrícula no ano; quem já esteve na escola é proposto como confirmação), muda de turma e anula com
  o motivo, com as mesmas funções da ficha do aluno. Os alunos do KanGest matriculam-se lá.
- **Turmas e professores**: a sala escolhe-se da lista das salas (com os lugares, e um aviso quando a turma tem mais);
  uma sala escrita fora da lista fica enquanto não se mexer nela. **Copiar de outro ano** cria as turmas do ano
  escolhido. **Apagar turma** na ficha da turma. Uma turma do KanGest só muda aqui o curso e o director de turma. O
  horário escolhe também a sala de cada tempo. Na ficha do professor: a carga máxima e **Apagar**.
- **Salas**: criar, mudar, desactivar e apagar, com a ocupação no ano escolhido e as turmas que não cabem.
- **Cargas horárias**: os horários completos, as disciplinas sem professor, os professores acima do máximo e as turmas
  que não cabem na sala; o detalhe de cada turma (por disciplina), de cada professor e de cada sala.
- **Plano curricular › Disciplinas**: apagar uma disciplina nunca usada.

**No KanGest** (migração `0089_salas_do_site.sql`, `sinc/escola.rs` `aplicar_academico`):

- `escola_salas`: as salas do site, substituídas a cada fotografia nova (um site antigo, sem a lista, deixa as que
  havia). Só se lêem: **Escola → Plano da turma › Salas**, com as turmas do ano corrente em cada uma.
- O formulário da turma e o do horário propõem as salas do site (escreve-se ou escolhe-se), com os lugares ao lado. O
  texto vai ao site com a turma, e lá fica ligado à sala do mesmo nome.
- **Desligar do site** apaga as salas do site.

**Os testes**: `scripts/pglite/gestao-academica.mjs` (a base), `GestaoAcademica.test.jsx` (o painel), `cargo test
os_cursos_as_regras` (a sincronização das salas) e `cargo test as_regras_de_avaliacao` (as salas com as turmas).

## 21. O estado da escola num olhar

Uma vista só para saber se a escola está pronta a trabalhar: o que está configurado em cada módulo, o que falta, e
como está cada KanGest ligado. Cada ponto tem a ligação para onde se muda (só aparece a quem pode lá ir).

**Na base de dados** (migração `20261214090000_estado_da_escola`, testada por `scripts/pglite/estado-da-escola.mjs`):
`public.escola_estado(p_ano)`, do ano pedido ou do activo, para qualquer conta da escola (secretaria, tesouraria, área
pedagógica ou direcção). Devolve o ano e os trimestres (com datas, fechados, publicados), as definições, as classes na
oferta, as que não têm plano curricular, os cursos sem plano próprio, as classes com turmas e sem tabela de preços, as
salas, os professores (com conta no site e acima da carga máxima), as turmas (cheias, sem director, sem sala, sem
horário e as disciplinas sem professor), os alunos (por matricular no ano e sem encarregado), as pré-inscrições por
tratar e os postos do KanGest (sem os revogados): o nome, se manda na escola, o campus, a última sincronização, o
último erro e a versão. A tabela dos postos continua só do servidor: as chaves não saem daqui.

**No painel** (Gestão escolar › Estado e configuração), por grupos:

| Grupo | Pontos | Por fazer (vermelho) | A ver (amarelo) |
|---|---|---|---|
| Ano lectivo e definições | Ano lectivo, trimestres, definições da escola, avisos aos encarregados, nome e logótipo (Configurações) | Sem ano activo | Trimestres sem datas; os avisos todos desligados |
| Oferta e plano curricular | Classes na oferta, plano curricular, cursos do ensino médio (com o II ciclo ou com cursos), regras de avaliação, preços do ano | Nenhuma classe na oferta; sem disciplinas; classes com turmas sem preços (não se matricula) | Classes sem plano; II ciclo sem cursos; cursos sem plano próprio |
| Professores, turmas e salas | Salas, professores, turmas do ano, professores e horários | Sem professores; sem turmas no ano | Sem salas; professores acima do máximo; turmas sem director ou sem sala; disciplinas sem professor; turmas sem horário |
| Alunos | Matrículas do ano, encarregados, pré-inscrições | — | Alunos activos por matricular; alunos sem encarregado (não recebem avisos); pedidos por tratar |
| Ligação ao KanGest | Um ponto por posto, e «Quem manda na escola» quando nenhum manda | O posto com erro na última sincronização | O posto por emparelhar; o que manda e não sincroniza há mais de 24 h |

Sem nada por fazer nem a ver, diz «A escola está pronta.». **Ver de novo** volta a ler o estado.

**Os testes**: `scripts/pglite/estado-da-escola.mjs` (a base) e `EstadoPanel.test.jsx` (os pontos, as ligações por
permissão e os postos do KanGest).

## 22. As exportações e as impressões

Cada lista do painel da escola tem o botão **Exportar**, com três saídas:

- **Excel (.xlsx)**: um livro com o título da lista, o nome da escola, os filtros e a data e a hora da exportação por
  cima do cabeçalho; os números ficam números (somam-se no Excel), os Kz com o formato de dinheiro e os totais a
  negrito. Quando a lista tem várias partes, cada uma vai numa folha do livro.
- **CSV (.csv)**: só o cabeçalho e os dados da primeira folha, com «;» e a vírgula decimal (como o Excel de cá o abre),
  para levar para outros programas. Um texto que o Excel leria como fórmula (começado por `= + - @`) vai com um
  apóstrofo à frente: os nomes e os telefones vêm de pessoas.
- **Imprimir**: a folha em A4 (deitada quando é larga), com o cabeçalho da escola (o logotipo, o nome dos documentos e
  os contactos), o título, os filtros, a tabela e «Impresso em …». Cada parte começa numa página nova; o cabeçalho da
  tabela repete-se nas páginas seguintes. Pela janela da impressão também se guarda em PDF.

O que exporta cada vista (exporta-se sempre o que está no ecrã, com os filtros escolhidos):

| Vista | O que sai |
|---|---|
| Alunos | A lista filtrada: processo, nome, sexo, nascimento, BI, turma do ano, estado, o encarregado principal com o telefone, o telefone e o email do aluno |
| Matrículas | A lista filtrada: processo, aluno, turma, tipo, data, desconto e estado |
| Turmas e professores | A lista das turmas (alunos, lugares, livres, director de turma, com os totais) e, no Excel, uma folha com a lista nominal de cada turma; na ficha da turma, «Lista da turma» (alunos) e «Horário» (a grelha: um tempo por linha, um dia por coluna) |
| Notas e pautas (e «A minha escola» do professor) | A pauta do trimestre ou a final, em Excel e CSV (o papel continua a ser «Imprimir pauta»): a pauta como no papel, o detalhe por disciplina (MAC, NPP, NPT e MT; ou MFD, exame, recurso, CF e faltas) e as siglas com as regras de avaliação |
| Cargas horárias | Quatro folhas: turmas (tempos do plano, no horário, por marcar, sem professor), disciplinas de cada turma com o professor, professores (tempos dados contra a carga máxima, quantos a mais) e salas (ocupação, turmas que não cabem) |
| Tesouraria › Caixa do dia | Os recibos pela ordem em que entraram (hora de Angola, forma, referência, os anulados marcados), o total do dia sem os anulados e o total de cada forma |
| Tesouraria › Devedores | A lista filtrada com o encarregado principal e o telefone (para lhe telefonar), o vencido, o total em dívida, as cobranças e desde quando, com os totais |

**O código**: `app/web/src/lib/escolaExportar.js` faz as folhas de cada lista (funções puras: `folhaDosAlunos`,
`folhaDasMatriculas`, `folhasDasTurmas`, `folhaDaTurma`, `folhaDoHorario`, `folhasDaPauta`, `folhasDasCargas`,
`folhaDosDevedores`, `folhaDaCaixa`) e as saídas (`paraXlsx`, `paraCsv`, `descarregar`, `nomeDoFicheiro`), com o
`buildXlsx` e o `toCsv` do painel de vendas, sem bibliotecas novas. O botão é `components/escola/Exportar.jsx`: carrega
o módulo só quando se carrega nele (o painel não fica mais pesado), e a impressão desenha as folhas escondidas
(`FolhasImpressas`) e manda-as para o `imprimirElemento`. O encarregado principal de cada aluno lê-se na hora com
`encarregadosPrincipais()` (`escolaApi.js`); sem permissão para o ler, a lista sai sem ele. Os ficheiros chamam-se como
a lista e o dia: `alunos-2026-2027-2026-12-07.xlsx`.

**Os testes**: `src/lib/escolaExportar.test.js` (as folhas de cada lista, o livro Excel, o CSV e os nomes) e, de ponta
a ponta, a professora que exporta a pauta para Excel e CSV em `e2e/escola.spec.js`.

## 23. A sala de aula

Em «A minha escola», cada turma tem uma **sala de aula**, como o Google Classroom: os professores publicam trabalhos,
materiais e avisos; os alunos (e os encarregados, pela conta deles) entregam; o professor corrige, dá a nota e pede para
refazer. É o primeiro separador do professor em cada turma, e o segundo do aluno, logo a seguir ao Resumo.

**O que se publica**:

- **Trabalho**: tem instruções, um prazo de entrega (opcional) e, se o professor quiser, uma nota de 1 a 100 pontos (20
  por omissão). A nota do trabalho **não entra nas notas oficiais** (MAC, NPP, NPT): serve para o professor acompanhar a
  turma e decidir a MAC.
- **Material**: um texto com anexos para estudar (fichas, resumos, a ligação de um vídeo).
- **Aviso**: um recado à turma («Tragam a régua e o compasso na quarta-feira»).

Cada publicação leva até 10 anexos, ficheiros de até 25 MB (PDF, Word, Excel, PowerPoint, OpenDocument, imagens,
áudio e vídeo MP4) ou ligações. Pode-se fixar no topo, alterar, arquivar (sai da sala, fica no «Arquivo») e apagar
(só sem entregas: um trabalho com entregas arquiva-se).

**Quem pode**: publica o professor da disciplina na turma, ou a área pedagógica e a direcção em qualquer turma. Lê
quem vê a turma (os alunos dela, os encarregados, os professores da turma e a equipa da escola). Entrega o aluno (ou o
encarregado) com a matrícula activa na turma. Vê uma entrega o próprio aluno, os encarregados, os professores da turma
e a equipa.

**A entrega**: o aluno escreve a resposta e junta ficheiros (vão logo para a pasta dele), guarda como **rascunho** ou
**entrega**. Depois do prazo ainda se entrega, mas fica marcado **com atraso**. Pode **anular a entrega** até ser
corrigida. Na correcção o professor dá a nota (de 0 aos pontos do trabalho, com uma casa decimal, «17,5») e um
comentário, ou **pede para refazer** (com um comentário a dizer o quê): a entrega volta ao aluno e a nota sai.

**Os estados de uma entrega**: por entregar, atrasado (passou o prazo sem entregar), rascunho, entregue, entregue com
atraso, a refazer e corrigido.

**O que o professor vê**: os trabalhos em curso, as entregas por corrigir e os alunos da turma; em cada trabalho,
«12 de 30 entregaram · 4 por corrigir · 1 com atraso», e, ao abrir, a lista da turma com os filtros Por corrigir,
Corrigidos e Sem entrega. A correcção faz-se na própria linha do aluno.

**O que a família vê**: no Resumo, o alerta «N trabalhos por entregar (x atrasados, y a refazer).» e o cartão
«Trabalhos por entregar» com os prazos (os que passaram do prazo há mais de 30 dias deixam de aparecer); na sala, os
trabalhos por entregar, atrasados e corrigidos, a nota e o comentário do professor.

**Os avisos**:

- **No sino**, logo: aos alunos da turma (e aos encarregados com «Recebe os avisos da escola») quando sai um trabalho,
  um material ou um aviso («Trabalho novo · Matemática», com o prazo); e ao aluno e aos encarregados quando o trabalho é
  corrigido («Trabalho corrigido · Matemática»: «17,5 em 20») ou devolvido para refazer.
- **Trabalho por entregar** (o aviso do §10, por email, push, sino e SMS): uma vez, quando um trabalho passa do prazo
  sem entrega, a todos os encarregados do aluno. O agendador `escola-avisos-trabalhos` corre de hora a hora (aos 47
  minutos) e olha os prazos dos últimos dois dias. Liga-se e desliga-se em Ano lectivo › Definições da escola › Avisos
  aos encarregados («Trabalhos por entregar»); em Gestão escolar › Avisos, a direcção pode **preparar já** os de hoje.

**Os ficheiros**: o bucket privado `sala-de-aula` do Storage (não o `media`, que é público): cada ficheiro abre com uma
ligação assinada que dura uma hora. Os do professor vão para `<turma>/professor/`, os de cada aluno para
`<turma>/alunos/<aluno>/`; as regras do Storage dizem quem escreve e quem lê em cada pasta, e a base de dados só aceita
anexos dessa pasta (sem subpastas nem `..`). Os nomes dos ficheiros ficam sem acentos, com um prefixo único.

**Na base de dados** (migração `20261219100000_escola_sala_de_aula`): as tabelas `sala_publicacoes` e `sala_entregas`
(só leitura pelas regras RLS; escreve-se pelas funções), e as funções `escola_sala` (a sala de uma turma, com as
contas do professor ou a entrega do aluno), `escola_sala_publicar`, `escola_sala_arquivar`, `escola_sala_apagar`
(devolve os ficheiros a apagar do Storage), `escola_sala_entregar`, `escola_sala_corrigir`, `escola_sala_entregas`
(a lista da turma de um trabalho) e `escola_sala_pendentes` (os trabalhos por entregar de um aluno). O aviso
`trabalho_em_atraso` entra na lista dos avisos da escola (`escola_avisos`, `escola_configuracoes.avisos_trabalhos`,
`escola_gerar_avisos('trabalhos')`).

**No site**: `components/escola/sala/` (`SalaDeAula.jsx`, `PublicarNaSala.jsx`, `EntregaDoAluno.jsx`,
`EntregasDoTrabalho.jsx`, `AnexosDaSala.jsx`), `lib/salaDeAula.js` (os prazos, os estados, as contas e os nomes dos
ficheiros, em funções puras) e as funções da sala em `lib/escolaApi.js`. Na demonstração, os ficheiros enviados ficam
na memória do separador e abrem-se; os anexos de exemplo abrem uma página a dizer que são de exemplo.

**Os testes**: `scripts/pglite/sala-de-aula.mjs` (121 verificações: quem publica, entrega e corrige, os prazos, as
notas até aos pontos, os anexos, as regras do Storage, os avisos e o agendador), `src/lib/salaDeAula.test.js` e, de
ponta a ponta, `e2e/sala-de-aula.spec.js` (a encarregada entrega e anula, a professora corrige, publica com um anexo,
arquiva e apaga).
