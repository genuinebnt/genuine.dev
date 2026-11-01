//! Container health probe for `docker compose --wait`.
//!
//! The runtime image is distroless (no shell, no curl), so the compose healthcheck runs this
//! binary instead. It exits 0 only when the API on this container answers `/healthz` with 200.
//! Plain `std` on purpose: a probe that pulled in the async stack would be slower to start than
//! the request it makes.

use std::io::{self, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::process::ExitCode;
use std::time::Duration;

const DEFAULT_PORT: &str = "3001";
const TIMEOUT: Duration = Duration::from_secs(3);

fn main() -> ExitCode {
    match api_is_healthy() {
        Ok(true) => ExitCode::SUCCESS,
        _ => ExitCode::FAILURE,
    }
}

fn api_is_healthy() -> io::Result<bool> {
    let mut stream = TcpStream::connect_timeout(&local_api_address()?, TIMEOUT)?;
    stream.set_read_timeout(Some(TIMEOUT))?;
    stream.write_all(b"GET /healthz HTTP/1.0\r\nHost: localhost\r\n\r\n")?;
    // "HTTP/1.1 200" is exactly twelve bytes; anything shorter or different is unhealthy.
    let mut status_line = [0u8; 12];
    stream.read_exact(&mut status_line)?;
    Ok(status_line.ends_with(b" 200"))
}

/// The server binds `BIND_ADDR` (often `0.0.0.0:3001`); the probe dials the same port on loopback.
fn local_api_address() -> io::Result<SocketAddr> {
    let bind = std::env::var("BIND_ADDR").unwrap_or_default();
    let port = bind.rsplit_once(':').map_or(DEFAULT_PORT, |(_, port)| port);
    format!("127.0.0.1:{port}")
        .parse()
        .map_err(|err| io::Error::new(io::ErrorKind::InvalidInput, err))
}
