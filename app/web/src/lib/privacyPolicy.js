// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { nomeDoSite } from '@/lib/brand';
/**
 * Política de privacidade. O texto descreve o que o sistema faz de facto (levantado do código
 * e das migrações em 2026-11-07; os direitos na própria conta — descarregar e apagar — em
 * 2026-11-08); quem mudar o que se recolhe ou para onde vai, muda aqui também. Os contactos vêm
 * das Configurações, para não ficarem desactualizados.
 *
 * Blocos: { p: 'texto' } ou { list: ['…'] }. No texto, `[rótulo](/caminho)` vira link interno.
 * Os apps para iPhone e Android (docs/APPS.md) mostram este mesmo texto: o que só existe neles
 * (entrar com a Apple, as notificações do telemóvel, o trajeto de quem entrega com o ecrã apagado)
 * está aqui também, e tem de bater com o manifesto de privacidade do iPhone
 * (app/mobile/ios/App/App/PrivacyInfo.xcprivacy) e com a ficha das lojas.
 */

export const PRIVACY_UPDATED = '6 de Dezembro de 2026';
export const PRIVACY_PATH = '/privacidade';

/** Contactos para pedidos sobre dados: o email e o telefone das Configurações, se existirem. */
export function privacyContacts(settings = {}) {
  const email = String(settings.contact_email || '').trim();
  const phone = String(settings.contact_phone || '').trim();
  const address = String(settings.contact_address || '').trim();
  return { email, phone, address, name: String(settings.site_name || '').trim() || nomeDoSite() };
}

export function privacySections(settings = {}) {
  const c = privacyContacts(settings);
  const contactLine = [
    c.email && `pelo email ${c.email}`,
    c.phone && `pelo telefone ${c.phone}`,
    'pela página [Falar connosco](/contact)',
  ].filter(Boolean).join(', ');

  return [
    {
      id: 'quem-somos',
      title: 'Quem somos',
      blocks: [
        { p: `Esta política explica que dados pessoais a escola (${c.name}) trata no site, na loja da escola, na área da escola e no atendimento, para que servem, com quem são partilhados e como pode exercer os seus direitos, nos termos da Lei n.º 22/11, de 17 de Junho (Lei da Protecção de Dados Pessoais).` },
        { p: `Somos o responsável pelo tratamento. Para qualquer pedido sobre os seus dados, contacte-nos ${contactLine}.${c.address ? ` Morada: ${c.address}.` : ''}` },
      ],
    },
    {
      id: 'dados',
      title: 'Que dados recolhemos e para quê',
      blocks: [
        { p: '**Conta.** Nome, email, telefone e, se quiser, uma fotografia. Se entrar com o Google, recebemos dele o nome, o email e a fotografia. Se entrar com a Apple (na app para iPhone e iPad), recebemos o email e, só na primeira vez, o nome; se escolher esconder o email, a Apple dá-nos um endereço de reencaminhamento, e os emails da loja chegam-lhe por ele. A palavra-passe é guardada cifrada pelo serviço de contas e ninguém da equipa a consegue ver. Guardamos também uma descrição resumida do navegador e do sistema de cada aparelho de onde entra, só para o avisar quando há um acesso a partir de um aparelho novo.' },
        { p: '**Encomendas.** Para entregar, cobrar e provar a entrega:' },
        { list: [
          'nome, email e telefone;',
          'morada de entrega (província, município, localidade, rua e ponto de referência) e notas;',
          'as coordenadas da morada, só se as partilhar no checkout;',
          'o contacto de um familiar, só se o indicar;',
          'o método de pagamento e a referência do pagamento;',
          'na recepção, o nome e o número do documento de quem recebe e a assinatura digital.',
        ] },
        { p: 'Pode comprar sem criar conta: nesse caso, a encomenda acompanha-se pelo número e pelo email da compra.' },
        { p: '**Atendimento e assistente.** As mensagens que nos envia no chat, nos pedidos de ajuda e por email. O assistente automático usa um serviço de inteligência artificial (Google Gemini ou DeepSeek, conforme a configuração da loja), ao qual enviamos o texto da conversa, o seu primeiro nome e o número e o estado das suas encomendas; nunca o email, o telefone ou a morada. As conversas do assistente feitas sem conta e que não passaram a pedido de ajuda são apagadas ao fim de 90 dias.' },
        { p: '**Avaliações de livros.** O nome e a fotografia do perfil aparecem publicamente junto da avaliação.' },
        { p: '**Lista de desejos e sugestões.** Os livros que guarda e os que vê com sessão iniciada, para lhe sugerirmos outros (página [Para si](/sugestoes)).' },
        { p: '**Newsletter e campanhas.** O email com que subscreve. Se nos deu o seu contacto, por exemplo numa loja, podemos enviar-lhe novidades por email ou WhatsApp. Cada email de novidades tem um link para deixar de receber, e pode pedir-nos que deixemos de o contactar a qualquer momento.' },
        { p: '**Notificações.** Se activar as notificações no navegador ou na app, guardamos o endereço técnico que o navegador ou o telemóvel nos dá (na app, o identificador do aparelho da Apple ou da Google) para lhe enviar avisos de encomendas, de atendimento, da escola e das novidades da app. Desligá-las no perfil apaga esse endereço.' },
        { p: '**Segurança.** O endereço IP é usado durante pouco tempo para travar tentativas repetidas (por exemplo, palavras-passe erradas seguidas) e é apagado automaticamente.' },
        { p: '**Funcionamento do site.** Para encontrarmos avarias e sabermos se o site está rápido, o navegador envia-nos quanto tempo cada página demorou a aparecer e a responder, e os erros técnicos que aconteçam, com a página (sem números de encomenda nem outros identificadores), o tipo de aparelho (telemóvel ou computador), o tipo de rede e a versão do site. Não vai nada que o identifique: nem a conta, nem o email, nem o endereço IP.' },
        { p: '**Localização na página das lojas.** Só é pedida quando carrega em "lojas perto de mim", e fica no seu navegador: serve para ordenar as lojas pela distância e não nos é enviada.' },
      ],
    },
    {
      id: 'escola',
      title: 'A escola: pré-inscrições, alunos e encarregados',
      blocks: [
        { p: '**Pré-inscrição.** Quem pré-inscreve um educando em [Pré-inscrição](/pre-inscricao) dá-nos o nome, a data de nascimento e o sexo do aluno, a classe (e o curso) pretendida, a escola anterior, as necessidades especiais que quiser indicar, e o nome, o parentesco, o telefone e o email (opcional) do encarregado de educação. Usamo-los só para tratar a pré-inscrição e contactar a família. Vêem-nos a secretaria e a direcção da escola, também no sistema de gestão da escola (o KanGest, no computador da secretaria), que recebe uma cópia pela ligação cifrada e a apaga quando a pré-inscrição é apagada aqui. Se a pré-inscrição seguir, os dados passam para a ficha do aluno; se não seguir, a direcção pode apagá-la, e pode pedir-nos que o façamos.' },
        { p: '**Alunos e encarregados.** A ficha do aluno (número de processo, identificação, morada, contactos e necessidades especiais), as matrículas, as notas, as faltas, as propinas e os recibos servem a vida escolar e a tesouraria. Vê-os a equipa da escola, cada área só o que precisa (a secretaria, a tesouraria, a área pedagógica e a direcção); os professores vêem os alunos das suas turmas; em [A minha escola](/escola), o aluno e os seus encarregados vêem as notas (só depois de a direcção as publicar), as faltas, o horário, as propinas e os recibos. Quando a escola usa o sistema de gestão KanGest (no computador da secretaria), as notas, os exames e as faltas seguem também para ele pela ligação cifrada, para as pautas e os boletins impressos lá. Os encarregados recebem os avisos da escola pelo telefone e pelo email que indicaram.' },
        { p: '**Avisos aos encarregados.** Quando a escola os tem ligados, o encarregado recebe avisos da propina a vencer ou em atraso (o principal), das notas publicadas (com as disciplinas com negativa) e das faltas por justificar do dia, com o nome do aluno: por email, por notificação e no sino do site (quem tem conta) e, se a escola o escolher, por SMS, enviada pela PRO2SMS. A equipa da escola vê a lista dos avisos e por onde saiu cada um. Quem não os quiser receber pede-o à secretaria.' },
      ],
    },
    {
      id: 'partilha',
      title: 'Com quem partilhamos',
      blocks: [
        { p: 'Não vendemos os seus dados. Partilhamo-los apenas com os serviços de que precisamos para a loja funcionar, que os tratam por nossa conta:' },
        { list: [
          'Supabase: base de dados, contas e ficheiros (fotografias, capas, materiais);',
          'Cloudflare: alojamento do site e estatísticas de visitas sem cookies;',
          'o serviço de email configurado pela loja (Brevo, Cloudflare ou SendGrid), para os emails de conta, encomendas e atendimento;',
          'WhatsApp Business (Meta), quando falamos consigo por WhatsApp;',
          'PRO2SMS, para enviar SMS: o número de telemóvel e o texto da mensagem (o código para confirmar o telefone e, se a loja o usar, avisos da encomenda e os avisos da escola aos encarregados);',
          'Google: entrada com a conta Google, tipos de letra do site, mapas das lojas e, se for o caso, o assistente (Gemini);',
          'OpenStreetMap, para os mapas das lojas quando não se usa o do Google;',
          'DeepSeek, se for o serviço de inteligência artificial escolhido para o assistente;',
          'o serviço de notificações do seu navegador (Google, Apple ou Mozilla) ou do seu telemóvel (Apple Push Notification service no iPhone, Firebase Cloud Messaging da Google no Android), para entregar os avisos;',
          'Apple, quando entra com a conta Apple na app para iPhone e iPad;',
          'a empresa de transporte, quando a entrega não é feita pela nossa equipa: nome, telefone e morada de entrega.',
        ] },
        { p: 'Alguns destes serviços têm servidores fora de Angola. Escolhemos fornecedores com medidas de segurança reconhecidas e enviamos-lhes só o necessário para cada tarefa. Também podemos ter de fornecer dados a autoridades, quando a lei o exigir.' },
      ],
    },
    {
      id: 'prazos',
      title: 'Durante quanto tempo guardamos',
      blocks: [
        { list: [
          'Conta, lista de desejos e preferências: enquanto tiver conta.',
          'Encomendas e comprovativos de entrega: durante o tempo que a lei fiscal e comercial exige.',
          'Conversas do assistente sem conta e sem pedido de ajuda: 90 dias.',
          'Pré-inscrições: até passarem a ficha de aluno ou, se não seguirem, até a escola as apagar ou nos pedir que o façamos. Fichas, matrículas, notas, faltas e recibos dos alunos: durante o percurso escolar e, depois, durante o tempo que a lei da educação e a lei fiscal exigem (o processo do aluno e os recibos). Avisos aos encarregados: 13 meses.',
          'Newsletter e campanhas: até deixar de as querer receber.',
          'Endereços IP para segurança: pouco tempo, apagados automaticamente.',
          'Medições de velocidade e erros técnicos do site: 30 dias.',
        ] },
      ],
    },
    {
      id: 'direitos',
      title: 'Os seus direitos',
      blocks: [
        { p: 'Tem direito a saber que dados temos sobre si, a corrigi-los, a pedir que sejam apagados, a opor-se ao envio de comunicações de marketing e a retirar um consentimento que nos tenha dado.' },
        { list: [
          'Corrigir o nome, o telefone e a fotografia: em [Perfil → Dados pessoais](/profile?tab=settings).',
          'Desligar avisos e notificações: em [Perfil → Notificações](/profile?tab=notifications).',
          'Descarregar uma cópia dos seus dados (perfil, encomendas, pagamentos, lista de desejos, avaliações, avisos e conversas de apoio): em [Perfil → Segurança e privacidade](/profile?tab=security), num ficheiro JSON.',
          'Apagar a conta: no mesmo sítio. Saem o perfil, a lista de desejos e os avisos; as encomendas ficam, porque a lei obriga a guardá-las, e continuam a poder ser consultadas com o número e o email. As contas da equipa apagam-se pela administração.',
          `Sem conta, ou se preferir: contacte-nos ${contactLine}. Podemos pedir-lhe que confirme a identidade antes de responder.`,
        ] },
        { p: 'Se achar que não tratámos bem os seus dados, pode apresentar queixa à Agência de Protecção de Dados (APD).' },
      ],
    },
    {
      id: 'navegador',
      title: 'Cookies e armazenamento no navegador',
      blocks: [
        { p: 'Não usamos cookies de publicidade nem de seguimento. O site guarda no seu navegador apenas o necessário para funcionar: a sessão iniciada, o carrinho, a lista de desejos de quem não tem conta, os livros vistos recentemente e preferências como avisos já fechados. As estatísticas de visitas da Cloudflare não usam cookies. Pode apagar estes dados nas definições do navegador; o carrinho e a sessão perdem-se.' },
      ],
    },
    {
      id: 'seguranca',
      title: 'Segurança',
      blocks: [
        { p: 'O site funciona só em ligação cifrada (HTTPS). Na base de dados, cada pessoa só consegue ler os seus próprios dados, e a equipa só vê o que precisa para o seu trabalho. Quem gere a loja pode activar a verificação em dois passos, que passa então a ser exigida em cada acesso ao painel. Nenhum sistema é infalível: se soubermos de uma falha que afecte os seus dados, avisamo-lo.' },
      ],
    },
    {
      id: 'menores',
      title: 'Menores',
      blocks: [
        { p: 'Quem tem menos de 18 anos deve criar conta e comprar com a autorização dos pais ou do encarregado de educação.' },
      ],
    },
    {
      id: 'alteracoes',
      title: 'Alterações a esta política',
      blocks: [
        { p: `Quando mudarmos esta política, actualizamos a data no topo da página. Se a mudança for importante, avisamos no site ou por email. Última actualização: ${PRIVACY_UPDATED}.` },
      ],
    },
  ];
}

/**
 * Divide um texto em pedaços simples: texto, **negrito** e [link](/caminho). Só caminhos
 * internos viram link; qualquer outra coisa fica como texto.
 */
export function inlineParts(text) {
  const parts = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let last = 0;
  let m;
  const source = String(text || '');
  while ((m = re.exec(source))) {
    if (m.index > last) parts.push({ text: source.slice(last, m.index) });
    if (m[1]) parts.push({ text: m[1], bold: true });
    else if (/^\/(?!\/)/.test(m[3])) parts.push({ text: m[2], href: m[3] });
    else parts.push({ text: m[2] });
    last = re.lastIndex;
  }
  if (last < source.length) parts.push({ text: source.slice(last) });
  return parts;
}
