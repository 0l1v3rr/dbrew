//! Runs against the bastion and the seeded PostgreSQL, MySQL and Redis from `pnpm db:up`: `pnpm test:db`.

use std::collections::{BTreeMap, BTreeSet};

use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, Endpoint, Engine, FieldValue, SSH_PASSPHRASE,
    SSH_PASSWORD, ServerEndpoint, SshAuth, SshTunnel,
};
use dbrew_drivers::{DriverError, connect, secrets_to_ask, test};

fn key_file(name: &str) -> String {
    format!(
        "{}/../../docker/data/ssh/{name}",
        env!("CARGO_MANIFEST_DIR")
    )
}

fn key(name: &str) -> SshAuth {
    SshAuth::PublicKey {
        key_path: key_file(name),
    }
}

fn through_bastion(auth: SshAuth, port: u16) -> ConnectionConfig {
    ConnectionConfig {
        endpoint: Endpoint::Server(ServerEndpoint {
            host: "postgres".to_owned(),
            port,
            ssh: Some(SshTunnel {
                host: "localhost".to_owned(),
                port: 22220,
                username: "dbrew".to_owned(),
                auth,
            }),
        }),
        auth_method: Some("password".to_owned()),
        values: BTreeMap::from([
            ("database".to_owned(), FieldValue::Text("shop".to_owned())),
            ("user".to_owned(), FieldValue::Text("dbrew".to_owned())),
        ]),
        saved_secrets: BTreeSet::new(),
    }
}

fn secrets(ssh: &[(&str, &str)]) -> ConnectionSecrets {
    ConnectionSecrets(
        [("password", "dbrew")]
            .iter()
            .chain(ssh)
            .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
            .collect(),
    )
}

async fn host_key() -> String {
    let config = through_bastion(SshAuth::Password, 5432);
    match test(Engine::Postgres, &config, &secrets(&[]), None).await {
        Err(DriverError::UnknownHostKey { fingerprint }) => fingerprint,
        other => panic!("expected an unknown host key, got {other:?}"),
    }
}

async fn server_of(auth: SshAuth, ssh: &[(&str, &str)]) -> String {
    let config = through_bastion(auth, 5432);
    let known_host = host_key().await;
    test(Engine::Postgres, &config, &secrets(ssh), Some(&known_host))
        .await
        .unwrap()
        .server
}

async fn error_of(auth: SshAuth, ssh: &[(&str, &str)], port: u16) -> DriverError {
    let config = through_bastion(auth, port);
    let known_host = host_key().await;
    test(Engine::Postgres, &config, &secrets(ssh), Some(&known_host))
        .await
        .unwrap_err()
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn shows_the_key_of_an_ssh_server_it_was_not_told_to_trust() {
    let fingerprint = host_key().await;

    assert!(fingerprint.starts_with("SHA256:"), "{fingerprint}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_an_ssh_server_that_shows_another_key() {
    let config = through_bastion(SshAuth::Password, 5432);

    let error = test(
        Engine::Postgres,
        &config,
        &secrets(&[(SSH_PASSWORD, "dbrew")]),
        Some("SHA256:another"),
    )
    .await
    .unwrap_err();

    assert_eq!(
        error,
        DriverError::UnknownHostKey {
            fingerprint: host_key().await
        }
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reaches_the_database_through_a_tunnel_with_a_password() {
    let server = server_of(SshAuth::Password, &[(SSH_PASSWORD, "dbrew")]).await;

    assert!(server.starts_with("PostgreSQL 18"), "{server}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reaches_mysql_through_a_tunnel() {
    let mut config = through_bastion(SshAuth::Password, 3306);
    if let Endpoint::Server(server) = &mut config.endpoint {
        server.host = "mysql".to_owned();
    }
    let known_host = host_key().await;

    let result = test(
        Engine::Mysql,
        &config,
        &secrets(&[(SSH_PASSWORD, "dbrew")]),
        Some(&known_host),
    )
    .await;

    assert!(
        result
            .as_ref()
            .is_ok_and(|test| test.server.starts_with("MySQL")),
        "{result:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_the_keys_of_redis_through_a_tunnel() {
    let mut config = through_bastion(SshAuth::Password, 6379);
    if let Endpoint::Server(server) = &mut config.endpoint {
        server.host = "redis".to_owned();
    }
    config.values = BTreeMap::from([(
        "user".to_owned(),
        FieldValue::Text("dbrew_readonly".to_owned()),
    )]);
    let known_host = host_key().await;

    let driver = connect(
        Engine::Redis,
        &config,
        &secrets(&[(SSH_PASSWORD, "dbrew")]),
        Some(&known_host),
    )
    .await
    .unwrap();
    let value = driver
        .keys()
        .unwrap()
        .key_value("shop:string:counter", None)
        .await;
    driver.close().await;

    assert!(value.is_ok(), "{value:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reaches_the_database_through_a_tunnel_with_a_private_key() {
    let server = server_of(key("id_ed25519"), &[]).await;

    assert!(server.starts_with("PostgreSQL 18"), "{server}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn opens_a_private_key_with_its_passphrase() {
    let server = server_of(key("id_ed25519_passphrase"), &[(SSH_PASSPHRASE, "dbrew")]).await;

    assert!(server.starts_with("PostgreSQL 18"), "{server}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_the_schema_of_two_connections_through_their_own_tunnels() {
    let config = through_bastion(SshAuth::Password, 5432);
    let secrets = secrets(&[(SSH_PASSWORD, "dbrew")]);
    let known_host = host_key().await;
    let open = || connect(Engine::Postgres, &config, &secrets, Some(&known_host));
    let (first, second) = (open().await.unwrap(), open().await.unwrap());

    let (one, two) = tokio::join!(first.schema(), second.schema());
    first.close().await;
    second.close().await;

    assert_eq!(one.unwrap(), two.unwrap());
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_that_the_ssh_server_did_not_accept_the_password() {
    let error = error_of(SshAuth::Password, &[(SSH_PASSWORD, "wrong")], 5432).await;

    assert_eq!(
        error.to_string(),
        "SSH: localhost did not accept the password of dbrew"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_that_the_private_key_needs_its_passphrase() {
    let error = error_of(key("id_ed25519_passphrase"), &[], 5432).await;

    assert!(
        error.to_string().ends_with("needs its passphrase"),
        "{error}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_which_database_the_ssh_server_could_not_reach() {
    let error = error_of(SshAuth::Password, &[(SSH_PASSWORD, "dbrew")], 1).await;

    assert_eq!(
        error.to_string(),
        "could not reach postgres:1 from the SSH server localhost: nothing answers there. The \
         database host is looked up on the SSH server, not on this computer"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_that_the_chosen_file_is_the_public_key() {
    let error = error_of(key("id_ed25519.pub"), &[], 5432).await;

    assert!(
        error.to_string().ends_with(
            "id_ed25519.pub is a public key. Choose the private key, the file without .pub"
        ),
        "{error}"
    );
}

#[test]
#[ignore = "needs pnpm db:up"]
fn asks_for_the_passphrase_only_of_a_key_that_has_one() {
    let asked = |name: &str| -> Vec<_> {
        secrets_to_ask(Engine::Postgres, &through_bastion(key(name), 5432))
            .iter()
            .map(|field| field.key)
            .collect()
    };

    assert_eq!(
        (asked("id_ed25519"), asked("id_ed25519_passphrase")),
        (vec!["password"], vec!["password", SSH_PASSPHRASE])
    );
}
