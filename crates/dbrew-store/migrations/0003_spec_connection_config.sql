-- Development builds before D-030 kept host, database and user at the top level of `config`.
-- Rewrite those rows into { endpoint, authMethod, values, savedSecrets }.
UPDATE connections
SET config = CASE config ->> '$.kind'
    WHEN 'file' THEN json_object(
        'endpoint', json_object('kind', 'file', 'path', config ->> '$.path'),
        'authMethod', NULL,
        'values', json_object(),
        'savedSecrets', json_array()
    )
    ELSE json_object(
        'endpoint', json_object(
            'kind', 'server',
            'host', config ->> '$.host',
            'port', config ->> '$.port',
            'ssh', json_remove(config -> '$.ssh', '$.saveCredentials')
        ),
        'authMethod', 'password',
        'values', json_object(
            'database', CASE engine
                WHEN 'redis' THEN CAST(config ->> '$.database' AS INTEGER)
                ELSE config ->> '$.database'
            END,
            'user', config ->> '$.username'
        ),
        'savedSecrets', json((
            SELECT json_group_array(name)
            FROM (
                SELECT 'password' AS name WHERE config ->> '$.savePassword'
                UNION ALL
                SELECT 'ssh-password'
                WHERE config ->> '$.ssh.saveCredentials' AND config ->> '$.ssh.auth.method' = 'password'
                UNION ALL
                SELECT 'ssh-passphrase'
                WHERE config ->> '$.ssh.saveCredentials' AND config ->> '$.ssh.auth.method' = 'publicKey'
            )
        ))
    )
END
WHERE config -> '$.endpoint' IS NULL;
