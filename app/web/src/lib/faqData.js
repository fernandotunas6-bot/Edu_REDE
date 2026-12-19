// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Os marcadores ({prazo_local}, {cidades_com_loja}, {metodos_pagamento}, {devolucao_dias}…) enchem-se com a
// configuração (lib/informacaoDaLoja.js), e {free_threshold} com o mínimo do envio grátis. O assistente tem uma cópia
// igual em supabase/functions/app/chatKnowledge.ts.
export const FAQ_SECTIONS = [
  {
    category: 'A escola',
    questions: [
      { question: 'Como faço a matrícula ou a confirmação?', answer: 'Na secretaria da escola, com o encarregado de educação. Use a página de Contacto para saber os documentos e as datas.' },
      { question: 'Onde vejo as notas, as faltas e as propinas?', answer: 'Em «A minha escola», com a conta do site que a secretaria liga ao aluno ou ao encarregado. Funciona no telemóvel e na app.' },
      { question: 'Como pago as propinas?', answer: 'Na tesouraria da escola, que passa o recibo. Em «A minha escola» vê o que está pago e o que falta pagar.' },
    ],
  },
  {
    category: 'Loja escolar: encomendas e envios',
    questions: [
      { question: 'Quanto tempo demora a entrega?', answer: 'A entrega ao domicílio demora {prazo_local} {cidades_com_loja} e {prazo_outras} nas outras províncias. A entrega expressa demora {prazo_expressa}, nas mesmas cidades. A contagem começa depois de a encomenda ser confirmada.' },
      { question: 'Oferecem envio grátis?', answer: 'Sim, a entrega ao domicílio é grátis para encomendas acima de {free_threshold}, em todo o território nacional. O levantamento na loja é sempre grátis.' },
      { question: 'Posso acompanhar a minha encomenda?', answer: 'Sim. Na sua conta, em Encomendas, ou na página «A sua encomenda», com o número e o email da compra.' },
    ],
  },
  {
    category: 'Loja escolar: devoluções',
    questions: [
      { question: 'Qual é a política de devolução?', answer: 'Aceitamos devoluções em até {devolucao_dias} a contar da entrega, desde que o artigo esteja em bom estado e na embalagem original.' },
      { question: 'Como inicio uma devolução?', answer: 'Use o formulário da página de Contacto e indique o número da encomenda.' },
    ],
  },
  {
    category: 'Loja escolar: pagamentos',
    questions: [
      { question: 'Que métodos de pagamento aceitam?', answer: 'Neste momento: {metodos_pagamento}. No checkout aparecem os que servem para a forma de entrega escolhida.' },
      { question: 'Os meus dados estão seguros?', answer: 'Sim, utilizamos ligações encriptadas e não armazenamos dados de cartão nos nossos servidores.' },
    ],
  },
];

export const FAQ_QUICK_REPLIES = FAQ_SECTIONS.flatMap((s) => s.questions);
