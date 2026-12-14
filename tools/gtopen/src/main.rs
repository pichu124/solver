//! Solve one flop with GTOpen (https://github.com/MatthewPDingle/GTOpen, Apache-2.0)
//! and write its flop-street decision nodes in the JSON layout of the TexasSolver
//! "dump_flop" command, so js/tsimport.js converts it into a library file unchanged.
//!
//!   gto-dump <config.json> <out.json> [max_iterations] [target_exploit_pct]
//!
//! Env: SOLVER_THREADS=N (default: all cores), SOLVER_STORAGE=f32|i16 (default f32).
//!
//! Conventions of the dump (see js/tsimport.js): player 0 = IP, 1 = OOP; chips as in
//! the config; `value` and `actionValue` are, per hand, the sum over compatible
//! opponent hands of opponent reach x payoff, the payoff counted from the start of
//! the hand with half of the starting pot put in by each player. GTOpen's per-hand
//! EV is cfv / valid + put[p] with put starting at half the pot each, so
//! value = (ev - put[p]) * valid.

use std::sync::{atomic::AtomicBool, Arc};

use serde_json::{json, Value};
use solver::tree::KIND_ACTION;
use solver::{Algorithm, PathStep, RunOptions, Solver, Spot, SpotConfig, Storage};

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() < 3 {
        eprintln!("usage: gto-dump <config.json> <out.json> [max_iterations] [target_exploit_pct]");
        std::process::exit(2);
    }
    let max_iter: u32 = args.get(3).map(|s| s.parse().expect("max_iterations")).unwrap_or(1000);
    let target: f64 = args.get(4).map(|s| s.parse().expect("target")).unwrap_or(0.5);
    if let Ok(t) = std::env::var("SOLVER_THREADS") {
        if let Ok(n) = t.parse::<usize>() {
            rayon::ThreadPoolBuilder::new().num_threads(n).build_global().ok();
        }
    }
    let storage = match std::env::var("SOLVER_STORAGE").as_deref() {
        Ok("i16") => Storage::Compressed,
        _ => Storage::F32,
    };

    let config: SpotConfig =
        serde_json::from_str(&std::fs::read_to_string(&args[1]).expect("cannot read config"))
            .expect("invalid config JSON");
    let t0 = std::time::Instant::now();
    let spot = Spot::new(config).expect("failed to build spot");
    let mut s = Solver::with_storage(Arc::new(spot), storage);
    s.algo = Algorithm::Dcfr;
    s.use_isomorphism = true;
    let stop = AtomicBool::new(false);
    let opts = RunOptions { max_iterations: max_iter, target_exploit_pct: target, check_every: 10 };
    let fin = s.run(&opts, &stop, |p| {
        eprintln!("iter {:5}  {:.3}% pot  [{:.1}s]", p.iteration, p.exploit_pct_pot, p.elapsed_secs);
    });
    let solve_secs = t0.elapsed().as_secs_f64();

    let tree = &s.spot.tree;
    let node_at = |path: &[PathStep]| s.walk_path(path).expect("walk").node_idx as usize;
    let root_street = tree.nodes[node_at(&[])].street;

    // Breadth-first over the flop-street decision nodes, as the TexasSolver dump does.
    let mut paths: Vec<Vec<PathStep>> = vec![vec![]];
    let mut nodes: Vec<Value> = Vec::new();
    let mut hands: Option<[Vec<String>; 2]> = None;
    let mut qi = 0;
    while qi < paths.len() {
        let path = paths[qi].clone();
        qi += 1;
        let view = s.node_view(&path).expect("node_view");
        let actor = view.player.expect("action node") as usize;
        if hands.is_none() {
            hands = Some([0, 1].map(|p| view.players[p].hands.iter().map(|h| h.combo.clone()).collect()));
        }
        let value_of = |ev: Option<f32>, valid: f32, put: f64| -> f64 {
            match ev {
                Some(e) => (e as f64 - put) * valid as f64,
                None => 0.0,
            }
        };
        let mut reach = vec![Value::Null, Value::Null];
        let mut value = vec![Value::Null, Value::Null];
        for p in 0..2 {
            let hs = &view.players[p].hands;
            // Dump index: 0 = IP, 1 = OOP; GTOpen: 0 = OOP, 1 = IP.
            reach[1 - p] = json!(hs.iter().map(|h| h.reach).collect::<Vec<_>>());
            value[1 - p] = json!(hs.iter().map(|h| value_of(h.ev, h.valid, view.put[p])).collect::<Vec<_>>());
        }
        let hs = &view.players[actor].hands;
        let n = hs.len();
        let na = view.actions.len();
        let mut strategy = vec![0f32; na * n];
        let mut action_value = vec![vec![0f64; n]; na];
        for (i, h) in hs.iter().enumerate() {
            let st = h.strategy.as_ref().expect("actor strategy");
            let evs = h.evs.as_ref().expect("actor evs");
            for a in 0..na {
                strategy[a * n + i] = st[a];
                action_value[a][i] = value_of(evs[a], h.valid, view.put[actor]);
            }
        }
        let node_idx = node_at(&path);
        let node = &tree.nodes[node_idx];
        let mut kids = Vec::with_capacity(na);
        for a in 0..na {
            let child = tree.children[node.children_start as usize + a] as usize;
            let cn = &tree.nodes[child];
            if cn.kind == KIND_ACTION && cn.street == root_street {
                let mut cp = path.clone();
                cp.push(PathStep::Action { index: a });
                paths.push(cp);
                kids.push(json!({ "k": "n", "i": paths.len() - 1 }));
            } else {
                kids.push(json!({ "k": "x" }));
            }
        }
        let actions: Vec<String> = view
            .actions
            .iter()
            .map(|a| match a.kind.as_str() {
                "bet" | "raise" => format!("{} {}", a.kind.to_uppercase(), a.amount),
                k => k.to_uppercase(),
            })
            .collect();
        nodes.push(json!({
            "player": 1 - actor,
            "actions": actions,
            "strategy": strategy,
            "reach": reach,
            "value": value,
            "actionValue": action_value,
            "kids": kids,
        }));
    }
    let [h0, h1] = hands.expect("root");
    let out = json!({
        "solver": "gtopen",
        "iterations": fin.iteration,
        "exploitability": fin.exploit_pct_pot,
        "solveSecs": solve_secs,
        "hands": [h1, h0],
        "nodes": nodes,
    });
    std::fs::write(&args[2], serde_json::to_vec(&out).unwrap()).expect("write");
    eprintln!(
        "done: iter {} exploitability {:.3}% pot, {} flop nodes, {:.1}s",
        fin.iteration, fin.exploit_pct_pot, nodes.len(), t0.elapsed().as_secs_f64()
    );
}
