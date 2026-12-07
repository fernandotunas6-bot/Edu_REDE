// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  FICHEIROS, MARCADOR, NOME_PADRAO, aplicar, comEntitlements, comManifesto, comStrings, fichaDaEscola, nomeDaApp,
  siteDaEscola,
} from './app-da-escola.mjs';

const APP = path.resolve(__dirname, '../app/mobile');
const ler = (rel) => readFileSync(path.join(APP, rel), 'utf8');
const HOST = new URL(MARCADOR).hostname;

describe('o endereço da escola (SITE_URL)', () => {
  it('dá a origem e os domínios das ligações, com o www', () => {
    expect(siteDaEscola('https://colegio.ao/')).toEqual({ origem: 'https://colegio.ao', dominios: ['colegio.ao', 'www.colegio.ao'] });
    expect(siteDaEscola(' https://WWW.Colegio.co.ao ')).toEqual({
      origem: 'https://www.colegio.co.ao', dominios: ['colegio.co.ao', 'www.colegio.co.ao'],
    });
  });

  it('um endereço *.pages.dev fica sem o www, que não existe', () => {
    expect(siteDaEscola('https://edu-rede.pages.dev').dominios).toEqual(['edu-rede.pages.dev']);
  });

  it('recusa o que a app não pode abrir', () => {
    for (const mau of ['', undefined, 'colegio.ao', 'http://colegio.ao', 'https://colegio.ao/escola', 'https://colegio.ao:8443',
      'https://a:b@colegio.ao', 'https://colegio.ao/?x=1', MARCADOR, 'https://localhost', 'https://10.0.0.1']) {
      expect(() => siteDaEscola(mau)).toThrow();
    }
  });
});

describe('o nome da app (NOME_DA_ESCOLA)', () => {
  it('sem nome, o de omissão; com espaços a mais, limpo', () => {
    expect(nomeDaApp('')).toBe(NOME_PADRAO);
    expect(nomeDaApp(undefined)).toBe(NOME_PADRAO);
    expect(nomeDaApp('  Colégio   Adventista do Lubango ')).toBe('Colégio Adventista do Lubango');
  });

  it('recusa um nome que as lojas não aceitam', () => {
    expect(() => nomeDaApp('C'.repeat(31))).toThrow(/30/);
    expect(() => nomeDaApp('Escola <b>')).toThrow();
    expect(() => nomeDaApp('Escola\u0007')).toThrow();
  });

  it('no Android, as plicas e as aspas vão com barra', () => {
    const t = comStrings('<string name="app_name">x</string>\n<string name="title_activity_main">x</string>', { nome: `Escola D'Ouro & "Paz"` });
    expect(t).toContain(`<string name="app_name">Escola D\\'Ouro &amp; \\"Paz\\"</string>`);
    expect(t).toContain(`<string name="title_activity_main">Escola D\\'Ouro &amp; \\"Paz\\"</string>`);
  });
});

describe('os ficheiros guardados no repositório', () => {
  it('têm o marcador e o nome de omissão, em todo o lado', () => {
    const capacitor = JSON.parse(ler('capacitor.config.json'));
    expect(capacitor.server.url).toBe(MARCADOR);
    expect(capacitor.appName).toBe(NOME_PADRAO);
    expect(ler('www/index.html')).toContain(`window.location.replace('${MARCADOR}/')`);
    expect(ler('www/offline.html')).toContain(`var SITE = '${MARCADOR}/';`);
    expect(ler('android/app/src/main/AndroidManifest.xml')).toContain(`android:host="${HOST}"`);
    expect(ler('android/app/src/main/res/values/strings.xml')).toContain(`<string name="app_name">${NOME_PADRAO}</string>`);
    expect(ler('ios/App/App/Info.plist')).toMatch(new RegExp(`<key>CFBundleDisplayName</key>\\s*<string>${NOME_PADRAO}</string>`));
    expect(ler('ios/App/App/App.entitlements')).toContain(`applinks:${HOST}`);
  });

  it('o agente do navegador é o da app da escola (o painel conta os aparelhos por ele)', () => {
    const capacitor = JSON.parse(ler('capacitor.config.json'));
    expect(capacitor.ios.appendUserAgent).toBe('EduRedeEscola/1 (iOS)');
    expect(capacitor.android.appendUserAgent).toBe('EduRedeEscola/1 (Android)');
  });

  it('já nada da app aponta para a livraria', () => {
    for (const rel of Object.keys(FICHEIROS)) expect(ler(rel)).not.toMatch(/livrariaadventista|Livraria Adventista/);
  });
});

describe('a compilação com o site da escola', () => {
  const pasta = mkdtempSync(path.join(tmpdir(), 'app-da-escola-'));
  afterAll(() => rmSync(pasta, { recursive: true, force: true }));
  for (const rel of [...Object.keys(FICHEIROS), 'fastlane']) cpSync(path.join(APP, rel), path.join(pasta, rel), { recursive: true });

  const escola = { ...siteDaEscola('https://colegio.ao'), nome: nomeDaApp('Colégio Adventista do Lubango') };
  const mudados = aplicar(pasta, escola);
  const lerAqui = (rel) => readFileSync(path.join(pasta, rel), 'utf8');

  it('muda todos os ficheiros da app, e o marcador desaparece', () => {
    expect(mudados).toEqual(expect.arrayContaining(Object.keys(FICHEIROS)));
    for (const rel of Object.keys(FICHEIROS)) expect(lerAqui(rel)).not.toContain(HOST);
  });

  it('a app abre o site da escola, com o nome dela', () => {
    const capacitor = JSON.parse(lerAqui('capacitor.config.json'));
    expect(capacitor.server.url).toBe('https://colegio.ao');
    expect(capacitor.appName).toBe('Colégio Adventista do Lubango');
    expect(capacitor.appId).toBe('ao.edurede.escola');
    expect(lerAqui('www/index.html')).toContain("window.location.replace('https://colegio.ao/')");
    expect(lerAqui('www/index.html')).toContain('<title>Colégio Adventista do Lubango</title>');
    expect(lerAqui('www/offline.html')).toContain("var SITE = 'https://colegio.ao/';");
    expect(lerAqui('ios/App/App/Info.plist')).toMatch(/<key>CFBundleDisplayName<\/key>\s*<string>Colégio Adventista do Lubango<\/string>/);
    expect(lerAqui('android/app/src/main/res/values/strings.xml')).toContain('<string name="app_name">Colégio Adventista do Lubango</string>');
  });

  it('as ligações e as palavras-passe são as do domínio e do www', () => {
    const manifesto = lerAqui('android/app/src/main/AndroidManifest.xml');
    expect(manifesto).toMatch(/<data android:scheme="https" \/>\n\s+<data android:host="colegio\.ao" \/>\n\s+<data android:host="www\.colegio\.ao" \/>\n\s+<\/intent-filter>/);
    // o regresso do login continua igual
    expect(manifesto).toContain('android:scheme="@string/custom_url_scheme" android:host="auth"');
    const ent = lerAqui('ios/App/App/App.entitlements');
    for (const d of ['colegio.ao', 'www.colegio.ao']) {
      expect(ent).toContain(`<string>applinks:${d}</string>`);
      expect(ent).toContain(`<string>webcredentials:${d}</string>`);
    }
    expect(ent).toContain('<key>aps-environment</key>');
  });

  it('a ficha das lojas leva o nome e os endereços da escola', () => {
    expect(lerAqui('fastlane/metadata/ios/pt-PT/name.txt').trim()).toBe('Colégio Adventista do Lubango');
    expect(lerAqui('fastlane/metadata/android/pt-PT/title.txt').trim()).toBe('Colégio Adventista do Lubango');
    expect(lerAqui('fastlane/metadata/ios/pt-PT/privacy_url.txt').trim()).toBe('https://colegio.ao/privacidade');
    expect(lerAqui('fastlane/metadata/ios/pt-PT/support_url.txt').trim()).toBe('https://colegio.ao/contact');
    expect(fichaDaEscola(escola, 2027)['fastlane/metadata/ios/copyright.txt']).toBe('2027 Colégio Adventista do Lubango');
  });

  it('correr outra vez dá o mesmo (os workflows podem chamá-lo duas vezes)', () => {
    const antes = Object.keys(FICHEIROS).map(lerAqui);
    aplicar(pasta, escola);
    expect(Object.keys(FICHEIROS).map(lerAqui)).toEqual(antes);
  });

  it('pára quando um ficheiro não tem o que trocar', () => {
    expect(() => comManifesto('<manifest/>', escola)).toThrow(/AndroidManifest/);
    expect(() => comEntitlements('<plist/>', escola)).toThrow(/entitlements/);
  });
});
