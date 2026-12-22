//! Asks the model set up in Settings → AI for every block in the directive registry and prints which answers pass
//! (`just agent-evals directives live`). It spends from the monthly budget, so it runs only when asked for.

use std::process::ExitCode;

use genuine_dev::api::run_directive_evals;
use genuine_dev::config::Config;
use genuine_dev::infra::db;

#[tokio::main]
async fn main() -> ExitCode {
    match run().await {
        Ok(0) => ExitCode::SUCCESS,
        Ok(failed) => {
            eprintln!("directive-evals: {failed} cases failed");
            ExitCode::FAILURE
        }
        Err(message) => {
            eprintln!("directive-evals: {message}");
            ExitCode::FAILURE
        }
    }
}

/// The number of cases that failed.
async fn run() -> Result<usize, String> {
    let config = Config::from_env().map_err(|error| format!("config: {error}"))?;
    let pool = db::connect(&config.database_url)
        .await
        .map_err(|error| format!("database: {error}"))?;
    let results = run_directive_evals(&pool)
        .await
        .map_err(|error| format!("{error:?}"))?;
    let mut failed = 0;
    for result in &results {
        if result.problems.is_empty() {
            println!("pass  {} ({} attempts)", result.directive, result.attempts);
        } else {
            failed += 1;
            println!("FAIL  {}: {}", result.directive, result.problems.join("; "));
        }
    }
    println!("{} of {} passed", results.len() - failed, results.len());
    Ok(failed)
}
