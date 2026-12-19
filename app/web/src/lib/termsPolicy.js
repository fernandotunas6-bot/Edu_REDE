// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

/**
 * Termos e condições da REDE (gestão escolar). As vendas saíram do sistema em 2026-12-19, e com elas
 * as regras de encomendas, entregas, devoluções, edições digitais e colportagem. RASCUNHO: o texto
 * descreve o que o site faz e deve ser revisto por um jurista antes de ser publicado como final.
 * Quem mudar uma regra de pagamentos ou de contas muda aqui também, e actualiza a data. Os contactos
 * vêm das Configurações, como na política de privacidade.
 *
 * Blocos: { p: 'texto' } ou { list: ['…'] }. No texto, `[rótulo](/caminho)` vira link interno.
 */

import { privacyContacts } from '@/lib/privacyPolicy';

export const TERMS_UPDATED = '19 de Dezembro de 2026';
export const TERMS_PATH = '/termos';

export function termsSections(settings = {}) {
  const c = privacyContacts(settings);
  const contactLine = [
    c.email && `pelo email ${c.email}`,
    c.phone && `pelo telefone ${c.phone}`,
    'pela página [Falar connosco](/contact)',
  ].filter(Boolean).join(', ');

  return [
    {
      id: 'ambito',
      title: 'A que se aplicam estes termos',
      blocks: [
        { p: `Estes termos regem o uso do site da ${c.name}: a conta, os portais dos encarregados de educação, dos alunos e dos professores, os pagamentos à escola, a comunidade e o atendimento. Ao criar conta, pagar ou publicar, aceita a versão em vigor nesse momento.` },
        { p: 'Se não concordar com algum ponto, não use o site para esse fim e fale connosco. O tratamento dos seus dados pessoais está explicado na [política de privacidade](/privacidade).' },
      ],
    },
    {
      id: 'conta',
      title: 'A sua conta',
      blocks: [
        { list: [
          'Pode criar conta com email e palavra-passe ou com a sua conta Google. A escola liga a sua conta aos alunos, às turmas ou às disciplinas que lhe dizem respeito: cada pessoa vê só o que é da sua escola e do seu papel.',
          'Os dados que indicar devem ser verdadeiros e estar actualizados, sobretudo o telefone e o email, por onde chegam os avisos da escola.',
          'A palavra-passe é pessoal. Avise-nos logo se suspeitar de um uso indevido da sua conta.',
          'Quem tem menos de 18 anos usa a conta com a autorização dos pais ou do encarregado de educação, que pode acompanhar o que a escola lança sobre o aluno.',
          'Podemos suspender uma conta usada para fraude, abuso ou para prejudicar outras pessoas. Se achar que é um engano, fale connosco.',
          'Pode apagar a sua conta em [Perfil → Segurança e privacidade](/profile?tab=security). Os registos escolares e os pagamentos ficam guardados pela escola, porque a lei obriga a isso.',
        ] },
      ],
    },


    {
      id: 'pagamentos',
      title: 'Pagamentos',
      blocks: [
        { list: [
          'Aceitamos os métodos de pagamento que a escola tiver activos no momento do pagamento. Podem incluir transferência bancária, Multicaixa Express e pagamento na secretaria.',
          '**Um pagamento só fica confirmado pelo serviço de pagamentos ou pela nossa equipa.** Indicar uma referência ou enviar um comprovativo ajuda-nos a encontrá-lo, mas não confirma o pagamento: o pagamento fica a aguardar até o verificarmos.',
          'O site não guarda dados de cartão bancário.',
          'Se pagar a mais ou em duplicado, devolvemos a diferença.',
          'Cada pagamento confirmado tem o seu recibo ou factura, emitido pela escola.',
        ] },
      ],
    },



    {
      id: 'comunidade',
      title: 'Comunidade, avaliações e outros conteúdos seus',
      blocks: [
        { p: 'A [comunidade](/comunidade) é pública. Criar publicações é para quem tem conta. O que escreve continua a ser seu, mas é responsável por isso e autoriza-nos a mostrá-lo no site enquanto não o apagar.' },
        { p: 'Quando publica, responde ou avalia, compromete-se a:' },
        { list: [
          'falar com respeito, sem linguagem ofensiva, discriminatória ou ilegal;',
          'não fazer publicidade nem publicar links enganadores ou maliciosos;',
          'não publicar dados pessoais seus ou de outras pessoas, como telefones, moradas ou documentos;',
          'não publicar conteúdo de outros sem autorização;',
        ] },
        { p: 'Não há tolerância para conteúdo ofensivo, abusivo ou ilegal, nem para quem incomoda outras pessoas: o que não cumprir estas regras é ocultado, e a conta de quem insiste pode ser suspensa.' },
        { p: 'Publica-se sem revisão prévia. Qualquer pessoa pode denunciar uma publicação; a equipa revê as denúncias, e uma publicação com várias denúncias fica oculta até a equipa decidir. Pode também bloquear quem não quer ver, no menu "⋯" das publicações dessa pessoa. Pode apagar o que publicou na comunidade a qualquer momento. [O que fica visível e o que não fica](/privacidade#comunidade).' },
      ],
    },

    {
      id: 'uso',
      title: 'Uso aceitável do site',
      blocks: [
        { p: 'Não é permitido:' },
        { list: [
          'tentar entrar na conta de outra pessoa ou em áreas reservadas à equipa;',
          'fazer pedidos automáticos em massa que sobrecarreguem o site, ou contornar os limites de pedidos;',
          'usar o site para fraude, para enviar conteúdos maliciosos ou para recolher dados de outras pessoas.',
        ] },
        { p: 'Podemos bloquear o acesso a quem o faça.' },
      ],
    },
    {
      id: 'assistente',
      title: 'Assistente automático',
      blocks: [
        { p: 'O assistente do site usa inteligência artificial e pode enganar-se. As respostas dele são indicativas: sobre um pagamento, uma nota ou uma falta, vale o que a escola confirmar.' },
      ],
    },
    {
      id: 'responsabilidade',
      title: 'Responsabilidades',
      blocks: [
        { p: '**Da nossa parte,** comprometemo-nos a manter o site a funcionar, a corrigir as informações erradas quando as detectarmos, a tratar os seus dados como explica a [política de privacidade](/privacidade) e a responder às reclamações.' },
        { p: '**Da sua parte,** pedimos-lhe que indique dados verdadeiros, esteja contactável para os avisos da escola e pague pelo método escolhido.' },
        { p: 'Não respondemos por atrasos ou falhas que não dependam de nós, como dados errados indicados na compra, falhas de bancos, de operadoras ou de transportadoras, e situações de força maior. Nada nestes termos limita a nossa responsabilidade nos casos em que a lei não o permite.' },
      ],
    },
    {
      id: 'propriedade',
      title: 'Propriedade intelectual',
      blocks: [
        { p: `Os textos, o logótipo e o desenho do site pertencem à ${c.name} ou são usados com autorização. Os materiais publicados pertencem aos respectivos autores. Não os reproduza sem autorização.` },
      ],
    },
    {
      id: 'comunicacoes',
      title: 'Comunicações',
      blocks: [
        { p: 'Enviamos os avisos da escola e os necessários à segurança da conta. Novidades e campanhas podem ser recusadas a qualquer momento: cada email de novidades tem um link para deixar de as receber. Os avisos do site e as notificações ajustam-se em [Perfil → Notificações](/profile?tab=notifications).' },
      ],
    },
    {
      id: 'reclamacoes',
      title: 'Reclamações e lei aplicável',
      blocks: [
        { p: `Se algo correr mal, fale connosco primeiro, com o número do recibo ou da factura, se for um pagamento: ${contactLine}.${c.address ? ` Morada: ${c.address}.` : ''}` },
        { p: 'Se não ficar satisfeito com a nossa resposta, pode reclamar junto do Instituto Nacional de Defesa do Consumidor (INADEC).' },
        { p: 'Estes termos regem-se pela lei angolana. Os litígios são resolvidos no foro da comarca de Luanda, sem prejuízo das regras de protecção do consumidor que lhe sejam mais favoráveis.' },
      ],
    },
    {
      id: 'alteracoes',
      title: 'Alterações a estes termos',
      blocks: [
        { p: `Quando mudarmos estes termos, actualizamos a data no topo da página. Se a mudança for importante, avisamos no site ou por email. Cada pagamento rege-se pela versão em vigor no dia em que foi feito. Última actualização: ${TERMS_UPDATED}.` },
      ],
    },
  ];
}
