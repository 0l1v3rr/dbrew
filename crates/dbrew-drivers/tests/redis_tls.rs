//! Runs against the TLS port of the seeded Redis from `pnpm db:up`: `pnpm test:db`.

use std::collections::{BTreeMap, BTreeSet};
use std::process::Command;

use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, Endpoint, Engine, FieldValue, SSH_PASSWORD,
    ServerEndpoint, SshAuth, SshTunnel,
};
use dbrew_drivers::{DriverError, connect, test};

const CA: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docker/data/tls/ca.crt");
const TRUSTED: &str = "SSL_CERT_FILE";

/// The trusted certificates are those of the system, unless a variable names others. Setting one in
/// a running process is unsafe, so a test that needs the test CA runs itself again with it. True
/// in that second run.
fn trusts_test_ca(name: &str) -> bool {
    if std::env::var_os(TRUSTED).is_some_and(|file| file == CA) {
        return true;
    }
    let output = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", name, "--ignored"])
        .env(TRUSTED, CA)
        .output()
        .unwrap();
    let text = String::from_utf8_lossy(&output.stdout);
    assert!(
        output.status.success() && text.contains("1 passed"),
        "{text}"
    );
    false
}

fn config(host: &str, port: u16, tls: bool) -> ConnectionConfig {
    ConnectionConfig {
        endpoint: Endpoint::Server(ServerEndpoint {
            host: host.to_owned(),
            port,
            ssh: None,
        }),
        auth_method: Some("password".to_owned()),
        values: BTreeMap::from([("tls".to_owned(), FieldValue::Bool(tls))]),
        saved_secrets: BTreeSet::new(),
    }
}

async fn error(config: ConnectionConfig) -> String {
    test(Engine::Redis, &config, &ConnectionSecrets::default(), None)
        .await
        .unwrap_err()
        .to_string()
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn connects_with_a_certificate_the_system_trusts() {
    if !trusts_test_ca("connects_with_a_certificate_the_system_trusts") {
        return;
    }
    let config = config("localhost", 63791, true);

    let result = test(Engine::Redis, &config, &ConnectionSecrets::default(), None).await;

    assert!(
        result
            .as_ref()
            .is_ok_and(|test| test.server.starts_with("Redis 8.")),
        "{result:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_a_certificate_for_another_host() {
    if !trusts_test_ca("refuses_a_certificate_for_another_host") {
        return;
    }

    let error = error(config("127.0.0.1", 63791, true)).await;

    assert!(
        error.starts_with(
            "the TLS certificate of the server is for another host: certificate not valid for name"
        ),
        "{error}"
    );
}

/// The certificate is for `redis`, the name the bastion knows. The driver connects to the local
/// end of the tunnel, which is a name the certificate does not have.
#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn checks_the_certificate_for_the_real_host_through_a_tunnel() {
    if !trusts_test_ca("checks_the_certificate_for_the_real_host_through_a_tunnel") {
        return;
    }
    let mut config = config("redis", 6380, true);
    if let Endpoint::Server(server) = &mut config.endpoint {
        server.ssh = Some(SshTunnel {
            host: "localhost".to_owned(),
            port: 22220,
            username: "dbrew".to_owned(),
            auth: SshAuth::Password,
        });
    }
    let secrets = ConnectionSecrets([(SSH_PASSWORD.to_owned(), "dbrew".to_owned())].into());
    let Err(DriverError::UnknownHostKey { fingerprint }) =
        test(Engine::Redis, &config, &secrets, None).await
    else {
        panic!("expected an unknown host key");
    };

    let driver = connect(Engine::Redis, &config, &secrets, Some(&fingerprint))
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
async fn refuses_a_certificate_the_system_does_not_trust() {
    let error = error(config("localhost", 63791, true)).await;

    assert!(
        error.contains("does not trust who signed the TLS certificate"),
        "{error}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn takes_any_certificate_when_it_is_not_verified() {
    let mut config = config("127.0.0.1", 63791, true);
    config
        .values
        .insert("verifyCertificate".to_owned(), FieldValue::Bool(false));

    let result = test(Engine::Redis, &config, &ConnectionSecrets::default(), None).await;

    assert!(result.is_ok(), "{result:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_to_turn_tls_on_or_off() {
    let (off, on) = tokio::join!(
        error(config("localhost", 63791, false)),
        error(config("localhost", 63790, true)),
    );

    assert!(off.contains("turn TLS on"), "{off}");
    assert!(on.contains("turn TLS off"), "{on}");
}
