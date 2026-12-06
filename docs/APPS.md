# Apps iOS e Android

Estado em 2026-11-16. Pedido do dono: "o aplicativo iOS do sistema todo, que pegue o website em vez
de escrever tudo do zero"; depois, o mesmo para o Android.

## A ideia: o site dentro de uma casca nativa

Os apps **não são um segundo sistema**. São uma casca [Capacitor](https://capacitorjs.com)
(`app/mobile`, com `ios/` e `android/`) que abre o site publicado da escola (o `SITE_URL`),
num WebView (WKWebView no iPhone, o do Chrome no Android). Por isso:

- tudo o que se publica no site (loja, conta, biblioteca, rastreio, comunidade, colportagem, painel,
  relatórios) aparece nos apps **no mesmo momento**, sem enviar nada à Apple nem à Google;
- só a parte nativa (este documento) passa pela revisão das lojas, e muda pouco.

## A app da escola: identificador, endereço, nome e ícone

A app é da escola (Edu_REDE), não da Livraria: tem identidade própria e nunca se mistura com a app
da Livraria nas lojas nem nos telemóveis.

| O quê | Valor | Onde |
|---|---|---|
| Identificador (bundle ID do iPhone, pacote do Android) | `ao.edurede.escola` | `capacitor.config.json`, `build.gradle`, `project.pbxproj`, `java/ao/edurede/escola/` |
| Regresso do login | `ao.edurede.escola://auth/callback` | `strings.xml`, `Info.plist`, `lib/nativeApp.js`, `supabase/auth/config.json` |
| Tópico das notificações do iPhone | `ao.edurede.escola` (ou `APNS_TOPIC`) | `supabase/functions/app/apns.ts` |
| Pacote no Firebase, nas ligações do site e na Play Store | `ao.edurede.escola` | `scripts/firebase/validar.mjs`, `scripts/ligacoes-app.mjs`, `android.yml` |
| Agente do navegador | `EduRedeEscola/1 (Android)` / `(iOS)` | `capacitor.config.json`; o painel conta os aparelhos por ele (migração `20261206230000`) |
| Canal das notificações no Android | «Avisos da escola» (`escola`) | `lib/pushNotifications.js`, `fcm.ts` |
| O APK no balde privado | `android/app-da-escola.apk` e `.json` | `appAndroid.ts`, `android.yml` |

**O endereço e o nome entram na compilação.** O repositório guarda a app com um marcador
(`https://site-da-escola.invalid`, que nunca responde) e o nome «Colégio Adventista». Os workflows
«App Android» e «App iOS» (e o da ficha da App Store) correm, antes do `npx cap sync`,

```
SITE_URL=https://colegio.ao NOME_DA_ESCOLA="Colégio Adventista do Lubango" node scripts/app-da-escola.mjs
```

com as variáveis `SITE_URL` e `NOME_DA_ESCOLA` do repositório (GitHub → Settings → Secrets and
variables → Actions → Variables). O script escreve:
- o endereço que a app abre (`capacitor.config.json`, `www/index.html`, `www/offline.html`);
- as ligações do site que abrem na app e as palavras-passe partilhadas, para o domínio e o `www`
  (`AndroidManifest.xml`, `App.entitlements`; um `*.pages.dev` fica sem o `www`);
- o nome debaixo do ícone (`strings.xml`, `Info.plist`; até 30 caracteres, o limite das lojas);
- o nome, os direitos e os endereços de suporte, do site e da privacidade na ficha das lojas.

Sem `SITE_URL`, o build assinado pára; o de um PR compila com o marcador (só para ver se compila).
Numa cópia de trabalho, não se guardam no git os ficheiros que o script mudou (`git checkout app/mobile`).

**O ícone.** Por omissão, o escudo da escola com o símbolo da Educação Adventista dentro (pedido do
dono a 6/12; `scripts/emblema-da-escola.mjs` desenha-o para o site e `scripts/icones-da-app.mjs`
para a app: Android, iPhone, ecrã de arranque, ecrã «Sem ligação» e ficha da Play Store). Muda-se
sem mexer no código: em **Configurações → Imagens → Emblema**, no painel, carrega-se a imagem
quadrada (PNG ou WebP, 512 × 512, fundo transparente). O site passa a usá-la logo nos espaços
pequenos; a app, na próxima compilação: o passo «Ícone da escola» dos workflows pergunta ao site
pelo emblema (`--emblema-do-site`) e desenha os ícones com ele. Sem emblema no painel, a app leva os
ícones guardados no repositório. Para guardar outro ícone no repositório:
`node scripts/icones-da-app.mjs --logo emblema.png` (e `scripts/emblema-da-escola.mjs --simbolo
outro.svg` para pôr outro símbolo dentro do escudo do site).

## iPhone e iPad

O app acrescenta só o que o site não consegue no iPhone. É isso que o separa de "um site embrulhado",
que a Apple recusa (regra 4.2):

| No app | Como | Onde |
|--------|------|------|
| Notificações do iPhone | APNs, pelos mesmos avisos do site | `supabase/functions/app/apns.ts`, `lib/pushNotifications.js` |
| Entrar com a Google | Folha de login do sistema (a Google recusa o WKWebView) | `WebAuthPlugin.swift`, `lib/nativeAuth.js` |
| «Continuar com a Apple» | Folha nativa da Apple | `AppleSignInPlugin.swift`, `lib/nativeAuth.js` |
| Ecrã sem rede | Página do próprio app, volta sozinha | `app/mobile/www/offline.html` |
| Ligações que abrem no app | Ligações universais do `.ao` | `NativeAppBridge.jsx`, `scripts/ligacoes-app.mjs` |
| Palavras-passe do Safari | `webcredentials` do `.ao` | o mesmo ficheiro |
| Partilhar | Folha de partilha nativa | `lib/nativeShare.js` |
| PDFs da biblioteca | Folha do Safari por cima do app (guarda em Ficheiros ou Livros) | `DigitalLibrary.jsx` |
| Barra de estado | Clara na loja, escura no painel branco | `NativeAppBridge.jsx` |
| Deslizar para voltar | Do bordo esquerdo, como no Safari | `MainViewController.swift` |
| Puxar para actualizar | Recarrega; com alterações por gravar avisa e não perde nada; numa janela aberta não faz nada | `MainViewController.swift`, `NativeAppBridge.jsx` |
| Arranque sem clarão branco | O logotipo fica até o site pintar (no máximo 10 s) | `capacitor.config.json`, `main.jsx` |
| Vibração leve | Ao juntar ao carrinho | `useCart.jsx` |
| Número no ícone | Os avisos por ler da conta; com o app fechado, vem em cada notificação | `AparelhoPlugin.swift`, `apns.ts` |
| Trajeto com o ecrã apagado | Quem entrega partilha a posição em segundo plano até à entrega | `TrajetoPlugin.swift`, `lib/trajetoNativo.js` ([TRAJETO_GPS.md](TRAJETO_GPS.md)) |

## Android

O mesmo site, com o que o Android pede (`app/mobile/android`):

| No app | Como | Onde |
|--------|------|------|
| Notificações | Firebase Cloud Messaging, pelos mesmos avisos do site; canal «Avisos da escola» | `supabase/functions/app/fcm.ts`, `lib/pushNotifications.js` |
| Ofertas de entrega | As ofertas aos colportores e o lembrete pelo canal «Ofertas de entrega», em destaque, com som e vibração; o lembrete substitui a oferta. O canal cria-se na área do colportor | `colporteurPush.ts`, `fcm.ts`, `lib/pushNotifications.js` ([COLPORTAGEM.md](COLPORTAGEM.md#5-entregas-por-colportor)) |
| Entrar com a Google | Separador do Chrome, que volta ao app (a Google recusa o WebView) | `lib/nativeAuth.js`, `AndroidManifest.xml` |
| Ecrã sem rede, partilhar, vibração, PDFs | Os mesmos do iPhone (plugins do Capacitor) | `app/mobile/www/offline.html`, `lib/nativeApp.js` |
| Ligações que abrem no app | App Links do domínio da escola (verificados) | `AndroidManifest.xml`, `scripts/ligacoes-app.mjs` |
| Palavras-passe do Chrome | `get_login_creds` no assetlinks.json | o mesmo ficheiro |
| Voltar | O botão do sistema volta à página anterior; na primeira, sai | o Capacitor |
| Puxar para actualizar | Como no iPhone: recarrega, ou avisa que há alterações por gravar; numa janela aberta ou numa lista que já desceu, puxar é só deslizar (o site diz ao app antes de cada gesto) | `MainActivity.java`, `AparelhoPlugin.java`, `NativeAppBridge.jsx` |
| Margens do ecrã | O site fica entre a barra de estado e a de navegação (`env(safe-area-inset-*)`) | `capacitor.config.json` (SystemBars) |
| Trajeto com o ecrã apagado | Quem entrega partilha a posição em segundo plano até à entrega, com a notificação «A partilhar a localização» | `TrajetoService.java`, `TrajetoPlugin.java`, `lib/trajetoNativo.js` ([TRAJETO_GPS.md](TRAJETO_GPS.md)) |
| Ícone e arranque | O emblema da escola, com ícone adaptativo | `android/app/src/main/res` (`scripts/icones-da-app.mjs`) |

Sem o `google-services.json` no build, o app funciona mas não pede notificações: o plugin
`Aparelho` (`AparelhoPlugin.java`) diz ao site se o Firebase veio, porque pedir o registo sem ele
derrubava o app.

## O que muda no site quando está no app

O site sabe que está no app por `window.Capacitor` (`app/web/src/lib/nativeApp.js`). Fora do app
nada disto acontece e nenhum código do app é descarregado.

- **«Instalar a app» desaparece** (o aviso e o botão do menu): já está instalada.
- **Edições digitais não se compram nos apps.** A Apple (regra 3.1.1) e a Google (Play Billing)
  obrigam a vender conteúdo digital com as compras delas, que ficam com 15 a 30 %. Decisão do dono:
  nos apps só se vendem os impressos.
  O livro com edição digital mostra só o impresso; o que só existe em PDF diz «Não está à venda na
  app»; o carrinho recusa-as e tira as que vêm da conta (postas no site). **Não há ligação nem
  indicação para comprar no site**: as duas lojas também o proíbem. Quem já comprou no site lê na
  biblioteca do app, como sempre (`lib/digitalEditions.js: podeComprarDigital`).
- **Login**: no iPhone, «Continuar com a Apple» aparece por cima de «Continuar com Google». Fechar a
  folha (ou o separador) de login é cancelar, sem mensagem de erro. A pessoa fica na página onde
  estava, já com a conta.
- **Notificações**: o perfil liga e desliga as do telemóvel; a permissão é a do sistema. O aparelho
  fica associado a quem tem sessão e muda a cada entrada e saída de conta.
- **Painel (Google Workspace)**: o login do Google Workspace do painel abre numa janela que o
  WKWebView não mostra. Essas ferramentas usam-se no site, no computador.
- **O colportor abre a app na sua área** (pedido do dono a 2/12: «não ser só loja, mas uma ferramenta de gestão do
  colportor»). Um colportor activo começa no **Trabalho** do dia (`/colportor`) em vez da loja: uma vez por
  arranque, só a partir da página inicial, e pode desligá-lo no Trabalho («Abrir a aplicação aqui»).
  - A área tem Trabalho (horas, sem Internet), Relatório (à mão, «Usar o que contei» ou a folha fotografada),
    Grupos, Conversas, Entregas, Livros, Relatórios, No site e Conta (`components/colportagem/AppDoColportor.jsx`).

## Actualizar sem instalar de novo

- **O site** (ecrãs, regras, quase tudo) actualiza-se sozinho dentro da app, porque a app abre o site publicado.
  - Cada publicação do site chega a todos os telemóveis no próximo momento seguro (ao voltar à app ou ao mudar de
    página), sem perder o que está por gravar (`AppUpdateNotice`, `lib/appVersion.js`).
- **A parte nativa** (permissões, plugins, o ícone) só muda com um APK novo.
  - O workflow «App Android» guarda, ao lado do APK, `android/app-da-escola.json` com o número da versão (o
    build da corrida), no balde privado «apps» do Supabase (ver «Quem descarrega a app»).
  - A app Android pede-o à Edge Function (`GET /aplicacao/android`, com a sessão), compara-o com o seu e mostra
    «Há uma versão nova da aplicação — Actualizar», que descarrega o APK por uma ligação assinada pedida na hora.
  - O Android instala-o **por cima**, sem desinstalar nem perder os dados, porque a chave de envio é a mesma.
  - «Mais tarde» adia o aviso 3 dias (`lib/versaoNativa.js`).
  - Na Play Store, as actualizações são da própria loja.

## Plugins próprios do Android

Vivem em `app/mobile/android/app/src/main/java/ao/edurede/escola/` e registam-se no `MainActivity.java`:
- **Aparelho:** o número no ícone, se o push está configurado, e o puxar para actualizar;
- **Trajeto:** a localização do colportor durante uma entrega (serviço em primeiro plano);
- **LeitorDeTexto:** a leitura da folha do relatório em papel (ML Kit pelos Google Play Services, versão em
  `variables.gradle`). O modelo descarrega-se ao instalar (`com.google.mlkit.vision.DEPENDENCIES` no manifesto).
  Sem os Play Services (alguns Huawei), o leitor recusa e o colportor escreve os números à mão.

Um plugin novo só chega com um APK novo; o site pergunta primeiro e, sem ele, segue sem a função.

## O que fica de fora (por agora)

- **Android**: o número no ícone (o Android mostra o das notificações por ler). O microfone da
  narração dos vídeos dos relatórios usa-se no site.

- Os links de email do Supabase (confirmar conta, nova palavra-passe) passam primeiro pelo Supabase
  e acabam no Safari, não no app. A conta fica confirmada na mesma.

## Como se compila sem Mac nem Android Studio

### Android

Tudo pelo GitHub Actions (`.github/workflows/android.yml`):

- **Em cada PR** que mexa em `app/mobile`: APK de debug e AAB de release sem assinatura, para
  verificar que compila. O APK fica nos artefactos da corrida (`app-da-escola-android-debug`)
  e pode instalar-se num telemóvel: ver «Experimentar no Android sem a Play Store».
- **Actions → App Android → Run workflow** (ou uma etiqueta `android-v1.0.0`): o AAB assinado com a
  chave de envio, nos artefactos da corrida; com a conta de serviço da Play Console, vai também para
  os **testes internos** como rascunho. A versão vem de `app/mobile/package.json`; o número, da corrida.
  Sai também o **APK assinado**, guardado no balde **privado** «apps» do Supabase (job «apk»): é o que
  a página `/app` do site dá a descarregar a quem tem conta na escola (ver «Quem descarrega a app»). Não
  há Release no GitHub: o repositório é público.

### iPhone

Tudo pelo GitHub Actions (`.github/workflows/ios.yml`), num Mac do GitHub:

- **Em cada PR** que mexa em `app/mobile`: build para o simulador, sem assinatura. Prova que o projecto
  compila, mesmo antes de haver segredos.
- **Actions → App iOS → Run workflow** (ou uma etiqueta `ios-v1.0.0`): arquivo assinado e envio para o
  **TestFlight**. A versão vem de `app/mobile/package.json`; o número do build é o da corrida.

A assinatura é a da nuvem da Apple: a chave da App Store Connect deixa o Xcode criar o certificado
e o perfil sozinho. Não há certificados nem perfis no repositório.

## Passo a passo do dono no iPhone (uma vez)

### 0. Conta de programador da Apple

- **Apple Developer Program** (developer.apple.com/programs, 99 USD por ano). Inscrita como
  **organização** (a escola, ou a entidade que a gere), a escola aparece como vendedora com esse nome,
  mas a Apple pede o número **D-U-N-S** da empresa (gratuito, pedido em developer.apple.com/support/D-U-N-S,
  demora uns dias) e que quem inscreve possa assinar pela empresa. Inscrita em nome de uma pessoa,
  é o nome dela que aparece na App Store.
- Na App Store Connect, **Business → Agreements**: aceitar o acordo das apps gratuitas (sem ele não
  se publica nada).

### 1. Apple Developer (developer.apple.com → Certificates, Identifiers & Profiles)

1. **Identifiers → +** → App IDs → App. Bundle ID **explícito**: `ao.edurede.escola`.
   Capacidades: **Push Notifications**, **Sign In with Apple**, **Associated Domains**.
2. Anotar o **Team ID** (canto de cima à direita, 10 letras e algarismos).
3. **Keys → +** → nome "APNs Escola", marcar **Apple Push Notifications service (APNs)** →
   Continue → Download. Guarda-se o ficheiro `AuthKey_XXXXXXXXXX.p8` (só se descarrega uma vez) e
   anota-se o **Key ID**. Esta chave é para o Supabase (passo 4).
4. **Services → Sign in with Apple for Email Communication → Configure**: registar o domínio e o
   endereço de onde a escola envia os emails (os do provedor escolhido no painel, em Configurações →
   Email, push e chat). Quem entra com a Apple e esconde o email recebe um endereço
   `@privaterelay.appleid.com`; sem este registo, a Apple deita fora os emails das encomendas e da
   conta que lhe chegam. O domínio tem de ter o SPF certo para esse provedor.

### 2. App Store Connect (appstoreconnect.apple.com)

1. **Apps → +** → Nova app: iOS, o nome da escola (o `NOME_DA_ESCOLA`, até 30 caracteres), idioma
   Português (Portugal), bundle ID `ao.edurede.escola`, SKU `edu-rede-escola-ios`.
2. **Users and Access → Integrations → App Store Connect API → +**: nome "GitHub Actions", acesso
   **Admin** (a assinatura na nuvem pede-o). Download do `.p8` (outro ficheiro, diferente do da
   APNs), e anotar o **Key ID** e o **Issuer ID** (no topo da página).

### 3. GitHub (Settings → Secrets and variables → Actions)

| Nome | Tipo | Valor |
|------|------|-------|
| `APPLE_TEAM_ID` | **Variable** | O Team ID do passo 1 |
| `SITE_URL` | **Variable** | O endereço do site da escola (já a usa o deploy do site) |
| `NOME_DA_ESCOLA` | **Variable** | O nome debaixo do ícone e na ficha (opcional; «Colégio Adventista» por omissão) |
| `APP_STORE_CONNECT_KEY_ID` | Secret | Key ID da chave da App Store Connect |
| `APP_STORE_CONNECT_ISSUER_ID` | Secret | Issuer ID |
| `APP_STORE_CONNECT_KEY_P8` | Secret | O `.p8` da App Store Connect em base64: `base64 -i AuthKey_XXXX.p8` |

Com a `APPLE_TEAM_ID` posta, o próximo deploy do site publica
`<SITE_URL>/.well-known/apple-app-site-association` (as ligações e as
palavras-passe do site passam a servir no app). Sem ela o site funciona igual.

### 4. Supabase

1. **Edge Functions → Secrets** (as notificações do iPhone):
   - `APNS_KEY_ID` — o Key ID da chave APNs (passo 1.3);
   - `APNS_TEAM_ID` — o Team ID;
   - `APNS_PRIVATE_KEY` — o conteúdo inteiro do `AuthKey_XXXX.p8` da APNs, com as linhas
     `-----BEGIN…` e `-----END…`;
   - opcional: `APNS_ENV=sandbox` só para testar com um build de debug feito no Xcode (o TestFlight
     e a App Store usam produção, o valor por omissão).

   O interruptor **Configurações → Email, push e chat → push** do painel continua a ser o geral: com
   ele desligado não sai push nenhum, nem para os navegadores nem para o iPhone.
2. **Authentication → Sign In / Providers → Apple**: ligar; em **Client IDs** pôr
   `ao.edurede.escola`. Para o login nativo do app não é preciso o "Secret Key".
3. **Authentication → URL Configuration → Redirect URLs**: juntar `ao.edurede.escola://**`
   (já está em `supabase/auth/config.json`; `scripts/configurar-auth.sh` aplica-o).

### 5. Primeiro build

GitHub → **Actions → App iOS → Run workflow**. Ao fim de 10 a 30 minutos o build aparece em App Store
Connect → TestFlight. Junta-se quem testa (Internal Testing) e instala-se pela app TestFlight.

### 6. Enviar para a App Store

A ficha está no repositório e envia-se sozinha:

- **Textos** (`app/mobile/fastlane/metadata/ios/pt-PT/`): nome, subtítulo, descrição, palavras-chave, texto
  promocional, novidades da versão, endereços de suporte, do site e da política de privacidade;
  categorias Educação e Produtividade; as notas para a revisão em `ios/review_information/notes.txt`
  (explicam as contas de demonstração, que as propinas se pagam fora da app, o login e a localização
  em segundo plano de quem entrega as encomendas da loja escolar). O nome, os direitos e os endereços
  entram com o `SITE_URL` e o `NOME_DA_ESCOLA` (`scripts/app-da-escola.mjs`, no workflow da ficha).
  `scripts/ficha-app-store.test.mjs` confere os limites da Apple em cada PR.
- **Capturas de ecrã** (`scripts/capturas-app-store.mjs`): o site publicado como o app o mostra, no
  iPhone 6,9" (1320 × 2868) e no iPad 13" (2064 × 2752), seis páginas: início, oferta formativa,
  pré-inscrição, loja escolar, comunidade e contacto.
- **Actions → «App iOS — ficha da App Store» → Run workflow**: sem marcar nada, só tira as capturas
  (ficam nos artefactos da corrida, para ver); com «Enviar para a App Store Connect», envia as
  capturas e os textos para a versão em preparação. **Não submete**: depois de rever, carrega-se em
  «Adicionar para revisão» na App Store Connect.

O que só se faz na App Store Connect:

- **App Privacy**: as mesmas respostas do manifesto do app (`app/mobile/ios/App/App/PrivacyInfo.xcprivacy`):
  nome, email, telefone, morada, localização precisa, ID do utilizador e do aparelho, histórico de
  compras, interacção com os produtos, fotografias, áudio (só a equipa), apoio ao cliente, conteúdo
  da comunidade, falhas e desempenho. Tudo ligado à conta, **nada para rastreio nem publicidade**;
- a **conta de demonstração** (email e palavra-passe) em «Sign-in required»: não vai para o
  repositório. São precisas **duas**, porque as notas para a revisão falam das duas:
  - uma de **encarregado**, ligada pela secretaria a um aluno de demonstração com notas publicadas,
    faltas e propinas (A minha escola);
  - uma de **professor**, com uma turma, para lançar notas e registar uma aula (A minha escola → As
    minhas turmas). Escreve-se a segunda na caixa das notas, a seguir às notas do repositório;
- o **contacto** para a revisão (nome, telefone, email), em App Review Information;
- **Age Rating** (classificação etária): conteúdo gerado pelos utilizadores **sim** (a comunidade);
  acesso livre à web **não** (o app só mostra o site da escola; as ligações de fora abrem no Safari);
  publicidade **não**; compras dentro da app **não**; o resto **não** ou **nenhum**;
- **Pricing and Availability**: gratuita, e os países onde aparece (Angola, e os outros que se
  quiser);
- **Content Rights**: o app mostra o conteúdo da escola e os artigos da loja escolar, com o direito de
  o fazer (e o logótipo da Educação Adventista, com a autorização dela: ver docs/GESTAO-ESCOLAR.md, §6);
- a **exportação com cifra** fica respondida pelo `ITSAppUsesNonExemptEncryption = false` do
  Info.plist (só HTTPS): o TestFlight não pergunta;
- «Apagar a conta» já existe em Perfil → Segurança e privacidade → Os seus dados (regra 5.1.1);
- **Comunidade** (regra 1.2): denunciar, a publicação oculta à terceira denúncia, **bloquear** uma
  pessoa (menu «⋯» → «Bloquear»; lista em Perfil → Segurança e privacidade) e os termos com tolerância zero.
  Está explicado nas notas para a revisão.

Antes de carregar em «Adicionar para revisão», confirmar:

1. o deploy do site depois de pôr a `APPLE_TEAM_ID` (passo 3) publicou
   `<SITE_URL>/.well-known/apple-app-site-association`. As notas para a revisão
   dizem que os links e as palavras-passe do site abrem no app, e a Apple experimenta;
2. as duas contas de demonstração (encarregado e professor) entram no app do TestFlight e mostram o
   que as notas dizem;
3. uma notificação chega a um iPhone com o app do TestFlight (sem `APNS_ENV=sandbox` no Supabase);
4. «Continuar com a Apple» entra, e um aviso da escola chega por email ao endereço da Apple;
5. o site publicado já tem o bloqueio da comunidade e a política de privacidade nova (o app mostra
   o site: o que não estiver publicado, a Apple não vê).

## Passo a passo do dono no Android (uma vez)

0. **Tipo de conta na Play Console** (25 USD uma vez). Uma conta **pessoal** criada depois de
   Novembro de 2023 só publica na produção depois de um **teste fechado com pelo menos 12 pessoas
   durante 14 dias seguidos** (Testes → Teste fechado; elas instalam pela ligação de convite). Uma
   conta de **organização** não tem essa espera, mas pede o número **D-U-N-S** da empresa (o mesmo da
   Apple). A Google também verifica a identidade de quem a abre.
1. **Chave de envio**: não é preciso fazer nada. Na primeira corrida do workflow «App Android»
   (à mão), o passo «Chave de envio» gera-a e guarda-a no **Vault do Supabase**, no segredo
   `android_signing` (o JSON com o ficheiro em base64, a senha e o nome), com o
   `SUPABASE_ACCESS_TOKEN` que o deploy do Supabase já usa; as corridas seguintes lêem-na de lá. A
   impressão SHA-256 aparece no resumo da corrida. **Nunca apagar esse segredo**: com outra chave,
   quem instalou o APK do site tem de desinstalar para actualizar. Cópia de segurança: Supabase →
   Project Settings → Vault → `android_signing`, guardada num cofre de senhas.
2. *(Opcional)* Para usar uma chave própria em vez dessa: **GitHub → Secrets**
   `ANDROID_KEYSTORE_BASE64` (`base64 -w0 envio.jks`), `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Quando existem, têm prioridade sobre o Vault.
3. **Play Console** (play.google.com/console, conta de programador: 25 USD uma vez): criar a app
   com o nome da escola, pacote `ao.edurede.escola`, gratuita, com a **Assinatura de apps do
   Google Play**. Correr o workflow «App Android» e **carregar à mão o primeiro AAB** (artefacto da
   corrida) em Testes → Testes internos.
4. **Firebase** (console.firebase.google.com, o projecto da escola): Adicionar app → Android,
   pacote `ao.edurede.escola`. Descarregar o `google-services.json` → segredo
   `GOOGLE_SERVICES_JSON` no GitHub (o conteúdo inteiro). Definições do projecto → Contas de serviço →
   Gerar nova chave privada → o JSON vai para o segredo `FCM_SERVICE_ACCOUNT` das **Edge Functions do
   Supabase** (não do GitHub).

   **Com o script (3/12),** em vez de pôr os segredos à mão:
   ```
   node scripts/firebase/ligar-notificacoes.mjs google-services.json chave-da-conta.json            # só confere
   node scripts/firebase/ligar-notificacoes.mjs google-services.json chave-da-conta.json --aplicar  # e grava
   ```
   O script confere:
   - que o `google-services.json` traz a app `ao.edurede.escola`;
   - que a chave é do mesmo projecto;
   - na própria Google, com um envio de ensaio que não chega a nenhum telemóvel, que a chave serve e que a API
     «Firebase Cloud Messaging API (V1)» está ligada.

   Só depois grava cada segredo no seu sítio, sem mostrar os valores. A seguir, «App Android» → Run workflow faz o APK
   novo com as notificações.
5. **Ligações do site no app**: Play Console → Integridade da app → Assinatura de apps: copiar as duas
   impressões **SHA-256** (a da chave de assinatura da app e a da chave de envio) → variável
   `ANDROID_CERT_SHA256` no GitHub, separadas por vírgulas. O próximo deploy do site publica
   `/.well-known/assetlinks.json`.
6. **Envio automático** (opcional): Google Cloud → conta de serviço com acesso à Play Console
   (Utilizadores e permissões → convidar o email da conta, com «Lançar para faixas de teste») → a
   chave JSON no segredo `PLAY_SERVICE_ACCOUNT_JSON` do GitHub.
7. **Ficha da Play Store** (Crescimento → Presença na loja → Ficha principal):
   - textos em `app/mobile/fastlane/metadata/android/pt-PT/` (título, descrição breve e completa);
   - o **ícone de 512 × 512** e o **gráfico de destaque de 1024 × 500** em
     `app/mobile/fastlane/metadata/android/pt-PT/images/` (`icon.png`, `featureGraphic.png`, desenhados
     por `scripts/icones-da-app.mjs` com o emblema e o nome; o teste da ficha confere os tamanhos);
   - as **capturas do telemóvel** (pelo menos 2) saem do mesmo workflow das da Apple («App iOS —
     ficha da App Store», pasta `android/` do artefacto);
   - categoria **Educação**, email de contacto e a política de privacidade `<SITE_URL>/privacidade`.
   Em Política e programas → **Conteúdo da app**:
   - **Acesso à app**: as duas contas de demonstração (encarregado e professor), como na Apple, e o
     caminho de cada uma (A minha escola);
   - **Anúncios**: não tem;
   - **Segurança dos dados**: as mesmas respostas do manifesto de privacidade do iPhone (nome, email,
     telefone, morada, localização precisa, IDs da conta e do aparelho, compras, interacções,
     fotografias, áudio da equipa, mensagens de apoio, conteúdo da comunidade, falhas e desempenho);
     tudo cifrado em trânsito, nada partilhado para publicidade, e **pode pedir-se que os dados sejam
     apagados**;
   - **Eliminação da conta**: a ligação `<SITE_URL>/privacidade#direitos`, que
     explica como se apaga dentro da app (Perfil → Segurança e privacidade) e pelos contactos, sem conta;
   - **Classificação de conteúdo** (questionário IARC): categoria «Referência, notícias ou educação»; os utilizadores **podem interagir e partilhar conteúdo** (a comunidade), há
     moderação, denúncia e bloqueio; sem violência, sexo, linguagem ou jogo;
   - **Público-alvo**: 13 anos ou mais (por causa da comunidade); a app não é dirigida a crianças;
   - **Pagamentos**: as propinas só se mostram (pagam-se na secretaria, por transferência ou Multicaixa);
     a loja escolar vende só artigos físicos; nada digital se vende na app (a política de pagamentos da
     Google obriga a usar o Play Billing para conteúdo digital).
8. **Serviço de localização em primeiro plano** (Play Console → Política e programas → Conteúdo da
   app → **Permissões de serviço em primeiro plano**): declarar **Localização**. Descrição: «Quem
   entrega uma encomenda toca em "Partilhar a minha localização" e o telemóvel continua a mandar a
   posição ao cliente com o ecrã apagado, até à entrega; a notificação "A partilhar a localização"
   fica na barra enquanto dura.» A Google pede um vídeo curto do caminho: abrir uma encomenda «Saiu
   para entrega», tocar em Partilhar, apagar o ecrã, e ver o mapa do cliente a mexer. Não é preciso
   a localização em segundo plano (`ACCESS_BACKGROUND_LOCATION`): a partilha começa sempre com o app
   à frente.

## A página /app: descarregar os apps a partir do site

`<SITE_URL>/app` («Descarregar a app», também no rodapé e no menu do telemóvel) é
o painel de download: um cartão para Android e outro para iPhone e iPad, o do telemóvel de quem
visita primeiro e em destaque; no computador, um código QR para abrir a página no telemóvel.

### Quem descarrega a app

A app (Android e iPhone) é de quem **está na escola** (a conta ligada pela secretaria a um aluno, a um encarregado
ou a um professor activo), dos **colportores activos** e da **equipa** (admin e gestores) — `recusaDaApp` em
`supabase/functions/app/appAndroid.ts`:

- **O APK não é público.** O workflow guarda-o no balde privado «apps» do Supabase
  (`android/app-da-escola.apk` e `android/app-da-escola.json`; migração `20261203060000`). Não vai
  para Releases do GitHub nem para `/downloads/` do site; as ligações antigas para
  `/downloads/livraria-adventista.apk` (herdadas da Livraria) levam a `/app` (`public/_redirects`).
- **Descarregar pede a conta.** O cartão do Android, em `/app`, pede a entrada; com a sessão, pergunta à Edge
  Function (`GET /aplicacao/android`, `supabase/functions/app/appAndroid.ts`), que confere a conta e devolve uma
  ligação assinada que vale **15 minutos**. A quem não pode, diz porquê (conta sem ligação à escola, candidatura
  em análise, ficha parada) e oferece a app web.
- **A app abre só para essas contas** (`components/PortaDaApp.jsx`, `lib/portaDaApp.js`). Sem sessão, as
  boas-vindas e «Entrar»; com uma conta de cliente, «Esta app é para os colportores e para a equipa» e «Abrir o
  site no navegador». A última confirmação fica 30 dias no telemóvel: sem Internet, o colportor confirmado
  continua a trabalhar. Os dados continuam protegidos pela base de dados, como no site.
- **No site, para toda a gente, nada muda**: a loja instala-se como app web (PWA). O «Instalar a app» do menu já não
  leva ao APK no Android; a área do colportor, aberta num Android, convida a descarregar a app.
- O APK de debug dos PRs fica nos artefactos das corridas (14 dias). O repositório é público: qualquer conta do
  GitHub o pode descarregar, mas a app continua a abrir só para quem tem conta na escola, colportores e equipa.

### iPhone: para onde vai o botão

O botão do iPhone escolhe-se no painel, em **Configurações → PWA / telemóvel → Apps para descarregar**
(`site_settings.app_ios_url`; só ligações `https://`). O campo do Android saiu: a app Android vem do balde privado.

| Campo | O que pôr | O botão |
|---|---|---|
| iPhone | o convite público do TestFlight (`https://testflight.apple.com/join/…`) | logótipo da Apple, «Experimentar no TestFlight» |
| iPhone (mais tarde) | a página da App Store (`https://apps.apple.com/…`) | logótipo da Apple, «Descarregar na App Store» |

- **Sem ligação**, o cartão do iPhone diz que a app está a chegar e oferece a app web (PWA), que já se instalava.
- **Dentro dos apps** a página só diz «Já está a usar a app», e a ligação para ela não aparece: não
  há nada para descarregar, e a Apple não deixa falar das outras lojas (regra 2.3.10).
- **O iPhone não tem ficheiro para descarregar**: a Apple só deixa instalar pela App Store ou pelo
  TestFlight, e os dois precisam da conta Apple Developer (passo a passo acima). O convite público
  do TestFlight cria-se na App Store Connect → TestFlight → Testes externos → Ligação pública, depois
  de a Apple aprovar o primeiro build para testes externos.
- **O APK e a Google Play não se misturam**: o APK é assinado com a chave de envio e a app
  da Play Store com a chave da Google. Quem instalou o APK tem de o desinstalar antes de instalar
  pela Play Store. Uma app pública na Play Store abria-se a toda a gente: só com uma faixa de testes
  fechada (as contas dos colportores), se um dia se quiser.
- O APK só se guarda com o token do Supabase no GitHub (o `SUPABASE_ACCESS_TOKEN` do deploy): o job «apk» pede
  com ele a chave de serviço e envia o APK e a versão para o balde.

## Experimentar no Android sem a Play Store

Não precisa de conta na Play Console, de chave de envio nem do Firebase:

1. No GitHub: **Actions → App Android** → a corrida mais recente do PR → **Artifacts** →
   `app-da-escola-android-debug` (um `.zip` com o `app-debug.apk`; fica 14 dias).
2. Passar o `app-debug.apk` para o telemóvel e abri-lo; o Android pede para autorizar a instalação
   de apps desta origem (Definições → Apps → Acesso especial → Instalar apps desconhecidas).
3. O app abre o site publicado (com a variável `SITE_URL` do repositório; sem ela, o marcador, que não
   abre). O que é do site (login, ligações) só se vê depois de o código do site com os apps estar publicado.

Este APK é só para experimentar: não recebe notificações (não leva o Firebase), está assinado com
uma chave de debug que muda de corrida para corrida (para instalar outro por cima, desinstalar
primeiro) e não serve para a Play Store. As ligações do site também não abrem nele (App Links).

## Testar no Android (testes internos)

1. Instalar pela ligação dos testes internos; modo de avião → ecrã «Sem ligação» → volta sozinho.
2. Entrar com a Google (abre o Chrome e volta ao app) e com email e palavra-passe.
3. Perfil → «Activar notificações» → aceitar; mudar o estado de uma encomenda: chega o aviso, e tocar
   nele abre a página.
4. Tocar num link de rastreio de um email: abre no app (depois do passo 5 acima).
5. Uma edição digital não aparece para compra; o impresso compra-se até ao fim.
6. No topo de uma página, puxar para baixo recarrega; com o carrinho aberto, puxar só desliza a lista.
7. Com uma conta de quem entrega: numa encomenda «Saiu para entrega», «Partilhar a minha
   localização» → aceitar a localização exacta → aparece a notificação «A partilhar a localização».
   Apagar o ecrã uns minutos e ver, no rastreio do cliente, a posição a mudar; «Parar de partilhar»
   tira a notificação.

## Testar no iPhone (TestFlight)

1. Abrir o app; modo de avião → ecrã «Sem ligação» → desligar o modo de avião → volta sozinho.
2. Entrar com a Google e com a Apple; sair; entrar com email e palavra-passe.
3. Perfil → «Activar notificações» → aceitar; no painel, Versões da app → avisar as novidades; ou
   fazer uma encomenda e mudar-lhe o estado. Tocar na notificação abre a página dela.
4. Num email de rastreio, tocar no link: abre no app, na página do rastreio.
5. Biblioteca → abrir um PDF; partilhar uma publicação da comunidade e um livro.
6. Uma edição digital não aparece para compra; o impresso compra-se até ao fim.

## Mudar a casca

- **Os plugins chegam ao site embrulhados** (`semThen` em `lib/nativeApp.js`). O plugin do Capacitor
  é um Proxy que responde a `then`; devolvido por uma função `async`, o `await` ficava pendurado
  para sempre. Plugin novo: carregar sempre por `plugin()` ou `pluginDoApp()` desse ficheiro
  (`nativeApp.capacitor.test.js` prova-o com o Capacitor verdadeiro).

- **Plugins npm** (`app/mobile/package.json`): depois de juntar um, `npm install` na raiz e
  `cd app/mobile && npx cap sync`; o `Package.swift` do `CapApp-SPM` (iPhone) e o Gradle (Android)
  actualizam-se sozinhos.
- **Código Swift próprio** (`app/mobile/ios/App/App/`): os plugins locais registam-se em
  `MainViewController.swift` e entram no `project.pbxproj`.
- **Uma versão nova na App Store** só é precisa quando muda a casca. Sobe-se `version` em
  `app/mobile/package.json` e corre-se o workflow.
- O `public/` e o `capacitor.config.json` dentro do projecto Xcode (`app/mobile/ios/App/App/`) são
  cópias que o `cap sync` faz de `app/mobile/www/` e de `app/mobile/capacitor.config.json`, e estão no
  `.gitignore`: muda-se o original e corre-se o `cap sync`.
