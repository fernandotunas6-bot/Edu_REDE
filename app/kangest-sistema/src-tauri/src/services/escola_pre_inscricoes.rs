// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

//! As pré-inscrições do site no KanGest (modo escola; docs/GESTAO-ESCOLAR.md §9). O KanGest que manda na escola do
//! site recebe-as com cada sincronização (sinc/escola.rs, `aplicar_pre_inscricoes`; migração 0086) e a secretaria vê-as
//! em Escola → Pré-inscrições do site. «Matricular» abre a matrícula com os dados já preenchidos e leva o número da
//! pré-inscrição (`escola.matricular`, `pre_inscricao`): o aluno segue para o site com ele, e lá a pré-inscrição passa a
//! «Já é aluno».
//!
//! Aqui só se lê a cópia: o estado e a nota interna mudam-se no painel do site.

use serde::Deserialize;
use serde_json::{json, Value};

use super::escola::{limpo, PERMISSAO};
use crate::db;
use crate::error::{AppError, AppResult};
use crate::state::AppState;

pub(super) const METODOS: &[&str] = &["preInscricoesSite"];

pub(super) async fn despachar(st: &AppState, metodo: &str, params: Value) -> AppResult<Value> {
    use super::p;
    match metodo {
        "preInscricoesSite" => pre_inscricoes_site(st, p(params)?).await,
        _ => Err(AppError::msg(format!("Método desconhecido: escola.{metodo}"))),
    }
}

/// O número de uma pré-inscrição do site («PI-2026-00001»), ou nada se não for um.
pub(super) fn numero_valido(s: &str) -> Option<String> {
    let s = s.trim().to_uppercase();
    let b = s.as_bytes();
    let ok = b.len() == 13
        && s.starts_with("PI-")
        && b[3..7].iter().all(u8::is_ascii_digit)
        && b[7] == b'-'
        && b[8..].iter().all(u8::is_ascii_digit);
    ok.then_some(s)
}

/// O parentesco do site (`mae`, `pai`…) como a ficha do aluno o escreve.
pub(super) fn parentesco(codigo: &str) -> &'static str {
    match codigo {
        "pai" => "Pai",
        "mae" => "Mãe",
        "tutor" => "Tutor",
        "avo" => "Avô/Avó",
        "tio" => "Tio/Tia",
        "irmao" => "Irmão/Irmã",
        "outro" => "Outro",
        _ => "Encarregado",
    }
}

#[derive(Deserialize, Default)]
pub struct ListaIn {
    /// procura no aluno, no encarregado, no telefone e no número
    #[serde(default)]
    q: Option<String>,
    /// também as que já não estão em aberto (recusadas, desistências, já alunos)
    #[serde(default)]
    todas: bool,
}

/// As pré-inscrições da cópia, as mais recentes primeiro, com os dados todos e o aluno deste KanGest que já veio de
/// cada uma (`aluno`). `recebidas` diz se este KanGest já as recebe do site (há cursor).
pub async fn pre_inscricoes_site(st: &AppState, i: ListaIn) -> AppResult<Value> {
    st.exigir_perm(PERMISSAO)?;
    let q = limpo(&i.q).map(str::to_string);
    let rows = sqlx::query(
        "SELECT p.id, p.numero, p.estado, p.criada_em, p.dados, a.id AS aluno_id, a.processo AS aluno_processo, a.nome AS aluno_nome_local
           FROM escola_pre_inscricoes_site p
           LEFT JOIN alunos a ON a.id = (SELECT x.id FROM alunos x WHERE x.pre_inscricao = p.numero ORDER BY x.id LIMIT 1)
          WHERE (?1 = 1 OR p.estado IN ('pendente', 'contactada', 'aceite'))
            AND (?2 IS NULL OR p.aluno_nome LIKE '%' || ?2 || '%' OR p.encarregado_nome LIKE '%' || ?2 || '%'
                 OR replace(p.encarregado_telefone, ' ', '') LIKE '%' || replace(?2, ' ', '') || '%' OR p.numero LIKE '%' || upper(?2) || '%')
          ORDER BY p.criada_em DESC, p.numero DESC
          LIMIT 1000",
    )
    .bind(i.todas)
    .bind(&q)
    .fetch_all(&st.pool)
    .await?;
    let lista: Vec<Value> = rows
        .iter()
        .map(|r| {
            let linha = db::row_json(r);
            let mut d: Value = linha["dados"].as_str().and_then(|t| serde_json::from_str(t).ok()).filter(Value::is_object).unwrap_or_else(|| json!({}));
            d["id"] = linha["id"].clone();
            d["numero"] = linha["numero"].clone();
            d["estado"] = linha["estado"].clone();
            d["aluno"] = match linha["aluno_id"].as_i64() {
                Some(id) => json!({ "id": id, "processo": linha["aluno_processo"], "nome": linha["aluno_nome_local"] }),
                None => Value::Null,
            };
            d
        })
        .collect();
    let por_tratar: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM escola_pre_inscricoes_site p
          WHERE p.estado IN ('pendente', 'contactada', 'aceite') AND NOT EXISTS (SELECT 1 FROM alunos a WHERE a.pre_inscricao = p.numero)",
    )
    .fetch_one(&st.pool)
    .await?;
    let recebidas: Option<i64> = sqlx::query_scalar("SELECT 1 FROM sinc_cursores WHERE nome = 'pre_inscricoes'").fetch_optional(&st.pool).await?;
    Ok(json!({ "lista": lista, "por_tratar": por_tratar, "recebidas": recebidas.is_some() }))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn o_numero_e_o_parentesco() {
        assert_eq!(numero_valido(" pi-2026-00001 ").as_deref(), Some("PI-2026-00001"));
        assert_eq!(numero_valido("PI-2026-1"), None);
        assert_eq!(numero_valido("PI-2026-000012"), None);
        assert_eq!(numero_valido("PX-2026-00001"), None);
        assert_eq!(numero_valido("PI-20a6-00001"), None);
        assert_eq!(numero_valido("PI-2026-00001é"), None);
        assert_eq!(parentesco("mae"), "Mãe");
        assert_eq!(parentesco("avo"), "Avô/Avó");
        assert_eq!(parentesco("qualquer"), "Encarregado");
    }
}
