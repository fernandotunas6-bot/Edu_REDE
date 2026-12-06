// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let settings = {};
vi.mock('@/hooks/useSiteSettings', () => ({ useSiteSettings: () => ({ settings }) }));

const { default: CabecalhoDaEscola } = await import('./CabecalhoDaEscola');
const { default: Recibo } = await import('./Recibo');

let root;
let host;
async function mount(el) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(el));
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); settings = {}; });

describe('cabeçalho dos documentos da escola', () => {
  it('o logotipo, o nome e os contactos de Configurações', async () => {
    settings = {
      site_name: 'Colégio Adventista do Huambo', logo_url: 'https://cdn.exemplo.ao/escola.png', assets_version: '7',
      contact_phone: '+244 923 000 000', contact_email: 'secretaria@escola.ao', contact_address: 'Huambo',
    };
    await mount(<CabecalhoDaEscola />);
    expect(host.querySelector('img').getAttribute('src')).toContain('https://cdn.exemplo.ao/escola.png');
    expect(host.textContent).toContain('Colégio Adventista do Huambo');
    expect(host.textContent).toContain('Huambo · +244 923 000 000 · secretaria@escola.ao');
  });

  it('sem logotipo no painel, o da Educação Adventista; o nome oficial da direcção passa à frente do do site', async () => {
    settings = { site_name: 'Colégio Adventista' };
    await mount(<CabecalhoDaEscola nomeDaEscola="Colégio Adventista Ebenézer" />);
    expect(host.querySelector('img').getAttribute('src')).toBe('/logo-educacao-adventista.png');
    expect(host.textContent).toContain('Colégio Adventista Ebenézer');
  });

  it('o recibo da tesouraria sai com o cabeçalho da escola', async () => {
    settings = { site_name: 'Colégio Adventista do Lubango', contact_phone: '+244 912 000 000' };
    await mount(<Recibo recibo={{ recibo: 'REC-2026-000001', recebido_em: '2026-12-05T09:00:00Z', valor: 15000, metodo: 'numerario', linhas: [] }} aluno={{ nome: 'Pedro Ngola', numero_processo: '2026/00001' }} />);
    expect(host.textContent).toContain('Colégio Adventista do Lubango');
    expect(host.textContent).toContain('+244 912 000 000');
    expect(host.textContent).toContain('REC-2026-000001');
    expect(host.textContent).not.toContain('KanGest');
  });

  it('um recibo do KanGest sai como cópia, com a parte deste aluno', async () => {
    await mount(<Recibo recibo={{ recibo: 'RC A/1', kangest_id: 8000, origem: 'kangest', recebido_em: '2026-09-08T09:15:00Z', valor: 15000, metodo: 'transferencia', linhas: [{ valor: 15000, cobranca: { descricao: 'Propina de setembro de 2026' } }] }} aluno={{ nome: 'Pedro Ngola', numero_processo: '2026/0001' }} />);
    expect(host.textContent).toContain('Recibo RC A/1');
    expect(host.textContent).toContain('Propina de setembro de 2026');
    expect(host.textContent).toContain('Cópia do recibo emitido no KanGest da escola');
  });
});
