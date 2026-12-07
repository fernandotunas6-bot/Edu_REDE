// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/admin/igreja/registryUi';
import { cn } from '@/lib/utils';
import { telefoneAngolano } from '@/lib/escola';

// Peças comuns aos ecrãs da escola no painel.

/** Um telefone angolano: aceita «923456789» ou «+244 923 456 789» e escreve-o sempre como «+244 923 456 789». */
export function CampoTelefone({ value, onChange, obrigatorio = false, ...props }) {
  const [erro, setErro] = useState('');
  return (
    <>
      <Input
        value={value || ''}
        inputMode="tel"
        placeholder="+244 9xx xxx xxx"
        onChange={(e) => { setErro(''); onChange(e.target.value); }}
        onBlur={() => {
          const t = telefoneAngolano(value);
          if (t === null) setErro('Escreva os 9 algarismos do telefone.');
          else if (!t && obrigatorio) setErro('O telefone é obrigatório.');
          else onChange(t);
        }}
        aria-invalid={!!erro}
        className={cn(erro && 'border-destructive')}
        {...props}
      />
      {erro && <p className="text-xs text-destructive">{erro}</p>}
    </>
  );
}

/** Uma linha de separadores dentro de um painel ou de uma ficha. */
export function Separadores({ itens, activo, onChange, className }) {
  return (
    <div role="tablist" className={cn('mb-4 flex flex-wrap gap-1 border-b border-border', className)}>
      {itens.filter(Boolean).map((i) => (
        <button
          key={i.id}
          type="button"
          role="tab"
          aria-selected={activo === i.id}
          onClick={() => onChange(i.id)}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
            activo === i.id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

/** O aviso de que o registo vem do KanGest da escola (fica só de leitura aqui). */
export function DoKanGest({ children }) {
  return (
    <p className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-escuro dark:border-primary/40 dark:bg-primary/15 dark:text-foreground" data-do-kangest>
      {children}
    </p>
  );
}

export function Vazio({ children }) {
  return <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{children}</p>;
}

/**
 * Pede o motivo antes de uma operação que fica no registo (anular, isentar, justificar). `pedido` = { titulo,
 * descricao, botao, perigo, accao(motivo) } ou null; fecha-se quando a acção devolve algo que não seja null.
 */
export function PedirMotivo({ pedido, onFechar }) {
  const [motivo, setMotivo] = useState('');
  const [aCorrer, setACorrer] = useState(false);
  const fechar = () => { setMotivo(''); onFechar(); };
  const confirmar = async () => {
    setACorrer(true);
    const out = await pedido.accao(motivo.trim());
    setACorrer(false);
    if (out !== null) fechar();
  };
  return (
    <Dialog open={!!pedido} onOpenChange={(o) => !o && fechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{pedido?.titulo}</DialogTitle>
          {pedido?.descricao && <DialogDescription>{pedido.descricao}</DialogDescription>}
        </DialogHeader>
        <FormField label={pedido?.rotulo || 'Motivo *'}>
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={300} autoFocus />
        </FormField>
        <DialogFooter>
          <Button variant="outline" onClick={fechar}>Voltar</Button>
          <Button variant={pedido?.perigo ? 'destructive' : 'default'} onClick={confirmar} disabled={aCorrer || motivo.trim().length < 3}>
            {aCorrer ? 'Um momento…' : pedido?.botao || 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Um número grande com legenda, para os resumos (alunos, dívida, recibos do dia). */
export function Numero({ label, valor, detalhe, tom }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-xl font-semibold tabular-nums', tom === 'red' && 'text-red-600 dark:text-red-400', tom === 'green' && 'text-emerald-700 dark:text-emerald-400')}>{valor}</p>
      {detalhe && <p className="text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}
