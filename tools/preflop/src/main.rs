//! gto-preflop GAME.json OUT.json [--iters N] [--gap BB] [--minutes M] [--min-prob P]
//!            [--save FILE.pfs] [--load FILE.pfs]
//!
//! GAME.json is a GTOpen PreflopConfig. Run in a folder that holds GTOpen's `cache/`
//! (its equity table and value nets). Solves until the summed best-response gap is at
//! most BB, or N iterations, or M minutes, then writes every decision that is reached
//! with at least probability P: the actor's reach and strategy per hand class.
//! --save keeps the solver's state (every 100 iterations and at the end), --load goes on
//! from one; --iters counts the iterations of all runs together.
use solver::preflop::{
    equity::{class_label, EquityTable, NUM_CLASSES},
    estimate_tree, PreflopConfig, PreflopSolver,
};
use std::{sync::Arc, time::Instant};

fn round(v: &[f32]) -> Vec<f64> {
    v.iter().map(|x| (*x as f64 * 1e4).round() / 1e4).collect()
}

fn dump(s: &PreflopSolver, path: &mut Vec<usize>, line: &mut Vec<String>, min: f64, out: &mut Vec<serde_json::Value>) {
    let v = s.node_view(path).expect("node");
    if v.kind != "action" || v.branch_probability < min {
        return;
    }
    let pos = v.actor_pos.clone().unwrap_or_default();
    let strat = v.strategy.as_deref().unwrap_or(&[]);
    out.push(serde_json::json!({
        "line": line.join(" "), "actor": pos, "prob": v.branch_probability, "pot": v.pot,
        "actions": v.actions.iter().map(|a| serde_json::json!({"kind": a.kind, "to": a.to, "freq": a.freq})).collect::<Vec<_>>(),
        "reach": v.reach.as_deref().map(round),
        "strategy": strat.chunks(NUM_CLASSES).map(round).collect::<Vec<_>>(),
    }));
    for (i, a) in v.actions.iter().enumerate() {
        path.push(i);
        let size = if a.kind == "raise" || a.kind == "jam" { format!("{:.4}", a.to).trim_end_matches('0').trim_end_matches('.').to_string() } else { String::new() };
        line.push(format!("{pos}:{}{size}", a.kind));
        dump(s, path, line, min, out);
        line.pop();
        path.pop();
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let opt = |name: &str, d: f64| {
        args.iter().position(|a| a == name).map_or(d, |i| args[i + 1].parse().expect("number"))
    };
    let (iters, gap, minutes, min) =
        (opt("--iters", 2000.0) as usize, opt("--gap", 0.01), opt("--minutes", 300.0), opt("--min-prob", 2e-5));
    let file = |name: &str| args.iter().position(|a| a == name).map(|i| args[i + 1].clone());
    let (load, save) = (file("--load"), file("--save"));
    let cfg: PreflopConfig = serde_json::from_slice(&std::fs::read(&args[0]).expect("game")).expect("config");
    let est = estimate_tree(&cfg).expect("estimate");
    eprintln!("nodes {} action {} arena {:.0} MB", est.nodes, est.action_nodes, est.arena_len as f64 * 8.0 / 1e6);
    let eq = Arc::new(EquityTable::standard());
    let mut s = match &load {
        Some(p) => PreflopSolver::load_game(p, eq).expect("load"),
        None => PreflopSolver::new(cfg.clone(), eq).expect("game"),
    };
    if load.is_some() {
        assert_eq!(serde_json::to_value(&s.cfg).unwrap(), serde_json::to_value(&cfg).unwrap(), "saved for another game");
        eprintln!("loaded at iteration {}", s.iteration);
    }
    let start = Instant::now();
    let mut log = Vec::new();
    for i in s.iteration as usize + 1..=iters {
        s.iterate();
        let mins = start.elapsed().as_secs_f64() / 60.0;
        // A check falls on a value-net refresh (every 50 iterations).
        if i == iters || i % 100 == 0 || mins > minutes {
            let (g, ev) = s.gaps_and_evs();
            let sum: f64 = g.iter().sum();
            eprintln!("iter {i} {mins:.1} min gap {sum:.4} bb {g:.4?} ev {ev:.4?}");
            log.push(serde_json::json!({"iter": i, "minutes": mins, "gaps": g, "evs": ev}));
            if let Some(p) = &save {
                s.save_game(p).expect("save");
            }
            if sum <= gap || mins > minutes {
                break;
            }
        }
    }
    let mut nodes = Vec::new();
    dump(&s, &mut Vec::new(), &mut Vec::new(), min, &mut nodes);
    eprintln!("{} decisions written", nodes.len());
    let labels: Vec<String> = (0..NUM_CLASSES).map(class_label).collect();
    let out = serde_json::json!({"config": cfg, "classes": labels, "log": log, "nodes": nodes});
    std::fs::write(&args[1], serde_json::to_vec(&out).unwrap()).expect("write");
}
