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
//!   só mostra;
//! - **recibo:** os recibos dessas facturas (os RC, com o que pagaram de cada uma, e as facturas-recibo FR, que são o
//!   seu próprio recibo), com a forma de pagamento e, se for o caso, a anulação. No site ficam um por aluno (os irmãos
//!   pagos no mesmo recibo têm o mesmo número), para o encarregado e a tesouraria os verem.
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
    for t in linhas(
        pool,
        "SELECT t.id, t.ano_lectivo_id, t.classe, t.turma, t.turno, t.sala, t.capacidade, c.nome AS curso
           FROM turmas t LEFT JOIN escola_cursos c ON c.id = t.curso_id ORDER BY t.ano_lectivo_id, t.id",
    )
    .await?
    {
        let id = t["id"].as_i64().unwrap_or(0);
        let mut item = json!({ "ano_id": t["ano_lectivo_id"], "classe": texto(&t["classe"]), "turma": texto(&t["turma"]), "turno": texto(&t["turno"]),
                               "sala": texto(&t["sala"]), "capacidade": t["capacidade"].as_i64().unwrap_or(0) });
        // o curso (migração 0088): só nas turmas do II ciclo, ou nas que o têm (vazio tira-o no site; as outras turmas não
        // mudam de versão)
        let curso = texto(&t["curso"]);
        if !curso.is_empty() || do_ii_ciclo(&texto(&t["classe"])) {
            item["curso"] = json!(curso);
        }
        out.push(("turma", id, item));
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
    out.extend(recibos(pool, &vistos).await?);
    Ok(out)
}

/// A forma de pagamento do site para o modo do KanGest (`modos_pagamento`).
fn metodo_do_site(modo: &str) -> &'static str {
    match modo {
        "NU" => "numerario",
        "TB" => "transferencia",
        "MB" => "multicaixa",
        "CC" | "CD" => "tpa",
        _ => "outro",
    }
}

/// Os recibos das facturas da escola (`facturas`: as que seguem como `cobranca`): os RC, com as facturas da escola que
/// pagaram (`recibo_documentos`), e as facturas-recibo (FR), que pagam a própria factura. A forma é a do maior
/// pagamento. Um recibo sem nenhuma factura da escola não vai.
async fn recibos(pool: &SqlitePool, facturas: &HashSet<i64>) -> AppResult<Vec<(&'static str, i64, Value)>> {
    const DA_ESCOLA: &str = "(SELECT documento_id FROM escola_cobrancas UNION SELECT documento_id FROM avenca_emissoes WHERE documento_id IS NOT NULL)";
    const MODO: &str = "(SELECT p.modo_codigo FROM documento_pagamentos p WHERE p.documento_id = r.id ORDER BY p.valor DESC, p.id LIMIT 1)";
    let mut por_recibo: std::collections::BTreeMap<i64, (Value, Vec<Value>)> = std::collections::BTreeMap::new();
    let linhas_rc = linhas(
        pool,
        &format!(
            "SELECT r.id, r.numero_doc, r.data_hora, r.estado, r.motivo_anulacao, {MODO} AS modo, rd.documento_id, rd.valor
               FROM recibo_documentos rd JOIN documentos r ON r.id = rd.recibo_id
              WHERE r.tipo_codigo = 'RC' AND rd.documento_id IN {DA_ESCOLA}
              ORDER BY r.id, rd.id"
        ),
    )
    .await?;
    let frs = linhas(
        pool,
        &format!(
            "SELECT r.id, r.numero_doc, r.data_hora, r.estado, r.motivo_anulacao, {MODO} AS modo, r.id AS documento_id, r.total AS valor
               FROM documentos r WHERE r.tipo_codigo = 'FR' AND r.id IN {DA_ESCOLA} ORDER BY r.id"
        ),
    )
    .await?;
    for l in linhas_rc.into_iter().chain(frs) {
        let (Some(id), Some(factura), Some(valor)) = (l["id"].as_i64(), l["documento_id"].as_i64(), l["valor"].as_i64()) else { continue };
        if !facturas.contains(&factura) || valor <= 0 {
            continue;
        }
        let r = por_recibo.entry(id).or_insert_with(|| {
            let anulado = texto(&l["estado"]) == "A";
            let mut cabeca = json!({
                "numero": texto(&l["numero_doc"]), "data": texto(&l["data_hora"]), "metodo": metodo_do_site(&texto(&l["modo"])), "anulado": anulado,
            });
            if anulado {
                cabeca["motivo"] = json!(texto(&l["motivo_anulacao"]).chars().take(300).collect::<String>());
            }
            (cabeca, Vec::new())
        });
        r.1.push(json!({ "cobranca_id": factura, "valor": valor }));
    }
    Ok(por_recibo
        .into_iter()
        .map(|(id, (mut cabeca, linhas))| {
            cabeca["linhas"] = json!(linhas);
            ("recibo", id, cabeca)
        })
        .collect())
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

// ------------------------------------------------------------------ as notas, os exames e as faltas do site

/// O que se aplicou de uma volta do fluxo pedagógico: as matrículas actualizadas e as que este KanGest não tem.
#[derive(Debug, Default, PartialEq)]
pub struct PedagogicoAplicado {
    pub matriculas: usize,
    pub sem_matricula: usize,
}

/// Uma nota do site: um número de 0 a 20 com duas casas, ou nada.
fn nota_do_site(v: &Value) -> Option<f64> {
    v.as_f64().filter(|n| n.is_finite() && (0.0..=20.0).contains(n)).map(|n| (n * 100.0).round() / 100.0)
}

/// A disciplina do site neste KanGest: pelo nome, depois pela sigla; sem nenhuma, cria-se. Fica no plano da turma (com
/// o exame e a «nuclear» do site), se ainda lá não estava.
async fn disciplina_do_site(c: &mut sqlx::SqliteConnection, turma: i64, d: &Value) -> AppResult<Option<i64>> {
    let nome = texto(&d["nome"]);
    if nome.is_empty() || nome.chars().count() > 80 {
        return Ok(None);
    }
    let sigla: String = texto(&d["sigla"]).chars().take(12).collect();
    let mut id: Option<i64> = sqlx::query_scalar("SELECT id FROM disciplinas WHERE nome = ? COLLATE NOCASE").bind(&nome).fetch_optional(&mut *c).await?;
    if id.is_none() && !sigla.is_empty() {
        id = sqlx::query_scalar("SELECT id FROM disciplinas WHERE sigla <> '' AND upper(sigla) = upper(?) ORDER BY ativo DESC, id LIMIT 1")
            .bind(&sigla)
            .fetch_optional(&mut *c)
            .await?;
    }
    let id = match id {
        Some(id) => id,
        None => sqlx::query("INSERT INTO disciplinas (nome, sigla, ordem) VALUES (?, ?, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM disciplinas))")
            .bind(&nome)
            .bind(&sigla)
            .execute(&mut *c)
            .await?
            .last_insert_rowid(),
    };
    sqlx::query("INSERT OR IGNORE INTO turma_disciplinas (turma_id, disciplina_id, exame, obrigatoria_positiva) VALUES (?, ?, ?, ?)")
        .bind(turma)
        .bind(id)
        .bind(d["com_exame"].as_bool().unwrap_or(false))
        .bind(d["nuclear"].as_bool().unwrap_or(false))
        .execute(&mut *c)
        .await?;
    Ok(Some(id))
}

/// Aplica a fotografia de uma matrícula: as notas, os exames e as faltas do site passam a ser estas (as que saíram do
/// site saem daqui); as lançadas no KanGest ficam, a não ser que o site mande a mesma.
async fn aplicar_matricula(c: &mut sqlx::SqliteConnection, matricula: i64, turma: i64, f: &Value) -> AppResult<()> {
    let mut disc: HashMap<String, i64> = HashMap::new();
    for d in f["disciplinas"].as_array().into_iter().flatten() {
        if let Some(id) = disciplina_do_site(c, turma, d).await? {
            disc.insert(texto(&d["nome"]).to_lowercase(), id);
        }
    }
    let da = |v: &Value| disc.get(&texto(&v["disciplina"]).to_lowercase()).copied();

    // as notas de cada trimestre
    let mut notas = HashSet::new();
    for n in f["notas"].as_array().into_iter().flatten() {
        let (Some(d), Some(t)) = (da(n), n["trimestre"].as_i64().filter(|t| (1..=3).contains(t))) else { continue };
        let (mac, npp, npt) = (nota_do_site(&n["mac"]), nota_do_site(&n["npp"]), nota_do_site(&n["npt"]));
        if mac.is_none() && npp.is_none() && npt.is_none() {
            continue;
        }
        sqlx::query(
            "INSERT INTO avaliacoes (matricula_id, disciplina_id, trimestre, mac, npp, npt, do_site) VALUES (?, ?, ?, ?, ?, ?, 1)
             ON CONFLICT(matricula_id, disciplina_id, trimestre) DO UPDATE SET mac = excluded.mac, npp = excluded.npp, npt = excluded.npt,
               do_site = 1, utilizador_id = NULL, alterado_em = datetime('now','localtime')",
        )
        .bind(matricula)
        .bind(d)
        .bind(t)
        .bind(mac)
        .bind(npp)
        .bind(npt)
        .execute(&mut *c)
        .await?;
        notas.insert((d, t));
    }
    let antes: Vec<(i64, i64)> = sqlx::query_as("SELECT disciplina_id, trimestre FROM avaliacoes WHERE matricula_id = ? AND do_site = 1").bind(matricula).fetch_all(&mut *c).await?;
    for (d, t) in antes.into_iter().filter(|k| !notas.contains(k)) {
        sqlx::query("DELETE FROM avaliacoes WHERE matricula_id = ? AND disciplina_id = ? AND trimestre = ? AND do_site = 1").bind(matricula).bind(d).bind(t).execute(&mut *c).await?;
    }

    // os exames (o recurso vem à parte, a seguir; um recurso lançado no KanGest fica)
    let mut exames = HashSet::new();
    for e in f["exames"].as_array().into_iter().flatten() {
        let (Some(d), Some(nota)) = (da(e), nota_do_site(&e["nota"])) else { continue };
        sqlx::query(
            "INSERT INTO exames (matricula_id, disciplina_id, nota, do_site) VALUES (?, ?, ?, 1)
             ON CONFLICT(matricula_id, disciplina_id) DO UPDATE SET nota = excluded.nota, do_site = 1, alterado_em = datetime('now','localtime')",
        )
        .bind(matricula)
        .bind(d)
        .bind(nota)
        .execute(&mut *c)
        .await?;
        exames.insert(d);
    }
    let antes: Vec<i64> = sqlx::query_scalar("SELECT disciplina_id FROM exames WHERE matricula_id = ? AND do_site = 1").bind(matricula).fetch_all(&mut *c).await?;
    for d in antes.into_iter().filter(|d| !exames.contains(d)) {
        sqlx::query("DELETE FROM exames WHERE matricula_id = ? AND disciplina_id = ? AND do_site = 1 AND recurso IS NULL").bind(matricula).bind(d).execute(&mut *c).await?;
        sqlx::query("UPDATE exames SET nota = NULL, do_site = 0 WHERE matricula_id = ? AND disciplina_id = ? AND do_site = 1").bind(matricula).bind(d).execute(&mut *c).await?;
    }

    // os recursos do site (migração 0088): ficam no lugar dos daqui, e saem daqui quando saem de lá. Um site antigo não
    // manda a lista: os recursos ficam como estão.
    if let Some(lista) = f["recursos"].as_array() {
        let mut recursos = HashSet::new();
        for x in lista {
            let (Some(d), Some(nota)) = (da(x), nota_do_site(&x["nota"])) else { continue };
            sqlx::query(
                "INSERT INTO exames (matricula_id, disciplina_id, recurso, recurso_do_site) VALUES (?, ?, ?, 1)
                 ON CONFLICT(matricula_id, disciplina_id) DO UPDATE SET recurso = excluded.recurso, recurso_do_site = 1, alterado_em = datetime('now','localtime')",
            )
            .bind(matricula)
            .bind(d)
            .bind(nota)
            .execute(&mut *c)
            .await?;
            recursos.insert(d);
        }
        let antes: Vec<i64> = sqlx::query_scalar("SELECT disciplina_id FROM exames WHERE matricula_id = ? AND recurso_do_site = 1").bind(matricula).fetch_all(&mut *c).await?;
        for d in antes.into_iter().filter(|d| !recursos.contains(d)) {
            sqlx::query("DELETE FROM exames WHERE matricula_id = ? AND disciplina_id = ? AND recurso_do_site = 1 AND nota IS NULL").bind(matricula).bind(d).execute(&mut *c).await?;
            sqlx::query("UPDATE exames SET recurso = NULL, recurso_do_site = 0 WHERE matricula_id = ? AND disciplina_id = ? AND recurso_do_site = 1").bind(matricula).bind(d).execute(&mut *c).await?;
        }
    }

    // as faltas, por disciplina e dia, com os tempos
    let mut faltas = HashSet::new();
    for x in f["faltas"].as_array().into_iter().flatten() {
        let Some(d) = da(x) else { continue };
        let Some(dia) = data(&x["data"]).as_str().map(str::to_string) else { continue };
        let tipo = match texto(&x["tipo"]).as_str() {
            "JUSTIFICADA" => "JUSTIFICADA",
            _ => "INJUSTIFICADA",
        };
        let tempos = x["tempos"].as_i64().unwrap_or(1).clamp(1, 12);
        let motivo: String = texto(&x["motivo"]).chars().take(300).collect();
        sqlx::query("DELETE FROM faltas WHERE matricula_id = ? AND COALESCE(disciplina_id, 0) = ? AND data = ?").bind(matricula).bind(d).bind(&dia).execute(&mut *c).await?;
        sqlx::query("INSERT INTO faltas (matricula_id, disciplina_id, data, tipo, motivo, tempos, do_site) VALUES (?, ?, ?, ?, ?, ?, 1)")
            .bind(matricula)
            .bind(d)
            .bind(&dia)
            .bind(tipo)
            .bind((!motivo.is_empty()).then_some(&motivo))
            .bind(tempos)
            .execute(&mut *c)
            .await?;
        faltas.insert((d, dia));
    }
    let antes: Vec<(i64, i64, String)> =
        sqlx::query_as("SELECT id, COALESCE(disciplina_id, 0), data FROM faltas WHERE matricula_id = ? AND do_site = 1").bind(matricula).fetch_all(&mut *c).await?;
    for (id, d, dia) in antes {
        if !faltas.contains(&(d, dia)) {
            sqlx::query("DELETE FROM faltas WHERE id = ?").bind(id).execute(&mut *c).await?;
        }
    }
    Ok(())
}

/// Aplica as notas, os exames e as faltas do site (`pedagogico` nas novidades, só para o posto que manda na escola;
/// migração 0087): por matrícula deste KanGest, a fotografia completa do que o site tem. Uma matrícula que este KanGest
/// já não tem fica de fora. O cursor fica guardado, tudo numa transacção. Sem a lista (um site antigo), não toca em nada.
pub async fn aplicar_pedagogico(pool: &SqlitePool, novidades: &Value) -> AppResult<PedagogicoAplicado> {
    let Some(lista) = novidades["pedagogico"].as_array() else { return Ok(PedagogicoAplicado::default()) };
    let mut tx = pool.begin().await?;
    let mut r = PedagogicoAplicado::default();
    for f in lista {
        let Some(matricula) = f["matricula"].as_i64() else { continue };
        let turma: Option<i64> = sqlx::query_scalar("SELECT turma_id FROM matriculas WHERE id = ?").bind(matricula).fetch_optional(&mut *tx).await?;
        let Some(turma) = turma else {
            r.sem_matricula += 1;
            continue;
        };
        aplicar_matricula(&mut tx, matricula, turma, f).await?;
        r.matriculas += 1;
    }
    let cursor = &novidades["cursores"]["pedagogico"];
    if cursor.is_object() {
        sqlx::query("INSERT INTO sinc_cursores (nome, valor) VALUES ('pedagogico', ?) ON CONFLICT(nome) DO UPDATE SET valor = excluded.valor")
            .bind(cursor.to_string())
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(r)
}

/// O que a fotografia académica do site mudou.
#[derive(Debug, Default)]
pub struct AcademicoAplicado {
    pub cursos: usize,
    pub classes: usize,
    pub salas: usize,
}

/// Uma classe do II ciclo (10.ª à 13.ª): a que tem curso.
fn do_ii_ciclo(classe: &str) -> bool {
    let digitos: String = classe.trim().chars().take_while(char::is_ascii_digit).collect();
    digitos.parse::<i64>().is_ok_and(|n| n >= 10)
}

/// Um número do site (o jsonb manda os `numeric` como números), dentro dos limites; ou o de omissão.
fn numero_entre(v: &Value, min: f64, max: f64, omissao: f64) -> f64 {
    v.as_f64().filter(|n| n.is_finite() && (min..=max).contains(n)).unwrap_or(omissao)
}

/// Aplica a fotografia académica do site (`academico` nas novidades, só para o posto que manda na escola; migração
/// 0088): os cursos do ensino médio e as regras de avaliação de cada classe. A fotografia é completa: os cursos do site
/// que lá já não estão saem daqui (as turmas que os tinham ficam sem curso) e as regras passam a ser estas. Um curso do
/// KanGest com o nome de um do site passa a ser o do site. Com a lista vazia (o site não mudou desde a versão do
/// cursor), ou sem ela (um site antigo), não toca em nada. Tudo numa transacção, com o cursor.
pub async fn aplicar_academico(pool: &SqlitePool, novidades: &Value) -> AppResult<AcademicoAplicado> {
    let Some(f) = novidades["academico"].as_array().and_then(|l| l.last()) else { return Ok(AcademicoAplicado::default()) };
    let mut tx = pool.begin().await?;
    let mut r = AcademicoAplicado::default();
    if let Some(cursos) = f["cursos"].as_array() {
        let mut nomes = HashSet::new();
        for (i, cu) in cursos.iter().enumerate() {
            let nome = texto(&cu["nome"]);
            if nome.is_empty() || nome.chars().count() > 120 || !nomes.insert(nome.to_lowercase()) {
                continue;
            }
            let tipo = match texto(&cu["tipo"]).as_str() {
                "tecnico" => "tecnico",
                "magisterio" => "magisterio",
                _ => "geral",
            };
            sqlx::query(
                "INSERT INTO escola_cursos (nome, sigla, tipo, classe_final, coordenacao, vagas, activo, ordem, do_site) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
                 ON CONFLICT(nome) DO UPDATE SET nome = excluded.nome, sigla = excluded.sigla, tipo = excluded.tipo, classe_final = excluded.classe_final,
                   coordenacao = excluded.coordenacao, vagas = excluded.vagas, activo = excluded.activo, ordem = excluded.ordem, do_site = 1,
                   actualizado = datetime('now','localtime')",
            )
            .bind(&nome)
            .bind(texto(&cu["sigla"]).chars().take(12).collect::<String>())
            .bind(tipo)
            .bind(if cu["classe_final"].as_i64() == Some(13) { 13 } else { 12 })
            .bind(texto(&cu["coordenacao"]).chars().take(120).collect::<String>())
            .bind(cu["vagas"].as_i64().filter(|v| *v >= 0))
            .bind(cu["activo"].as_bool().unwrap_or(true))
            .bind(cu["ordem"].as_i64().unwrap_or(i as i64))
            .execute(&mut *tx)
            .await?;
            r.cursos += 1;
        }
        let do_site: Vec<(i64, String)> = sqlx::query_as("SELECT id, nome FROM escola_cursos WHERE do_site = 1").fetch_all(&mut *tx).await?;
        for (id, nome) in do_site {
            if !nomes.contains(&nome.to_lowercase()) {
                sqlx::query("UPDATE turmas SET curso_id = NULL WHERE curso_id = ?").bind(id).execute(&mut *tx).await?;
                sqlx::query("DELETE FROM escola_cursos WHERE id = ?").bind(id).execute(&mut *tx).await?;
            }
        }
    }
    if let Some(classes) = f["classes"].as_array() {
        sqlx::query("DELETE FROM escola_regras_do_site").execute(&mut *tx).await?;
        for c in classes {
            let nome = texto(&c["nome"]);
            if nome.is_empty() || nome.chars().count() > 40 {
                continue;
            }
            let g = &c["regras"];
            let escala = numero_entre(&g["escala"], 1.0, 100.0, 20.0);
            sqlx::query(
                "INSERT OR REPLACE INTO escola_regras_do_site (classe, ordem, ciclo, escala, positiva, peso_mac, peso_npp, peso_npt, casas_mt, mfd_inteira,
                   peso_exame, max_negativas, nuclear_reprova, faltas_limite, recurso_max, recurso_cf)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&nome)
            .bind(c["ordem"].as_i64())
            .bind(texto(&c["ciclo"]))
            .bind(escala)
            .bind(numero_entre(&g["positiva"], 0.0, escala, escala / 2.0))
            .bind(numero_entre(&g["pesos"]["mac"], 0.0, 10.0, 1.0))
            .bind(numero_entre(&g["pesos"]["npp"], 0.0, 10.0, 1.0))
            .bind(numero_entre(&g["pesos"]["npt"], 0.0, 10.0, 1.0))
            .bind(g["casas_mt"].as_i64().filter(|n| (0..=2).contains(n)).unwrap_or(2))
            .bind(g["mfd_inteira"].as_bool().unwrap_or(true))
            // no site, o peso do exame é uma fracção (0,4); aqui, uma percentagem
            .bind((numero_entre(&g["peso_exame"], 0.0, 1.0, 0.4) * 1000.0).round() / 10.0)
            .bind(g["max_negativas"].as_i64().filter(|n| (0..=20).contains(n)).unwrap_or(2))
            .bind(g["nuclear_reprova"].as_bool().unwrap_or(true))
            .bind(g["faltas_limite"].as_i64().filter(|n| (0..=200).contains(n)).unwrap_or(0))
            .bind(g["recurso_max"].as_i64().filter(|n| (0..=10).contains(n)).unwrap_or(2))
            .bind(texto(&g["recurso_modo"]) == "cf")
            .execute(&mut *tx)
            .await?;
            r.classes += 1;
        }
    }
    // as salas (migração 0089): as do site, no lugar das que havia. Um site antigo não as manda: ficam as que havia.
    if let Some(salas) = f["salas"].as_array() {
        sqlx::query("DELETE FROM escola_salas").execute(&mut *tx).await?;
        for s in salas {
            let nome = texto(&s["nome"]);
            if nome.is_empty() || nome.chars().count() > 40 {
                continue;
            }
            let tipo = texto(&s["tipo"]);
            let tipo = if ["sala", "laboratorio", "informatica", "biblioteca", "ginasio", "auditorio", "oficina", "outra"].contains(&tipo.as_str()) { tipo } else { "sala".into() };
            sqlx::query("INSERT OR REPLACE INTO escola_salas (nome, campus, tipo, capacidade, activa) VALUES (?, ?, ?, ?, ?)")
                .bind(&nome)
                .bind(texto(&s["campus"]).chars().take(120).collect::<String>())
                .bind(tipo)
                .bind(s["capacidade"].as_i64().filter(|n| (1..=300).contains(n)).unwrap_or(40))
                .bind(s["activa"].as_bool().unwrap_or(true))
                .execute(&mut *tx)
                .await?;
            r.salas += 1;
        }
    }
    let cursor = &novidades["cursores"]["academico"];
    if cursor.is_object() {
        sqlx::query("INSERT INTO sinc_cursores (nome, valor) VALUES ('academico', ?) ON CONFLICT(nome) DO UPDATE SET valor = excluded.valor")
            .bind(cursor.to_string())
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(r)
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
    async fn os_recibos_das_facturas_da_escola_seguem_depois_delas() {
        let (pool, d) = base("recibos").await;
        exec(&pool, "INSERT INTO config (chave, valor) VALUES ('empresa.modo', 'escola') ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").await;
        exec(&pool, "INSERT INTO entidades (id, nome) VALUES (50, 'Maria Ngola')").await;
        exec(&pool, "INSERT INTO utilizadores (id, nome, login, senha_hash, perfil) VALUES (1, 'Admin', 'admin', 'x', 'ADMIN')").await;
        exec(&pool, "INSERT INTO anos_lectivos (id, designacao, inicio, fim) VALUES (1, '2026/2027', '2026-09-01', '2027-07-01')").await;
        exec(&pool, "INSERT INTO turmas (id, ano_lectivo_id, classe) VALUES (10, 1, '7.ª classe')").await;
        exec(&pool, "INSERT INTO alunos (id, processo, nome, encarregado_id) VALUES (100, '2026/0001', 'Pedro Ngola', 50), (101, '2026/0002', 'Ana Ngola', 50)").await;
        let doc = |id: i64, tipo: &str, numero: &str, total: i64, pendente: i64, estado: &str| {
            format!(
                "INSERT INTO documentos (id, tipo_codigo, serie, numero, numero_doc, data_emissao, data_hora, data_vencimento, entidade_id,
                                         entidade_nome, entidade_nif, utilizador_id, estado, total, valor_pendente, motivo_anulacao)
                 VALUES ({id}, '{tipo}', 'A', {id}, '{numero}', '2026-09-08', '2026-09-08T10:15:00', '2026-09-10', 50,
                         'Maria Ngola', '999999999', 1, '{estado}', {total}, {pendente}, {})",
                if estado == "A" { "'Transferência devolvida.'" } else { "NULL" }
            )
        };
        // duas propinas (uma de cada irmão), um emolumento pago na hora (FR) e uma venda da loja (não é da escola)
        exec(&pool, &doc(70, "FT", "FT A/1", 1500000, 0, "N")).await;
        exec(&pool, &doc(71, "FT", "FT A/2", 1500000, 500000, "N")).await;
        exec(&pool, &doc(72, "FR", "FR A/1", 200000, 0, "N")).await;
        exec(&pool, &doc(73, "FT", "FT A/3", 90000, 0, "N")).await;
        exec(&pool, "INSERT INTO escola_cobrancas (aluno_id, matricula_id, documento_id, tipo) VALUES (100, NULL, 70, 'EMOLUMENTO'), (101, NULL, 71, 'EMOLUMENTO'), (100, NULL, 72, 'EMOLUMENTO')").await;
        // o recibo da mãe: as duas propinas e a venda da loja, por transferência (a maior parte) e numerário
        exec(&pool, &doc(80, "RC", "RC A/1", 2590000, 0, "N")).await;
        exec(&pool, "INSERT INTO recibo_documentos (recibo_id, documento_id, valor) VALUES (80, 70, 1500000), (80, 71, 1000000), (80, 73, 90000)").await;
        exec(&pool, "INSERT INTO documento_pagamentos (documento_id, modo_codigo, valor) VALUES (80, 'TB', 2500000), (80, 'NU', 90000), (72, 'NU', 200000)").await;
        // um recibo só da loja não vai
        exec(&pool, &doc(81, "RC", "RC A/2", 90000, 0, "N")).await;
        exec(&pool, "INSERT INTO recibo_documentos (recibo_id, documento_id, valor) VALUES (81, 73, 90000)").await;

        let regs = para_o_site(&pool, 0).await.unwrap();
        let tipos: Vec<_> = regs.iter().map(|r| (r.tipo, r.id)).collect();
        assert_eq!(&tipos[tipos.len() - 2..], [("recibo", 72), ("recibo", 80)], "os recibos vão depois das facturas: {tipos:?}");
        let rc = &regs.iter().find(|r| r.tipo == "recibo" && r.id == 80).unwrap().item;
        assert_eq!(
            (rc["numero"].as_str(), rc["data"].as_str(), rc["metodo"].as_str(), rc["anulado"].as_bool()),
            (Some("RC A/1"), Some("2026-09-08T10:15:00"), Some("transferencia"), Some(false))
        );
        assert_eq!(rc["linhas"], json!([{ "cobranca_id": 70, "valor": 1500000 }, { "cobranca_id": 71, "valor": 1000000 }]), "só as facturas da escola");
        assert!(rc.get("motivo").is_none());
        let fr = &regs.iter().find(|r| r.tipo == "recibo" && r.id == 72).unwrap().item;
        assert_eq!((fr["numero"].as_str(), fr["metodo"].as_str(), &fr["linhas"]), (Some("FR A/1"), Some("numerario"), &json!([{ "cobranca_id": 72, "valor": 200000 }])));
        assert!(!regs.iter().any(|r| r.tipo == "recibo" && r.id == 81), "um recibo só da loja não vai");

        // depois de feito, um recibo anulado volta, com o motivo
        let resposta: Vec<Value> = regs.iter().map(|r| json!({ "tipo": r.tipo, "id": r.id, "estado": "feita" })).collect();
        concluir(&pool, &regs, &json!(resposta), 1000).await.unwrap();
        assert!(para_o_site(&pool, 1001).await.unwrap().is_empty());
        exec(&pool, "UPDATE documentos SET estado = 'A', motivo_anulacao = 'Transferência devolvida.' WHERE id = 80").await;
        let r = para_o_site(&pool, 1001).await.unwrap();
        assert_eq!(r.iter().map(|r| (r.tipo, r.id)).collect::<Vec<_>>(), [("recibo", 80)]);
        assert_eq!((r[0].item["anulado"].as_bool(), r[0].item["motivo"].as_str()), (Some(true), Some("Transferência devolvida.")));
        assert_eq!(metodo_do_site("MB"), "multicaixa");
        assert_eq!(metodo_do_site("CH"), "outro");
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

    /// (disciplina, trimestre, MAC, NPP, NPT, do site)
    type NotaDaBase = (i64, i64, Option<f64>, Option<f64>, Option<f64>, i64);

    #[tokio::test]
    async fn as_notas_e_as_faltas_do_site_chegam_as_pautas() {
        let (pool, d) = base("notas-do-site").await;
        exec(&pool, "INSERT INTO anos_lectivos (id, designacao, inicio, fim, corrente) VALUES (1, '2026/2027', '2026-09-01', '2027-07-01', 1)").await;
        exec(&pool, "INSERT INTO turmas (id, ano_lectivo_id, classe, turma) VALUES (10, 1, '7.ª classe', 'A')").await;
        exec(&pool, "INSERT INTO alunos (id, processo, nome) VALUES (100, '2026/0001', 'Pedro Ngola')").await;
        exec(&pool, "INSERT INTO entidades (id, nome) VALUES (50, 'Maria Ngola')").await;
        exec(&pool, "INSERT INTO matriculas (id, entidade_id, aluno_id, turma_id, ano_lectivo_id, data, estado) VALUES (1000, 50, 100, 10, 1, '2026-08-20', 'ACTIVA')").await;
        exec(&pool, "INSERT INTO disciplinas (id, nome, sigla) VALUES (1, 'Matemática', 'MAT'), (2, 'Português', 'LP')").await;
        // o que a secretaria lançou aqui: uma nota do 2.º trimestre, o recurso de Português e uma falta que o site também tem
        exec(&pool, "INSERT INTO avaliacoes (matricula_id, disciplina_id, trimestre, mac) VALUES (1000, 1, 2, 12)").await;
        exec(&pool, "INSERT INTO exames (matricula_id, disciplina_id, recurso) VALUES (1000, 2, 11)").await;
        exec(&pool, "INSERT INTO faltas (matricula_id, disciplina_id, data, tipo) VALUES (1000, 1, '2026-10-01', 'INJUSTIFICADA')").await;

        // sem a lista (um site antigo, ou um posto que não manda na escola), nada muda
        assert_eq!(aplicar_pedagogico(&pool, &json!({ "pre_inscricoes": [] })).await.unwrap(), PedagogicoAplicado::default());
        let disciplinas = json!([
            { "nome": "Matemática", "sigla": "MAT", "com_exame": true, "nuclear": false },
            { "nome": "Língua Portuguesa", "sigla": "LP", "com_exame": false, "nuclear": true },
            { "nome": "Física", "sigla": "FIS", "com_exame": false, "nuclear": false },
        ]);
        let n = json!({
            "pedagogico": [
                { "matricula": 1000, "disciplinas": disciplinas,
                  "notas": [
                      { "disciplina": "Matemática", "trimestre": 1, "mac": 14.5, "npp": 12, "npt": null },
                      { "disciplina": "Língua Portuguesa", "trimestre": 1, "mac": 25, "npp": 10 },
                      { "disciplina": "Desenho", "trimestre": 1, "mac": 10 },
                      { "disciplina": "Física", "trimestre": 4, "mac": 10 },
                  ],
                  "exames": [{ "disciplina": "Língua Portuguesa", "nota": 13 }],
                  "faltas": [
                      { "disciplina": "Matemática", "data": "2026-10-01", "tipo": "JUSTIFICADA", "tempos": 2, "motivo": "Doença" },
                      { "disciplina": "Física", "data": "2026-10-02", "tipo": "INJUSTIFICADA", "tempos": 1, "motivo": "" },
                      { "disciplina": "Física", "data": "02/10/2026", "tipo": "INJUSTIFICADA", "tempos": 1 },
                  ] },
                { "matricula": 9999, "disciplinas": [], "notas": [], "exames": [], "faltas": [] },
            ],
            "cursores": { "pedagogico": { "em": "2026-12-06T10:00:00Z", "id": "x" } },
        });
        assert_eq!(aplicar_pedagogico(&pool, &n).await.unwrap(), PedagogicoAplicado { matriculas: 1, sem_matricula: 1 });

        // as disciplinas: pelo nome, pela sigla, e a que faltava criou-se; o plano da turma tem as três
        let disc: Vec<(i64, String)> = sqlx::query_as("SELECT id, nome FROM disciplinas ORDER BY id").fetch_all(&pool).await.unwrap();
        assert_eq!(disc, [(1, "Matemática".to_string()), (2, "Português".to_string()), (3, "Física".to_string())]);
        let plano: Vec<(i64, i64, i64)> =
            sqlx::query_as("SELECT disciplina_id, exame, obrigatoria_positiva FROM turma_disciplinas WHERE turma_id = 10 ORDER BY disciplina_id").fetch_all(&pool).await.unwrap();
        assert_eq!(plano, [(1, 1, 0), (2, 0, 1), (3, 0, 0)]);

        // as notas: as do site (uma nota fora de 0 a 20 fica vazia), e a lançada aqui fica
        let notas: Vec<NotaDaBase> =
            sqlx::query_as("SELECT disciplina_id, trimestre, mac, npp, npt, do_site FROM avaliacoes WHERE matricula_id = 1000 ORDER BY disciplina_id, trimestre")
                .fetch_all(&pool)
                .await
                .unwrap();
        assert_eq!(notas, [(1, 1, Some(14.5), Some(12.0), None, 1), (1, 2, Some(12.0), None, None, 0), (2, 1, None, Some(10.0), None, 1)]);
        let exame: (Option<f64>, Option<f64>, i64) =
            sqlx::query_as("SELECT nota, recurso, do_site FROM exames WHERE matricula_id = 1000 AND disciplina_id = 2").fetch_one(&pool).await.unwrap();
        assert_eq!(exame, (Some(13.0), Some(11.0), 1), "o recurso lançado aqui fica");
        // as faltas: a do site toma o lugar da daqui no mesmo dia e disciplina, com os tempos
        let faltas: Vec<(i64, String, String, i64, Option<String>, i64)> =
            sqlx::query_as("SELECT disciplina_id, data, tipo, tempos, motivo, do_site FROM faltas WHERE matricula_id = 1000 ORDER BY data")
                .fetch_all(&pool)
                .await
                .unwrap();
        assert_eq!(
            faltas,
            [
                (1, "2026-10-01".to_string(), "JUSTIFICADA".to_string(), 2, Some("Doença".to_string()), 1),
                (3, "2026-10-02".to_string(), "INJUSTIFICADA".to_string(), 1, None, 1),
            ]
        );
        let cursor: String = sqlx::query_scalar("SELECT valor FROM sinc_cursores WHERE nome = 'pedagogico'").fetch_one(&pool).await.unwrap();
        assert_eq!(serde_json::from_str::<Value>(&cursor).unwrap()["id"], "x");

        // outra volta: no site ficou só a nota de Matemática; o que saiu de lá sai daqui, o daqui fica
        let n = json!({
            "pedagogico": [{ "matricula": 1000, "disciplinas": disciplinas,
                             "notas": [{ "disciplina": "Matemática", "trimestre": 1, "mac": 15, "npp": 12, "npt": 13.456 }], "exames": [], "faltas": [] }],
            "cursores": { "pedagogico": { "em": "2026-12-06T11:00:00Z", "id": "y" } },
        });
        aplicar_pedagogico(&pool, &n).await.unwrap();
        let notas: Vec<NotaDaBase> =
            sqlx::query_as("SELECT disciplina_id, trimestre, mac, npp, npt, do_site FROM avaliacoes WHERE matricula_id = 1000 ORDER BY disciplina_id, trimestre")
                .fetch_all(&pool)
                .await
                .unwrap();
        assert_eq!(notas, [(1, 1, Some(15.0), Some(12.0), Some(13.46), 1), (1, 2, Some(12.0), None, None, 0)]);
        let exame: (Option<f64>, Option<f64>, i64) =
            sqlx::query_as("SELECT nota, recurso, do_site FROM exames WHERE matricula_id = 1000 AND disciplina_id = 2").fetch_one(&pool).await.unwrap();
        assert_eq!(exame, (None, Some(11.0), 0), "com recurso, o exame fica (sem a nota do site)");
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM faltas WHERE matricula_id = 1000").fetch_one(&pool).await.unwrap();
        assert_eq!(n, 0, "as faltas que saíram do site saem daqui");
        pool.close().await;
        let _ = std::fs::remove_dir_all(&d);
    }

    #[tokio::test]
    async fn os_cursos_as_regras_e_os_recursos_do_site() {
        let (pool, d) = base("academico").await;
        exec(&pool, "INSERT INTO anos_lectivos (id, designacao, inicio, fim, corrente) VALUES (1, '2026/2027', '2026-09-01', '2027-07-01', 1)").await;
        exec(&pool, "INSERT INTO turmas (id, ano_lectivo_id, classe, turma) VALUES (10, 1, '10.ª classe', 'A'), (11, 1, '7.ª classe', 'A')").await;
        // um curso feito aqui antes de ligar, e outro com o nome de um do site
        exec(&pool, "INSERT INTO escola_cursos (id, nome, sigla) VALUES (1, 'Informática', 'INF'), (2, 'ciências físicas e biológicas', 'X')").await;

        // sem a fotografia (um site antigo), ou com ela vazia (a mesma versão), nada muda
        assert_eq!(aplicar_academico(&pool, &json!({ "pedagogico": [] })).await.unwrap().cursos, 0);
        let r = aplicar_academico(&pool, &json!({ "academico": [], "cursores": { "academico": { "versao": "v0" } } })).await.unwrap();
        assert_eq!((r.cursos, r.classes), (0, 0));
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM sinc_cursores WHERE nome = 'academico'").fetch_one(&pool).await.unwrap();
        assert_eq!(n, 0, "sem fotografia, o cursor não muda");

        let regras = |faltas: i64, modo: &str| {
            json!({ "escala": 20, "positiva": 10, "pesos": { "mac": 1, "npp": 1, "npt": 2 }, "casas_mt": 1, "mfd_inteira": false, "peso_exame": 0.5,
                    "peso_exame_da_escola": false, "max_negativas": 2, "nuclear_reprova": false, "faltas_limite": faltas, "recurso_max": 1, "recurso_modo": modo })
        };
        let foto = json!({
            "academico": [{ "versao": "v1",
                "cursos": [
                    { "nome": "Ciências Físicas e Biológicas", "sigla": "CFB", "tipo": "geral", "classe_final": 12, "coordenacao": "Paulo", "vagas": 80, "activo": true, "ordem": 1 },
                    { "nome": "Ciências Económicas e Jurídicas", "sigla": "CEJ", "tipo": "geral", "classe_final": 12, "vagas": null, "activo": false, "ordem": 2 },
                    { "nome": "Enfermagem", "sigla": "ENF", "tipo": "tecnico", "classe_final": 13, "activo": true, "ordem": 3 },
                ],
                "classes": [
                    { "nome": "7.ª Classe", "ordem": 7, "ciclo": "i_ciclo", "regras": regras(6, "cf") },
                    { "nome": "10.ª Classe", "ordem": 10, "ciclo": "ii_ciclo", "regras": regras(0, "exame") },
                ],
                "salas": [
                    { "nome": "Sala 1", "tipo": "sala", "capacidade": 30, "activa": true, "campus": "" },
                    { "nome": "Laboratório de Química", "tipo": "laboratorio", "capacidade": 24, "activa": true, "campus": "Sede" },
                    { "nome": "Sala Velha", "tipo": "piscina", "capacidade": 999, "activa": false, "campus": "" },
                    { "nome": "", "tipo": "sala", "capacidade": 10 },
                ] }],
            "cursores": { "academico": { "versao": "v1" } },
        });
        let r = aplicar_academico(&pool, &foto).await.unwrap();
        assert_eq!((r.cursos, r.classes, r.salas), (3, 2, 3));
        let salas: Vec<(String, String, String, i64, i64)> =
            sqlx::query_as("SELECT nome, campus, tipo, capacidade, activa FROM escola_salas ORDER BY nome").fetch_all(&pool).await.unwrap();
        assert_eq!(
            salas,
            vec![
                ("Laboratório de Química".into(), "Sede".into(), "laboratorio".into(), 24, 1),
                ("Sala 1".into(), "".into(), "sala".into(), 30, 1),
                ("Sala Velha".into(), "".into(), "sala".into(), 40, 0),
            ],
            "as salas do site (um tipo ou uns lugares que não se conhecem ficam os de omissão; sem nome não entra)"
        );
        type CursoDaBase = (i64, String, String, String, i64, Option<i64>, i64, i64);
        let cursos: Vec<CursoDaBase> =
            sqlx::query_as("SELECT id, nome, sigla, tipo, classe_final, vagas, activo, do_site FROM escola_cursos ORDER BY id").fetch_all(&pool).await.unwrap();
        assert_eq!(cursos[0], (1, "Informática".into(), "INF".into(), "geral".into(), 12, None, 1, 0), "o daqui fica");
        assert_eq!(cursos[1], (2, "Ciências Físicas e Biológicas".into(), "CFB".into(), "geral".into(), 12, Some(80), 1, 1), "o do mesmo nome passa a ser o do site");
        assert_eq!((cursos[2].6, cursos[3].3.as_str(), cursos[3].4), (0, "tecnico", 13));
        let r7: (f64, f64, f64, i64, i64, f64, i64, i64, i64, i64) = sqlx::query_as(
            "SELECT peso_mac, peso_npt, positiva, casas_mt, mfd_inteira, peso_exame, nuclear_reprova, faltas_limite, recurso_max, recurso_cf FROM escola_regras_do_site WHERE classe = '7.ª classe'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(r7, (1.0, 2.0, 10.0, 1, 0, 50.0, 0, 6, 1, 1), "as regras da classe, com o exame em %");
        let cursor: String = sqlx::query_scalar("SELECT valor FROM sinc_cursores WHERE nome = 'academico'").fetch_one(&pool).await.unwrap();
        assert_eq!(serde_json::from_str::<Value>(&cursor).unwrap()["versao"], "v1");

        // o curso vai ao site com as turmas do II ciclo (vazio enquanto não o têm); as outras não o levam
        let turma = |regs: &[(&'static str, i64, Value)], id: i64| regs.iter().find(|(t, i, _)| *t == "turma" && *i == id).unwrap().2.clone();
        let regs = todos(&pool).await.unwrap();
        assert_eq!(turma(&regs, 10)["curso"], "");
        assert!(turma(&regs, 11).get("curso").is_none(), "{}", turma(&regs, 11));
        let cej: i64 = sqlx::query_scalar("SELECT id FROM escola_cursos WHERE sigla = 'CEJ'").fetch_one(&pool).await.unwrap();
        exec(&pool, &format!("UPDATE turmas SET curso_id = {cej} WHERE id = 10")).await;
        assert_eq!(turma(&todos(&pool).await.unwrap(), 10)["curso"], "Ciências Económicas e Jurídicas");

        // outra versão: o site apagou a CEJ e a regra da 10.ª; sai daqui, e a turma fica sem curso
        let mut foto2 = foto.clone();
        foto2["academico"][0]["cursos"].as_array_mut().unwrap().remove(1);
        foto2["academico"][0]["classes"].as_array_mut().unwrap().remove(1);
        foto2["academico"][0]["salas"].as_array_mut().unwrap().truncate(1);
        aplicar_academico(&pool, &foto2).await.unwrap();
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM escola_cursos").fetch_one(&pool).await.unwrap();
        assert_eq!(n, 3);
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM escola_salas").fetch_one(&pool).await.unwrap();
        assert_eq!(n, 1, "as salas que o site apagou saem daqui");
        // um site antigo (sem a lista das salas) não as tira
        let mut sem_salas = foto2.clone();
        sem_salas["academico"][0].as_object_mut().unwrap().remove("salas");
        assert_eq!(aplicar_academico(&pool, &sem_salas).await.unwrap().salas, 0);
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM escola_salas").fetch_one(&pool).await.unwrap();
        assert_eq!(n, 1);
        let curso: Option<i64> = sqlx::query_scalar("SELECT curso_id FROM turmas WHERE id = 10").fetch_one(&pool).await.unwrap();
        assert_eq!(curso, None);
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM escola_regras_do_site").fetch_one(&pool).await.unwrap();
        assert_eq!(n, 1);

        // os recursos do site: chegam com o resto do pedagógico, e saem quando saem de lá; o lançado aqui fica
        exec(&pool, "INSERT INTO alunos (id, processo, nome) VALUES (100, '2026/0001', 'Beto Ngola')").await;
        exec(&pool, "INSERT INTO entidades (id, nome) VALUES (50, 'Maria Ngola')").await;
        exec(&pool, "INSERT INTO matriculas (id, entidade_id, aluno_id, turma_id, ano_lectivo_id, data, estado) VALUES (1000, 50, 100, 11, 1, '2026-08-20', 'ACTIVA')").await;
        exec(&pool, "INSERT INTO disciplinas (id, nome, sigla) VALUES (1, 'Matemática', 'MAT'), (2, 'Física', 'FIS')").await;
        exec(&pool, "INSERT INTO exames (matricula_id, disciplina_id, recurso) VALUES (1000, 2, 11)").await;
        let disciplinas = json!([{ "nome": "Matemática", "sigla": "MAT", "com_exame": true, "nuclear": true }, { "nome": "Física", "sigla": "FIS" }]);
        let pedagogico = |exames: Value, recursos: Option<Value>| {
            let mut f = json!({ "matricula": 1000, "disciplinas": disciplinas, "notas": [], "exames": exames, "faltas": [] });
            if let Some(r) = recursos {
                f["recursos"] = r;
            }
            json!({ "pedagogico": [f] })
        };
        let exame = |pool: SqlitePool, d: i64| async move {
            sqlx::query_as::<_, (Option<f64>, Option<f64>, i64, i64)>("SELECT nota, recurso, do_site, recurso_do_site FROM exames WHERE matricula_id = 1000 AND disciplina_id = ?")
                .bind(d)
                .fetch_optional(&pool)
                .await
                .unwrap()
        };
        aplicar_pedagogico(&pool, &pedagogico(json!([{ "disciplina": "Matemática", "nota": 8 }]), Some(json!([{ "disciplina": "Matemática", "nota": 12.5 }])))).await.unwrap();
        assert_eq!(exame(pool.clone(), 1).await, Some((Some(8.0), Some(12.5), 1, 1)));
        assert_eq!(exame(pool.clone(), 2).await, Some((None, Some(11.0), 0, 0)), "o recurso lançado aqui fica");
        // um site antigo (sem a lista dos recursos) não os tira
        aplicar_pedagogico(&pool, &pedagogico(json!([{ "disciplina": "Matemática", "nota": 8 }]), None)).await.unwrap();
        assert_eq!(exame(pool.clone(), 1).await, Some((Some(8.0), Some(12.5), 1, 1)));
        // o site tirou o recurso: fica o exame
        aplicar_pedagogico(&pool, &pedagogico(json!([{ "disciplina": "Matemática", "nota": 8 }]), Some(json!([])))).await.unwrap();
        assert_eq!(exame(pool.clone(), 1).await, Some((Some(8.0), None, 1, 0)));
        // só o recurso, sem o exame (uma disciplina sem exame); depois sai tudo
        aplicar_pedagogico(&pool, &pedagogico(json!([]), Some(json!([{ "disciplina": "Matemática", "nota": 14 }])))).await.unwrap();
        assert_eq!(exame(pool.clone(), 1).await, Some((None, Some(14.0), 0, 1)));
        aplicar_pedagogico(&pool, &pedagogico(json!([]), Some(json!([])))).await.unwrap();
        assert_eq!(exame(pool.clone(), 1).await, None);
        assert_eq!(exame(pool.clone(), 2).await, Some((None, Some(11.0), 0, 0)));

        // desligar do site: as regras saem (as pautas voltam às daqui), os cursos ficam como do KanGest
        crate::sinc::loja::apagar(&pool).await.unwrap();
        let (regras, do_site, salas): (i64, i64, i64) = sqlx::query_as(
            "SELECT (SELECT COUNT(*) FROM escola_regras_do_site), (SELECT COUNT(*) FROM escola_cursos WHERE do_site = 1), (SELECT COUNT(*) FROM escola_salas)",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!((regras, do_site, salas), (0, 0, 0));
        pool.close().await;
        let _ = std::fs::remove_dir_all(&d);
    }
}
