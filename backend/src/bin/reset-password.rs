//! Sets the owner's passphrase when it is forgotten. The site has one account and sign-in asks only
//! for the passphrase, so this replaces that account's hash directly in the database.
//!
//! The new passphrase is read from standard input, never from an argument or an environment
//! variable, so it cannot show up in `ps`, shell history or container metadata, and it is never
//! printed or logged. Run it through `deploy/reset-password.sh`, which prompts without echo.

use std::io::{self, Read};
use std::process::ExitCode;

use genuine_dev::config::Config;
use genuine_dev::infra::auth::{
    MIN_PASSWORD_LEN, find_owner_credentials, hash_password, update_password,
};
use genuine_dev::infra::db;

#[tokio::main]
async fn main() -> ExitCode {
    match run().await {
        Ok(()) => {
            println!("The owner's passphrase was changed. Sign in with the new one.");
            ExitCode::SUCCESS
        }
        Err(message) => {
            eprintln!("reset-password: {message}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), String> {
    let passphrase = read_passphrase()?;
    if passphrase.chars().count() < MIN_PASSWORD_LEN {
        return Err(format!(
            "the passphrase must be at least {MIN_PASSWORD_LEN} characters"
        ));
    }

    let config = Config::from_env().map_err(|e| format!("config: {e}"))?;
    let pool = db::connect(&config.database_url)
        .await
        .map_err(|e| format!("database: {e}"))?;
    let (owner_id, _) = find_owner_credentials(&pool)
        .await
        .map_err(|e| format!("database: {e}"))?
        .ok_or("there is no owner account yet; start the backend once so it seeds one")?;

    let hash = hash_password(&passphrase).map_err(|e| format!("hashing: {e}"))?;
    update_password(&pool, owner_id, &hash)
        .await
        .map_err(|e| format!("database: {e}"))
}

/// One line from stdin, without its line ending.
fn read_passphrase() -> Result<String, String> {
    let mut input = String::new();
    io::stdin()
        .read_to_string(&mut input)
        .map_err(|e| format!("reading stdin: {e}"))?;
    let passphrase = input.trim_end_matches(['\r', '\n']);
    if passphrase.is_empty() {
        return Err("no passphrase on stdin".to_owned());
    }
    Ok(passphrase.to_owned())
}
