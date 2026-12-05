import { describe, expect, it } from 'vitest';
import {
  NAV_ESCOLA, calendario, cursos, cursosPorNivel, dataCurta, dataPorExtenso, escola, getCurso, getNoticia, hojeEmLuanda,
  horarios, intervaloDeDatas, ligacaoEmail, ligacaoTelefone, ligacaoWhatsapp, matriculas, niveis, noticias, proximosEventos,
  transportes,
} from '@/lib/escola';
import { modoDoSite } from '@/lib/modoSite';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

describe('modo do site', () => {
  it('só «loja» dá a loja; vazio ou gralha dá a escola', () => {
    expect(modoDoSite('loja')).toBe('loja');
    expect(modoDoSite(' LOJA ')).toBe('loja');
    expect(modoDoSite('escola')).toBe('escola');
    expect(modoDoSite('')).toBe('escola');
    expect(modoDoSite(undefined)).toBe('escola');
    expect(modoDoSite('lojas')).toBe('escola');
  });
});

describe('datas da escola', () => {
  it('escreve as datas por extenso sem passar pelo fuso do aparelho', () => {
    expect(dataPorExtenso('2026-12-01')).toBe('1 de Dezembro de 2026');
    expect(dataPorExtenso('2027-01-05', { comAno: false })).toBe('5 de Janeiro');
    expect(dataCurta('2026-09-17')).toBe('17 Set.');
    expect(dataPorExtenso('ontem')).toBe('ontem');
  });

  it('junta um intervalo, com os dois anos só quando mudam', () => {
    expect(intervaloDeDatas('2026-09-01', '2026-12-18')).toBe('1 de Setembro a 18 de Dezembro de 2026');
    expect(intervaloDeDatas('2026-12-19', '2027-01-04')).toBe('19 de Dezembro de 2026 a 4 de Janeiro de 2027');
  });

  it('o dia de hoje é o de Luanda', () => {
    // 23:30 em UTC a 31 de Dezembro já é 1 de Janeiro em Luanda (UTC+1).
    expect(hojeEmLuanda(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });

  it('os próximos eventos começam hoje e vêm por ordem', () => {
    const lista = [{ data: '2027-01-05', titulo: 'b' }, { data: '2026-11-01', titulo: 'passado' }, { data: '2026-12-17', titulo: 'a' }];
    expect(proximosEventos(lista, '2026-12-17').map((e) => e.titulo)).toEqual(['a', 'b']);
    expect(proximosEventos(lista, '2026-12-17', 1)).toHaveLength(1);
  });
});

describe('ligações de contacto', () => {
  it('telefone, WhatsApp e email só dão ligação com um valor que serve', () => {
    expect(ligacaoTelefone('+244 923 000 000')).toBe('tel:+244923000000');
    expect(ligacaoTelefone('')).toBe('');
    expect(ligacaoWhatsapp('923 000 000')).toBe('https://wa.me/244923000000');
    expect(ligacaoWhatsapp('+244 923 000 000')).toBe('https://wa.me/244923000000');
    expect(ligacaoWhatsapp('123')).toBe('');
    expect(ligacaoEmail('secretaria@escola.ao')).toBe('mailto:secretaria@escola.ao');
    expect(ligacaoEmail('javascript:alert(1)')).toBe('');
  });
});

describe('conteúdo da escola (src/conteudo)', () => {
  it('a escola tem nome, ano lectivo e horário da secretaria', () => {
    expect(escola.nomeCompleto).toBeTruthy();
    expect(escola.anoLectivo).toMatch(/^\d{4}\/\d{4}$/);
    expect(escola.secretaria.length).toBeGreaterThan(0);
  });

  it('cada curso tem um nível que existe, ids únicos e disciplinas', () => {
    const ids = cursos.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of cursos) {
      expect(niveis.some((n) => n.id === c.nivel), c.id).toBe(true);
      expect(c.disciplinas.length, c.id).toBeGreaterThan(0);
      expect(c.turnos.length, c.id).toBeGreaterThan(0);
      expect(c.id).toMatch(/^[a-z0-9-]+$/);
    }
    expect(getCurso('informatica')?.nome).toBe('Técnico de Informática');
    expect(getCurso('nao-existe')).toBeNull();
    expect(cursosPorNivel().flatMap((n) => n.cursos)).toHaveLength(cursos.length);
  });

  it('as notícias têm ids únicos, datas válidas e vêm da mais recente para a mais antiga', () => {
    const ids = noticias.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of noticias) {
      expect(n.data, n.id).toMatch(DATA);
      expect(n.id).toMatch(/^[a-z0-9-]+$/);
      expect(n.corpo.length, n.id).toBeGreaterThan(0);
    }
    const datas = noticias.map((n) => n.data);
    expect(datas).toEqual([...datas].sort().reverse());
    expect(getNoticia(noticias[0].id)).toBe(noticias[0]);
  });

  it('horários e transportes têm horas HH:MM, e cada tempo acaba depois de começar', () => {
    for (const turno of horarios.turnos) {
      for (const t of turno.tempos) {
        expect(t.inicio).toMatch(HORA);
        expect(t.fim).toMatch(HORA);
        expect(t.fim > t.inicio, `${turno.id} ${t.nome}`).toBe(true);
      }
    }
    for (const rota of transportes.rotas) {
      expect(rota.paragens.length, rota.id).toBeGreaterThan(1);
      for (const p of rota.paragens) {
        expect(p.ida).toMatch(HORA);
        expect(p.volta).toMatch(HORA);
      }
    }
  });

  it('o calendário tem datas válidas e cada período acaba depois de começar', () => {
    for (const p of calendario.periodos) {
      expect(p.inicio).toMatch(DATA);
      expect(p.fim).toMatch(DATA);
      expect(p.fim >= p.inicio, p.nome).toBe(true);
    }
    for (const e of [...calendario.eventos, ...calendario.feriados]) expect(e.data).toMatch(DATA);
  });

  it('as matrículas têm passos e documentos', () => {
    expect(matriculas.passos.length).toBeGreaterThan(0);
    expect(matriculas.documentos.length).toBeGreaterThan(0);
  });

  it('o menu leva às oito secções da escola', () => {
    expect(NAV_ESCOLA.map((l) => l.to)).toEqual(['/', '/cursos', '/noticias', '/horarios', '/transportes', '/calendario', '/matriculas', '/contactos']);
  });
});
