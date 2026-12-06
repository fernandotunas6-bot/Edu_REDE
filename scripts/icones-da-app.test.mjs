// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { imagens, logoDoEcraSemLigacao, pagina } from './icones-da-app.mjs';

// As imagens guardadas no repositório são as que scripts/icones-da-app.mjs desenha: confere-se o
// tamanho e a transparência de cada uma, que é o que o Android, o Xcode e as lojas recusam.

const APP = path.resolve(__dirname, '../app/mobile');
/** Largura, altura e se tem canal alfa, lidos do cabeçalho do PNG. */
const png = (rel) => {
  const b = readFileSync(path.join(APP, rel));
  expect(b.subarray(1, 4).toString(), rel).toBe('PNG');
  const tipo = b[25];
  return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20), alfa: tipo === 4 || tipo === 6 };
};

describe('os ícones da app', () => {
  it('cada imagem tem o tamanho que a pasta pede', () => {
    for (const img of imagens()) {
      const { largura, altura } = png(img.ficheiro);
      expect(`${largura}x${altura}`, img.ficheiro).toBe(`${img.largura}x${img.altura}`);
    }
  });

  it('o ícone da App Store e o da Play Store não têm transparência', () => {
    expect(png('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png').alfa).toBe(false);
    expect(png('fastlane/metadata/android/pt-PT/images/icon.png').alfa).toBe(false);
  });

  it('a camada da frente do ícone adaptável e o redondo são transparentes à volta', () => {
    for (const img of imagens().filter((i) => /_foreground|_round/.test(i.ficheiro))) {
      expect(png(img.ficheiro).alfa, img.ficheiro).toBe(true);
    }
  });

  it('todas as pastas de densidade do Android', () => {
    const lista = imagens().map((i) => i.ficheiro);
    for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
      for (const f of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        expect(lista).toContain(`android/app/src/main/res/mipmap-${d}/${f}`);
      }
      expect(lista).toContain(`android/app/src/main/res/drawable-port-${d}/splash.png`);
      expect(lista).toContain(`android/app/src/main/res/drawable-land-${d}/splash.png`);
    }
  });
});

describe('o desenho', () => {
  it('o nome da escola vai escapado no gráfico de destaque', () => {
    const destaque = imagens().find((i) => i.forma === 'destaque');
    const html = pagina(destaque, { logo: 'data:image/svg+xml;base64,', nome: 'Escola <b>&</b>', cor: '#052757' });
    expect(html).toContain('Escola &lt;b&gt;&amp;&lt;/b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('o logótipo do ecrã «Sem ligação» é o emblema sobre branco, num quadrado', () => {
    const svg = logoDoEcraSemLigacao('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40"><title>Escola</title><path d="M0 0h64v40H0z"/></svg>');
    const [, , w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    expect(w).toBe(h);
    expect(svg).toContain('fill="#ffffff"');
    expect(svg).not.toContain('<title>');
    expect(logoDoEcraSemLigacao('<svg></svg>')).toBeNull();
  });

  it('o logo.svg da app já é o da escola', () => {
    expect(readFileSync(path.join(APP, 'www/logo.svg'), 'utf8')).not.toMatch(/Livraria/i);
  });
});
