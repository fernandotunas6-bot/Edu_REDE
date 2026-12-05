import React from 'react';
import { Link } from 'react-router-dom';
import { Bus, CalendarDays, ClipboardList, Clock, GraduationCap, MessageCircle, Newspaper } from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { useAuth } from '@/hooks/useAuth';
import { ligacaoKanguele } from '@/lib/kanguele';
import { escola } from '@/lib/escola';

const ESTILO_LINK = 'block py-1.5 text-sm text-background/70 hover:text-[#22d3ee] transition-colors';

const COLUNAS = [
  {
    titulo: 'A escola',
    ligacoes: [
      { to: '/cursos', label: 'Cursos' },
      { to: '/noticias', label: 'Notícias' },
      { to: '/calendario', label: 'Calendário escolar' },
      { to: '/matriculas', label: 'Matrículas' },
    ],
  },
  {
    titulo: 'Dia-a-dia',
    ligacoes: [
      { to: '/horarios', label: 'Horários' },
      { to: '/transportes', label: 'Transportes' },
      { to: '/contactos', label: 'Contactos' },
    ],
  },
];

function Direitos({ className = '', pe }) {
  const { settings } = useSiteSettings();
  return (
    <div className={className}>
      <p className="text-sm text-background/70">© {new Date().getFullYear()} {escola.nomeCompleto}. Todos os direitos reservados.</p>
      {/* Crédito de quem desenvolveu, como no rodapé da livraria (lib/kanguele.js). */}
      <p className="text-sm text-background/70">
        Desenvolvido pela{' '}
        <a href={ligacaoKanguele(settings.kangest_url)} target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-[#22d3ee]">Kanguele</a>
      </p>
      <Link to="/privacidade" className={pe}>Política de privacidade</Link>
      <Link to="/termos" className={pe}>Termos e condições</Link>
    </div>
  );
}

/**
 * O rodapé do site da escola (lib/modoSite.js), com o desenho do rodapé da livraria: o mesmo
 * fundo, as mesmas colunas e o mesmo pé. No telemóvel (`compacto`), a versão curta com atalhos
 * em cartões, como o FooterCompact.
 */
export default function RodapeEscola({ compacto = false }) {
  const { isAuthed } = useAuth();

  if (compacto) {
    const atalho = 'flex min-h-11 items-center gap-2 rounded-xl border border-background/15 bg-background/5 px-3 py-2.5 text-sm text-background/85 transition-colors active:bg-background/15';
    const pe = 'inline-flex min-h-11 items-center text-xs text-background/70 underline underline-offset-2';
    return (
      <footer
        className="bg-foreground text-background md:hidden"
        style={{
          paddingBottom: 'var(--barra-navegacao-total, 0px)',
          marginBottom: 'calc(-1 * var(--barra-navegacao-total, 0px))',
        }}
      >
        <div className="container-custom pb-24 pt-8">
          <p className="mb-5 flex gap-2.5 text-sm text-background/75">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" />
            <span>Secretaria: {escola.secretaria.map((s) => `${s.dias.toLowerCase()}, ${s.horas}`).join(' · ')}</span>
          </p>
          <nav aria-label="Atalhos da escola" className="grid grid-cols-2 gap-2">
            <Link to="/cursos" className={atalho}><GraduationCap className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" /> Cursos</Link>
            <Link to="/noticias" className={atalho}><Newspaper className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" /> Notícias</Link>
            <Link to="/calendario" className={atalho}><CalendarDays className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" /> Calendário</Link>
            <Link to="/transportes" className={atalho}><Bus className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" /> Transportes</Link>
            <Link to="/matriculas" className={atalho}><ClipboardList className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" /> Matrículas</Link>
            <Link to="/contactos" className={atalho}><MessageCircle className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" /> Contactos</Link>
          </nav>
          <Direitos
            pe={pe}
            className="mt-4 flex flex-wrap items-center justify-center gap-x-4 border-t border-background/20 pt-3 text-center [&>p]:w-full [&>p]:py-1 [&>p]:text-xs"
          />
        </div>
      </footer>
    );
  }

  return (
    <footer className="bg-foreground text-background">
      <div className="container-custom section-spacing">
        <div className="mb-12 grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <BrandLogo linkTo="/" variant="light" />
            <p className="mb-6 mt-4 text-sm text-background/70">{escola.lema} {escola.descricao}</p>
          </div>

          {COLUNAS.map((col) => (
            <div key={col.titulo} className="lg:col-span-2">
              <h4 className="mb-4 text-lg font-semibold text-background">{col.titulo}</h4>
              <ul className="space-y-1">
                {col.ligacoes.map((l) => (
                  <li key={l.to}><Link to={l.to} className={ESTILO_LINK}>{l.label}</Link></li>
                ))}
              </ul>
            </div>
          ))}

          <div className="lg:col-span-4">
            <h4 className="mb-4 flex items-center gap-2 text-lg font-semibold text-background">
              <Clock className="h-5 w-5 text-[#22d3ee]" aria-hidden="true" /> Secretaria
            </h4>
            <ul className="space-y-1.5 text-sm text-background/70">
              {escola.secretaria.map((s) => (
                <li key={s.dias} className="flex justify-between gap-4">
                  <span>{s.dias}</span>
                  <span className="tabular-nums text-background/90">{s.horas}</span>
                </li>
              ))}
            </ul>
            <Link to={isAuthed ? '/profile' : '/login'} className={`${ESTILO_LINK} mt-4`}>
              {isAuthed ? 'A minha conta' : 'Entrar'}
            </Link>
          </div>
        </div>

        <Direitos
          pe="text-sm text-background/70 underline underline-offset-2 hover:text-[#22d3ee]"
          className="flex flex-col items-center gap-2 border-t border-background/20 pt-8 text-center sm:flex-row sm:justify-center sm:gap-4"
        />
      </div>
    </footer>
  );
}
