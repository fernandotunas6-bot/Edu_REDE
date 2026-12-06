// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FICHEIROS_PNG, FICHEIROS_SVG, comComentario, comEmblema, desenhoDoEmblema, icoDePng, simboloDaMarca, simboloDeFicheiro,
} from './emblema-da-escola.mjs';
import { emblemaDasDefinicoes, logoDoEcraSemLigacaoDeImagem } from './icones-da-app.mjs';

const PUBLICO = path.resolve(__dirname, '../app/web/public');
const ler = (rel) => readFileSync(path.join(PUBLICO, rel), 'utf8');
const simbolo = simboloDaMarca(ler('marca/educacao-adventista.svg'));

describe('o símbolo da Educação Adventista, tirado do logótipo oficial', () => {
  it('sem a assinatura nem o sombreado pesado: cabe num favicon', () => {
    expect(simbolo.conteudo.length).toBeLessThan(6000);
    // a assinatura começa abaixo de y = 55; o «A» e as faixas ficam
    for (const m of simbolo.conteudo.matchAll(/(?:d="M|points=")\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)) {
      expect(Number(m[2])).toBeLessThanOrEqual(55);
    }
    expect(simbolo.conteudo).toContain('#fdbb30'); // as faixas douradas
    expect(simbolo.conteudo).toContain('url(#ea-linear-gradient)'); // o «A» azul
  });

  it('os ids e as classes têm o prefixo ea-, para não chocarem com os da página', () => {
    expect(simbolo.conteudo).not.toMatch(/id="(?!ea-)/);
    expect(simbolo.conteudo).not.toMatch(/url\(#(?!ea-)/);
    expect(simbolo.conteudo).not.toMatch(/class="cls-/);
  });

  it('outro SVG serve de símbolo (--simbolo)', () => {
    const s = simboloDeFicheiro('<svg viewBox="0 0 10 10"><title>x</title><circle r="5"/></svg>');
    expect(s).toEqual({ viewBox: '0 0 10 10', conteudo: '<circle r="5"/>' });
    expect(() => simboloDeFicheiro('<svg></svg>')).toThrow();
  });
});

describe('o escudo', () => {
  it('escuro: contorno azul, interior branco e o símbolo; claro: o escudo branco e o símbolo', () => {
    const escuro = desenhoDoEmblema(simbolo, 'escuro');
    expect(escuro.match(/<path d="M32 /g)).toHaveLength(2);
    expect(escuro).toContain('fill="#013766"');
    const claro = desenhoDoEmblema(simbolo, 'claro');
    expect(claro.match(/<path d="M32 /g)).toHaveLength(1);
    expect(claro).not.toContain('fill="#013766"');
    for (const d of [escuro, claro]) expect(d).toContain('viewBox="56.4 -0.4 66.4 55"');
  });

  it('trocar o escudo guarda o lugar, o texto e a variante, e fazê-lo duas vezes dá o mesmo', () => {
    const antigo = `<svg viewBox="0 0 200 64">
<!-- Edu_REDE — emblema de omissão da escola (antigo). -->
<title>Escola</title>
<g transform="translate(8 8) scale(0.75)">
  <path d="M32 3 L56 11 V30 C56 45 45.5 55.5 32 61 C18.5 55.5 8 45 8 30 V11 Z" fill="#ffffff"/>
  <path d="M1 1 Z" fill="#013766"/>
</g>
<text x="74" y="30">Colégio</text>
</svg>`;
    const uma = comComentario(comEmblema(antigo, simbolo));
    expect(uma).toContain('<g id="emblema" transform="translate(8 8) scale(0.75)" data-variante="claro">');
    expect(uma).toContain('<text x="74" y="30">Colégio</text>');
    expect(uma).not.toContain('M1 1 Z');
    expect(uma.match(/<!-- Edu_REDE — emblema de omissão/g)).toHaveLength(1);
    expect(comComentario(comEmblema(uma, simbolo))).toBe(uma);
  });
});

describe('os ficheiros do site', () => {
  it('todos têm o escudo novo com o símbolo da Educação Adventista', () => {
    for (const rel of FICHEIROS_SVG) {
      const svg = ler(rel);
      expect(svg, rel).toContain('<g id="emblema"');
      expect(svg, rel).toContain('#fdbb30');
      expect(svg, rel).not.toMatch(/M32 14\.5 L49 21\.5/); // o capelo do emblema antigo
    }
    expect(ler('logo-icon-light.svg')).toContain('data-variante="claro"');
    expect(ler('logo-icon.svg')).toContain('data-variante="escuro"');
  });

  it('os PNG têm o tamanho certo, e o favicon.ico tem um PNG de 48 dentro', () => {
    for (const [png, , lado] of FICHEIROS_PNG) {
      const b = readFileSync(path.join(PUBLICO, png));
      expect(b.subarray(1, 4).toString()).toBe('PNG');
      expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([lado, lado]);
    }
    const ico = readFileSync(path.join(PUBLICO, 'favicon.ico'));
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 1]);
    expect(ico[6]).toBe(48);
    expect(ico.subarray(23, 26).toString()).toBe('PNG');
  });

  it('o .ico aponta para o PNG com o tamanho certo', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const ico = icoDePng(png, 32);
    expect(ico.readUInt32LE(14)).toBe(png.length);
    expect(ico.readUInt32LE(18)).toBe(22);
    expect(ico.subarray(22)).toEqual(png);
    expect(icoDePng(png, 256)[6]).toBe(0); // 256 escreve-se 0
  });
});

describe('o emblema do painel na app (scripts/icones-da-app.mjs)', () => {
  it('só um endereço https das definições serve', () => {
    expect(emblemaDasDefinicoes({ emblema_url: ' https://x.supabase.co/storage/v1/object/public/media/site_settings/1/e.png ' }))
      .toBe('https://x.supabase.co/storage/v1/object/public/media/site_settings/1/e.png');
    for (const mau of [null, {}, { emblema_url: '' }, { emblema_url: 'http://x.ao/e.png' }, { emblema_url: 'javascript:alert(1)' }, { emblema_url: '/e.png' }]) {
      expect(emblemaDasDefinicoes(mau)).toBe('');
    }
  });

  it('um emblema em PNG vai para o ecrã «Sem ligação» dentro de um SVG', () => {
    const svg = logoDoEcraSemLigacaoDeImagem('image/png', Buffer.from('abc'));
    expect(svg).toContain('href="data:image/png;base64,YWJj"');
    expect(svg).toContain('<rect width="100" height="100" fill="#ffffff"/>');
  });
});
