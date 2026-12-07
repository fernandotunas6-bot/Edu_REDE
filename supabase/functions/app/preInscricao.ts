// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A pré-inscrição do site (POST /escola/pre-inscricao, migração 20261206120000_escola_pre_inscricoes). Aqui só se
// cortam os tamanhos e se tiram os campos que não são do formulário: as regras a sério (telefone, idade, classe, curso,
// repetidas, fechadas) estão em `escola_pre_inscrever`, na base de dados, e as mensagens dela são para o encarregado.

type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

const texto = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
const uuidOuVazio = (v: unknown) => (UUID.test(String(v ?? "")) ? String(v) : "");

/** O que segue para `escola_pre_inscrever`: só os campos do formulário, com os tamanhos da tabela. */
export function limparPreInscricao(body: Row) {
  const nascimento = texto(body.data_nascimento, 10);
  return {
    classe_id: uuidOuVazio(body.classe_id),
    curso_id: uuidOuVazio(body.curso_id),
    escola_id: texto(body.escola_id, 40),
    tipo: body.tipo === "transferencia" ? "transferencia" : "novo",
    aluno_nome: texto(body.aluno_nome, 120),
    data_nascimento: DATA.test(nascimento) ? nascimento : "",
    sexo: ["M", "F"].includes(String(body.sexo ?? "").toUpperCase()) ? String(body.sexo).toUpperCase() : "",
    escola_anterior: texto(body.escola_anterior, 160),
    necessidades_especiais: texto(body.necessidades_especiais, 1000),
    encarregado_nome: texto(body.encarregado_nome, 120),
    encarregado_telefone: texto(body.encarregado_telefone, 30),
    encarregado_email: texto(body.encarregado_email, 160).toLowerCase(),
    parentesco: texto(body.parentesco, 20),
    observacoes: texto(body.observacoes, 1000),
    consentimento: body.consentimento === true,
  };
}

/** As mensagens de `escola_pre_inscrever` que se mostram ao encarregado tal como vêm (as outras ficam no registo). */
export const ERRO_DA_PRE_INSCRICAO =
  /fechadas|nome completo do aluno|nome do encarregado|Telefone do encarregado|Email do encarregado|data de nascimento|Data de nascimento|classe pretendida|curso pretendido|tratamento dos dados|Já existe uma pré-inscrição|muitas pré-inscrições|escola e a classe anteriores/;
