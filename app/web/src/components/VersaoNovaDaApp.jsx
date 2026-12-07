// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { pluginBrowser } from '@/lib/nativeApp';
import { adiado, adiar, haVersaoNova, versaoInstalada, versaoPublicada } from '@/lib/versaoNativa';

const SEIS_HORAS = 6 * 3600000;

/**
 * Só dentro da app Android (App.jsx monta-o com NO_APP): quando o workflow «App Android» guardou um APK mais novo (a
 * parte nativa) no balde privado, «Actualizar» descarrega-o; o Android instala-o por cima, sem desinstalar nem perder os
 * dados. O que é do site já se actualiza sozinho. (Era a metade nativa do AppDoColportor da Livraria.)
 */
export default function VersaoNovaDaApp() {
  const { user } = useAuth() || {};
  // A versão publicada só se dá a quem pode usar a app (lib/appAndroid.js): pergunta-se com sessão, e só na app
  // Android (fora dela não há versão instalada).
  const ultimaVez = useRef(0);
  const comSessao = !!user?.id;
  useEffect(() => {
    if (!comSessao) return undefined;
    const verificar = async () => {
      if (Date.now() - ultimaVez.current < SEIS_HORAS) return;
      ultimaVez.current = Date.now();
      const instalada = await versaoInstalada();
      if (!instalada) return;
      const publicada = await versaoPublicada();
      if (!haVersaoNova(instalada, publicada) || adiado(publicada)) return;
      toast('Há uma versão nova da aplicação', {
        id: 'app-nativa',
        description: `A ${publicada.version || 'nova'} (build ${publicada.build}) instala-se por cima desta, sem perder nada.`,
        duration: Infinity,
        action: {
          label: 'Actualizar',
          onClick: async () => {
            // A ligação assinada vale 15 minutos e o aviso pode ter ficado aberto mais tempo: pede-se outra na hora.
            const agora = await versaoPublicada();
            const endereco = agora?.url || publicada.url;
            const browser = await pluginBrowser();
            if (browser?.open) await browser.open({ url: endereco });
            else window.open(endereco, '_blank', 'noopener');
          },
        },
        cancel: { label: 'Mais tarde', onClick: () => adiar(publicada) },
      });
    };
    verificar();
    const aoVoltar = () => { if (document.visibilityState === 'visible') verificar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
  }, [comSessao]);

  return null;
}
