#!/usr/bin/env python3
# Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
"""O logotipo do Colégio Adventista do Huambo em todos os tamanhos que o site e a app usam.

O original é o disco do logotipo que a escola enviou a 6/12 (pedido do dono: «trocar o logotipo por este e usar também
estas cores amarelo, azul, laranja»), recortado da fotografia com o fundo transparente:
scripts/imagens/logotipo-do-colegio.png. Daqui saem, em app/web/public:

  logo-colegio.png                   o logotipo (512 px), o de omissão do site, do painel, dos documentos e dos emails
  logo-icon.png                      o emblema (512 px): o mesmo disco sem as letras à volta, que num ícone pequeno
                                     não se leem; é o de omissão dos espaços de ícone (favicon, menu do painel)
  favicon.ico                        o emblema a 16, 32 e 48 px
  icons/icon-{192,512}.png           o logotipo inteiro, fundo transparente (ícone da PWA, «any»)
  icons/maskable-{192,512}.png       o logotipo sobre o amarelo e o laranja do fundo do original, com a margem que o
                                     Android corta (ícone da PWA, «maskable»)
  icons/apple-touch-icon.png         o mesmo, a 180 px (o iPhone não aceita transparência)
  og-image.png                       1200×630, para as partilhas nas redes sociais

Correr com:  python3 scripts/logotipo-do-colegio.py        (precisa do Pillow e do numpy)
A escola troca o logotipo no painel (Configurações → Imagens), sem mexer aqui.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGINAL = os.path.join(RAIZ, 'scripts/imagens/logotipo-do-colegio.png')
PUBLICO = os.path.join(RAIZ, 'app/web/public')

# As cores medidas no logotipo (a mediana dos pixels de cada uma).
MARINHO = (5, 39, 87)        # #052757, o anel e o «A»
AMARELO = (249, 182, 30)     # #f9b61e, as faixas e as ilhas
LARANJA = (246, 139, 31)     # #f68b1f, a sombra das faixas e o fundo do original
BRANCO_DO_DISCO = (245, 249, 252)

NOME = 'Colégio Adventista do Huambo'
SLOGAN = 'Educação Adventista, rumo à excelência'


def guardar_png(im, caminho, cores=None):
    """PNG optimizado; com `cores`, reduzido a uma paleta (o logotipo fica com um terço do peso sem se notar)."""
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    if cores:
        im = im.quantize(colors=cores, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    im.save(caminho, optimize=True)
    print(f'{os.path.relpath(caminho, RAIZ)}  {im.size[0]}×{im.size[1]}  {os.path.getsize(caminho) // 1024} KB')


def reduzir(im, lado):
    return im.resize((lado, lado), Image.LANCZOS)


def emblema(logo):
    """O disco sem as letras: no anel onde elas estão, tudo o que não é amarelo (as ilhas) passa ao branco do disco;
    depois o símbolo (o «A», as faixas e as ilhas) amplia-se dentro de um anel novo, da mesma espessura."""
    a = np.asarray(logo).astype(np.int32).copy()
    lado = logo.size[0]
    c = (lado - 1) / 2
    yy, xx = np.mgrid[0:lado, 0:lado]
    d = np.hypot(xx - c, yy - c) / (lado / 2)
    r, b = a[..., 0], a[..., 2]
    amarelo = (r > 170) & (r - b > 60)
    a[(d > 0.585) & (d < 0.935) & ~amarelo, :3] = BRANCO_DO_DISCO
    sem_letras = Image.fromarray(a.astype(np.uint8), 'RGBA')

    simbolo = (d < 0.9) & (np.abs(a[..., :3] - np.array(BRANCO_DO_DISCO)).sum(axis=2) > 90)
    ys, xs = np.nonzero(simbolo)
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    for _ in range(60):  # aproxima o centro do menor círculo que leva o símbolo todo
        dist = np.hypot(xs - cx, ys - cy)
        i = dist.argmax()
        cx += (xs[i] - cx) * 0.02
        cy += (ys[i] - cy) * 0.02
    meio = np.hypot(xs - cx, ys - cy).max() / 0.88  # o símbolo fica a 88% do raio, dentro do anel
    corte = sem_letras.crop((int(cx - meio), int(cy - meio), int(cx + meio), int(cy + meio))).resize((1024, 1024), Image.LANCZOS)

    grande = 4096
    anel = int(grande * 0.046)
    disco = Image.new('RGBA', (grande, grande), (0, 0, 0, 0))
    desenho = ImageDraw.Draw(disco)
    desenho.ellipse((0, 0, grande - 1, grande - 1), fill=MARINHO + (255,))
    desenho.ellipse((anel, anel, grande - 1 - anel, grande - 1 - anel), fill=BRANCO_DO_DISCO + (255,))
    disco = disco.resize((1024, 1024), Image.LANCZOS)
    mascara = Image.new('L', (grande, grande), 0)
    ImageDraw.Draw(mascara).ellipse((anel + 8, anel + 8, grande - 9 - anel, grande - 9 - anel), fill=255)
    mascara = np.asarray(mascara.resize((1024, 1024), Image.LANCZOS))
    corte.putalpha(Image.fromarray(np.minimum(np.asarray(corte.split()[3]), mascara).astype(np.uint8)))
    disco.alpha_composite(corte)
    return disco


def degrade(largura, altura, de=AMARELO, para=LARANJA, angulo=0.35):
    """O amarelo a passar a laranja, como o pano por trás do logotipo no original."""
    yy, xx = np.mgrid[0:altura, 0:largura]
    t = (xx / max(largura - 1, 1)) * (1 - angulo) + (yy / max(altura - 1, 1)) * angulo
    t = np.clip(t, 0, 1)[..., None]
    rgb = np.array(de) * (1 - t) + np.array(para) * t
    return Image.fromarray(rgb.astype(np.uint8), 'RGB').convert('RGBA')


def com_fundo(logo, lado, escala):
    fundo = degrade(lado, lado)
    l = int(lado * escala)
    fundo.alpha_composite(reduzir(logo, l), ((lado - l) // 2, (lado - l) // 2))
    return fundo.convert('RGB')


def fonte(peso, tamanho):
    for caminho in (f'/usr/share/fonts/opentype/inter/Inter-{peso}.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(caminho):
            return ImageFont.truetype(caminho, tamanho)
    return ImageFont.load_default()


def imagem_de_partilha(logo):
    """1200×630: o marinho do logotipo, a faixa amarela e laranja em baixo, o logotipo e o nome."""
    im = Image.new('RGBA', (1200, 630), MARINHO + (255,))
    im.alpha_composite(degrade(1200, 18, angulo=0), (0, 612))
    halo = Image.new('RGBA', (440, 440), (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse((0, 0, 439, 439), fill=(255, 255, 255, 28))
    im.alpha_composite(halo, (60, 85))
    im.alpha_composite(reduzir(logo, 400), (80, 105))
    d = ImageDraw.Draw(im)
    x = 540
    titulo = fonte('Bold', 60)
    linhas = ['Colégio Adventista', 'do Huambo']
    y = 190
    for linha in linhas:
        d.text((x, y), linha, font=titulo, fill=(255, 255, 255))
        y += 74
    d.rectangle((x, y + 18, x + 120, y + 26), fill=AMARELO)
    d.rectangle((x + 120, y + 18, x + 180, y + 26), fill=LARANJA)
    d.text((x, y + 52), SLOGAN, font=fonte('Medium', 30), fill=(255, 255, 255, 220))
    return im.convert('RGB')


def main():
    if not os.path.exists(ORIGINAL):
        sys.exit(f'Não encontrei o original: {ORIGINAL}')
    logo = Image.open(ORIGINAL).convert('RGBA')
    if logo.size[0] != logo.size[1]:
        sys.exit('O original tem de ser quadrado (o disco do logotipo, com o fundo transparente).')
    emb = emblema(logo)

    guardar_png(reduzir(logo, 512), os.path.join(PUBLICO, 'logo-colegio.png'), cores=255)
    guardar_png(reduzir(emb, 512), os.path.join(PUBLICO, 'logo-icon.png'), cores=255)
    for lado in (192, 512):
        guardar_png(reduzir(logo, lado), os.path.join(PUBLICO, f'icons/icon-{lado}.png'), cores=255)
        # a zona segura do ícone adaptável é o círculo de 80% do meio: o disco fica a 78%
        guardar_png(com_fundo(logo, lado, 0.78), os.path.join(PUBLICO, f'icons/maskable-{lado}.png'), cores=255)
    guardar_png(com_fundo(logo, 180, 0.84), os.path.join(PUBLICO, 'icons/apple-touch-icon.png'), cores=255)

    ico = os.path.join(PUBLICO, 'favicon.ico')
    reduzir(emb, 256).save(ico, sizes=[(16, 16), (32, 32), (48, 48)])
    print(f'{os.path.relpath(ico, RAIZ)}  16, 32 e 48 px  {os.path.getsize(ico) // 1024} KB')

    og = os.path.join(PUBLICO, 'og-image.png')
    guardar_png(imagem_de_partilha(logo), og, cores=255)


if __name__ == '__main__':
    main()
