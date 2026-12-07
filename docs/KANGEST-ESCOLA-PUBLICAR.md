# Pôr o KanGest Escola a descarregar no site, passo a passo

O código está pronto: o programa (`app/kangest-sistema/`), o fluxo que gera e publica o instalador
(`.github/workflows/kangest-escola.yml`) e o cartão «Descarregar o KanGest Escola» no painel do site. O que falta faz-se
nas definições do GitHub, do Supabase e da Cloudflare, que só quem é dono das contas pode mexer. Este guia diz o quê e
por que ordem.

**No fim:** no painel do site (`https://edu-rede.pages.dev/admin`, *Sistema → Ligação ao KanGest*) aparece «Descarregar
o KanGest Escola», com o instalador do Windows e os dois do Mac. O programa instalado vai buscar as versões novas
sozinho a `https://edu-rede.pages.dev/kangest/actualizacoes/`.

## 1. Rever os segredos do repositório, antes de juntar ao main

O Edu_REDE é uma cópia do repositório da Livraria. Antes de o trabalho entrar no `main`, abrir *GitHub → Edu_REDE →
Settings → Secrets and variables → Actions* e confirmar que nada aponta para a Livraria:

- `SUPABASE_PROJECT_REF` não pode ser `bggqkjjqbjhbjsckzopj` (a base da Livraria);
- `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `BACKUP_PASSPHRASE`: só os do projecto da escola;
- `CLOUDFLARE_PAGES_PROJECT` não pode ser `livraria-editora-adventista`.

Porquê: em cada push ao `main` corre a publicação do site (`deploy-cloudflare.yml`) e, quando muda `supabase/`, a da
base de dados (`deploy-supabase.yml`). Sem os segredos, as duas param no primeiro passo sem fazer nada. Com segredos da
Livraria, as migrações da escola iam para a base dela.

## 2. A base de dados da escola (Supabase)

O KanGest e o site precisam do servidor da escola. Hoje ainda não existe: a pré-visualização em `edu-rede.pages.dev`
ainda aponta para a base da Livraria (*Cloudflare → Pages → edu-rede → Settings → Variables*). Seguir a fase 0
([GESTAO-ESCOLAR.md §6](GESTAO-ESCOLAR.md)):

1. criar um projecto Supabase novo para a escola;
2. aplicar as migrações (`supabase db push`);
3. publicar a Edge Function (`supabase functions deploy app --project-ref <ref>`).

Ficam a saber-se dois valores: o endereço `https://<ref>.supabase.co` e a chave publicável (`sb_publishable_…`), em
*Project Settings → API Keys*.

## 3. A chave das actualizações (no seu computador)

As actualizações do KanGest Escola vão assinadas com uma chave da escola. Gera-se uma vez, num computador com o Node
(versão 18 ou mais recente):

```
npx @tauri-apps/cli@2.12.4 signer generate -w kangest-escola-actualizacoes.key
```

O comando pede uma senha e cria dois ficheiros:

- `kangest-escola-actualizacoes.key`: a chave **privada**;
- `kangest-escola-actualizacoes.key.pub`: a chave **pública**.

Guardar a privada e a senha num lugar seguro, por exemplo num cofre de senhas, e fora do repositório. **Não se trocam
depois:** os programas instalados só aceitam versões assinadas com a chave que levam dentro, e perdê-la obriga a
reinstalar à mão em todos os computadores. Nunca usar a chave da Livraria.

## 4. As variáveis e os segredos do GitHub

Em *Settings → Secrets and variables → Actions*.

**Variables:**

| Nome | Valor |
|---|---|
| `SITE_URL` | `https://edu-rede.pages.dev` |
| `KANGEST_SITE_PADRAO` | `https://<ref>.supabase.co/functions/v1/app` (o servidor da escola, do passo 2) |
| `KANGEST_ESCOLA_CHAVE_ACTUALIZACOES` | o conteúdo de `kangest-escola-actualizacoes.key.pub` |
| `CLOUDFLARE_PAGES_PROJECT` | `edu-rede` |
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | a chave publicável do passo 2 |

**Secrets:**

| Nome | Valor |
|---|---|
| `KANGEST_ESCOLA_ACTUALIZACOES_PRIVADA` | o conteúdo de `kangest-escola-actualizacoes.key` |
| `KANGEST_ESCOLA_ACTUALIZACOES_SENHA` | a senha que o comando pediu |
| `CLOUDFLARE_API_TOKEN` | um token da Cloudflare com a permissão *Cloudflare Pages: Edit* |
| `CLOUDFLARE_ACCOUNT_ID` | o ID da conta da Cloudflare (está na página inicial do painel da Cloudflare) |

Os segredos `KANGEST_AGT_*`, `KANGEST_FE_*` e `KANGEST_SELO_*` são opcionais. Sem eles, o instalador sai como
**versão de ensaio**: as facturas levam a chave de desenvolvimento e o painel avisa disso
([KANGEST.md](KANGEST.md), «Ensaio e AGT»).

## 5. Juntar o trabalho ao main

Juntar o pull request do ramo `claude/gestao-escolar` (*Pull requests → Merge*). Só depois disto aparece o fluxo
**KanGest Escola** em *Actions*.

## 6. Gerar e publicar o instalador

*Actions → KanGest Escola → Run workflow*, no ramo `main`, marcar:

- «Gerar também o instalador do Windows»;
- «Publicar o instalador no site».

Depois, *Run workflow*. Leva uns 30 a 40 minutos: compila para o Windows e para os dois Mac, assina, guarda tudo numa
Release `kangest-escola-v…` e publica o site outra vez com os instaladores em `/kangest/actualizacoes/`.

## 7. Descarregar e instalar

1. No painel do site, *Sistema → Ligação ao KanGest → Descarregar o KanGest Escola*, escolher o Windows (10 ou 11, 64
   bits) ou o Mac.
2. **Windows:** o instalador não tem o certificado de assinatura de código da Microsoft, por isso o SmartScreen avisa.
   Carregar em *Mais informações → Executar mesmo assim*.
3. **Mac:** abrir o `.dmg`, arrastar para *Aplicações* e, da primeira vez, abrir com o botão direito → *Abrir*.

## 8. Pôr o KanGest a funcionar na escola

1. No primeiro arranque, o KanGest já começa em «Escola e colégio». Preencher os dados da escola e criar a conta de
   administração.
2. **Ligar ao site:** no painel, *Sistema → Ligação ao KanGest → Postos*, criar o posto da secretaria. O código vale 10
   minutos: escreve-se no KanGest, em *Site e loja → Ligação ao site*.
3. Escolher se este KanGest **manda na escola** (as turmas, as matrículas e a tesouraria passam a vir dele) ou se só
   acompanha o site. Está explicado em [GESTAO-ESCOLAR.md §8](GESTAO-ESCOLAR.md).
4. A equipa: a permissão «KanGest: caixa» ou «KanGest: gestor» para quem trabalha no programa (*Utilizadores →
   Permissões*).

## A licença do KanGest

A edição só dá a licença sem prazo ao NIF da Livraria (`NIFS_DA_LIVRARIA`, em `licenca.rs`; ver
[KANGEST.md](KANGEST.md), «A licença da edição»). Com o NIF da escola, o KanGest Escola começa com **30 dias de
experiência** e, depois, precisa de uma licença do produtor. A lista dos NIF e a licença são do autor do KanGest
(Valentino Canguele), e este trabalho não lhes mexe: para a escola usar o programa depois dos 30 dias, falar com o
autor.

## Versões novas

Subir a versão em `app/kangest-sistema/src-tauri/tauri.conf.json` (e no `package.json` e no `Cargo.toml` dela), juntar
ao `main` e repetir o passo 6. Os KanGest instalados encontram a versão nova sozinhos e mostram «Há uma versão nova do
KanGest» com «Actualizar agora».
