// KanGest — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

//! Aparência da empresa: o jogo de cores do sistema (escolhido na instalação e em Configurações → Aparência). Fica na
//! tabela `config` e vale para todos os postos e browsers; o ecrã de entrada lê-o antes de haver sessão
//! (`setup.estado`). O tema claro ou escuro continua a ser de cada um. A imagem do ecrã de entrada é a do KanGest e não
//! se troca.
//!
//! Edu_REDE — Gestão Escolar: o jogo «site» segue as cores do site (a principal e a de destaque das configurações do
//! site), que chegam em cada volta da sincronização (`receber_cores_do_site`) e ficam em `config` (`site.cores`).

use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

const CHAVE_CORES: &str = "aparencia.cores";
/// Os jogos de cores prontos (as cores de cada um estão em src/lib/cores.ts). «petroleo» é o do KanGest; «educacao»
/// (as cores do logotipo do colégio) é o de origem do KanGest Escola (Edu_REDE — Gestão Escolar).
pub const PALETAS: [&str; 8] = ["educacao", "petroleo", "azul", "oceano", "vinho", "floresta", "grafite", "violeta"];
/// O jogo que segue as cores do site. Não está em PALETAS: as cores não são fixas, vêm do site.
pub const PALETA_DO_SITE: &str = "site";
const CHAVE_CORES_DO_SITE: &str = "site.cores";

fn hex(c: &str) -> bool {
    c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|x| x.is_ascii_hexdigit())
}

/// Confere e normaliza as cores: `{"paleta": "<um dos PALETAS>"}`, `{"paleta": "site"}` (as cores do site; guarda-se
/// só o jogo, as cores juntam-se ao ler) ou `{"paleta": "personalizada", "marca": "#rrggbb", "destaque": "#rrggbb"}`.
pub fn validar_cores(v: &Value) -> AppResult<Value> {
    let paleta = v.get("paleta").and_then(Value::as_str).unwrap_or("").trim();
    if PALETAS.contains(&paleta) || paleta == PALETA_DO_SITE {
        return Ok(json!({ "paleta": paleta }));
    }
    if paleta == "personalizada" {
        let cor = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").trim().to_lowercase();
        let (marca, destaque) = (cor("marca"), cor("destaque"));
        if hex(&marca) && hex(&destaque) {
            return Ok(json!({ "paleta": "personalizada", "marca": marca, "destaque": destaque }));
        }
        return Err(AppError::msg("Escolha as duas cores do jogo personalizado (a principal e a de destaque)."));
    }
    Err(AppError::msg("Jogo de cores desconhecido."))
}

async fn ler(pool: &SqlitePool, chave: &str) -> AppResult<Option<Value>> {
    let v: Option<String> = sqlx::query_scalar("SELECT valor FROM config WHERE chave = ?").bind(chave).fetch_optional(pool).await?;
    Ok(v.and_then(|s| serde_json::from_str(&s).ok()))
}

/// As cores guardadas (`None`: as do jogo de origem). Com o jogo «site», vão com as últimas cores que o site mandou
/// (sem elas, ainda sem nenhuma volta, a interface usa as do jogo de origem).
pub async fn cores(pool: &SqlitePool) -> AppResult<Option<Value>> {
    let v = ler(pool, CHAVE_CORES).await?;
    if v.as_ref().is_some_and(|c| c["paleta"] == PALETA_DO_SITE) {
        if let Some(s) = cores_do_site(pool).await? {
            return Ok(Some(json!({ "paleta": PALETA_DO_SITE, "marca": s["marca"], "destaque": s["destaque"] })));
        }
    }
    Ok(v)
}

/// As últimas cores que o site mandou, `{"marca", "destaque"}` (`None`: este KanGest ainda não as recebeu).
pub async fn cores_do_site(pool: &SqlitePool) -> AppResult<Option<Value>> {
    let valida = |c: &Value, k: &str| c[k].as_str().is_some_and(hex);
    Ok(ler(pool, CHAVE_CORES_DO_SITE).await?.filter(|c| valida(c, "marca") && valida(c, "destaque")))
}

/// As cores que vêm na volta da sincronização (`cores_do_site`): guardam-se se forem válidas. Devolve se mudaram (o
/// ecrã volta a lê-las). Um site que não as manda, ou umas cores inválidas, deixam as que estavam.
pub async fn receber_cores_do_site(pool: &SqlitePool, v: &Value) -> AppResult<bool> {
    let cor = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").trim().to_lowercase();
    let (marca, destaque) = (cor("marca"), cor("destaque"));
    if !hex(&marca) || !hex(&destaque) {
        return Ok(false);
    }
    let novas = json!({ "marca": marca, "destaque": destaque });
    if cores_do_site(pool).await?.as_ref() == Some(&novas) {
        return Ok(false);
    }
    sqlx::query("INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor")
        .bind(CHAVE_CORES_DO_SITE)
        .bind(novas.to_string())
        .execute(pool)
        .await?;
    Ok(true)
}

pub async fn gravar_cores(pool: &SqlitePool, v: &Value) -> AppResult<Value> {
    let c = validar_cores(v)?;
    sqlx::query("INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor")
        .bind(CHAVE_CORES)
        .bind(c.to_string())
        .execute(pool)
        .await?;
    Ok(c)
}

#[derive(Deserialize)]
pub struct GuardarIn {
    /// O jogo de cores (ver `validar_cores`).
    cores: Value,
}

/// Configurações → Aparência (permissão de configurar o sistema).
pub async fn guardar(st: &AppState, i: GuardarIn) -> AppResult<Value> {
    st.exigir_perm("sistema.configuracoes")?;
    gravar_cores(&st.pool, &i.cores).await?;
    Ok(json!({ "cores": cores(&st.pool).await? }))
}
