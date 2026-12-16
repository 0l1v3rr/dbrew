use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use crate::{Store, StoreError};

const KEYCHAIN_SERVICE: &str = "app.dbrew.desktop";

#[derive(Debug, thiserror::Error)]
#[error("keychain error: {0}")]
pub struct SecretError(#[from] keyring::Error);

pub trait SecretStore: Send + Sync {
    fn set(&self, key: &str, secret: &str) -> Result<(), SecretError>;
    fn delete(&self, key: &str) -> Result<(), SecretError>;
}

pub fn connection_secret_key(connection_id: &str, name: &str) -> String {
    format!("connection/{connection_id}/{name}")
}

#[derive(Debug, Default)]
pub struct Keychain;

impl Keychain {
    fn entry(key: &str) -> Result<keyring::Entry, SecretError> {
        Ok(keyring::Entry::new(KEYCHAIN_SERVICE, key)?)
    }
}

impl SecretStore for Keychain {
    fn set(&self, key: &str, secret: &str) -> Result<(), SecretError> {
        Ok(Self::entry(key)?.set_password(secret)?)
    }

    fn delete(&self, key: &str) -> Result<(), SecretError> {
        match Self::entry(key)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(error) => Err(error.into()),
        }
    }
}

impl Store {
    async fn with_secrets<T, F>(&self, job: F) -> Result<T, StoreError>
    where
        T: Send + 'static,
        F: FnOnce(&dyn SecretStore) -> Result<T, SecretError> + Send + 'static,
    {
        let secrets = Arc::clone(&self.secrets);
        Ok(tokio::task::spawn_blocking(move || job(secrets.as_ref())).await??)
    }

    pub(crate) async fn set_secrets(
        &self,
        entries: Vec<(String, String)>,
    ) -> Result<(), StoreError> {
        self.with_secrets(move |secrets| {
            entries
                .iter()
                .try_for_each(|(key, secret)| secrets.set(key, secret))
        })
        .await
    }

    pub(crate) async fn delete_secrets(&self, keys: Vec<String>) -> Result<(), StoreError> {
        self.with_secrets(move |secrets| {
            keys.iter()
                .map(|key| secrets.delete(key))
                .fold(Ok(()), Result::and)
        })
        .await
    }
}

#[derive(Debug, Default)]
pub struct MemorySecrets {
    secrets: Mutex<HashMap<String, String>>,
}

impl MemorySecrets {
    pub fn get(&self, key: &str) -> Option<String> {
        self.lock().get(key).cloned()
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, String>> {
        self.secrets
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

impl SecretStore for MemorySecrets {
    fn set(&self, key: &str, secret: &str) -> Result<(), SecretError> {
        self.lock().insert(key.to_owned(), secret.to_owned());
        Ok(())
    }

    fn delete(&self, key: &str) -> Result<(), SecretError> {
        self.lock().remove(key);
        Ok(())
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    #[derive(Debug, Default)]
    pub(crate) struct LockedKeychain;

    fn locked() -> SecretError {
        SecretError(keyring::Error::NoStorageAccess(
            std::io::Error::other("locked").into(),
        ))
    }

    impl SecretStore for LockedKeychain {
        fn set(&self, _key: &str, _secret: &str) -> Result<(), SecretError> {
            Err(locked())
        }

        fn delete(&self, _key: &str) -> Result<(), SecretError> {
            Err(locked())
        }
    }
}
