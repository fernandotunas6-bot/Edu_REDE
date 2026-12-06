// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

//! A escola do KanGest no site (modo escola; docs/GESTAO-ESCOLAR.md §8).
//!
//! O KanGest é o sistema da administração e da gestão da escola: a secretaria matricula, a tesouraria factura as
//! propinas e recebe. O site é o da escola e o painel dos alunos, dos encarregados e dos professores. Para o painel
//! mostrar a turma, as propinas e o que falta pagar, o KanGest manda, em cada volta, no campo `escola`, até `MAX`
//! registos, por esta ordem (o site precisa do anterior para o seguinte):
//! - **ano:** os anos lectivos (o mês da primeira e da última propina, e o corrente);
//! - **turma:** a classe (pelo nome, como «7.ª classe»: o site procura-a no plano dele), a turma, o turno, a sala;
//! - **aluno:** a ficha, com o encarregado (a entidade que paga as facturas) e o parentesco;
//! - **matricula:** o aluno na turma do ano, com o desconto;
//! - **cobranca:** as facturas da escola (as propinas das avenças das matrículas e os emolumentos e multas de
//!   `escola_cobrancas`), com o total e o que falta pagar, em cêntimos. Paga-se no KanGest, com o recibo fiscal: o site
//!   só mostra.
//!
//! Só num KanGest em modo escola, e só se o posto mandar na escola do site (painel → KanGest → Postos). O que o site
//! respondeu fica em `escola_enviados` (migração 0085), com a versão (o registo como foi, em texto): um registo que mude
//! volta a seguir. `espera` (falta o aluno, a turma ou a matrícula no site) e `erro` voltam cada vez mais tarde;
//! `recusada` um dia depois. `nao_manda` (o posto não manda na escola do site) pára a escola uma hora, para não gastar a
//! fila. Automático com opção manual: «Enviar sozinho» desliga-o neste computador.

use std::collections::{HashMap, HashSet};

use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::SqlitePool;

use crate::db;
use crate::error::AppResult;
use crate::state::AppState;

/// A chave na `config` deste computador: "0" desliga.
pub const CHAVE: &str = "sinc.escola_para_o_site";
/// Registos por volta (o site aceita até 200).
pub const MAX: usize = 200;
/// A permissão da escola (services/escola.rs).
const PERMISSAO: &str = "escola";
/// Quanto pára a escola quando o posto não manda nela no site.
const PAUSA_NAO_MANDA: i64 = 3600;

/// Um registo da escola para o site: o tipo, o id local, a versão (o que vai, em texto) e o item do pedido.
#[derive(Debug, Clone)]
pub struct RegistoParaOSite {
    pub tipo: &'static str,
    pub id: i64,
    pub versao: String,
    pub item: Value,
}

async fn ligado(pool: &SqlitePool) -> bool {
    let v: Option<String> = sqlx::query_scalar("SELECT valor FROM config WHERE chave = ?").bind(CHAVE).fetch_optional(pool).await.ok().flatten();
    v.as_deref() != Some("0")
}

/// Este KanGest está em modo escola (services/modos.rs: `empresa.modo`).
async fn em_modo_escola(pool: &SqlitePool) -> bool {
    let v: Option<String> =
        sqlx::query_scalar("SELECT valor FROM config WHERE chave = 'empresa.modo'").fetch_optional(pool).await.ok().flatten();
    v.as_deref() == Some("escola")
}

/// O nome da propina de um período (AAAA-MM-DD): «Propina de setembro de 2026», como as do site.
pub fn nome_da_propina(periodo: &str) -> String {
    const MESES: [&str; 12] =
        ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    let ano = periodo.get(0..4).filter(|a| a.chars().all(|c| c.is_ascii_digit()));
    let mes = periodo.get(5..7).and_then(|m| m.parse::<usize>().ok()).filter(|m| (1..=12).contains(m));
    match (ano, mes) {
        (Some(a), Some(m)) => format!("Propina de {} de {a}", MESES[m - 1]),
        _ => "Propina".into(),
    }
}

/// Um texto da base, sem espaços à volta; nulo fica vazio.
fn texto(v: &Value) -> String {
    v.as_str().map(str::trim).unwrap_or_default().to_string()
}

/// Uma data AAAA-MM-DD do início de um texto (as datas do KanGest podem levar a hora), ou nulo.
fn data(v: &Value) -> Value {
    match v.as_str().map(str::trim).and_then(|t| t.get(0..10)) {
        Some(d) if d.as_bytes().iter().enumerate().all(|(i, c)| if i == 4 || i == 7 { *c == b'-' } else { c.is_ascii_digit() }) => json!(d),
        _ => Value::Null,
    }
}

async fn linhas(pool: &SqlitePool, sql: &str) -> AppResult<Vec<Value>> {
    let rows = sqlx::query(sql).fetch_all(pool).await?;
    Ok(rows.iter().map(db::row_json).collect())
}

/// Todos os registos da escola, já como vão para o site, por ordem: anos, turmas, alunos, matrículas, facturas.
async fn todos(pool: &SqlitePool) -> AppResult<Vec<(&'static str, i64, Value)>> {
    let mut out = Vec::new();
    for a in linhas(pool, "SELECT id, designacao, inicio, fim, corrente FROM anos_lectivos ORDER BY inicio, id").await? {
        let id = a["id"].as_i64().unwrap_or(0);
        out.push((
            "ano",
            id,
            json!({ "designacao": texto(&a["designacao"]), "inicio": data(&a["inicio"]), "fim": data(&a["fim"]),
                    "corrente": a["corrente"].as_i64() == Some(1) }),
        ));
    }
    for t in linhas(pool, "SELECT id, ano_lectivo_id, classe, turma, turno, sala, capacidade FROM turmas ORDER BY ano_lectivo_id, id").await? {
        let id = t["id"].as_i64().unwrap_or(0);
        out.push((
            "turma",
            id,
            json!({ "ano_id": t["ano_lectivo_id"], "classe": texto(&t["classe"]), "turma": texto(&t["turma"]), "turno": texto(&t["turno"]),
                    "sala": texto(&t["sala"]), "capacidade": t["capacidade"].as_i64().unwrap_or(0) }),
        ));
    }
    let alunos = linhas(
        pool,
        "SELECT a.id, a.processo, a.nome, a.sexo, a.data_nascimento, a.naturalidade, a.provincia, a.documento_numero, a.morada,
                a.telefone, a.email, a.necessidades, a.observacoes, a.estado, a.parentesco, a.pre_inscricao,
                e.id AS enc_id, e.nome AS enc_nome, e.telefone AS enc_telefone, e.email AS enc_email
           FROM alunos a LEFT JOIN entidades e ON e.id = a.encarregado_id
          ORDER BY a.id",
    )
    .await?;
    for a in alunos {
        let id = a["id"].as_i64().unwrap_or(0);
        let mut item = json!({
            "processo": texto(&a["processo"]), "nome": texto(&a["nome"]), "sexo": texto(&a["sexo"]),
            "data_nascimento": data(&a["data_nascimento"]), "naturalidade": texto(&a["naturalidade"]),
            "provincia": texto(&a["provincia"]), "documento": texto(&a["documento_numero"]), "morada": texto(&a["morada"]),
            "telefone": texto(&a["telefone"]), "email": texto(&a["email"]), "necessidades": texto(&a["necessidades"]),
            "observacoes": texto(&a["observacoes"]), "estado": texto(&a["estado"]),
        });
        // o número da pré-inscrição do site de onde veio (só quando há: os outros alunos não mudam de versão)
        let pi = texto(&a["pre_inscricao"]);
        if !pi.is_empty() {
            item["pre_inscricao"] = json!(pi);
        }
        if let Some(e) = a["enc_id"].as_i64() {
            item["encarregado"] = json!({
                "id": e, "nome": texto(&a["enc_nome"]), "telefone": texto(&a["enc_telefone"]), "email": texto(&a["enc_email"]),
                "parentesco": texto(&a["parentesco"]),
            });
        }
        out.push(("aluno", id, item));
    }
    for m in linhas(
        pool,
        "SELECT id, aluno_id, turma_id, ano_lectivo_id, data, desconto, estado FROM matriculas WHERE aluno_id IS NOT NULL ORDER BY id",
    )
    .await?
    {
        let id = m["id"].as_i64().unwrap_or(0);
        out.push((
            "matricula",
            id,
            json!({ "aluno_id": m["aluno_id"], "turma_id": m["turma_id"], "ano_id": m["ano_lectivo_id"], "data": data(&m["data"]),
                    "desconto": m["desconto"].as_f64().unwrap_or(0.0), "estado": texto(&m["estado"]) }),
        ));
    }
    // as facturas: as propinas (a avença da matrícula; se a avença passou de uma matrícula anulada para outra, a activa)
    // e os emolumentos e as multas da escola. Um documento só vai uma vez.
    let propinas = linhas(
        pool,
        "SELECT d.id, m.aluno_id, m.id AS matricula_id, d.numero_doc, x.periodo, d.total, d.valor_pendente, d.data_vencimento, d.estado,
                'propina' AS categoria, NULL AS descricao
           FROM avenca_emissoes x
           JOIN documentos d ON d.id = x.documento_id
           JOIN matriculas m ON m.id = (SELECT m2.id FROM matriculas m2 WHERE m2.avenca_id = x.avenca_id AND m2.aluno_id IS NOT NULL
                                         ORDER BY m2.estado = 'ACTIVA' DESC, m2.id DESC LIMIT 1)
          ORDER BY d.id",
    )
    .await?;
    let outras = linhas(
        pool,
        "SELECT d.id, c.aluno_id, c.matricula_id, d.numero_doc, NULL AS periodo, d.total, d.valor_pendente, d.data_vencimento, d.estado,
                lower(c.tipo) AS categoria,
                (SELECT l.descricao FROM documento_linhas l WHERE l.documento_id = d.id ORDER BY l.linha, l.id LIMIT 1) AS descricao
           FROM escola_cobrancas c JOIN documentos d ON d.id = c.documento_id
          ORDER BY d.id",
    )
    .await?;
    let mut vistos = HashSet::new();
    for c in propinas.into_iter().chain(outras) {
        let id = c["id"].as_i64().unwrap_or(0);
        if !vistos.insert(id) {
            continue;
        }
        let periodo = texto(&c["periodo"]);
        let descricao = if periodo.is_empty() { texto(&c["descricao"]) } else { nome_da_propina(&periodo) };
        out.push((
            "cobranca",
            id,
            json!({
                "aluno_id": c["aluno_id"], "matricula_id": c["matricula_id"], "categoria": texto(&c["categoria"]),
                "numero": texto(&c["numero_doc"]), "descricao": descricao,
                "mes": periodo.get(0..7).map_or(Value::Null, |m| json!(m)),
                "total": c["total"].as_i64().unwrap_or(0), "pendente": c["valor_pendente"].as_i64().unwrap_or(0),
                "vencimento": data(&c["data_vencimento"]), "anulada": texto(&c["estado"]) == "A",
            }),
        ));
    }
    Ok(out)
}

/// O que o site respondeu da última vez a cada registo: a versão, o estado e quando tentar outra vez.
async fn enviados(pool: &SqlitePool) -> AppResult<HashMap<(String, i64), (String, String, i64)>> {
    let mut m = HashMap::new();
    for (t, id, v, e, p) in
        sqlx::query_as::<_, (String, i64, String, String, i64)>("SELECT tipo, id, versao, estado, proximo_em FROM escola_enviados")
            .fetch_all(pool)
            .await?
    {
        m.insert((t, id), (v, e, p));
    }
    Ok(m)
}

/// Os registos que podem ir: os que nunca foram, os que mudaram e os que já podem tentar outra vez.
async fn escolher(pool: &SqlitePool, agora: i64, limite: usize) -> AppResult<Vec<RegistoParaOSite>> {
    let enviados = enviados(pool).await?;
    let mut out = Vec::new();
    for (tipo, id, mut item) in todos(pool).await? {
        if out.len() >= limite {
            break;
        }
        let versao = item.to_string();
        if let Some((v, estado, proximo)) = enviados.get(&(tipo.to_string(), id)) {
            if *v == versao && (estado == "feita" || *proximo > agora) {
                continue;
            }
        }
        item["tipo"] = json!(tipo);
        item["id"] = json!(id);
        out.push(RegistoParaOSite { tipo, id, versao, item });
    }
    Ok(out)
}

/// A escola parada: o site disse há menos de uma hora que este posto não manda na escola.
async fn parada(pool: &SqlitePool, agora: i64) -> AppResult<bool> {
    let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM escola_enviados WHERE estado = 'nao_manda' AND proximo_em > ?")
        .bind(agora)
        .fetch_one(pool)
        .await?;
    Ok(n > 0)
}

/// Os registos da escola desta volta (no máximo `MAX`), se este KanGest estiver em modo escola, com o envio ligado, e o
/// site não tiver dito há pouco que este posto não manda na escola.
pub async fn para_o_site(pool: &SqlitePool, agora: i64) -> AppResult<Vec<RegistoParaOSite>> {
    if !em_modo_escola(pool).await || !ligado(pool).await || parada(pool, agora).await? {
        return Ok(Vec::new());
    }
    escolher(pool, agora, MAX).await
}

/// Corta os registos ao que cabe em `bytes` (o que sobra do pedido). Os de fora ficam para a volta seguinte. Diz se
/// cortou.
pub fn caber(registos: &mut Vec<RegistoParaOSite>, bytes: usize) -> bool {
    let mut usados = 0usize;
    let mut n = 0;
    for r in registos.iter() {
        usados = usados.saturating_add(r.versao.len() + 64);
        if usados > bytes {
            break;
        }
        n += 1;
    }
    let cortou = n < registos.len();
    registos.truncate(n);
    cortou
}

/// Regista o que o site respondeu a cada registo (`escola` na resposta). Um sem resposta (um site antigo) conta como
/// erro.
pub async fn concluir(pool: &SqlitePool, enviadas: &[RegistoParaOSite], resposta: &Value, agora: i64) -> AppResult<()> {
    let mut respostas: HashMap<(&str, i64), &Value> = HashMap::new();
    for x in resposta.as_array().into_iter().flatten() {
        if let (Some(t), Some(id)) = (x["tipo"].as_str(), x["id"].as_i64()) {
            respostas.insert((t, id), x);
        }
    }
    let mut tx = pool.begin().await?;
    for r in enviadas {
        let (estado, erro) = match respostas.get(&(r.tipo, r.id)) {
            Some(x) => (x["estado"].as_str().unwrap_or("erro"), x["erro"].as_str().unwrap_or("")),
            None => ("erro", "O site não respondeu a este registo."),
        };
        let estado = match estado {
            "feita" | "espera" | "recusada" | "nao_manda" => estado,
            _ => "erro",
        };
        let antes: i64 = sqlx::query_scalar("SELECT tentativas FROM escola_enviados WHERE tipo = ? AND id = ? AND versao = ?")
            .bind(r.tipo)
            .bind(r.id)
            .bind(&r.versao)
            .fetch_optional(&mut *tx)
            .await?
            .unwrap_or(0);
        let proximo = match estado {
            "feita" => 0,
            "recusada" => agora + 24 * 3600,
            "nao_manda" => agora + PAUSA_NAO_MANDA,
            _ => super::proxima_tentativa(antes, agora),
        };
        sqlx::query(
            "INSERT INTO escola_enviados (tipo, id, versao, estado, erro, tentativas, proximo_em, em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(tipo, id) DO UPDATE SET versao = excluded.versao, estado = excluded.estado, erro = excluded.erro,
               tentativas = excluded.tentativas, proximo_em = excluded.proximo_em, em = excluded.em",
        )
        .bind(r.tipo)
        .bind(r.id)
        .bind(&r.versao)
        .bind(estado)
        .bind(erro.chars().take(300).collect::<String>())
        .bind(antes + 1)
        .bind(proximo)
        .bind(db::agora())
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

/// O cartão da escola no site: se está em modo escola e ligado, quantos registos esperam, quantos estão no site, os
/// que esperam por outro, os recusados (com o último erro) e se o site disse que este posto não manda na escola.
pub async fn estado(st: &AppState) -> AppResult<Value> {
    st.exigir_perm(PERMISSAO)?;
    let pool = &st.pool;
    let agora = super::agora_s();
    let por_enviar = if em_modo_escola(pool).await { escolher(pool, agora, usize::MAX).await?.len() } else { 0 };
    let contar = |onde: &'static str| async move {
        sqlx::query_scalar::<_, i64>(&format!("SELECT COUNT(*) FROM escola_enviados WHERE {onde}")).fetch_one(pool).await
    };
    let erro: Option<String> = sqlx::query_scalar(
        "SELECT erro FROM escola_enviados WHERE estado IN ('erro', 'recusada', 'nao_manda') AND erro <> '' ORDER BY em DESC LIMIT 1",
    )
    .fetch_optional(pool)
    .await?;
    Ok(json!({
        "modo_escola": em_modo_escola(pool).await,
        "ligado": ligado(pool).await,
        "por_enviar": por_enviar,
        "no_site": contar("estado = 'feita'").await?,
        "em_espera": contar("estado = 'espera'").await?,
        "recusados": contar("estado IN ('recusada', 'erro')").await?,
        "nao_manda": parada(pool, agora).await?,
        "ultimo_erro": erro,
    }))
}

#[derive(Deserialize)]
pub struct LigarIn {
    ligado: bool,
}

/// Liga ou desliga o envio neste computador. Ao ligar, o que esperava (recusados, erros, a pausa de «não manda») tenta
/// outra vez já na volta seguinte: é o «tentar agora» depois de ligar o posto no painel do site.
pub async fn ligar(st: &AppState, i: LigarIn) -> AppResult<Value> {
    st.exigir_perm(PERMISSAO)?;
    let mut tx = st.pool.begin().await?;
    sqlx::query("INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor")
        .bind(CHAVE)
        .bind(if i.ligado { "1" } else { "0" })
        .execute(&mut *tx)
        .await?;
    if i.ligado {
        sqlx::query("UPDATE escola_enviados SET proximo_em = 0 WHERE estado <> 'feita'").execute(&mut *tx).await?;
    }
    tx.commit().await?;
    estado(st).await
}

// ------------------------------------------------------------------ as pré-inscrições do site (a cópia)

/// Uma pré-inscrição nova para o aviso: o número, o aluno e a classe.
#[derive(Debug, Clone, PartialEq)]
pub struct PreInscricaoNova {
    pub numero: String,
    pub aluno: String,
    pub classe: String,
}

/// Aplica as pré-inscrições das novidades (`pre_inscricoes` na resposta do site, só para o posto que manda na escola;
/// migração 0086): as novas e as alteradas entram, as apagadas no site saem, e o cursor fica guardado, tudo numa
/// transacção. Devolve as que chegaram agora por tratar (para o aviso) e quantas mudaram. Sem a lista (um site antigo,
/// ou um posto que não manda na escola), não toca em nada.
pub async fn aplicar_pre_inscricoes(pool: &SqlitePool, novidades: &Value) -> AppResult<(Vec<PreInscricaoNova>, usize)> {
    let Some(lista) = novidades["pre_inscricoes"].as_array() else { return Ok((Vec::new(), 0)) };
    let mut tx = pool.begin().await?;
    let mut novas = Vec::new();
    let mut mudaram = 0;
    for p in lista {
        let Some(id) = p["id"].as_str().filter(|i| !i.is_empty() && i.len() <= 64) else { continue };
        if p["apagada"].as_bool() == Some(true) {
            mudaram += sqlx::query("DELETE FROM escola_pre_inscricoes_site WHERE id = ?").bind(id).execute(&mut *tx).await?.rows_affected() as usize;
            continue;
        }
        let numero = texto(&p["numero"]);
        let estado = texto(&p["estado"]);
        if numero.is_empty() || estado.is_empty() {
            continue;
        }
        let existia: Option<i64> = sqlx::query_scalar("SELECT 1 FROM escola_pre_inscricoes_site WHERE id = ?").bind(id).fetch_optional(&mut *tx).await?;
        sqlx::query(
            "INSERT INTO escola_pre_inscricoes_site (id, numero, estado, criada_em, actualizada_em, aluno_nome, classe, encarregado_nome, encarregado_telefone, dados)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET numero = excluded.numero, estado = excluded.estado, criada_em = excluded.criada_em,
               actualizada_em = excluded.actualizada_em, aluno_nome = excluded.aluno_nome, classe = excluded.classe,
               encarregado_nome = excluded.encarregado_nome, encarregado_telefone = excluded.encarregado_telefone, dados = excluded.dados",
        )
        .bind(id)
        .bind(&numero)
        .bind(&estado)
        .bind(texto(&p["criada_em"]))
        .bind(texto(&p["actualizada_em"]))
        .bind(texto(&p["aluno_nome"]))
        .bind(texto(&p["classe"]))
        .bind(texto(&p["encarregado_nome"]))
        .bind(texto(&p["encarregado_telefone"]))
        .bind(p.to_string())
        .execute(&mut *tx)
        .await?;
        mudaram += 1;
        if existia.is_none() && matches!(estado.as_str(), "pendente" | "contactada" | "aceite") {
            novas.push(PreInscricaoNova { numero, aluno: texto(&p["aluno_nome"]), classe: texto(&p["classe"]) });
        }
    }
    let cursor = &novidades["cursores"]["pre_inscricoes"];
    if cursor.is_object() {
        sqlx::query("INSERT INTO sinc_cursores (nome, valor) VALUES ('pre_inscricoes', ?) ON CONFLICT(nome) DO UPDATE SET valor = excluded.valor")
            .bind(cursor.to_string())
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok((novas, mudaram))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn o_nome_da_propina() {
        assert_eq!(nome_da_propina("2026-09-01"), "Propina de setembro de 2026");
        assert_eq!(nome_da_propina("2027-03-01"), "Propina de março de 2027");
        assert_eq!(nome_da_propina("2027-13-01"), "Propina");
        assert_eq!(nome_da_propina(""), "Propina");
    }

    #[test]
    fn as_datas_e_o_corte_do_pedido() {
        assert_eq!(data(&json!("2026-09-10 08:00:00")), json!("2026-09-10"));
        assert_eq!(data(&json!("10/09/2026")), Value::Null);
        assert_eq!(data(&Value::Null), Value::Null);
        let r = |n: usize| RegistoParaOSite { tipo: "ano", id: n as i64, versao: "x".repeat(100), item: Value::Null };
        let mut v: Vec<_> = (0..10).map(r).collect();
        assert!(caber(&mut v, 3 * 164 + 10));
        assert_eq!(v.len(), 3);
        assert!(!caber(&mut v, usize::MAX));
        assert_eq!(v.len(), 3);
    }

    async fn base(nome: &str) -> (SqlitePool, std::path::PathBuf) {
        let d = std::env::temp_dir().join(format!("kangest-escola-{nome}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let pool = crate::db::abrir(&d.join("kigest.db")).await.unwrap();
        (pool, d)
    }

    async fn exec(pool: &SqlitePool, sql: &str) {
        sqlx::query(sql).execute(pool).await.unwrap_or_else(|e| panic!("{sql}: {e}"));
    }

    #[tokio::test]
    async fn a_escola_segue_por_ordem_e_so_o_que_mudou_volta() {
        let (pool, d) = base("ordem").await;
        // fora do modo escola, nada segue
        assert!(para_o_site(&pool, 0).await.unwrap().is_empty());
        exec(&pool, "INSERT INTO config (chave, valor) VALUES ('empresa.modo', 'escola') ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").await;
        assert!(para_o_site(&pool, 0).await.unwrap().is_empty(), "sem registos, nada");

        exec(&pool, "INSERT INTO entidades (id, nome, telefone, email) VALUES (50, 'Maria Ngola', '923 456 789', 'maria@familia.ao')").await;
        exec(&pool, "INSERT INTO anos_lectivos (id, designacao, inicio, fim, corrente) VALUES (1, '2026/2027', '2026-09-01', '2027-07-01', 1)").await;
        exec(&pool, "INSERT INTO turmas (id, ano_lectivo_id, classe, turma, turno, sala, capacidade) VALUES (10, 1, '7.ª classe', 'A', 'Manhã', 'Sala 3', 35)").await;
        exec(
            &pool,
            "INSERT INTO alunos (id, processo, nome, sexo, data_nascimento, encarregado_id, parentesco, documento_numero)
             VALUES (100, '2026/0001', 'Pedro Ngola', 'M', '2013-04-02', 50, 'Mãe', '000123456HO045')",
        )
        .await;
        exec(&pool, "INSERT INTO alunos (id, processo, nome) VALUES (101, '2026/0002', 'Rita Lukeny')").await;
        exec(
            &pool,
            "INSERT INTO matriculas (id, entidade_id, aluno_id, turma_id, ano_lectivo_id, data, desconto, estado)
             VALUES (1000, 50, 100, 10, 1, '2026-08-20 10:00:00', 10, 'ACTIVA')",
        )
        .await;

        let regs = para_o_site(&pool, 0).await.unwrap();
        let tipos: Vec<_> = regs.iter().map(|r| r.tipo).collect();
        assert_eq!(tipos, ["ano", "turma", "aluno", "aluno", "matricula"]);
        let pedro = &regs[2].item;
        assert_eq!(pedro["processo"], "2026/0001");
        assert_eq!(pedro["documento"], "000123456HO045");
        assert_eq!(pedro["encarregado"], json!({ "id": 50, "nome": "Maria Ngola", "telefone": "923 456 789", "email": "maria@familia.ao", "parentesco": "Mãe" }));
        assert!(regs[3].item.get("encarregado").is_none(), "sem encarregado, sem o campo");
        assert!(pedro.get("pre_inscricao").is_none(), "sem pré-inscrição do site, sem o campo (a versão não muda)");
        assert_eq!(regs[4].item["data"], "2026-08-20");
        assert_eq!(regs[4].item["desconto"], 10.0);
        assert_eq!(regs[0].item["corrente"], true);

        // o site responde: feita, espera e recusada
        let resposta = json!([
            { "tipo": "ano", "id": 1, "estado": "feita" },
            { "tipo": "turma", "id": 10, "estado": "feita" },
            { "tipo": "aluno", "id": 100, "estado": "feita" },
            { "tipo": "aluno", "id": 101, "estado": "recusada", "erro": "N.º de processo inválido." },
            { "tipo": "matricula", "id": 1000, "estado": "espera", "erro": "A turma ainda não chegou ao site." },
        ]);
        concluir(&pool, &regs, &resposta, 1000).await.unwrap();
        // logo a seguir, nada (a espera tenta daqui a um minuto, a recusada daqui a um dia)
        assert!(para_o_site(&pool, 1001).await.unwrap().is_empty());
        let r = para_o_site(&pool, 1000 + 61).await.unwrap();
        assert_eq!(r.iter().map(|r| (r.tipo, r.id)).collect::<Vec<_>>(), [("matricula", 1000)]);
        // um aluno que muda volta já, mesmo recusado
        exec(&pool, "UPDATE alunos SET processo = '2026/0003' WHERE id = 101").await;
        let r = para_o_site(&pool, 1001).await.unwrap();
        assert_eq!(r.iter().map(|r| (r.tipo, r.id)).collect::<Vec<_>>(), [("aluno", 101)]);
        pool.close().await;
        let _ = std::fs::remove_dir_all(&d);
    }

    #[tokio::test]
    async fn as_facturas_da_escola_e_a_pausa_de_nao_mandar() {
        let (pool, d) = base("facturas").await;
        exec(&pool, "INSERT INTO config (chave, valor) VALUES ('empresa.modo', 'escola') ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").await;
        exec(&pool, "INSERT INTO entidades (id, nome) VALUES (50, 'Maria Ngola')").await;
        exec(&pool, "INSERT INTO utilizadores (id, nome, login, senha_hash, perfil) VALUES (1, 'Admin', 'admin', 'x', 'ADMIN')").await;
        exec(&pool, "INSERT INTO anos_lectivos (id, designacao, inicio, fim) VALUES (1, '2026/2027', '2026-09-01', '2027-07-01')").await;
        exec(&pool, "INSERT INTO turmas (id, ano_lectivo_id, classe) VALUES (10, 1, '7.ª classe')").await;
        exec(&pool, "INSERT INTO alunos (id, processo, nome, encarregado_id) VALUES (100, '2026/0001', 'Pedro Ngola', 50)").await;
        exec(&pool, "INSERT INTO avencas (id, entidade_id, descricao, periodicidade, proxima) VALUES (7, 50, 'Propina', 'MENSAL', '2026-10-01')")
            .await;
        exec(
            &pool,
            "INSERT INTO matriculas (id, entidade_id, aluno_id, turma_id, ano_lectivo_id, data, avenca_id) VALUES (1000, 50, 100, 10, 1, '2026-08-20', 7)",
        )
        .await;
        let doc = |id: i64, numero: &str, total: i64, pendente: i64, estado: &str| {
            format!(
                "INSERT INTO documentos (id, tipo_codigo, serie, numero, numero_doc, data_emissao, data_hora, data_vencimento, entidade_id,
                                         entidade_nome, entidade_nif, utilizador_id, estado, total, valor_pendente)
                 VALUES ({id}, 'FT', 'A', {id}, '{numero}', '2026-09-01', '2026-09-01T08:00:00', '2026-09-10 00:00:00', 50,
                         'Maria Ngola', '999999999', 1, '{estado}', {total}, {pendente})"
            )
        };
        exec(&pool, &doc(70, "FT A/12", 1500000, 500000, "N")).await;
        exec(&pool, &doc(71, "FT A/13", 300000, 0, "N")).await;
        exec(&pool, &doc(72, "FT A/14", 100000, 100000, "A")).await;
        exec(&pool, "INSERT INTO avenca_emissoes (avenca_id, periodo, documento_id) VALUES (7, '2026-09-01', 70)").await;
        exec(&pool, "INSERT INTO escola_cobrancas (aluno_id, matricula_id, documento_id, tipo) VALUES (100, NULL, 71, 'EMOLUMENTO')").await;
        exec(&pool, "INSERT INTO escola_cobrancas (aluno_id, matricula_id, documento_id, tipo) VALUES (100, 1000, 72, 'MULTA')").await;

        let regs = para_o_site(&pool, 0).await.unwrap();
        let f: HashMap<i64, &Value> = regs.iter().filter(|r| r.tipo == "cobranca").map(|r| (r.id, &r.item)).collect();
        assert_eq!(f.len(), 3);
        assert_eq!(
            (f[&70]["categoria"].as_str(), f[&70]["mes"].as_str(), f[&70]["descricao"].as_str(), f[&70]["matricula_id"].as_i64()),
            (Some("propina"), Some("2026-09"), Some("Propina de setembro de 2026"), Some(1000))
        );
        assert_eq!((f[&70]["total"].as_i64(), f[&70]["pendente"].as_i64(), f[&70]["numero"].as_str()), (Some(1500000), Some(500000), Some("FT A/12")));
        assert_eq!((f[&71]["categoria"].as_str(), f[&71]["matricula_id"].is_null(), f[&71]["anulada"].as_bool()), (Some("emolumento"), true, Some(false)));
        assert_eq!((f[&72]["categoria"].as_str(), f[&72]["anulada"].as_bool()), (Some("multa"), Some(true)));

        // o posto não manda na escola do site: a escola pára uma hora; ligar outra vez tenta já
        let resposta: Vec<Value> =
            regs.iter().map(|r| json!({ "tipo": r.tipo, "id": r.id, "estado": "nao_manda", "erro": "Este KanGest não manda na escola do site." })).collect();
        concluir(&pool, &regs, &json!(resposta), 5000).await.unwrap();
        assert!(para_o_site(&pool, 5000 + 60).await.unwrap().is_empty());
        assert_eq!(para_o_site(&pool, 5000 + PAUSA_NAO_MANDA + 1).await.unwrap().len(), regs.len());
        // um site antigo, sem `escola` na resposta: erro, e tenta outra vez mais tarde
        concluir(&pool, &regs, &Value::Null, 9000 + PAUSA_NAO_MANDA).await.unwrap();
        let (estado, erro): (String, String) =
            sqlx::query_as("SELECT estado, erro FROM escola_enviados WHERE tipo = 'cobranca' AND id = 70").fetch_one(&pool).await.unwrap();
        assert_eq!((estado.as_str(), erro.as_str()), ("erro", "O site não respondeu a este registo."));
        // desligado neste computador: nada
        exec(&pool, "INSERT INTO config (chave, valor) VALUES ('sinc.escola_para_o_site', '0')").await;
        assert!(para_o_site(&pool, i64::MAX).await.unwrap().is_empty());
        pool.close().await;
        let _ = std::fs::remove_dir_all(&d);
    }

    #[tokio::test]
    async fn as_pre_inscricoes_do_site_ficam_na_copia() {
        let (pool, d) = base("pre-inscricoes").await;
        let pi = |id: &str, numero: &str, estado: &str, em: &str| {
            json!({ "id": id, "numero": numero, "estado": estado, "criada_em": "2026-12-01T10:00:00Z", "actualizada_em": em,
                    "aluno_nome": format!("Aluno {numero}"), "classe": "7.ª classe", "encarregado_nome": "Maria Ngola",
                    "encarregado_telefone": "+244 923 456 789", "necessidades_especiais": "Asma." })
        };
        // sem a lista (um site antigo, ou um posto que não manda na escola), nada muda
        assert_eq!(aplicar_pre_inscricoes(&pool, &json!({ "encomendas": [] })).await.unwrap(), (Vec::new(), 0));
        let n = json!({
            "pre_inscricoes": [pi("a", "PI-2026-00001", "pendente", "2026-12-01T10:00:00Z"), pi("b", "PI-2026-00002", "recusada", "2026-12-01T11:00:00Z"),
                               { "id": "", "numero": "PI-2026-00003", "estado": "pendente" }, { "id": "c", "numero": "", "estado": "pendente" }],
            "cursores": { "pre_inscricoes": { "em": "2026-12-01T11:00:00Z", "id": "b" } },
        });
        let (novas, mudaram) = aplicar_pre_inscricoes(&pool, &n).await.unwrap();
        assert_eq!(mudaram, 2, "as que não têm id ou número ficam de fora");
        assert_eq!(novas, [PreInscricaoNova { numero: "PI-2026-00001".into(), aluno: "Aluno PI-2026-00001".into(), classe: "7.ª classe".into() }], "só as em aberto avisam");
        let cursor: String = sqlx::query_scalar("SELECT valor FROM sinc_cursores WHERE nome = 'pre_inscricoes'").fetch_one(&pool).await.unwrap();
        assert_eq!(serde_json::from_str::<Value>(&cursor).unwrap()["id"], "b");
        let dados: String = sqlx::query_scalar("SELECT dados FROM escola_pre_inscricoes_site WHERE id = 'a'").fetch_one(&pool).await.unwrap();
        assert_eq!(serde_json::from_str::<Value>(&dados).unwrap()["necessidades_especiais"], "Asma.", "os dados todos, como vieram");

        // outra volta: a primeira mudou (não avisa outra vez), a segunda foi apagada no site
        let n = json!({
            "pre_inscricoes": [pi("a", "PI-2026-00001", "contactada", "2026-12-02T09:00:00Z"), { "id": "b", "apagada": true }],
            "cursores": { "pre_inscricoes": { "em": "2026-12-02T09:00:00Z", "id": "b" } },
        });
        let (novas, mudaram) = aplicar_pre_inscricoes(&pool, &n).await.unwrap();
        assert!(novas.is_empty(), "uma que já estava na cópia não avisa outra vez");
        assert_eq!(mudaram, 2);
        let linhas: Vec<(String, String)> = sqlx::query_as("SELECT id, estado FROM escola_pre_inscricoes_site ORDER BY id").fetch_all(&pool).await.unwrap();
        assert_eq!(linhas, [("a".to_string(), "contactada".to_string())], "a apagada no site sai da cópia");

        // sem cursor na resposta (um erro no site), o que havia fica
        aplicar_pre_inscricoes(&pool, &json!({ "pre_inscricoes": [] })).await.unwrap();
        let cursor: String = sqlx::query_scalar("SELECT valor FROM sinc_cursores WHERE nome = 'pre_inscricoes'").fetch_one(&pool).await.unwrap();
        assert!(cursor.contains("2026-12-02"), "{cursor}");
        // ao desligar o posto, a cópia vai com o resto
        super::super::loja::apagar(&pool).await.unwrap();
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM escola_pre_inscricoes_site").fetch_one(&pool).await.unwrap();
        assert_eq!(n, 0);
        pool.close().await;
        let _ = std::fs::remove_dir_all(&d);
    }
}
