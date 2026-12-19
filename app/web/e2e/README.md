# Testes de ponta a ponta — fluxo de compra e página das lojas

Um navegador a sério (Chromium, pelo Playwright) faz o caminho de quem compra: catálogo → livro →
carrinho → dados e pagamento → página de sucesso → rastreio → confirmação de recepção
(`compra.spec.js`). À parte, `lojas.spec.js` cobre a página das lojas físicas, onde o que
interessa provar no navegador são as fotografias: que abrem em grande e que não são
descarregadas em tamanho grande sem necessidade. `app-ios.spec.js` finge o app iOS (o `window.Capacitor` que a casca injecta) e prova o que o
site muda lá: a edição digital fora de venda e o botão «Continuar com a Apple». `app-android.spec.js` finge o app Android
(o `window.androidBridge` e a ponte `nativePromise`, que regista as chamadas) e prova a conversa do puxar para actualizar:
com o carrinho aberto o site diz ao app que puxar é só deslizar, e o gesto que chega não recarrega. `app-download.spec.js`
prova a página `/app`. `escola.spec.js` faz as páginas da escola: a oferta formativa, a pré-inscrição e «A minha
escola», da encarregada de educação e da professora (ver «As páginas da escola», mais abaixo); `sala-de-aula.spec.js`, a
sala de aula de «A minha escola» (ver «A sala de aula»). Corre em dois tamanhos,
computador e telemóvel (`playwright.config.js`).

```bash
npm run test:e2e                      # na raiz do repositório
npx playwright test --ui              # em app/web: escolher e ver os testes a correr
npx playwright test -g "levantamento" # só os testes com este texto no nome
```

Na primeira vez, numa máquina sem o navegador: `npx playwright install chromium` (em `app/web`). Numa máquina que já
tem um Chromium de outra versão, aponta-se para ele: `CHROMIUM_PATH=/caminho/do/chromium npm run test:e2e`.
No CI corre no job **Fluxo de compra (Playwright)** do `ci.yml`, em cada pull request.

## O que é verdadeiro e o que é falso

- **Verdadeiro:** o site. É o build de produção (`vite build`), servido pelo `vite preview`.
- **Falso:** o Supabase. O build aponta para `https://supabase.e2e.invalid`, que não existe, e o
  `lojaFalsa.js` responde a esses pedidos na rede do navegador, com uma loja em memória por teste
  (catálogo, stock, encomendas). Nenhum teste toca a base de dados de produção, e não são precisos
  segredos nem `.env`.

A loja falsa segue as regras que interessam à compra: calcula o total no servidor, desce o stock,
devolve a mesma encomenda quando a chave de idempotência se repete, e só mostra o rastreio a quem
tem o número e o email. As regras a sério (o `place_order`, os gatilhos, a RLS) continuam testadas
contra as migrações reais em `scripts/pglite/`. Aqui prova-se a ligação entre os ecrãs e o pedido
que sai do navegador.

Tudo o que não é o site nem a loja falsa (fontes da Google, mapas) é cortado: os testes não
dependem da internet.

## Cenários

| Teste | O que prova |
|---|---|
| Compra sem conta, com entrega | O caminho inteiro, até à assinatura de quem recebe; o carrinho fica vazio depois de comprar |
| O que falta é dito junto de cada campo | Sem dados, nada segue para o servidor |
| Levantamento na loja | Sem morada nem portes; a loja é obrigatória; «Pagar no Balcão» só aqui |
| Transferência | Fica «registada», não «confirmada»; a nota de encomenda diz o estado do pagamento |
| Localização partilhada | As coordenadas e a precisão chegam ao servidor |
| O stock acabou entretanto | A recusa do servidor aparece e o formulário fica como estava |
| A rede cai depois de o servidor gravar | A segunda tentativa não cria outra encomenda |
| Carregar duas vezes em «Confirmar» | Uma encomenda só |
| Rastreio com o email de outra pessoa | Não abre |
| Fotografias da loja | Abrem em grande, com legenda, e as setas andam na galeria |
| Fotografias no rodapé | Só descem quando se chega ao rodapé, e na variante de 480 px |

## As páginas da escola (`escola.spec.js`)

A parte escolar do Supabase falso está em `escolaFalsa.js`, ligada pela `lojaFalsa.js`: a oferta formativa
(`escola_oferta_publica`), as pré-inscrições que chegam a `POST /escola/pre-inscricao` (limpas pela função verdadeira da
Edge Function, `supabase/functions/app/preInscricao.ts`), e uma turma do ano em curso, a 7.ª A, com três alunos, uma
encarregada com dois educandos e uma professora de Matemática que é directora de turma. As funções `escola_*` respondem
com as formas das migrações, e as que escrevem mudam o que as leituras seguintes vêem.

| Teste | O que prova |
|---|---|
| A oferta formativa | As classes por ciclo, as disciplinas, os cursos do II ciclo e os preços; «Pré-inscrever na 10.ª classe» abre o formulário com a classe e o curso a pedir |
| Pré-inscrições fechadas | Nem a oferta nem o formulário as aceitam; aparece o texto da direcção |
| Transferência para a 10.ª | O que falta é dito antes de enviar; o pedido chega com o curso, o campus, o telefone arrumado e o consentimento; «outro educando» guarda o encarregado |
| O mesmo aluno outra vez | A recusa do servidor aparece e o formulário fica preenchido |
| Sem sessão / conta não ligada | «Entrar» volta a «A minha escola»; quem não está ligado vê o que pedir à secretaria |
| A encarregada | O boletim só com o trimestre publicado, as propinas e o vencido, os recibos, o horário, e o segundo educando; o aviso das propinas abre o educando e o separador certos |
| A professora | Abre no trimestre aberto; a nota fora da escala não se grava; a nota lançada aparece na pauta; o trimestre fechado não se muda; a aula com faltas e atrasos; a falta justificada pela directora de turma |

O teste da professora apanhou, ao ser escrito, a grelha de notas a abrir no 1.º trimestre (fechado) em vez do aberto: a
turma chegava antes dos trimestres.

## A sala de aula (`sala-de-aula.spec.js`)

A sala da 7.ª A em `escolaFalsa.js`: um trabalho de Matemática da professora, com prazo daqui a três dias, 20 pontos e
uma ficha em PDF (o Bruno já entregou); um material de Língua Portuguesa fixado, com a ligação de um vídeo; e um aviso.
As funções `escola_sala*` respondem como as da migração. O Storage falso (`lojaFalsa.js`) regista em `ficheiros` o que
se envia e o que se apaga, e dá as ligações assinadas.

| Teste | O que prova |
|---|---|
| Entregar e corrigir | O Resumo da Ana avisa do trabalho e leva à sala; o anexo abre numa ligação assinada; a encarregada responde com uma fotografia (vai para a pasta da Ana) e entrega; a professora vê «2 de 3 entregaram», corrige com 17,5 e um comentário, e a nota aparece do lado da família |
| Rascunho e anular | O rascunho guarda-se sem entregar; entregar e anular a entrega voltam a deixá-lo por entregar |
| Publicar, arquivar e apagar | A professora publica um trabalho com prazo, pontos e um anexo; arquiva o aviso (vai para o «Arquivo») e apaga o trabalho novo, com o anexo tirado do Storage |

## Ao mudar o fluxo de compra

- Uma rota nova da API usada na compra tem de existir em `lojaFalsa.js`. Sem ela o teste falha no
  fim com «rotas da API pedidas que a loja falsa não conhece», em vez de o site receber um 404
  calado.
- Os testes procuram os campos pelo rótulo e os botões pelo nome, como quem usa a página. Mudar um
  texto visível obriga a mudar o teste: é de propósito.
- Quando um teste falha no CI, o relatório (capturas e traço) fica nos artefactos da execução.
