// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

//! Os cursos do ensino médio e as regras de avaliação que vêm do site (migração 0088; docs/GESTAO-ESCOLAR.md §19).
//!
//! **Os cursos:** os do site chegam com a sincronização (sinc/escola.rs `aplicar_academico`) e mudam-se lá; aqui só se
//! lêem. Um KanGest sem site (ou antes de ligar) pode ter os seus, que se criam, mudam e apagam aqui. Uma turma do
//! II ciclo (10.ª classe em diante) diz o seu curso (services/escola.rs `turma_guardar`), e o curso vai ao site com a
//! turma.
//!
//! **As regras:** as da classe no site, só para ler (as contas das pautas usam-nas: escola_pedagogica.rs `Regras`).
//!
//! **As salas** (migração 0089): as do site, só para ler; o formulário da turma e o do horário propõem-nas.

use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;

use super::escola::{auditar, limpo, PEDAGOGICA, PERMISSAO};
use crate::db;
use crate::error::{AppError, AppResult};
use crate::state::AppState;

pub(super) const METODOS: &[&str] = &["cursos", "cursoGuardar", "cursoApagar"];

pub(super) async fn despachar(st: &AppState, metodo: &str, params: Value) -> AppResult<Value> {
    use super::p;
    match metodo {
        "cursos" => cursos(st).await,
        "cursoGuardar" => curso_guardar(st, p(params)?).await,
        "cursoApagar" => curso_apagar(st, p(params)?).await,
        _ => Err(AppError::msg(format!("Método desconhecido: escola.{metodo}"))),
    }
}

/// Os cursos (com quantas turmas cada um tem), as regras de avaliação do site, por classe, e as salas do site.
pub async fn cursos(st: &AppState) -> AppResult<Value> {
    let s = st.sessao()?;
    if !s.tem(PERMISSAO) && !s.tem(PEDAGOGICA) {
        return Err(AppError::SemPermissao);
    }
    let cursos = sqlx::query(
        "SELECT c.*, (SELECT COUNT(*) FROM turmas t WHERE t.curso_id = c.id) AS turmas FROM escola_cursos c ORDER BY c.activo DESC, c.ordem, c.nome",
    )
    .fetch_all(&st.pool)
    .await?;
    let regras = sqlx::query("SELECT * FROM escola_regras_do_site ORDER BY ordem, classe").fetch_all(&st.pool).await?;
    let salas = sqlx::query(
        "SELECT s.*, (SELECT COUNT(*) FROM turmas t JOIN anos_lectivos a ON a.id = t.ano_lectivo_id AND a.corrente = 1 WHERE t.sala = s.nome COLLATE NOCASE) AS turmas
         FROM escola_salas s ORDER BY s.activa DESC, s.campus, s.nome",
    )
    .fetch_all(&st.pool)
    .await?;
    Ok(json!({
        "cursos": cursos.iter().map(db::row_json).collect::<Vec<_>>(),
        "regras": regras.iter().map(db::row_json).collect::<Vec<_>>(),
        "salas": salas.iter().map(db::row_json).collect::<Vec<_>>(),
    }))
}

#[derive(Deserialize)]
pub struct CursoIn {
    id: Option<i64>,
    nome: String,
    #[serde(default)]
    sigla: Option<String>,
    #[serde(default)]
    tipo: Option<String>,
    #[serde(default)]
    classe_final: Option<i64>,
    #[serde(default)]
    coordenacao: Option<String>,
    #[serde(default)]
    vagas: Option<i64>,
    #[serde(default, deserialize_with = "super::bool_flexivel")]
    activo: Option<bool>,
    #[serde(default)]
    ordem: Option<i64>,
}

/// O aviso de um curso que veio do site: muda-se lá.
fn do_site(nome: &str) -> AppError {
    AppError::msg(format!("O curso {nome} vem do site: muda-se no painel do site (Gestão escolar › Cursos) e chega com a sincronização."))
}

/// Cria ou muda um curso do KanGest (os do site não se mudam aqui).
pub async fn curso_guardar(st: &AppState, c: CursoIn) -> AppResult<Value> {
    let s = st.exigir_perm(PERMISSAO)?;
    let nome = c.nome.trim();
    if nome.is_empty() || nome.chars().count() > 120 {
        return Err(AppError::msg("Indique o nome do curso (até 120 letras)."));
    }
    let sigla = limpo(&c.sigla).unwrap_or("");
    if sigla.chars().count() > 12 {
        return Err(AppError::msg("A sigla tem até 12 letras."));
    }
    let tipo = limpo(&c.tipo).unwrap_or("geral");
    if !matches!(tipo, "geral" | "tecnico" | "magisterio") {
        return Err(AppError::msg("O tipo do curso é geral, técnico ou magistério."));
    }
    let classe_final = c.classe_final.unwrap_or(if tipo == "geral" { 12 } else { 13 });
    if !matches!(classe_final, 12 | 13) {
        return Err(AppError::msg("O curso acaba na 12.ª ou na 13.ª classe."));
    }
    if c.vagas.is_some_and(|v| !(0..=10_000).contains(&v)) {
        return Err(AppError::msg("As vagas vão de 0 a 10 000."));
    }
    let coordenacao: String = limpo(&c.coordenacao).unwrap_or("").chars().take(120).collect();
    let mut tx = db::transacao(&st.pool).await?;
    let mesmo: Option<(i64, i64)> = sqlx::query_as("SELECT id, do_site FROM escola_cursos WHERE nome = ? COLLATE NOCASE").bind(nome).fetch_optional(&mut *tx).await?;
    if let Some((outro, do_site_)) = mesmo {
        if Some(outro) != c.id {
            return Err(AppError::msg(if do_site_ == 1 { format!("O site já tem o curso {nome}.") } else { format!("Já há um curso {nome}.") }));
        }
    }
    let id = match c.id {
        Some(id) => {
            let antes = sqlx::query("SELECT nome, do_site FROM escola_cursos WHERE id = ?").bind(id).fetch_optional(&mut *tx).await?.ok_or(AppError::NaoEncontrado)?;
            if antes.get::<i64, _>("do_site") == 1 {
                return Err(do_site(&antes.get::<String, _>("nome")));
            }
            sqlx::query(
                "UPDATE escola_cursos SET nome = ?, sigla = ?, tipo = ?, classe_final = ?, coordenacao = ?, vagas = ?, activo = ?, ordem = ?,
                     actualizado = datetime('now','localtime') WHERE id = ?",
            )
            .bind(nome)
            .bind(sigla)
            .bind(tipo)
            .bind(classe_final)
            .bind(&coordenacao)
            .bind(c.vagas)
            .bind(c.activo.unwrap_or(true))
            .bind(c.ordem.unwrap_or(0))
            .bind(id)
            .execute(&mut *tx)
            .await?;
            id
        }
        None => sqlx::query(
            "INSERT INTO escola_cursos (nome, sigla, tipo, classe_final, coordenacao, vagas, activo, ordem)
             VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM escola_cursos)))",
        )
        .bind(nome)
        .bind(sigla)
        .bind(tipo)
        .bind(classe_final)
        .bind(&coordenacao)
        .bind(c.vagas)
        .bind(c.activo.unwrap_or(true))
        .bind(c.ordem)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid(),
    };
    auditar(&mut tx, s.id, format!("Curso {nome}")).await?;
    tx.commit().await?;
    Ok(json!({ "id": id }))
}

#[derive(Deserialize)]
pub struct IdIn {
    id: i64,
}

/// Apaga um curso do KanGest que nenhuma turma tem.
pub async fn curso_apagar(st: &AppState, i: IdIn) -> AppResult<Value> {
    let s = st.exigir_perm(PERMISSAO)?;
    let mut tx = db::transacao(&st.pool).await?;
    let c = sqlx::query("SELECT nome, do_site FROM escola_cursos WHERE id = ?").bind(i.id).fetch_optional(&mut *tx).await?.ok_or(AppError::NaoEncontrado)?;
    let nome: String = c.get("nome");
    if c.get::<i64, _>("do_site") == 1 {
        return Err(do_site(&nome));
    }
    let turmas: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM turmas WHERE curso_id = ?").bind(i.id).fetch_one(&mut *tx).await?;
    if turmas > 0 {
        return Err(AppError::msg(format!("O curso {nome} tem {turmas} turma(s): desactive-o em vez de o apagar.")));
    }
    sqlx::query("DELETE FROM escola_cursos WHERE id = ?").bind(i.id).execute(&mut *tx).await?;
    auditar(&mut tx, s.id, format!("Curso {nome} apagado")).await?;
    tx.commit().await?;
    Ok(Value::Null)
}
