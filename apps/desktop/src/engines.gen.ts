// Generated from `Engine::ALL` in dbrew-core by src-tauri/src/bindings.rs. Do not edit.
import type { EngineInfo } from "@/bindings.gen.ts";

export const engines: EngineInfo[] = [
  {
    "id": "postgres",
    "label": "PostgreSQL",
    "endpoint": {
      "kind": "server",
      "defaultPort": 5432
    },
    "fields": [
      {
        "key": "database",
        "label": "Database",
        "kind": {
          "type": "text",
          "default": "postgres"
        },
        "required": false,
        "placeholder": null,
        "hint": null
      }
    ],
    "authMethods": [
      {
        "id": "password",
        "label": "Password",
        "fields": [
          {
            "key": "user",
            "label": "User",
            "kind": {
              "type": "text",
              "default": "postgres"
            },
            "required": false,
            "placeholder": null,
            "hint": null
          },
          {
            "key": "password",
            "label": "Password",
            "kind": {
              "type": "secret"
            },
            "required": false,
            "placeholder": null,
            "hint": null
          }
        ]
      }
    ],
    "createsDatabases": true,
    "managesUsers": true,
    "language": "sql",
    "comingSoon": false
  },
  {
    "id": "mysql",
    "label": "MySQL",
    "endpoint": {
      "kind": "server",
      "defaultPort": 3306
    },
    "fields": [
      {
        "key": "database",
        "label": "Database",
        "kind": {
          "type": "text",
          "default": ""
        },
        "required": false,
        "placeholder": null,
        "hint": "Optional. Leave empty to see every database."
      }
    ],
    "authMethods": [
      {
        "id": "password",
        "label": "Password",
        "fields": [
          {
            "key": "user",
            "label": "User",
            "kind": {
              "type": "text",
              "default": "root"
            },
            "required": false,
            "placeholder": null,
            "hint": null
          },
          {
            "key": "password",
            "label": "Password",
            "kind": {
              "type": "secret"
            },
            "required": false,
            "placeholder": null,
            "hint": null
          }
        ]
      }
    ],
    "createsDatabases": true,
    "managesUsers": true,
    "language": "sql",
    "comingSoon": false
  },
  {
    "id": "mariadb",
    "label": "MariaDB",
    "endpoint": {
      "kind": "server",
      "defaultPort": 3306
    },
    "fields": [
      {
        "key": "database",
        "label": "Database",
        "kind": {
          "type": "text",
          "default": ""
        },
        "required": false,
        "placeholder": null,
        "hint": "Optional. Leave empty to see every database."
      }
    ],
    "authMethods": [
      {
        "id": "password",
        "label": "Password",
        "fields": [
          {
            "key": "user",
            "label": "User",
            "kind": {
              "type": "text",
              "default": "root"
            },
            "required": false,
            "placeholder": null,
            "hint": null
          },
          {
            "key": "password",
            "label": "Password",
            "kind": {
              "type": "secret"
            },
            "required": false,
            "placeholder": null,
            "hint": null
          }
        ]
      }
    ],
    "createsDatabases": true,
    "managesUsers": true,
    "language": "sql",
    "comingSoon": false
  },
  {
    "id": "sqlite",
    "label": "SQLite",
    "endpoint": {
      "kind": "file"
    },
    "fields": [],
    "authMethods": [],
    "createsDatabases": false,
    "managesUsers": false,
    "language": "sql",
    "comingSoon": false
  },
  {
    "id": "redis",
    "label": "Redis",
    "endpoint": {
      "kind": "server",
      "defaultPort": 6379
    },
    "fields": [
      {
        "key": "database",
        "label": "Database",
        "kind": {
          "type": "number",
          "default": 0,
          "min": 0,
          "max": null
        },
        "required": false,
        "placeholder": null,
        "hint": "The database index, 0 to 15 on a default server."
      },
      {
        "key": "tls",
        "label": "TLS",
        "kind": {
          "type": "toggle",
          "default": false
        },
        "required": false,
        "placeholder": null,
        "hint": "Encrypts the connection. Most hosted Redis services need it."
      },
      {
        "key": "verifyCertificate",
        "label": "Verify Certificate",
        "kind": {
          "type": "toggle",
          "default": true
        },
        "required": false,
        "placeholder": null,
        "hint": "With TLS: turn it off for a server you trust whose certificate is expired or self-signed."
      }
    ],
    "authMethods": [
      {
        "id": "password",
        "label": "Password",
        "fields": [
          {
            "key": "user",
            "label": "User",
            "kind": {
              "type": "text",
              "default": ""
            },
            "required": false,
            "placeholder": null,
            "hint": "Only for ACL users (Redis 6 and later)."
          },
          {
            "key": "password",
            "label": "Password",
            "kind": {
              "type": "secret"
            },
            "required": false,
            "placeholder": null,
            "hint": null
          }
        ]
      }
    ],
    "createsDatabases": false,
    "managesUsers": false,
    "language": "redis",
    "comingSoon": false
  }
];
