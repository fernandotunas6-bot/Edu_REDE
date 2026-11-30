// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import * as React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { formatDeadline } from '@/components/StaffMfaGate';
import { getStaffMfaStatus, mfaErrorMessage, setAdminMfaPolicy, setStaffMfaPolicy } from '@/lib/mfa';

/**
 * A verificação em dois passos da equipa (só administradores). Dois interruptores, cada um com o seu prazo e no registo
 * de segurança:
 * - a equipa toda (admin e gestor; migração 20261127150000): opcional por decisão do dono (27/11);
 * - só os administradores (20261130101000): obrigatória por omissão desde a análise de 30/11, com 14 dias para a
 *   activarem. Uma palavra-passe de administrador roubada deixa de chegar para abrir o painel.
 */
export default function PoliticaDoisPassos() {
  const [estado, setEstado] = useState(null);

  const carregar = useCallback(async () => {
    try {
      setEstado(await getStaffMfaStatus());
    } catch {
      setEstado(null);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (!estado || typeof estado.obrigatoria !== 'boolean') return null;
  // antes de 20261130101000 só havia `obrigatoria` (a equipa); depois, `obrigatoria` é «para mim» e a equipa vem à parte
  const equipa = typeof estado.obrigatoria_equipa === 'boolean' ? estado.obrigatoria_equipa : estado.obrigatoria;
  const temRegraAdmin = typeof estado.obrigatoria_admin === 'boolean';
  // o `enforce_after` é o prazo de quem está a ver (o primeiro dos dois, para um administrador): a equipa tem o seu
  const prazoEquipa = estado.enforce_after_equipa ?? estado.enforce_after;
  const jaPassou = (d) => !!d && Number.isFinite(Date.parse(d)) && Date.parse(d) <= Date.now();

  return (
    <div className="space-y-3">
      <Interruptor
        id="equipa"
        titulo="Verificação em dois passos da equipa"
        obrigatoria={equipa}
        prazo={equipa ? formatDeadline(prazoEquipa) : ''}
        jaVale={equipa && (estado.enforce_after_equipa ? jaPassou(estado.enforce_after_equipa) : estado.enforced)}
        diasOmissao="7"
        quem="a equipa"
        textoOpcional="Cada pessoa activa-a (ou retira-a) no seu perfil. Quem a activou continua a precisar do código para entrar no painel."
        avisoAoTirar="Sem a obrigação, uma conta da equipa sem o código entra no painel só com a palavra-passe. Tornar opcional?"
        mudar={(obrigatoria, dias) => setStaffMfaPolicy(obrigatoria, dias)}
        onEstado={setEstado}
      />
      {temRegraAdmin && (
        <Interruptor
          id="admins"
          titulo="Verificação em dois passos dos administradores"
          obrigatoria={estado.obrigatoria_admin}
          prazo={estado.obrigatoria_admin ? formatDeadline(estado.enforce_after_admin) : ''}
          jaVale={estado.obrigatoria_admin && jaPassou(estado.enforce_after_admin)}
          diasOmissao="14"
          quem="os administradores"
          textoOpcional="Cada administrador decide no seu perfil. Com a palavra-passe apenas, um administrador abre o painel inteiro: o IBAN, as permissões e os segredos."
          avisoAoTirar="Sem a obrigação, um administrador sem o código entra no painel só com a palavra-passe, e uma palavra-passe roubada chega para tudo. Tornar opcional?"
          mudar={(obrigatoria, dias) => setAdminMfaPolicy(obrigatoria, dias)}
          onEstado={setEstado}
        />
      )}
    </div>
  );
}

function Interruptor({ id, titulo, obrigatoria, prazo, jaVale, diasOmissao, quem, textoOpcional, avisoAoTirar, mudar, onEstado }) {
  const { toast } = useToast();
  const [aMudar, setAMudar] = useState(false);
  const [dias, setDias] = useState(diasOmissao);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState('');

  const confirmar = async () => {
    setBusy(true);
    setErro('');
    try {
      const n = Math.min(90, Math.max(0, Number.parseInt(dias, 10) || 0));
      const novo = await mudar(!obrigatoria, n);
      onEstado(novo);
      setAMudar(false);
      toast({
        title: !obrigatoria ? `Verificação em dois passos obrigatória para ${quem}` : `Verificação em dois passos opcional para ${quem}`,
        description: !obrigatoria
          ? n ? `${quem.charAt(0).toUpperCase()}${quem.slice(1)} têm ${n} dia(s) para a activar no perfil.` : `Vale já: quem não a tem activa vê o ecrã para a activar.`
          : 'Cada pessoa decide no seu perfil. Quem a activou continua a precisar do código.',
      });
    } catch (e) {
      // a recusa do servidor já vem em português («Só um administrador…»); o resto, com a mensagem dos dois passos
      setErro(/^[A-ZÀ-Ú][a-zà-ú]/.test(e?.message || '') ? e.message : mfaErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold">
            {obrigatoria ? <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> : <ShieldQuestion className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
            {titulo}: {obrigatoria ? 'obrigatória' : 'opcional'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {obrigatoria
              ? jaVale
                ? `Quem (${quem}) não a tem activa só vê o ecrã para a activar.`
                : `${quem.charAt(0).toUpperCase()}${quem.slice(1)} têm de a activar no perfil${prazo ? ` até ${prazo}` : ''}; depois disso, o painel só abre com o código.`
              : textoOpcional}
          </p>
        </div>
        {!aMudar && (
          <Button type="button" size="sm" variant="outline" onClick={() => { setAMudar(true); setErro(''); }}>
            {obrigatoria ? 'Tornar opcional' : 'Tornar obrigatória'}
          </Button>
        )}
      </div>
      {aMudar && (
        <div className="mt-3 space-y-3 rounded-lg border border-dashed p-3">
          {obrigatoria ? (
            <p className="text-sm">{avisoAoTirar}</p>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor={`mfa-prazo-dias-${id}`} className="text-sm">Dias para {quem} a activarem (0 vale já)</Label>
              <Input id={`mfa-prazo-dias-${id}`} type="number" min="0" max="90" inputMode="numeric" className="w-28" value={dias} onChange={(e) => setDias(e.target.value)} />
            </div>
          )}
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={confirmar}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {obrigatoria ? 'Tornar opcional' : 'Tornar obrigatória'}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setAMudar(false)}>Cancelar</Button>
          </div>
        </div>
      )}
      {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    </div>
  );
}
