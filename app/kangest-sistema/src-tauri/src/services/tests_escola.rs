// KanGest — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

//! A gestão escolar completa (migração 0083), de ponta a ponta numa base temporária: o encarregado e os irmãos, os
//! emolumentos, o vencimento e as multas, os avisos, a secretaria (processo, declarações, transferência), a pedagógica
//! (plano, notas, exames, pautas, faltas, horários), a passagem de ano, o portal dos encarregados e a importação das
//! listas de alunos e de turmas.

use chrono::Datelike;
use serde_json::{json, Value};

use super::dispatch;
use crate::db;
use crate::state::AppState;

async fn rpc(st: &AppState, m: &str, p: Value) -> Value {
    match dispatch(st, m, p).await {
        Ok(v) => v,
        Err(e) => panic!("{m} falhou: {e}"),
    }
}

async fn rpc_err(st: &AppState, m: &str, p: Value) -> String {
    match dispatch(st, m, p).await {
        Ok(v) => panic!("{m} devia falhar, devolveu {v}"),
        Err(e) => e.to_string(),
    }
}

/// A configuração da escola com os valores de base e o que o teste muda.
fn configuracao(extra: Value) -> Value {
    let mut c = json!({
        "dia_limite": 10, "multa_tipo": "PERCENTAGEM", "multa_valor": 10, "multa_automatica": false,
        "desconto_irmao2": 10, "desconto_irmao3": 20, "declaracoes_devedores": "AVISAR", "director": "Dra. Rosa Neto",
    });
    if let (Some(c), Some(e)) = (c.as_object_mut(), extra.as_object()) {
        for (k, v) in e {
            c.insert(k.clone(), v.clone());
        }
    }
    c
}

async fn escalar(st: &AppState, sql: &str) -> i64 {
    sqlx::query_scalar::<_, i64>(sql).fetch_one(&st.pool).await.unwrap()
}

#[tokio::test]
async fn escola_completa_de_ponta_a_ponta() {
    let pasta = std::env::temp_dir().join(format!("kangest-escola-completa-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&pasta);
    std::fs::create_dir_all(&pasta).unwrap();
    let mut st = AppState::new(db::abrir(&pasta.join("kigest.db")).await.unwrap());
    st.pasta_dados = pasta.clone();
    st.pasta_exportacao = pasta.clone();
    st.carregar_posto(1).await.unwrap();
    rpc(&st, "setup.inicializar", json!({ "empresa": { "nome": "Colégio Kianda", "nif": "5000000000" }, "admin": { "nome": "Admin", "login": "admin", "senha": "1234" },
        "modo": "escola", "ramo": "servicos",
        "base": { "familias": ["Propinas e emolumentos"], "artigos": [
            { "referencia": "PROP", "descricao": "Propina mensal", "familia": "Propinas e emolumentos", "preco": 2500000, "unidade": "MES", "motivo_isencao": "M21" },
            { "referencia": "MATR", "descricao": "Matrícula", "familia": "Propinas e emolumentos", "preco": 1500000, "motivo_isencao": "M21" }
        ] } })).await;
    rpc(&st, "auth.login", json!({ "login": "admin", "senha": "1234" })).await;
    let hoje = chrono::Local::now().date_naive();
    let hoje_txt = hoje.format("%Y-%m-%d").to_string();
    let m1 = |n: i32| {
        let d = hoje.with_day(1).unwrap();
        let d = if n >= 0 { d.checked_add_months(chrono::Months::new(n as u32)) } else { d.checked_sub_months(chrono::Months::new((-n) as u32)) };
        d.unwrap().format("%Y-%m").to_string()
    };

    // ---------------------------------------------------------------- configuração, ano e turmas
    let cfg = rpc(&st, "escola.configGuardar", configuracao(json!({}))).await;
    assert_eq!(cfg["emolumentos"].as_array().unwrap().len(), 1, "a matrícula é um emolumento; a propina não");
    assert!(rpc_err(&st, "escola.configGuardar", configuracao(json!({ "dia_limite": 31 }))).await.contains("dia-limite"));
    let ano = rpc(&st, "escola.anoGuardar", json!({ "designacao": "2026/2027", "inicio": m1(-2), "fim": m1(7) })).await["id"].as_i64().unwrap();
    let t7 = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "7.ª classe", "turma": "A", "propina": 3000000, "turno": "Manhã" })).await["id"].as_i64().unwrap();
    let t8 = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "8.ª classe", "turma": "A" })).await["id"].as_i64().unwrap();
    let t3 = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "3.ª classe", "turma": "A", "propina": 2000000 })).await["id"].as_i64().unwrap();
    let (escala, minima): (i64, f64) = sqlx::query_as("SELECT escala_max, nota_minima FROM turmas WHERE id = ?").bind(t3).fetch_one(&st.pool).await.unwrap();
    assert_eq!((escala, minima), (10, 5.0), "o ensino primário em 0 a 10, com a positiva a 5");
    assert!(rpc_err(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "9.ª classe", "turno": "Madrugada" })).await.contains("turno"));
    let matr: i64 = escalar(&st, "SELECT id FROM artigos WHERE referencia = 'MATR'").await;

    // ---------------------------------------------------------------- matrículas: encarregado, irmãos, emolumentos
    let ana = rpc(&st, "escola.matricular", json!({
        "aluno": { "nome": "Ana Silva", "sexo": "F", "data_nascimento": "2014-03-12" },
        "encarregado": { "nome": "Maria Silva", "telefone": "923000111", "email": "maria@exemplo.ao" },
        "turma_id": t7, "primeiro_mes": m1(-2), "emolumentos": [{ "artigo_id": matr }] })).await;
    let maria = ana["entidade_id"].as_i64().unwrap();
    let ana_id = ana["aluno_id"].as_i64().unwrap();
    assert!(ana["emolumentos"]["documento_id"].as_i64().is_some(), "{ana}");
    assert_eq!(ana["emolumentos"]["total"], 1500000, "a matrícula, isenta");
    assert_eq!(ana["desconto"], 0.0);
    let rui = rpc(&st, "escola.matricular", json!({ "aluno": { "nome": "Rui Silva", "sexo": "M" }, "encarregado_id": maria, "turma_id": t7, "primeiro_mes": m1(-2) })).await;
    assert_eq!((rui["desconto"].as_f64(), rui["desconto_irmaos"].as_bool()), (Some(10.0), Some(true)), "o 2.º irmão tem o desconto sozinho");
    let bia = rpc(&st, "escola.matricular", json!({ "aluno": { "nome": "Bia Silva" }, "encarregado_id": maria, "turma_id": t8 })).await;
    assert_eq!(bia["desconto"], 20.0, "do 3.º em diante");
    assert_eq!(rpc(&st, "escola.sugerirDesconto", json!({ "encarregado_id": maria })).await["desconto"], 20.0);
    // como antes da 0083: sem encarregado, o aluno paga as suas propinas
    let bruno = rpc(&st, "escola.matricular", json!({ "aluno": { "nome": "Bruno Costa" }, "turma_id": t7, "primeiro_mes": m1(-2) })).await;
    let bruno_id = bruno["aluno_id"].as_i64().unwrap();
    let carla = rpc(&st, "escola.matricular", json!({ "aluno": { "nome": "Carla Mendes" }, "encarregado": { "nome": "Pedro Mendes" }, "turma_id": t8, "desconto": 100 })).await;
    assert!(carla["avenca_id"].is_null(), "bolsa integral");
    let pedro = carla["entidade_id"].as_i64().unwrap();
    assert!(rpc_err(&st, "escola.matricular", json!({ "aluno_id": ana_id, "turma_id": t8 })).await.contains("já está matriculado"));
    // a turma cheia
    rpc(&st, "escola.turmaGuardar", json!({ "id": t8, "ano_lectivo_id": ano, "classe": "8.ª classe", "turma": "A", "capacidade": 2 })).await;
    assert!(rpc_err(&st, "escola.matricular", json!({ "aluno": { "nome": "Zé" }, "turma_id": t8 })).await.contains("cheia"));
    assert_eq!(escalar(&st, "SELECT COUNT(*) FROM alunos WHERE nome = 'Zé'").await, 0, "a matrícula recusada não deixa o aluno a meio");

    // ---------------------------------------------------------------- propinas: o vencimento no dia-limite
    let p = rpc(&st, "escola.propinas", json!({})).await;
    let ids = p["avencas_por_facturar"].clone();
    let e = rpc(&st, "avencas.emitir", json!({ "ids": ids })).await;
    assert!(e["erros"].as_array().unwrap().is_empty(), "{e}");
    let vence: String = sqlx::query_scalar("SELECT MIN(d.data_vencimento) FROM documentos d JOIN avenca_emissoes x ON x.documento_id = d.id").fetch_one(&st.pool).await.unwrap();
    assert!(vence >= hoje_txt, "as propinas facturadas hoje vencem no dia-limite ou hoje, nunca antes ({vence})");
    let p = rpc(&st, "escola.propinas", json!({})).await;
    let linha = |p: &Value, nome: &str| p["linhas"].as_array().unwrap().iter().find(|l| l["nome"] == nome).unwrap().clone();
    let a = linha(&p, "Ana Silva");
    assert_eq!((a["encarregado"].as_str(), a["processo"].as_str().map(|x| x.len())), (Some("Maria Silva"), Some(5)));
    let doc_de = |l: &Value, k: usize| l["celulas"][k]["documento_id"].as_i64().unwrap();
    let (ana_doc, rui_doc, bruno_doc) = (doc_de(&a, 0), doc_de(&linha(&p, "Rui Silva"), 0), doc_de(&linha(&p, "Bruno Costa"), 0));
    assert_eq!(linha(&p, "Rui Silva")["valor_mes"], 2700000, "30 000 Kz com 10% de irmão");

    // ---------------------------------------------------------------- a caixa da escola: quem pagou a matrícula
    let cx = rpc(&st, "escola.caixa", json!({})).await;
    let na_caixa = |cx: &Value, nome: &str| cx["linhas"].as_array().unwrap().iter().find(|l| l["nome"] == nome).unwrap().clone();
    let ana_cx = na_caixa(&cx, "Ana Silva");
    assert_eq!((ana_cx["matricula"]["estado"].as_str(), ana_cx["matricula"]["pendente"].as_i64()), (Some("POR_PAGAR"), Some(1500000)), "{ana_cx}");
    assert_eq!(na_caixa(&cx, "Rui Silva")["matricula"]["estado"], "SEM_FACTURA", "o Rui matriculou-se sem emolumentos");
    assert_eq!(ana_cx["a_receber"].as_i64(), Some(1500000 + ana_cx["propinas"]["em_divida"].as_i64().unwrap()), "a matrícula e as propinas");
    assert_eq!(cx["totais"]["matriculas_por_pagar"], 1);
    // paga (como o recibo a deixa): a matrícula passa a paga
    let matr_doc = ana["emolumentos"]["documento_id"].as_i64().unwrap();
    sqlx::query("UPDATE documentos SET valor_pendente = 500000 WHERE id = ?").bind(matr_doc).execute(&st.pool).await.unwrap();
    assert_eq!(na_caixa(&rpc(&st, "escola.caixa", json!({})).await, "Ana Silva")["matricula"]["estado"], "PARCIAL");
    sqlx::query("UPDATE documentos SET valor_pendente = 0 WHERE id = ?").bind(matr_doc).execute(&st.pool).await.unwrap();
    let cx = rpc(&st, "escola.caixa", json!({})).await;
    assert_eq!(na_caixa(&cx, "Ana Silva")["matricula"]["estado"], "PAGA");
    assert_eq!((cx["totais"]["matriculas_pagas"].as_i64(), cx["totais"]["matriculas_por_pagar"].as_i64()), (Some(1), Some(0)));
    assert_eq!(rpc(&st, "escola.caixa", json!({ "turma_id": t8 })).await["linhas"].as_array().unwrap().iter().filter(|l| l["nome"] == "Ana Silva").count(), 0, "só a turma pedida");

    // ---------------------------------------------------------------- multas: à mão, dispensadas e automáticas
    sqlx::query("UPDATE escola_config SET multas_desde = '2000-01-01'").execute(&st.pool).await.unwrap();
    let vencer = |id: i64| sqlx::query("UPDATE documentos SET data_vencimento = date('now', '-20 days') WHERE id = ?").bind(id);
    vencer(ana_doc).execute(&st.pool).await.unwrap();
    let m = rpc(&st, "escola.multas", Value::Null).await;
    assert_eq!(m["por_aplicar"].as_array().unwrap().len(), 1, "{m}");
    assert_eq!(m["por_aplicar"][0]["valor_multa"], 300000, "10% de 30 000 Kz");
    let r = rpc(&st, "escola.multasAplicar", json!({})).await;
    assert_eq!(r["aplicadas"].as_array().unwrap().len(), 1, "{r}");
    let (total, iva): (i64, i64) = sqlx::query_as("SELECT d.total, d.total_iva FROM escola_multas em JOIN documentos d ON d.id = em.multa_documento_id WHERE em.propina_documento_id = ?")
        .bind(ana_doc)
        .fetch_one(&st.pool)
        .await
        .unwrap();
    assert_eq!((total, iva), (300000, 0), "a multa sai isenta, como o ensino");
    assert_eq!(rpc(&st, "escola.multasAplicar", json!({})).await["aplicadas"].as_array().unwrap().len(), 0, "nunca duas multas na mesma propina");
    assert!(rpc_err(&st, "escola.multaDispensar", json!({ "documento_id": ana_doc, "motivo": "Engano" })).await.contains("nota de crédito"));
    vencer(rui_doc).execute(&st.pool).await.unwrap();
    rpc(&st, "escola.multaDispensar", json!({ "documento_id": rui_doc, "motivo": "Pagou a tempo no banco" })).await;
    assert_eq!(rpc(&st, "escola.multas", Value::Null).await["por_aplicar"].as_array().unwrap().len(), 0);
    rpc(&st, "escola.configGuardar", configuracao(json!({ "multa_automatica": true }))).await;
    vencer(bruno_doc).execute(&st.pool).await.unwrap();
    assert_eq!(rpc(&st, "escola.propinas", json!({})).await["multas_aplicadas_agora"], 1, "a multa automática, ao abrir a Escola");
    assert_eq!(rpc(&st, "escola.propinas", json!({})).await["multas_aplicadas_agora"], 0, "uma vez por dia");
    let p = rpc(&st, "escola.propinas", json!({})).await;
    assert_eq!(linha(&p, "Ana Silva")["celulas"][0]["multa"], "APLICADA");
    assert!(linha(&p, "Ana Silva")["vencido"].as_i64().unwrap() > 0);

    // ---------------------------------------------------------------- avisos e o mapa de cobrança
    let avisos = rpc(&st, "escola.avisos", json!({})).await;
    let aviso = avisos.as_array().unwrap().iter().find(|a| a["entidade_id"] == maria).unwrap().clone();
    assert_eq!(aviso["alunos"].as_array().unwrap().len(), 2, "a Ana e o Rui, no mesmo aviso: {aviso}");
    assert!(aviso["whatsapp"].as_str().unwrap().starts_with("https://wa.me/244923000111?text="));
    assert!(aviso["mensagem"].as_str().unwrap().contains("Maria Silva"));
    let c = rpc(&st, "escola.cobranca", json!({})).await;
    assert!(c["totais"]["facturado"].as_i64().unwrap() > 0, "{c}");
    assert!(c["extras"].as_array().unwrap().iter().any(|x| x["tipo"] == "MULTA"), "{c}");

    // ---------------------------------------------------------------- secretaria: o processo do aluno
    assert_eq!(rpc(&st, "escola.alunos", json!({})).await.as_array().unwrap().len(), 5);
    let f = rpc(&st, "escola.aluno", json!({ "id": ana_id })).await;
    assert_eq!((f["encarregado"]["nome"].as_str(), f["irmaos"].as_array().map(Vec::len)), (Some("Maria Silva"), Some(2)));
    let tipos: Vec<&str> = f["documentos"].as_array().unwrap().iter().filter_map(|d| d["tipo"].as_str()).collect();
    assert!(tipos.contains(&"PROPINA") && tipos.contains(&"EMOLUMENTO") && tipos.contains(&"MULTA"), "{tipos:?}");
    assert!(f["divida"].as_i64().unwrap() > 0);
    rpc(&st, "escola.alunoGuardar", json!({ "id": ana_id, "nome": "Ana Silva", "sexo": "F", "data_nascimento": "2014-03-12", "documento_numero": "001234567LA041", "mae": "Maria Silva" })).await;
    let rui_id = rui["aluno_id"].as_i64().unwrap();
    assert!(rpc_err(&st, "escola.alunoGuardar", json!({ "id": rui_id, "nome": "Rui Silva", "documento_numero": "001234567la041" })).await.contains("já é de Ana Silva"));
    assert!(rpc_err(&st, "escola.alunoGuardar", json!({ "id": rui_id, "nome": "Rui Silva", "data_nascimento": "2999-01-01" })).await.contains("futuro"));
    // o encarregado muda: as propinas que vão sair passam a ser dele
    rpc(&st, "escola.alunoGuardar", json!({ "id": bruno_id, "nome": "Bruno Costa", "encarregado_id": pedro })).await;
    let (pagador, avenca): (i64, i64) = sqlx::query_as("SELECT m.entidade_id, v.entidade_id FROM matriculas m JOIN avencas v ON v.id = m.avenca_id WHERE m.aluno_id = ?")
        .bind(bruno_id)
        .fetch_one(&st.pool)
        .await
        .unwrap();
    assert_eq!((pagador, avenca), (pedro, pedro));
    rpc(&st, "escola.alunoFoto", json!({ "aluno_id": ana_id, "tipo": "image/png", "dados": "data:image/png;base64,iVBORw0KGgo=" })).await;
    assert_eq!(rpc(&st, "escola.alunoFotoObter", json!({ "aluno_id": ana_id })).await["dados"], "iVBORw0KGgo=");

    // declarações: com a dívida, a configuração «avisar» pede a confirmação; «recusar» não emite
    let d = rpc(&st, "escola.declaracao", json!({ "aluno_id": ana_id, "tipo": "FREQUENCIA" })).await;
    assert!(d["aviso_divida"].as_i64().unwrap() > 0, "{d}");
    let d = rpc(&st, "escola.declaracao", json!({ "aluno_id": ana_id, "tipo": "FREQUENCIA", "finalidade": "Abono de família", "confirmar_divida": true })).await;
    assert_eq!((d["numero"].as_i64(), d["aluno"]["nome"].as_str(), d["matricula"]["classe"].as_str(), d["director"].as_str()), (Some(1), Some("Ana Silva"), Some("7.ª classe"), Some("Dra. Rosa Neto")));
    assert_eq!(rpc(&st, "escola.declaracaoObter", json!({ "id": d["id"] })).await["numero"], 1, "reimprime-se igual");
    rpc(&st, "escola.configGuardar", configuracao(json!({ "multa_automatica": true, "declaracoes_devedores": "BLOQUEAR" }))).await;
    assert!(rpc_err(&st, "escola.declaracao", json!({ "aluno_id": ana_id, "tipo": "MATRICULA", "confirmar_divida": true })).await.contains("não emite"));
    rpc(&st, "escola.configGuardar", configuracao(json!({ "multa_automatica": true }))).await;
    // a transferência: a matrícula acaba, as propinas deixam de sair e a declaração de transferência emite-se
    let carla_id = carla["aluno_id"].as_i64().unwrap();
    rpc(&st, "escola.transferir", json!({ "matricula_id": carla["id"], "escola_destino": "Escola n.º 123 do Lubango" })).await;
    assert_eq!(escalar(&st, &format!("SELECT COUNT(*) FROM alunos WHERE id = {carla_id} AND estado = 'TRANSFERIDO'")).await, 1);
    assert!(rpc_err(&st, "escola.declaracao", json!({ "aluno_id": carla_id, "tipo": "MATRICULA" })).await.contains("não está matriculado"));
    assert_eq!(rpc(&st, "escola.declaracao", json!({ "aluno_id": carla_id, "tipo": "TRANSFERENCIA" })).await["numero"], 2);
    assert!(rpc_err(&st, "escola.matricular", json!({ "aluno_id": carla_id, "turma_id": t8 })).await.contains("readmita"));
    rpc(&st, "escola.readmitir", json!({ "aluno_id": carla_id })).await;

    // ---------------------------------------------------------------- pedagógica: plano, notas, exames e pautas
    assert_eq!(rpc(&st, "escola.disciplinasHabituais", json!({ "nivel": "ciclo1" })).await["novas"], 12);
    assert_eq!(rpc(&st, "escola.disciplinasHabituais", json!({ "nivel": "ciclo1" })).await["novas"], 0, "não se repetem");
    let lp = escalar(&st, "SELECT id FROM disciplinas WHERE nome = 'Língua Portuguesa'").await;
    let mat = escalar(&st, "SELECT id FROM disciplinas WHERE nome = 'Matemática'").await;
    sqlx::query("INSERT INTO funcionarios (nome) VALUES ('Prof. João Lunda')").execute(&st.pool).await.unwrap();
    let prof = escalar(&st, "SELECT id FROM funcionarios WHERE nome = 'Prof. João Lunda'").await;
    rpc(&st, "escola.planoGuardar", json!({ "turma_id": t7, "linhas": [
        { "disciplina_id": lp, "professor_id": prof, "carga_semanal": 5, "exame": true, "obrigatoria_positiva": true },
        { "disciplina_id": mat, "carga_semanal": 5 }
    ] })).await;
    let professores = rpc(&st, "escola.professores", Value::Null).await;
    assert_eq!(professores["professores"].as_array().unwrap().iter().find(|p| p["id"] == prof).unwrap()["disciplinas"], 1);
    let eu = rpc(&st, "auth.sessao", Value::Null).await["id"].as_i64().unwrap();
    rpc(&st, "escola.professorGuardar", json!({ "funcionario_id": prof, "utilizador_id": eu })).await;
    let ana_m = ana["id"].as_i64().unwrap();
    for (t, lp_notas, mat_notas) in [(1, [12, 14, 10], [8, 8, 8]), (2, [13, 13, 13], [9, 9, 9]), (3, [14, 14, 14], [7, 7, 7])] {
        rpc(&st, "escola.notasGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": t, "notas": [{ "matricula_id": ana_m, "mac": lp_notas[0], "npp": lp_notas[1], "npt": lp_notas[2] }] })).await;
        rpc(&st, "escola.notasGuardar", json!({ "turma_id": t7, "disciplina_id": mat, "trimestre": t, "notas": [{ "matricula_id": ana_m, "mac": mat_notas[0], "npp": mat_notas[1], "npt": mat_notas[2] }] })).await;
    }
    assert!(rpc_err(&st, "escola.notasGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 1, "notas": [{ "matricula_id": ana_m, "mac": 25 }] })).await.contains("entre 0 e 20"));
    let fis = escalar(&st, "SELECT id FROM disciplinas WHERE nome = 'Física'").await;
    assert!(rpc_err(&st, "escola.notasGuardar", json!({ "turma_id": t7, "disciplina_id": fis, "trimestre": 1, "notas": [] })).await.contains("plano"));
    assert!(rpc_err(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": mat, "notas": [{ "matricula_id": ana_m, "nota": 10 }] })).await.contains("não tem exame"));
    rpc(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "notas": [{ "matricula_id": ana_m, "nota": 11 }] })).await;
    let n = rpc(&st, "escola.notas", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 3 })).await;
    let na = n["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == ana_m).unwrap().clone();
    assert_eq!((na["mt"].as_f64(), na["mfd"].as_f64(), na["cf"].as_f64()), (Some(14.0), Some(13.0), Some(12.0)), "13 × 0,6 + 11 × 0,4 = 12,2 → 12: {na}");
    let pauta = rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await;
    let pa = pauta["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == ana_m).unwrap().clone();
    assert_eq!((pa["valores"][lp.to_string()]["cf"].as_f64(), pa["valores"][mat.to_string()]["cf"].as_f64()), (Some(12.0), Some(8.0)));
    assert_eq!((pa["negativas"].as_i64(), pa["resultado"].as_str()), (Some(1), Some("TRANSITA")), "uma negativa, e não na disciplina que não a admite: {pa}");
    let t1 = rpc(&st, "escola.pauta", json!({ "turma_id": t7, "trimestre": 1 })).await;
    assert_eq!(t1["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == ana_m).unwrap()["valores"][lp.to_string()]["mt"], 12.0);
    // as faltas: acima do limite, não transita; o resultado decide-se à mão
    let r = rpc(&st, "escola.faltasGuardar", json!({ "turma_id": t7, "data": hoje_txt, "disciplina_id": mat, "faltas": [{ "matricula_id": ana_m, "tipo": "INJUSTIFICADA" }] })).await;
    assert_eq!(r["marcadas"], 1);
    let chamada = rpc(&st, "escola.faltas", json!({ "turma_id": t7, "data": hoje_txt, "disciplina_id": mat })).await;
    assert_eq!(chamada["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == ana_m).unwrap()["tipo"], "INJUSTIFICADA");
    let amanha = (hoje + chrono::Duration::days(1)).format("%Y-%m-%d").to_string();
    assert!(rpc_err(&st, "escola.faltasGuardar", json!({ "turma_id": t7, "data": amanha, "faltas": [] })).await.contains("ainda não chegaram"));
    rpc(&st, "escola.configGuardar", configuracao(json!({ "multa_automatica": true, "faltas_limite": 1 }))).await;
    let pa = rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == ana_m).unwrap().clone();
    assert_eq!(pa["resultado"], "NAO_TRANSITA", "faltas injustificadas acima do limite");
    rpc(&st, "escola.resultadoGuardar", json!({ "matricula_id": ana_m, "resultado": "TRANSITA" })).await;
    let pa = rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == ana_m).unwrap().clone();
    assert_eq!((pa["resultado"].as_str(), pa["resultado_manual"].as_bool()), (Some("TRANSITA"), Some(true)));
    let fechar = rpc(&st, "escola.resultadosFechar", json!({ "turma_id": t7 })).await;
    assert_eq!(fechar["por_decidir"], 2, "o Rui e o Bruno ainda sem notas: {fechar}");
    let b = rpc(&st, "escola.boletim", json!({ "matricula_id": ana_m })).await;
    assert_eq!((b["disciplinas"].as_array().map(Vec::len), b["resultado"].as_str()), (Some(2), Some("TRANSITA")));
    let resumo = rpc(&st, "escola.faltasResumo", json!({ "turma_id": t7 })).await;
    assert_eq!(resumo["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == ana_m).unwrap()["excedeu"], true);
    assert!(rpc_err(&st, "escola.planoGuardar", json!({ "turma_id": t7, "linhas": [{ "disciplina_id": mat }] })).await.contains("já tem notas"));

    // horários: nem a turma, nem o professor, nem a sala em dois sítios à mesma hora
    rpc(&st, "escola.horarioGuardar", json!({ "turma_id": t7, "dia": 1, "inicio": "7:30", "fim": "08:15", "disciplina_id": lp, "sala": "Sala 1" })).await;
    assert!(rpc_err(&st, "escola.horarioGuardar", json!({ "turma_id": t7, "dia": 1, "inicio": "08:00", "fim": "08:45", "disciplina_id": mat })).await.contains("A turma já tem"));
    assert!(rpc_err(&st, "escola.horarioGuardar", json!({ "turma_id": t8, "dia": 1, "inicio": "07:45", "fim": "08:30", "disciplina_id": mat, "sala": "Sala 1" })).await.contains("sala"));
    assert!(rpc_err(&st, "escola.horarioGuardar", json!({ "turma_id": t8, "dia": 1, "inicio": "07:30", "fim": "08:00", "disciplina_id": mat, "professor_id": prof })).await.contains("professor"));
    rpc(&st, "escola.horarioGuardar", json!({ "turma_id": t7, "dia": 1, "inicio": "08:15", "fim": "09:00", "disciplina_id": mat })).await;
    let h = rpc(&st, "escola.horario", json!({ "turma_id": t7 })).await;
    assert_eq!((h.as_array().map(Vec::len), h[0]["professor"].as_str()), (Some(2), Some("Prof. João Lunda")), "o professor da disciplina, quando não se diz outro");
    let ap = rpc(&st, "escola.aproveitamento", json!({})).await;
    let setima = ap["classes"].as_array().unwrap().iter().find(|c| c["classe"] == "7.ª classe").unwrap().clone();
    assert_eq!((setima["matriculados"]["total"].as_i64(), setima["aprovados"]["f"].as_i64()), (Some(3), Some(1)), "{setima}");

    // ---------------------------------------------------------------- passagem de ano
    let ano2 = rpc(&st, "escola.anoGuardar", json!({ "designacao": "2027/2028", "inicio": m1(8), "fim": m1(17) })).await["id"].as_i64().unwrap();
    let t8b = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano2, "classe": "8.ª classe", "turma": "A", "propina": 3200000 })).await["id"].as_i64().unwrap();
    let t7b = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano2, "classe": "7.ª classe", "turma": "A", "propina": 3200000 })).await["id"].as_i64().unwrap();
    let s = rpc(&st, "escola.passagemSugestao", json!({ "de_ano_id": ano, "para_ano_id": ano2 })).await;
    let sete = s["de"].as_array().unwrap().iter().find(|t| t["id"] == t7).unwrap().clone();
    assert_eq!((sete["para_turma_id"].as_i64(), sete["repetir_turma_id"].as_i64(), sete["transitam"].as_i64()), (Some(t8b), Some(t7b), Some(1)), "{sete}");
    let r = rpc(&st, "escola.passagemAno", json!({ "de_ano_id": ano, "para_ano_id": ano2, "primeiro_mes": m1(8),
        "mapa": [{ "de_turma_id": t7, "para_turma_id": t8b, "repetir_turma_id": t7b }] })).await;
    assert_eq!(r["matriculados"], 3, "{r}");
    let desconto_rui: f64 = sqlx::query_scalar("SELECT desconto FROM matriculas WHERE aluno_id = ? AND ano_lectivo_id = ?").bind(rui_id).bind(ano2).fetch_one(&st.pool).await.unwrap();
    assert_eq!(desconto_rui, 10.0, "o desconto de irmãos volta a calcular-se no ano novo");
    assert_eq!(rpc(&st, "escola.passagemAno", json!({ "de_ano_id": ano, "para_ano_id": ano2, "mapa": [{ "de_turma_id": t7, "para_turma_id": t8b }] })).await["matriculados"], 0, "repetir não duplica");

    // ---------------------------------------------------------------- o portal dos encarregados
    let portal = |caminho: &'static str, corpo: Value| {
        let st = &st;
        async move { super::escola_portal::api(st, caminho, &corpo.to_string(), "10.0.0.7").await }
    };
    assert_eq!(portal("/portal/api/entrar", json!({ "codigo": "E-0001", "pin": "123456" })).await.0, 404, "o portal começa desligado");
    rpc(&st, "escola.configGuardar", configuracao(json!({ "multa_automatica": true, "portal_activo": true, "portal_texto": "Reuniões de pais na sexta-feira." }))).await;
    let acesso = rpc(&st, "escola.portalAcessoCriar", json!({ "encarregado_id": maria })).await;
    let (codigo, pin) = (acesso["codigo"].as_str().unwrap().to_string(), acesso["pin"].as_str().unwrap().to_string());
    assert!(acesso["whatsapp"].as_str().unwrap().starts_with("https://wa.me/244923000111"));
    let errado = if pin == "000000" { "111111" } else { "000000" };
    assert_eq!(portal("/portal/api/entrar", json!({ "codigo": codigo, "pin": errado })).await.0, 401);
    let (estado, v) = portal("/portal/api/entrar", json!({ "codigo": codigo.to_lowercase(), "pin": pin })).await;
    assert_eq!(estado, 200, "{v}");
    let token = v["token"].as_str().unwrap().to_string();
    let (estado, dados) = portal("/portal/api/dados", json!({ "token": token })).await;
    assert_eq!(estado, 200, "{dados}");
    let nomes: Vec<&str> = dados["alunos"].as_array().unwrap().iter().filter_map(|a| a["nome"].as_str()).collect();
    assert_eq!(nomes, vec!["Ana Silva", "Bia Silva", "Rui Silva"], "só os educandos da Maria");
    assert!(dados["em_divida"].as_i64().unwrap() > 0 && !dados["documentos"].as_array().unwrap().is_empty());
    assert_eq!(dados["texto"], "Reuniões de pais na sexta-feira.");
    assert_eq!(portal("/portal/api/dados", json!({ "token": "inventado" })).await.0, 401);
    rpc(&st, "escola.portalAcessoActivo", json!({ "encarregado_id": maria, "ativo": false })).await;
    assert_eq!(portal("/portal/api/dados", json!({ "token": token })).await.0, 401, "desligar o acesso termina a sessão");
    assert_eq!(portal("/portal/api/entrar", json!({ "codigo": codigo, "pin": pin })).await.0, 403);

    // ---------------------------------------------------------------- importar a lista da turma e a das turmas
    let csv = "LISTA NOMINAL DA 7.ª CLASSE - TURMA A\n\
Nº;Nome do Aluno;Data de Nascimento;Sexo;Encarregado de Educação;Contacto\n\
1;Daniel Neto;05/06/2014;M;Joana Neto;923 111 222\n\
2;Eva Neto;14-02-2016;F;Joana Neto;+244 923111222\n\
3;Fábio Lopes;2013-09-30;Masculino;;924 000 000\n\
4;Gina Sá;ontem;F;Pedro Sá;925 555 555\n\
;Total: 4 alunos\n";
    let f = pasta.join("lista-7a.csv");
    std::fs::write(&f, csv).unwrap();
    let caminho = f.display().to_string();
    let a = rpc(&st, "importar.analisarFolha", json!({ "caminho": caminho })).await;
    let folha = &a["folhas"][0];
    assert_eq!(folha["tipo"], "alunos", "{folha}");
    let r = &folha["resumo_alunos"];
    assert_eq!((r["alunos"].as_i64(), r["rapazes"].as_i64(), r["raparigas"].as_i64(), r["datas"].as_i64(), r["datas_nao_lidas_total"].as_i64()), (Some(4), Some(2), Some(2), Some(3), Some(1)), "{r}");
    assert_eq!((r["classe"].as_i64(), r["turma"].as_str()), (Some(7), Some("A")));
    let pedido = json!({ "caminho": caminho, "tipo": "alunos", "colunas": folha["colunas"]["alunos"], "simular": true, "matricular": true, "ano_lectivo_id": ano });
    let s = rpc(&st, "importar.executarFolha", pedido.clone()).await;
    assert_eq!((s["novos"].as_i64(), s["matriculados"].as_i64(), s["encarregados_novos"].as_i64()), (Some(4), Some(4), Some(2)), "{s}");
    assert_eq!(escalar(&st, "SELECT COUNT(*) FROM alunos").await, 5, "a simulação não grava");
    let mut real = pedido.clone();
    real["simular"] = json!(false);
    let r = rpc(&st, "importar.executarFolha", real.clone()).await;
    assert_eq!((r["novos"].as_i64(), r["matriculados"].as_i64()), (Some(4), Some(4)), "{r}");
    let avisos = r["avisos"].to_string();
    assert!(avisos.contains("não se leu") && avisos.contains("próprio aluno"), "{avisos}");
    let (daniel, eva): (Option<i64>, Option<i64>) = sqlx::query_as(
        "SELECT (SELECT encarregado_id FROM alunos WHERE nome = 'Daniel Neto'), (SELECT encarregado_id FROM alunos WHERE nome = 'Eva Neto')",
    )
    .fetch_one(&st.pool)
    .await
    .unwrap();
    assert!(daniel.is_some() && daniel == eva, "os irmãos ficam com o mesmo encarregado (o mesmo telefone)");
    let eva_desconto: f64 = sqlx::query_scalar("SELECT m.desconto FROM matriculas m JOIN alunos a ON a.id = m.aluno_id WHERE a.nome = 'Eva Neto'").fetch_one(&st.pool).await.unwrap();
    assert_eq!(eva_desconto, 10.0, "e o desconto de irmãos");
    let nascimento: Option<String> = sqlx::query_scalar("SELECT data_nascimento FROM alunos WHERE nome = 'Eva Neto'").fetch_one(&st.pool).await.unwrap();
    assert_eq!(nascimento.as_deref(), Some("2016-02-14"));
    let repetidos = escalar(&st, &format!("SELECT COUNT(*) FROM (SELECT numero FROM matriculas WHERE turma_id = {t7} AND estado = 'ACTIVA' GROUP BY numero HAVING COUNT(*) > 1)")).await;
    assert_eq!(repetidos, 0, "os números da folha não repetem os da turma");
    let outra = rpc(&st, "importar.executarFolha", real).await;
    assert_eq!((outra["novos"].as_i64(), outra["existentes"].as_i64(), outra["matriculados"].as_i64()), (Some(0), Some(4), Some(0)), "outra vez: nada se duplica: {outra}");

    let csv = "Classe;Turma;Propina;Turno;Sala\n9;A;35 000,00;Manhã;Sala 9\n9;B;35000;tarde;\n";
    let f = pasta.join("turmas.csv");
    std::fs::write(&f, csv).unwrap();
    let caminho = f.display().to_string();
    let a = rpc(&st, "importar.analisarFolha", json!({ "caminho": caminho })).await;
    assert_eq!(a["folhas"][0]["tipo"], "turmas");
    let r = rpc(&st, "importar.executarFolha", json!({ "caminho": caminho, "tipo": "turmas", "colunas": a["folhas"][0]["colunas"]["turmas"], "ano_lectivo_id": ano2 })).await;
    assert_eq!(r["novos"], 2, "{r}");
    let (propina, turno): (i64, String) = sqlx::query_as("SELECT propina, turno FROM turmas WHERE ano_lectivo_id = ? AND classe = '9.ª classe' AND turma = 'A'").bind(ano2).fetch_one(&st.pool).await.unwrap();
    assert_eq!((propina, turno.as_str()), (3500000, "Manhã"));

    let auditoria = escalar(&st, "SELECT COUNT(*) FROM auditoria WHERE acao = 'ESCOLA'").await;
    assert!(auditoria >= 30, "tudo fica na auditoria ({auditoria})");
    st.pool.close().await;
    let _ = std::fs::remove_dir_all(&pasta);
}

/// As pré-inscrições do site (migração 0086): a cópia que chega com a sincronização, a lista da secretaria e a
/// matrícula a partir de uma, que liga a ficha ao número e o manda para o site com ela.
#[tokio::test]
async fn matricular_a_partir_de_uma_pre_inscricao_do_site() {
    let pasta = std::env::temp_dir().join(format!("kangest-escola-matricula-do-site-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&pasta);
    std::fs::create_dir_all(&pasta).unwrap();
    let mut st = AppState::new(db::abrir(&pasta.join("kigest.db")).await.unwrap());
    st.pasta_dados = pasta.clone();
    st.pasta_exportacao = pasta.clone();
    st.carregar_posto(1).await.unwrap();
    rpc(&st, "setup.inicializar", json!({ "empresa": { "nome": "Colégio Kianda", "nif": "5000000000" }, "admin": { "nome": "Admin", "login": "admin", "senha": "1234" },
        "modo": "escola", "ramo": "servicos",
        "base": { "familias": ["Propinas e emolumentos"], "artigos": [
            { "referencia": "PROP", "descricao": "Propina mensal", "familia": "Propinas e emolumentos", "preco": 2500000, "unidade": "MES", "motivo_isencao": "M21" }
        ] } })).await;
    rpc(&st, "auth.login", json!({ "login": "admin", "senha": "1234" })).await;
    rpc(&st, "escola.configGuardar", configuracao(json!({}))).await;
    let hoje = chrono::Local::now().date_naive().with_day(1).unwrap();
    let mes = |n: u32| hoje.checked_add_months(chrono::Months::new(n)).unwrap().format("%Y-%m").to_string();
    let ano = rpc(&st, "escola.anoGuardar", json!({ "designacao": "2026/2027", "inicio": mes(0), "fim": mes(9) })).await["id"].as_i64().unwrap();
    let t7 = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "7.ª classe", "turma": "A", "propina": 3000000 })).await["id"].as_i64().unwrap();

    // antes da primeira cópia: nenhuma, e o KanGest ainda não as recebe
    let l = rpc(&st, "escola.preInscricoesSite", json!({})).await;
    assert_eq!((l["lista"].as_array().map(Vec::len), l["recebidas"].as_bool()), (Some(0), Some(false)), "{l}");

    let pi = |id: &str, numero: &str, aluno: &str, estado: &str| {
        json!({ "id": id, "numero": numero, "estado": estado, "criada_em": format!("2026-12-0{}T10:00:00Z", &numero[12..]), "actualizada_em": "2026-12-05T10:00:00Z",
                "ano": "2026/2027", "classe": "7.ª classe", "classe_ordem": 7, "tipo": "transferencia", "aluno_nome": aluno, "data_nascimento": "2014-03-02",
                "sexo": "F", "escola_anterior": "Escola Primária n.º 12", "necessidades_especiais": "Asma: tem a bomba na mochila.",
                "encarregado_nome": "Maria Ngola", "encarregado_telefone": "+244 923 456 789", "encarregado_email": "maria@familia.ao",
                "parentesco": "mae", "observacoes": "Tem um irmão na 9.ª.", "nota_interna": "", "aluno_processo": null })
    };
    let novidades = json!({
        "pre_inscricoes": [pi("a", "PI-2026-00001", "Ana Ngola", "pendente"), pi("b", "PI-2026-00002", "Rui Ngola", "aceite"), pi("c", "PI-2026-00003", "Lia Ngola", "recusada")],
        "cursores": { "pre_inscricoes": { "em": "2026-12-05T10:00:00Z", "id": "c" } },
    });
    crate::sinc::escola::aplicar_pre_inscricoes(&st.pool, &novidades).await.unwrap();

    let l = rpc(&st, "escola.preInscricoesSite", json!({})).await;
    let numeros: Vec<_> = l["lista"].as_array().unwrap().iter().map(|p| p["numero"].as_str().unwrap().to_string()).collect();
    assert_eq!(numeros, ["PI-2026-00002", "PI-2026-00001"], "só as em aberto, as mais recentes primeiro: {l}");
    assert_eq!((l["por_tratar"].as_i64(), l["recebidas"].as_bool()), (Some(2), Some(true)));
    assert_eq!(l["lista"][1]["encarregado_email"], "maria@familia.ao", "com os dados todos");
    assert!(l["lista"][1]["aluno"].is_null());
    assert_eq!(rpc(&st, "escola.preInscricoesSite", json!({ "todas": true })).await["lista"].as_array().unwrap().len(), 3);
    assert_eq!(rpc(&st, "escola.preInscricoesSite", json!({ "q": "923456" })).await["lista"].as_array().unwrap().len(), 2, "pelo telefone, sem espaços");
    assert_eq!(rpc(&st, "escola.preInscricoesSite", json!({ "q": "pi-2026-00002" })).await["lista"].as_array().unwrap().len(), 1, "pelo número");

    // matricular a partir dela: o número fica na ficha, com o que a ficha não tinha
    assert!(rpc_err(&st, "escola.matricular", json!({ "aluno": { "nome": "Ana Ngola" }, "encarregado": { "nome": "Maria Ngola" }, "turma_id": t7, "pre_inscricao": "PI-26-1" }))
        .await
        .contains("não é o número"));
    assert_eq!(escalar(&st, "SELECT COUNT(*) FROM alunos WHERE nome = 'Ana Ngola'").await, 0, "a matrícula recusada não deixa o aluno a meio");
    let ana = rpc(&st, "escola.matricular", json!({
        "aluno": { "nome": "Ana Ngola", "sexo": "F", "data_nascimento": "2014-03-02" },
        "encarregado": { "nome": "Maria Ngola", "telefone": "923 456 789", "email": "maria@familia.ao" },
        "turma_id": t7, "pre_inscricao": " pi-2026-00001 " })).await;
    let ana_id = ana["aluno_id"].as_i64().unwrap();
    let ficha = sqlx::query("SELECT pre_inscricao, necessidades, escola_anterior, observacoes, parentesco FROM alunos WHERE id = ?")
        .bind(ana_id)
        .fetch_one(&st.pool)
        .await
        .unwrap();
    let ficha = db::row_json(&ficha);
    assert_eq!(
        ficha,
        json!({ "pre_inscricao": "PI-2026-00001", "necessidades": "Asma: tem a bomba na mochila.", "escola_anterior": "Escola Primária n.º 12",
                "observacoes": "Tem um irmão na 9.ª.", "parentesco": "Mãe" }),
        "o número e o que a ficha não tinha vêm da pré-inscrição"
    );
    let auditoria = escalar(&st, "SELECT COUNT(*) FROM auditoria WHERE acao = 'ESCOLA' AND detalhe LIKE '%pré-inscrição PI-2026-00001 do site%'").await;
    assert_eq!(auditoria, 1);

    let l = rpc(&st, "escola.preInscricoesSite", json!({})).await;
    let a = l["lista"].as_array().unwrap().iter().find(|p| p["numero"] == "PI-2026-00001").unwrap().clone();
    assert_eq!(a["aluno"]["id"], ana_id, "a lista mostra o aluno que já veio dela: {a}");
    assert_eq!(l["por_tratar"], 1);
    // uma pré-inscrição é de um aluno só
    let erro = rpc_err(&st, "escola.matricular", json!({ "aluno": { "nome": "Outra Ana" }, "encarregado": { "nome": "Maria Ngola" }, "turma_id": t7, "pre_inscricao": "PI-2026-00001" })).await;
    assert!(erro.contains("já é de Ana Ngola"), "{erro}");

    // a ficha segue para o site com o número (sinc/escola.rs), e lá a pré-inscrição passa a «Já é aluno»
    let regs = crate::sinc::escola::para_o_site(&st.pool, 0).await.unwrap();
    let item = &regs.iter().find(|r| r.tipo == "aluno" && r.id == ana_id).unwrap().item;
    assert_eq!(item["pre_inscricao"], "PI-2026-00001");
    st.pool.close().await;
    let _ = std::fs::remove_dir_all(&pasta);
}

#[tokio::test]
async fn as_notas_e_as_faltas_do_site_so_se_leem_aqui() {
    let pasta = std::env::temp_dir().join(format!("kangest-escola-pautas-do-site-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&pasta);
    std::fs::create_dir_all(&pasta).unwrap();
    let mut st = AppState::new(db::abrir(&pasta.join("kigest.db")).await.unwrap());
    st.pasta_dados = pasta.clone();
    st.pasta_exportacao = pasta.clone();
    st.carregar_posto(1).await.unwrap();
    rpc(&st, "setup.inicializar", json!({ "empresa": { "nome": "Colégio Kianda", "nif": "5000000000" }, "admin": { "nome": "Admin", "login": "admin", "senha": "1234" },
        "modo": "escola", "ramo": "servicos",
        "base": { "familias": ["Propinas e emolumentos"], "artigos": [
            { "referencia": "PROP", "descricao": "Propina mensal", "familia": "Propinas e emolumentos", "preco": 2500000, "unidade": "MES", "motivo_isencao": "M21" }
        ] } })).await;
    rpc(&st, "auth.login", json!({ "login": "admin", "senha": "1234" })).await;
    rpc(&st, "escola.configGuardar", configuracao(json!({}))).await;
    let hoje = chrono::Local::now().date_naive();
    let inicio = hoje.with_day(1).unwrap();
    let mes = |n: u32| inicio.checked_add_months(chrono::Months::new(n)).unwrap().format("%Y-%m").to_string();
    let ano = rpc(&st, "escola.anoGuardar", json!({ "designacao": "2026/2027", "inicio": mes(0), "fim": mes(9) })).await["id"].as_i64().unwrap();
    let t7 = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "7.ª classe", "turma": "A", "propina": 3000000 })).await["id"].as_i64().unwrap();
    let ana = rpc(&st, "escola.matricular", json!({ "aluno": { "nome": "Ana Ngola" }, "encarregado": { "nome": "Maria Ngola" }, "turma_id": t7 })).await;
    let m = ana["id"].as_i64().unwrap();
    let ontem = (hoje - chrono::Duration::days(1)).format("%Y-%m-%d").to_string();
    let anteontem = (hoje - chrono::Duration::days(2)).format("%Y-%m-%d").to_string();

    // o professor lançou no site: notas de LP no 1.º trimestre, o exame e uma falta de dois tempos
    let novidades = json!({
        "pedagogico": [{ "matricula": m,
            "disciplinas": [{ "nome": "Língua Portuguesa", "sigla": "LP", "com_exame": true, "nuclear": true }],
            "notas": [{ "disciplina": "Língua Portuguesa", "trimestre": 1, "mac": 12.5, "npp": 14, "npt": 10 }],
            "exames": [{ "disciplina": "Língua Portuguesa", "nota": 12 }],
            "faltas": [{ "disciplina": "Língua Portuguesa", "data": ontem, "tipo": "INJUSTIFICADA", "tempos": 2, "motivo": "" }] }],
        "cursores": { "pedagogico": { "em": "2026-12-06T10:00:00Z", "id": "x" } },
    });
    crate::sinc::escola::aplicar_pedagogico(&st.pool, &novidades).await.unwrap();
    let lp = escalar(&st, "SELECT id FROM disciplinas WHERE nome = 'Língua Portuguesa'").await;

    // as notas: a lista diz de onde vieram; sem mudanças seguem, com mudanças não
    let n = rpc(&st, "escola.notas", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 1 })).await;
    let a = n["alunos"][0].clone();
    assert_eq!((a["mac"].as_f64(), a["do_site"].as_bool(), a["exame_do_site"].as_bool()), (Some(12.5), Some(true), Some(true)), "{a}");
    let mesma = json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 1, "notas": [{ "matricula_id": m, "mac": 12.5, "npp": 14, "npt": 10 }] });
    assert_eq!(rpc(&st, "escola.notasGuardar", mesma).await["gravadas"], 0, "a do site, sem mudanças, segue sem gravar");
    let erro = rpc_err(&st, "escola.notasGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 1, "notas": [{ "matricula_id": m, "mac": 15, "npp": 14, "npt": 10 }] })).await;
    assert!(erro.contains("Ana Ngola: a nota do 1.º trimestre veio do site"), "{erro}");
    assert!(rpc_err(&st, "escola.notasGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 1, "notas": [{ "matricula_id": m }] })).await.contains("veio do site"), "nem se apaga");
    // o 2.º trimestre não veio do site: lança-se aqui
    rpc(&st, "escola.notasGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 2, "notas": [{ "matricula_id": m, "mac": 13 }] })).await;
    assert_eq!(rpc(&st, "escola.notas", json!({ "turma_id": t7, "disciplina_id": lp, "trimestre": 2 })).await["alunos"][0]["do_site"], false);

    // o exame do site fica; o recurso lança-se aqui
    rpc(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "notas": [{ "matricula_id": m, "nota": 12, "recurso": 14 }] })).await;
    let exame: (Option<f64>, Option<f64>, i64) = sqlx::query_as("SELECT nota, recurso, do_site FROM exames WHERE matricula_id = ?").bind(m).fetch_one(&st.pool).await.unwrap();
    assert_eq!(exame, (Some(12.0), Some(14.0), 1));
    assert!(rpc_err(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": lp, "notas": [{ "matricula_id": m, "nota": 16 }] })).await.contains("a nota do exame veio do site"));

    // as faltas: a do site lê-se na chamada, com os tempos, e não muda aqui
    let chamada = rpc(&st, "escola.faltas", json!({ "turma_id": t7, "data": ontem, "disciplina_id": lp })).await;
    let a = chamada["alunos"][0].clone();
    assert_eq!((a["tipo"].as_str(), a["tempos"].as_i64(), a["do_site"].as_i64()), (Some("INJUSTIFICADA"), Some(2), Some(1)), "{a}");
    let igual = json!({ "turma_id": t7, "data": ontem, "disciplina_id": lp, "faltas": [{ "matricula_id": m, "tipo": "INJUSTIFICADA" }] });
    rpc(&st, "escola.faltasGuardar", igual).await;
    let erro = rpc_err(&st, "escola.faltasGuardar", json!({ "turma_id": t7, "data": ontem, "disciplina_id": lp, "faltas": [{ "matricula_id": m, "tipo": "JUSTIFICADA" }] })).await;
    assert!(erro.contains("a falta deste dia veio do site"), "{erro}");
    assert!(rpc_err(&st, "escola.faltasGuardar", json!({ "turma_id": t7, "data": ontem, "disciplina_id": lp, "faltas": [{ "matricula_id": m }] })).await.contains("veio do site"));
    // a pauta conta por tempos: os dois do site e um daqui
    rpc(&st, "escola.faltasGuardar", json!({ "turma_id": t7, "data": anteontem, "disciplina_id": lp, "faltas": [{ "matricula_id": m, "tipo": "INJUSTIFICADA" }] })).await;
    let pa = rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await["alunos"][0].clone();
    assert_eq!(pa["faltas_injustificadas"], 3, "{pa}");
    let resumo = rpc(&st, "escola.faltasResumo", json!({ "turma_id": t7 })).await;
    assert_eq!(resumo["alunos"][0]["por_disciplina"][lp.to_string()]["injustificadas"], 3);
    st.pool.close().await;
    let _ = std::fs::remove_dir_all(&pasta);
}

/// As regras de avaliação e os cursos do site (migração 0088): as contas das pautas passam a ser as do site, o recurso
/// do site muda-se lá, e os cursos do site só se lêem aqui (os daqui criam-se, mudam-se e apagam-se).
#[tokio::test]
async fn as_regras_de_avaliacao_e_os_cursos_do_site() {
    let pasta = std::env::temp_dir().join(format!("kangest-escola-regras-do-site-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&pasta);
    std::fs::create_dir_all(&pasta).unwrap();
    let mut st = AppState::new(db::abrir(&pasta.join("kigest.db")).await.unwrap());
    st.pasta_dados = pasta.clone();
    st.pasta_exportacao = pasta.clone();
    st.carregar_posto(1).await.unwrap();
    rpc(&st, "setup.inicializar", json!({ "empresa": { "nome": "Colégio Kianda", "nif": "5000000000" }, "admin": { "nome": "Admin", "login": "admin", "senha": "1234" },
        "modo": "escola", "ramo": "servicos",
        "base": { "familias": ["Propinas e emolumentos"], "artigos": [
            { "referencia": "PROP", "descricao": "Propina mensal", "familia": "Propinas e emolumentos", "preco": 2500000, "unidade": "MES", "motivo_isencao": "M21" }
        ] } })).await;
    rpc(&st, "auth.login", json!({ "login": "admin", "senha": "1234" })).await;
    rpc(&st, "escola.configGuardar", configuracao(json!({}))).await;
    let hoje = chrono::Local::now().date_naive();
    let inicio = hoje.with_day(1).unwrap();
    let mes = |n: u32| inicio.checked_add_months(chrono::Months::new(n)).unwrap().format("%Y-%m").to_string();
    let ano = rpc(&st, "escola.anoGuardar", json!({ "designacao": "2026/2027", "inicio": mes(0), "fim": mes(9) })).await["id"].as_i64().unwrap();
    let t7 = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "7.ª classe", "turma": "A" })).await["id"].as_i64().unwrap();
    let t10 = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "10.ª classe", "turma": "A" })).await["id"].as_i64().unwrap();
    let ana = rpc(&st, "escola.matricular", json!({ "aluno": { "nome": "Ana Ngola" }, "encarregado": { "nome": "Maria Ngola" }, "turma_id": t7 })).await["id"].as_i64().unwrap();
    let beto = rpc(&st, "escola.matricular", json!({ "aluno": { "nome": "Beto Ngola" }, "encarregado": { "nome": "Maria Ngola" }, "turma_id": t7 })).await["id"].as_i64().unwrap();
    let ontem = (hoje - chrono::Duration::days(1)).format("%Y-%m-%d").to_string();

    // as notas do site: LP (nuclear, sem exame) e MAT (com exame), iguais nos três trimestres
    let disciplinas = json!([
        { "nome": "Língua Portuguesa", "sigla": "LP", "com_exame": false, "nuclear": true },
        { "nome": "Matemática", "sigla": "MAT", "com_exame": true, "nuclear": false },
    ]);
    let tres = |d: &str, mac: f64, npp: f64, npt: f64| (1..=3).map(|t| json!({ "disciplina": d, "trimestre": t, "mac": mac, "npp": npp, "npt": npt })).collect::<Vec<_>>();
    let pedagogico = |recursos: Value| {
        let notas_ana = [tres("Língua Portuguesa", 12.0, 13.0, 13.0), tres("Matemática", 14.0, 14.0, 14.0)].concat();
        let notas_beto = [tres("Língua Portuguesa", 8.0, 8.0, 8.0), tres("Matemática", 9.0, 9.0, 9.0)].concat();
        json!({ "pedagogico": [
            { "matricula": ana, "disciplinas": disciplinas, "notas": notas_ana, "exames": [{ "disciplina": "Matemática", "nota": 16 }], "faltas": [] },
            { "matricula": beto, "disciplinas": disciplinas, "notas": notas_beto, "exames": [{ "disciplina": "Matemática", "nota": 8 }], "recursos": recursos, "faltas": [] },
        ] })
    };
    crate::sinc::escola::aplicar_pedagogico(&st.pool, &pedagogico(json!([]))).await.unwrap();
    let lp = escalar(&st, "SELECT id FROM disciplinas WHERE nome = 'Língua Portuguesa'").await.to_string();
    let mat = escalar(&st, "SELECT id FROM disciplinas WHERE nome = 'Matemática'").await;
    let aluno = |p: &Value, m: i64| p["alunos"].as_array().unwrap().iter().find(|a| a["matricula_id"] == m).unwrap().clone();

    // antes das regras do site, as contas de sempre: a MT com uma casa
    let p = rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await;
    assert_eq!(p["regras"]["do_site"], false);
    assert_eq!(aluno(&p, ana)["valores"][&lp]["mts"][0], 12.7);

    // as regras da 7.ª no site (as de omissão de lá, com limite de 3 faltas)
    let foto = json!({ "academico": [{ "versao": "v1",
        "cursos": [{ "nome": "Ciências Físicas e Biológicas", "sigla": "CFB", "tipo": "geral", "classe_final": 12, "vagas": 80, "activo": true, "ordem": 1 }],
        "classes": [{ "nome": "7.ª Classe", "ordem": 7, "ciclo": "i_ciclo", "regras": { "escala": 20, "positiva": 10, "pesos": { "mac": 1, "npp": 1, "npt": 1 },
            "casas_mt": 2, "mfd_inteira": true, "peso_exame": 0.4, "max_negativas": 2, "nuclear_reprova": true, "faltas_limite": 3, "recurso_max": 2,
            "recurso_modo": "exame" } }],
        "salas": [{ "nome": "Sala 1", "tipo": "sala", "capacidade": 30, "activa": true, "campus": "" }] }] });
    crate::sinc::escola::aplicar_academico(&st.pool, &foto).await.unwrap();
    let p = rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await;
    assert_eq!((p["regras"]["do_site"].as_bool(), p["regras"]["casas_mt"].as_i64(), p["faltas_limite"].as_i64()), (Some(true), Some(2), Some(3)), "{}", p["regras"]);
    let a = aluno(&p, ana);
    assert_eq!(a["valores"][&lp]["mts"][0], 12.67, "a MT com duas casas");
    assert_eq!((a["valores"][&lp]["mfd"].as_f64(), a["valores"][&lp]["cf"].as_f64()), (Some(13.0), Some(13.0)));
    assert_eq!(a["valores"][mat.to_string()]["cf"], 15.0, "14 × 0,6 + 16 × 0,4");
    assert_eq!(a["resultado"], "TRANSITA");
    let b = aluno(&p, beto);
    assert_eq!(b["resultado"], "NAO_TRANSITA", "negativa numa nuclear");
    assert_eq!(b["recurso"].as_array().unwrap().len(), 2, "duas negativas: vai a recurso às duas");
    assert!(a["recurso"].as_array().unwrap().is_empty());

    // o recurso do site: LP 12 (sem exame: é a CF) e MAT 12 (no lugar do exame: 9 × 0,6 + 12 × 0,4 = 10,2)
    crate::sinc::escola::aplicar_pedagogico(&st.pool, &pedagogico(json!([{ "disciplina": "Língua Portuguesa", "nota": 12 }, { "disciplina": "Matemática", "nota": 12 }]))).await.unwrap();
    let b = aluno(&rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await, beto);
    assert_eq!((b["valores"][&lp]["cf_antes"].as_f64(), b["valores"][&lp]["cf"].as_f64()), (Some(8.0), Some(12.0)));
    assert_eq!(b["valores"][mat.to_string()]["cf"], 10.0);
    assert_eq!(b["resultado"], "TRANSITA");
    let boletim = rpc(&st, "escola.boletim", json!({ "matricula_id": beto })).await;
    assert_eq!((boletim["regras"]["do_site"].as_bool(), boletim["resultado"].as_str()), (Some(true), Some("TRANSITA")));
    let notas = rpc(&st, "escola.notas", json!({ "turma_id": t7, "disciplina_id": mat, "trimestre": 3 })).await;
    let nb = notas["alunos"].as_array().unwrap().iter().find(|x| x["matricula_id"] == beto).unwrap().clone();
    assert_eq!((nb["recurso_do_site"].as_bool(), nb["cf_antes"].as_f64(), nb["cf"].as_f64()), (Some(true), Some(9.0), Some(10.0)), "{nb}");

    // o recurso do site não se muda aqui; o da Ana lança-se aqui, enquanto a classe tiver recurso
    let erro = rpc_err(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": mat, "notas": [{ "matricula_id": beto, "nota": 8, "recurso": 15 }] })).await;
    assert!(erro.contains("Beto Ngola: a nota do recurso veio do site"), "{erro}");
    rpc(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": mat, "notas": [{ "matricula_id": beto, "nota": 8, "recurso": 12 }] })).await;
    rpc(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": mat, "notas": [{ "matricula_id": ana, "nota": 16, "recurso": 17 }] })).await;
    sqlx::query("UPDATE escola_regras_do_site SET recurso_max = 0").execute(&st.pool).await.unwrap();
    let erro = rpc_err(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": mat, "notas": [{ "matricula_id": ana, "nota": 16, "recurso": 18 }] })).await;
    assert!(erro.contains("a classe não tem exame de recurso"), "{erro}");
    rpc(&st, "escola.examesGuardar", json!({ "turma_id": t7, "disciplina_id": mat, "notas": [{ "matricula_id": ana, "nota": 16, "recurso": 17 }] })).await;

    // faltas a mais: 3 tempos injustificados de MAT reprovam a Ana
    let mut com_faltas = pedagogico(json!([]));
    com_faltas["pedagogico"][0]["faltas"] = json!([{ "disciplina": "Matemática", "data": ontem, "tipo": "INJUSTIFICADA", "tempos": 3, "motivo": "" }]);
    crate::sinc::escola::aplicar_pedagogico(&st.pool, &com_faltas).await.unwrap();
    assert_eq!(aluno(&rpc(&st, "escola.pauta", json!({ "turma_id": t7 })).await, ana)["resultado"], "NAO_TRANSITA");
    assert_eq!(rpc(&st, "escola.faltasResumo", json!({ "turma_id": t7 })).await["limite"], 3);

    // a 10.ª não tem regras no site: as daqui
    assert_eq!(rpc(&st, "escola.pauta", json!({ "turma_id": t10 })).await["regras"]["do_site"], false);

    // os cursos: os do site só se lêem; os daqui criam-se, mudam-se e apagam-se
    sqlx::query("UPDATE turmas SET sala = 'SALA 1' WHERE id = ?").bind(t7).execute(&st.pool).await.unwrap();
    let c = rpc(&st, "escola.cursos", Value::Null).await;
    let cfb = c["cursos"][0]["id"].as_i64().unwrap();
    assert_eq!((c["cursos"][0]["do_site"].as_i64(), c["regras"].as_array().unwrap().len()), (Some(1), 1));
    // as salas do site (migração 0089), com as turmas do ano corrente que as têm (o nome, sem olhar às maiúsculas)
    assert_eq!((c["salas"][0]["nome"].as_str(), c["salas"][0]["capacidade"].as_i64(), c["salas"][0]["turmas"].as_i64()), (Some("Sala 1"), Some(30), Some(1)), "{}", c["salas"]);
    assert!(rpc_err(&st, "escola.cursoGuardar", json!({ "id": cfb, "nome": "CFB" })).await.contains("vem do site"));
    assert!(rpc_err(&st, "escola.cursoApagar", json!({ "id": cfb })).await.contains("vem do site"));
    assert!(rpc_err(&st, "escola.cursoGuardar", json!({ "nome": "ciências físicas e biológicas" })).await.contains("O site já tem o curso"));
    assert!(rpc_err(&st, "escola.cursoGuardar", json!({ "nome": "Artes", "tipo": "outro" })).await.contains("geral, técnico ou magistério"));
    let inf = rpc(&st, "escola.cursoGuardar", json!({ "nome": "Informática", "sigla": "INF", "tipo": "tecnico" })).await["id"].as_i64().unwrap();
    assert_eq!(escalar(&st, &format!("SELECT classe_final FROM escola_cursos WHERE id = {inf}")).await, 13, "o técnico vai até à 13.ª");

    // o curso das turmas: só no II ciclo; vai ao site com a turma
    let erro = rpc_err(&st, "escola.turmaGuardar", json!({ "id": t7, "ano_lectivo_id": ano, "classe": "7.ª classe", "turma": "A", "curso_id": inf })).await;
    assert!(erro.contains("Só as turmas do II ciclo"), "{erro}");
    rpc(&st, "escola.turmaGuardar", json!({ "id": t10, "ano_lectivo_id": ano, "classe": "10.ª classe", "turma": "A", "curso_id": inf })).await;
    let turmas = rpc(&st, "escola.turmas", json!({ "ano_lectivo_id": ano })).await;
    assert_eq!(turmas.as_array().unwrap().iter().find(|t| t["id"] == t10).unwrap()["curso"], "Informática");
    let regs = crate::sinc::escola::para_o_site(&st.pool, 0).await.unwrap();
    assert_eq!(regs.iter().find(|r| r.tipo == "turma" && r.id == t10).unwrap().item["curso"], "Informática");
    assert!(rpc_err(&st, "escola.cursoApagar", json!({ "id": inf })).await.contains("tem 1 turma(s)"));
    rpc(&st, "escola.cursoGuardar", json!({ "id": inf, "nome": "Informática", "sigla": "INF", "tipo": "tecnico", "activo": false })).await;
    rpc(&st, "escola.turmaGuardar", json!({ "id": t10, "ano_lectivo_id": ano, "classe": "10.ª classe", "turma": "A", "curso_id": inf })).await;
    let outra = rpc(&st, "escola.turmaGuardar", json!({ "ano_lectivo_id": ano, "classe": "10.ª classe", "turma": "B" })).await["id"].as_i64().unwrap();
    let erro = rpc_err(&st, "escola.turmaGuardar", json!({ "id": outra, "ano_lectivo_id": ano, "classe": "10.ª classe", "turma": "B", "curso_id": inf })).await;
    assert!(erro.contains("desactivado"), "{erro}");
    rpc(&st, "escola.turmaGuardar", json!({ "id": t10, "ano_lectivo_id": ano, "classe": "10.ª classe", "turma": "A" })).await;
    rpc(&st, "escola.cursoApagar", json!({ "id": inf })).await;
    assert_eq!(rpc(&st, "escola.cursos", Value::Null).await["cursos"].as_array().unwrap().len(), 1);
    st.pool.close().await;
    let _ = std::fs::remove_dir_all(&pasta);
}
