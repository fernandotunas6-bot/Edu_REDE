// REDE — a lista das permissões da escola no site tem de ser a mesma da base de dados.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHAVES_PERMISSOES_ESCOLA, PAPEIS_ESCOLA, podeNaEscola, permissoesDoPapel } from './permissoesEscola';

const MIGRACAO = resolve(__dirname, '../../../../supabase/migrations/20261219090000_escolas_multi_tenant.sql');

describe('permissões da escola', () => {
  it('são as mesmas, pela mesma ordem, que private.chaves_permissoes_escola()', () => {
    const sql = readFileSync(MIGRACAO, 'utf8');
    const corpo = sql.match(/function private\.chaves_permissoes_escola\(\)[\s\S]*?array\[([\s\S]*?)\]::text\[\]/)[1];
    const chaves = [...corpo.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(chaves).toEqual(CHAVES_PERMISSOES_ESCOLA);
  });

  it('os papéis são os do check da tabela escola_membros', () => {
    const sql = readFileSync(MIGRACAO, 'utf8');
    const lista = sql.match(/papel in \(([^)]*)\)\),/)[1];
    expect([...lista.matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual(Object.keys(PAPEIS_ESCOLA));
  });

  it('a direcção tem todas; as famílias nenhuma; os outros só o booleano true', () => {
    expect(permissoesDoPapel('direccao')).toEqual(CHAVES_PERMISSOES_ESCOLA);
    expect(permissoesDoPapel('encarregado', { gerir_alunos: true })).toEqual([]);
    expect(permissoesDoPapel('aluno', { lancar_notas: true })).toEqual([]);
    expect(permissoesDoPapel('professor', { lancar_notas: true, ver_pautas: 'true', inventada: true })).toEqual(['lancar_notas']);
    expect(permissoesDoPapel('reitor', { lancar_notas: true })).toEqual([]);
  });

  it('podeNaEscola lê as permissões devolvidas por minhas_escolas()', () => {
    const escola = { id: 'a', permissoes: ['lancar_notas'] };
    expect(podeNaEscola(escola, 'lancar_notas')).toBe(true);
    expect(podeNaEscola(escola, 'confirmar_pagamentos')).toBe(false);
    expect(podeNaEscola(null, 'lancar_notas')).toBe(false);
  });
});
