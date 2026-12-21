use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use dbrew_core::{ConnectionSecrets, SSH_PASSPHRASE, SSH_PASSWORD, SshAuth, SshTunnel};
use russh::client::{self, Handle};
use russh::keys::{self, HashAlg, PrivateKeyWithHashAlg, PublicKeyOrCertificate};
use russh::{ChannelOpenFailure, Disconnect};
use tokio::net::TcpListener;
use tokio::task::{JoinHandle, JoinSet};

use crate::DriverError;

const KEEPALIVE: Duration = Duration::from_secs(30);

/// An SSH connection that forwards a local port to the database, like `ssh -L`. Drivers connect
/// to `127.0.0.1:port()`, so every engine with a host and a port works through it.
pub(crate) struct Tunnel {
    port: u16,
    session: Arc<Handle<Client>>,
    forwarding: JoinHandle<()>,
}

struct Client {
    known_host: Option<String>,
}

#[derive(Debug)]
enum ClientError {
    Ssh(russh::Error),
    UnknownHostKey(String),
}

impl From<russh::Error> for ClientError {
    fn from(error: russh::Error) -> Self {
        Self::Ssh(error)
    }
}

impl client::Handler for Client {
    type Error = ClientError;

    async fn check_server_key(
        &mut self,
        key: &PublicKeyOrCertificate,
    ) -> Result<bool, Self::Error> {
        let fingerprint = match key {
            PublicKeyOrCertificate::PublicKey { key, .. } => key.fingerprint(HashAlg::Sha256),
            PublicKeyOrCertificate::Certificate(certificate) => {
                certificate.public_key().fingerprint(HashAlg::Sha256)
            }
        }
        .to_string();
        if self.known_host.as_deref() == Some(fingerprint.as_str()) {
            Ok(true)
        } else {
            Err(ClientError::UnknownHostKey(fingerprint))
        }
    }
}

impl Tunnel {
    /// Connects to the SSH server, which must show the key with the `known_host` fingerprint,
    /// and forwards a local port to `host:port` as seen from that server.
    pub(crate) async fn open(
        ssh: &SshTunnel,
        secrets: &ConnectionSecrets,
        host: &str,
        port: u16,
        known_host: Option<&str>,
    ) -> Result<Self, DriverError> {
        let config = Arc::new(client::Config {
            keepalive_interval: Some(KEEPALIVE),
            ..client::Config::default()
        });
        let client = Client {
            known_host: known_host.map(str::to_owned),
        };
        let mut session = client::connect(config, (ssh.host.as_str(), ssh.port), client)
            .await
            .map_err(|error| match error {
                ClientError::UnknownHostKey(fingerprint) => {
                    DriverError::UnknownHostKey { fingerprint }
                }
                ClientError::Ssh(russh::Error::IO(source)) => DriverError::Unreachable {
                    address: format!("{}:{}", ssh.host, ssh.port),
                    reason: source.to_string(),
                },
                ClientError::Ssh(russh::Error::Disconnect) => DriverError::Ssh(format!(
                    "{} closed the connection, it may limit login attempts",
                    ssh.host
                )),
                ClientError::Ssh(other) => ssh_error(&other),
            })?;
        authenticate(&mut session, ssh, secrets).await?;

        // A database the SSH server cannot reach fails here with the reason, not later as a
        // closed local connection.
        let probe = session
            .channel_open_direct_tcpip(host, port.into(), "127.0.0.1", 0)
            .await
            .map_err(|error| DriverError::Unreachable {
                address: Self::target(ssh, host, port),
                reason: forward_error(&error),
            })?;
        let _ = probe.close().await;

        let listener = TcpListener::bind(("127.0.0.1", 0))
            .await
            .map_err(io_error)?;
        let local_port = listener.local_addr().map_err(io_error)?.port();
        let session = Arc::new(session);
        let forwarding = tokio::spawn(forward(
            listener,
            Arc::clone(&session),
            host.to_owned(),
            port,
        ));
        Ok(Self {
            port: local_port,
            session,
            forwarding,
        })
    }

    /// How errors name a database behind the tunnel.
    pub(crate) fn target(ssh: &SshTunnel, host: &str, port: u16) -> String {
        format!("{host}:{port} from the SSH server {}", ssh.host)
    }

    pub(crate) const fn port(&self) -> u16 {
        self.port
    }

    pub(crate) async fn close(&self) {
        self.forwarding.abort();
        let _ = self
            .session
            .disconnect(Disconnect::ByApplication, "", "en")
            .await;
    }
}

impl Drop for Tunnel {
    fn drop(&mut self) {
        self.forwarding.abort();
    }
}

async fn forward(listener: TcpListener, session: Arc<Handle<Client>>, host: String, port: u16) {
    let mut streams = JoinSet::new();
    while let Ok((mut stream, origin)) = listener.accept().await {
        while streams.try_join_next().is_some() {}
        let session = Arc::clone(&session);
        let host = host.clone();
        streams.spawn(async move {
            let channel = session
                .channel_open_direct_tcpip(
                    host,
                    port.into(),
                    origin.ip().to_string(),
                    origin.port().into(),
                )
                .await;
            if let Ok(channel) = channel {
                let _ =
                    tokio::io::copy_bidirectional(&mut stream, &mut channel.into_stream()).await;
            }
        });
    }
}

async fn authenticate(
    session: &mut Handle<Client>,
    ssh: &SshTunnel,
    secrets: &ConnectionSecrets,
) -> Result<(), DriverError> {
    let user = ssh.username.as_str();
    let accepted = match &ssh.auth {
        SshAuth::Password => session
            .authenticate_password(user, secrets.get(SSH_PASSWORD).unwrap_or_default())
            .await
            .map_err(|error| ssh_error(&error))?
            .success(),
        SshAuth::PublicKey { key_path } => {
            let key = load_key(key_path, secrets.get(SSH_PASSPHRASE)).await?;
            let hash = rsa_hash(session).await?;
            session
                .authenticate_publickey(user, PrivateKeyWithHashAlg::new(Arc::new(key), hash))
                .await
                .map_err(|error| ssh_error(&error))?
                .success()
        }
        SshAuth::Agent => authenticate_with_agent(session, user).await?,
    };
    if accepted {
        return Ok(());
    }
    let credential = match ssh.auth {
        SshAuth::Password => "the password",
        SshAuth::PublicKey { .. } => "the private key",
        SshAuth::Agent => "any key of the SSH agent",
    };
    Err(DriverError::Ssh(format!(
        "{} did not accept {credential} of {user}",
        ssh.host
    )))
}

async fn rsa_hash(session: &Handle<Client>) -> Result<Option<HashAlg>, DriverError> {
    Ok(session
        .best_supported_rsa_hash()
        .await
        .map_err(|error| ssh_error(&error))?
        .flatten())
}

#[cfg(unix)]
async fn authenticate_with_agent(
    session: &mut Handle<Client>,
    user: &str,
) -> Result<bool, DriverError> {
    let agent_error = |error: keys::Error| DriverError::Ssh(format!("SSH agent: {error}"));
    let mut agent = keys::agent::client::AgentClient::connect_env()
        .await
        .map_err(agent_error)?;
    let identities = agent.request_identities().await.map_err(agent_error)?;
    let hash = rsa_hash(session).await?;
    for identity in identities {
        let key = identity.public_key().into_owned();
        let result = session
            .authenticate_publickey_with(user, key, hash, &mut agent)
            .await;
        if result.is_ok_and(|result| result.success()) {
            return Ok(true);
        }
    }
    Ok(false)
}

#[cfg(not(unix))]
async fn authenticate_with_agent(
    _session: &mut Handle<Client>,
    _user: &str,
) -> Result<bool, DriverError> {
    Err(DriverError::Ssh(
        "the SSH agent is not supported on this system yet".to_owned(),
    ))
}

async fn load_key(path: &str, passphrase: Option<&str>) -> Result<keys::PrivateKey, DriverError> {
    let file = expand_home(path);
    let passphrase = passphrase.map(str::to_owned);
    let loaded =
        tokio::task::spawn_blocking(move || keys::load_secret_key(file, passphrase.as_deref()))
            .await
            .map_err(|error| DriverError::Ssh(error.to_string()))?;
    loaded.map_err(|error| {
        DriverError::Ssh(match error {
            keys::Error::KeyIsEncrypted => format!("the private key {path} needs its passphrase"),
            keys::Error::IO(source) => format!("could not read the private key {path}: {source}"),
            _ if is_public_key(path) => {
                format!("{path} is a public key. Choose the private key, the file without .pub")
            }
            other => format!("could not open the private key {path}: {other}"),
        })
    })
}

fn is_public_key(path: &str) -> bool {
    std::fs::read_to_string(expand_home(path))
        .is_ok_and(|text| keys::PublicKey::from_openssh(&text).is_ok())
}

fn forward_error(error: &russh::Error) -> String {
    match error {
        russh::Error::ChannelOpenFailure(ChannelOpenFailure::ConnectFailed) => {
            "nothing answers there. The database host is looked up on the SSH server, not on \
             this computer"
                .to_owned()
        }
        russh::Error::ChannelOpenFailure(ChannelOpenFailure::AdministrativelyProhibited) => {
            "the SSH server does not allow port forwarding".to_owned()
        }
        other => other.to_string(),
    }
}

/// Whether the private key file asks for a passphrase. A file that cannot be read does not: the
/// connection reports it.
pub(crate) fn key_is_encrypted(path: &str) -> bool {
    matches!(
        keys::load_secret_key(expand_home(path), None),
        Err(keys::Error::KeyIsEncrypted)
    )
}

pub(crate) fn expand_home(path: &str) -> PathBuf {
    match (path.strip_prefix("~/"), std::env::home_dir()) {
        (Some(rest), Some(home)) => home.join(rest),
        _ => PathBuf::from(path),
    }
}

fn ssh_error(error: &russh::Error) -> DriverError {
    DriverError::Ssh(error.to_string())
}

fn io_error(error: std::io::Error) -> DriverError {
    DriverError::Ssh(error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_a_path_outside_the_home_folder() {
        assert_eq!(
            expand_home("/keys/id_ed25519"),
            PathBuf::from("/keys/id_ed25519")
        );
    }

    #[test]
    fn expands_the_home_folder() {
        let expanded = expand_home("~/.ssh/id_ed25519");

        assert!(expanded.is_absolute() && expanded.ends_with(".ssh/id_ed25519"));
    }

    #[test]
    fn a_key_file_that_does_not_exist_asks_for_no_passphrase() {
        assert!(!key_is_encrypted("/nowhere/id_ed25519"));
    }
}
