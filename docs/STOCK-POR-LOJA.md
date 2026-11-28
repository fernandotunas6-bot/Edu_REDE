# O stock por loja na loja online

A pergunta do dono, a 28/11: «se a livraria da Catumbela registar 23 d'O Grande Conflito, a do Lubango 12 e a do
Huambo 3, ou se só uma loja tiver o livro, como é que o cliente vai conseguir comprar?»

## Como estava

- **A loja online vendia contra o stock total** (`stock_books.stock`, a soma das lojas). Com 23 + 12 + 3, mostrava 38.
  Um levantamento de 5 no Huambo, que só tem 3, entrava.
- **O carrinho só via a marca «temos / não temos» de cada loja,** sem quantidades: uma loja que marcou «não temos»
  saía da lista de levantamento.
- **Uma entrega ia sempre para a loja da província,** tivesse ou não os livros.
- **Na produção, a 28/11, só o Huambo tem dados** (o KanGest e as marcas). A Catumbela e o Lubango ainda não têm nem
  quantidades nem marcas.

## Os casos difíceis, e o que acontece em cada um

| Caso | Exemplo | Com a fase 1 |
|---|---|---|
| Várias lojas têm o livro | Catumbela 23, Lubango 12, Huambo 3 | A página do livro mostra «Catumbela (mais de 20) · Lubango (12) · Huambo (3)». |
| Só uma loja tem | «O Desejado» só no Lubango | Só o Lubango aparece. Levantar noutra loja é recusado, com «o Lubango tem tudo»; uma entrega sai do Lubango. |
| Pede mais do que a loja escolhida tem | 5 no Huambo, que tem 3 | O carrinho diz «Só tem 3 de "O Grande Conflito" (pediu 5)» e não deixa escolher o Huambo; o servidor recusa e aponta a loja que tem tudo. |
| Pede mais do que qualquer loja tem | 30 de uma vez (há 38 no total) | A entrega fica na loja da província, para a equipa juntar os livros (fase 2: transferência). |
| Vários livros, cada loja com uma parte | «O Grande Conflito» e «O Desejado» | A entrega sai da única loja que tem os dois. Se nenhuma tiver tudo, fica a da província (fase 2). |
| Duas pessoas compram o último ao mesmo tempo | 1 no Huambo | O checkout bloqueia os produtos por ordem (`for update`) e desconta o stock total na mesma transacção. Na fase 2, a reserva passa a ser por loja. |
| A loja vende ao balcão o que o site já vendeu | O KanGest não viu a encomenda | As encomendas que o posto ainda não emitiu contam contra a loja (`kangest_fila`). Na fase 2, o KanGest avisa ao balcão. |
| O KanGest da loja está sem Internet | Sem sincronizar há 2 dias | Os números dele deixam de contar ao fim de 24 h, e a loja fica como «não se sabe»: nada se recusa por causa de dados velhos. |
| Uma loja sem KanGest | A Catumbela, hoje | Conta a marca: «não temos» é 0; «temos» ou sem marca é «não se sabe», e nada muda para ela. Na fase 2, a quantidade escreve-se à mão no painel. |
| Uma encomenda por pagar | Fica dias por pagar | A regra `unconfirmed_cancel_days` já cancela e devolve o stock. |
| Tamanhos e edições | Uma T-shirt | Ficam com o stock de sempre (por variante): o KanGest ainda não os manda por loja. |
| Uma encomenda grande (uma igreja) | 50 exemplares | A equipa trata-a à mão (fase 3: o pedido à editora). |

**A regra que não muda:** a equipa pode sempre mudar a loja de uma encomenda no painel, e essa mudança nunca é recusada.
É a opção manual ao lado do automático.

## A fase 1 (feita)

Migração `20261128160000_stock_por_loja_na_loja_online.sql`:
- **`private.stock_na_loja(loja, produto)`** dá a quantidade de um produto numa loja, ou `null` quando a loja não a
  sabe:
  - a do KanGest da loja, de postos activos sincronizados nas últimas 24 h, menos as encomendas que o posto ainda não
    emitiu;
  - sem o KanGest, 0 se a loja marcou «não temos».
- **O gatilho `orders_loja`**, que escolhe a loja da encomenda ao criá-la:
  - um levantamento numa loja que sabe que não tem o suficiente não entra, e a mensagem diz que loja tem tudo;
  - uma entrega sai da loja da província se ela tiver tudo, ou se não se souber; senão, da loja que tem tudo e com mais
    desses livros; se nenhuma tiver, fica a da província.
- **`public.disponibilidade_por_loja(produtos)`** é o que a página do produto e o carrinho lêem: a quantidade de cada
  loja activa, até 20 («mais de 20» acima disso, para não publicar o inventário inteiro).

No site:
- **`lib/storeStock.js`:** `quantidadesDosProdutos` e as quantidades em `levantamentoPorLoja` (o «só tem 3»).
- **O carrinho** lê-as para o levantamento.
- **`StoreAvailability`** mostra o número ao lado de cada loja.

**Testes:**
- PGlite `scripts/pglite/stock-por-loja.mjs` (17 provas, com o exemplo do dono);
- `lib/storeStock.test.js`.

## A fase 2 (a seguir)

1. **A reserva por loja:** o checkout reserva no livro de stock da loja da encomenda (a B3, `stock_livro_por_loja`), e o
   KanGest dessa loja vê a reserva e avisa ao balcão antes de vender o último exemplar.
2. **A margem de segurança por loja:** por exemplo, 1 exemplar que o site não vende, porque o balcão vende sem Internet.
   É automática por omissão, com o número à mão no painel.
3. **A transferência entre lojas:**
   - quando nenhuma loja tem tudo, ou o cliente quer levantar onde não há, a encomenda fica na loja do cliente;
   - a equipa recebe o pedido de transferência da loja que tem o livro, com a guia e o prazo a mais avisado ao cliente.
   - A alternativa é dividir em duas entregas, com dois portes. **Recomendo a transferência:** um só envio, e o
     cliente paga um porte.
4. **A quantidade à mão para as lojas sem KanGest:** em «Disponibilidade nas lojas», ao lado do «temos».

## A fase 3

- «Avise-me quando chegar», para um livro que nenhuma loja tem.
- O pedido à editora (a Produção) para as encomendas grandes.
- A sugestão de reposição entre lojas: quem tem a mais manda a quem tem a menos.

## Por decidir (dono)

- Mostrar o número exacto ao cliente: hoje, até 20 e depois «mais de 20». Também pode ser só «poucos» (até 3) ou «em
  stock».
- Quando nenhuma loja tem tudo: a transferência (recomendada) ou duas entregas.
- A margem de segurança por loja (proposta: 1 exemplar).
