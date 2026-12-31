//! TLS over a connection that is already open (D-057). The host name always goes to the server,
//! also when the certificate is not checked: a proxy finds the right Redis by it.

use std::io;
use std::sync::Arc;
use std::time::Duration;

use tokio::net::TcpStream;
use tokio_rustls::TlsConnector;
use tokio_rustls::client::TlsStream;
use tokio_rustls::rustls::client::danger::{
    HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier,
};
use tokio_rustls::rustls::crypto::{
    CryptoProvider, ring, verify_tls12_signature, verify_tls13_signature,
};
use tokio_rustls::rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use tokio_rustls::rustls::{
    CertificateError, ClientConfig, DigitallySignedStruct, Error, RootCertStore, SignatureScheme,
};

use crate::DriverError;

/// A server without TLS does not answer to it at all.
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Clone)]
pub(super) struct Tls {
    connector: TlsConnector,
    host: ServerName<'static>,
}

impl Tls {
    /// `host` is the name the certificate has to be for.
    pub(super) async fn new(host: &str, verify: bool) -> Result<Self, DriverError> {
        let host = ServerName::try_from(host.to_owned()).map_err(|_| {
            DriverError::InvalidSettings(
                "a TLS certificate cannot be for this host: check the host",
            )
        })?;
        // Reading the trusted certificates of the system blocks.
        let config = tokio::task::spawn_blocking(move || client_config(verify))
            .await
            .map_err(|error| DriverError::Database(error.to_string()))?
            .map_err(|error| DriverError::Database(error.to_string()))?;
        Ok(Self {
            connector: Arc::new(config).into(),
            host,
        })
    }

    pub(super) async fn connect(
        &self,
        stream: TcpStream,
    ) -> Result<TlsStream<TcpStream>, DriverError> {
        let handshake = self.connector.connect(self.host.clone(), stream);
        match tokio::time::timeout(HANDSHAKE_TIMEOUT, handshake).await {
            Ok(Ok(stream)) => Ok(stream),
            Ok(Err(error)) => Err(DriverError::Database(problem(&error))),
            Err(_) => Err(DriverError::Database(NO_TLS.to_owned())),
        }
    }
}

const NO_TLS: &str = "the server does not answer to TLS: check the port, or turn TLS off if the server does not use it";

fn problem(error: &io::Error) -> String {
    let cause = error
        .get_ref()
        .and_then(|error| error.downcast_ref::<Error>());
    let Some(Error::InvalidCertificate(certificate)) = cause else {
        return NO_TLS.to_owned();
    };
    match certificate {
        CertificateError::Expired | CertificateError::ExpiredContext { .. } => {
            "the TLS certificate of the server has expired: renew it on the server, or turn \
             Verify Certificate off until then"
                .to_owned()
        }
        CertificateError::UnknownIssuer => {
            "this computer does not trust who signed the TLS certificate of the server: add the \
             authority to the trusted certificates of the system, or turn Verify Certificate off"
                .to_owned()
        }
        CertificateError::NotValidForName | CertificateError::NotValidForNameContext { .. } => {
            format!("the TLS certificate of the server is for another host: {certificate}")
        }
        other => format!("the TLS certificate of the server was refused: {other}"),
    }
}

// rustls deprecates ring for lacking post-quantum key exchange; sqlx and russh use it too.
#[expect(deprecated)]
fn client_config(verify: bool) -> Result<ClientConfig, Error> {
    let provider = Arc::new(ring::default_provider());
    let builder = ClientConfig::builder_with_provider(Arc::clone(&provider))
        .with_safe_default_protocol_versions()?;
    if !verify {
        return Ok(builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(AnyCertificate(provider)))
            .with_no_client_auth());
    }
    let mut roots = RootCertStore::empty();
    roots.add_parsable_certificates(rustls_native_certs::load_native_certs().certs);
    Ok(builder.with_root_certificates(roots).with_no_client_auth())
}

/// Takes the certificate as it is, for a connection with Verify Certificate off.
#[derive(Debug)]
struct AnyCertificate(Arc<CryptoProvider>);

impl ServerCertVerifier for AnyCertificate {
    fn verify_server_cert(
        &self,
        _end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls12_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls13_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.0.signature_verification_algorithms.supported_schemes()
    }
}

#[cfg(test)]
mod tests {
    use tokio::net::TcpListener;
    use tokio_rustls::LazyConfigAcceptor;
    use tokio_rustls::rustls::server::Acceptor;

    use super::*;

    fn refused(error: CertificateError) -> String {
        problem(&io::Error::new(
            io::ErrorKind::InvalidData,
            Error::InvalidCertificate(error),
        ))
    }

    #[test]
    fn says_what_is_wrong_with_a_certificate() {
        assert!(refused(CertificateError::Expired).contains("has expired"));
        assert!(refused(CertificateError::UnknownIssuer).contains("does not trust who signed"));
        assert!(refused(CertificateError::NotValidForName).contains("for another host"));
        assert!(refused(CertificateError::Revoked).contains("was refused"));
    }

    #[test]
    fn says_that_a_server_has_no_tls() {
        assert_eq!(problem(&io::ErrorKind::UnexpectedEof.into()), NO_TLS);
    }

    #[tokio::test]
    async fn names_the_host_to_the_server_also_without_checking_the_certificate() {
        for verify in [true, false] {
            let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
            let address = listener.local_addr().unwrap();
            let tls = Tls::new("cache.example.com", verify).await.unwrap();
            let client = tokio::spawn(async move {
                let stream = TcpStream::connect(address).await.unwrap();
                tls.connect(stream).await.is_ok()
            });

            let (stream, _) = listener.accept().await.unwrap();
            let start = LazyConfigAcceptor::new(Acceptor::default(), stream)
                .await
                .unwrap();
            let name = start.client_hello().server_name().map(str::to_owned);
            drop(start);

            assert_eq!(name.as_deref(), Some("cache.example.com"));
            assert!(!client.await.unwrap());
        }
    }
}
