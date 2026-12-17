use crate::{Store, StoreError};

impl Store {
    /// The fingerprint of the key the user trusted for this SSH server, if any.
    pub async fn ssh_host_key(&self, host: &str, port: u16) -> Result<Option<String>, StoreError> {
        let fingerprint =
            sqlx::query_scalar("SELECT fingerprint FROM ssh_hosts WHERE host = ? AND port = ?")
                .bind(host)
                .bind(port)
                .fetch_optional(&self.pool)
                .await?;
        Ok(fingerprint)
    }

    /// Trusts this key for the SSH server from now on, in place of an earlier one.
    pub async fn trust_ssh_host(
        &self,
        host: &str,
        port: u16,
        fingerprint: &str,
    ) -> Result<(), StoreError> {
        sqlx::query(
            "INSERT INTO ssh_hosts (host, port, fingerprint) VALUES (?, ?, ?) \
             ON CONFLICT (host, port) DO UPDATE SET fingerprint = excluded.fingerprint",
        )
        .bind(host)
        .bind(port)
        .bind(fingerprint)
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use crate::tests::test_store;

    #[tokio::test]
    async fn knows_no_key_of_a_server_it_never_trusted() {
        let (store, _) = test_store().await;

        let key = store.ssh_host_key("bastion", 22).await.unwrap();

        assert_eq!(key, None);
    }

    #[tokio::test]
    async fn remembers_the_trusted_key_per_host_and_port() {
        let (store, _) = test_store().await;
        store
            .trust_ssh_host("bastion", 22, "SHA256:one")
            .await
            .unwrap();

        let keys = (
            store.ssh_host_key("bastion", 22).await.unwrap(),
            store.ssh_host_key("bastion", 2222).await.unwrap(),
        );

        assert_eq!(keys, (Some("SHA256:one".to_owned()), None));
    }

    #[tokio::test]
    async fn replaces_the_key_when_a_new_one_is_trusted() {
        let (store, _) = test_store().await;
        store
            .trust_ssh_host("bastion", 22, "SHA256:one")
            .await
            .unwrap();

        store
            .trust_ssh_host("bastion", 22, "SHA256:two")
            .await
            .unwrap();

        let key = store.ssh_host_key("bastion", 22).await.unwrap();
        assert_eq!(key, Some("SHA256:two".to_owned()));
    }
}
