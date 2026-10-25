# Encrypted backup export and isolated recovery

Status: implemented locally on `feature/durable-storage-operations`, 2026-10-25.
Extends [coordinated backups](coordinated-backups.md) and
[local retention](backup-retention.md). No real backup, remote transfer, remote
expiry, scheduler installation, credential change or deployment was performed.

Continuation: [versioned S3 transfer and retained readback](off-host-backups.md)
now implement the transport contract. Actual AWS setup and live acceptance remain
pending; independent current-ledger custody remains separate.

## Objective, plan and acceptance

Prepare a verified database/media bundle for transport to independently managed
storage, and recover the original bundle without needing the original database,
media tree or database credentials. Encryption and verification use Node's
built-in cryptography; no dependency or migration is added.

Implementation order: reuse private-root and canonical-receipt validation;
stream authenticated encryption with per-package key derivation; verify every
encrypted member before publication; provide read-only verification and isolated
recovery; test corruption, wrong identities/keys and actual PostgreSQL recovery.

Acceptance requires identical recovered database/media bytes, refusal of changed
or incomplete packages, no overwrites of published destinations, and unchanged
active media/current independent removal history. Failed recovery remains
private and incomplete; it never becomes a published recovery unit.

The remote provider, credentials, upload/download protocol, object immutability,
remote inventory/retention and alert delivery remain deployment decisions.
A local encrypted export does not establish an off-host recovery point. The
admin workspace visual review and real-device/PWA acceptance remain separate.

## Configuration and key custody

Use Node 24 and existing absolute private directories. Configure:

| Variable | Purpose |
| --- | --- |
| `TINGO_STORAGE_DATASET_ID` | Existing dataset UUID; required for every action. |
| `TINGO_BACKUP_ENCRYPTED_ROOT` | Existing encrypted package directory. |
| `TINGO_BACKUP_KEY_FILE` | Absolute path to an existing raw, cryptographically random 32-byte key. |
| `TINGO_BACKUP_ROOT` | Existing coordinated backup root; export only. |
| `TINGO_MEDIA_ROOT` | Active media root; export validates separation only. |
| `TINGO_REMOVAL_MANIFEST_DIR` | Current independent ledger root; export validates separation only. |
| `TINGO_BACKUP_RECOVERY_ROOT` | Existing empty private directory for isolated bundle recovery. |
| `TINGO_BACKUP_OFFLINE=1` | Explicit stopped-writer assertion for export/recovery. |

The key's directory and every configured store must be mutually separate after
resolution, outside public/build directories. Neither linked root directories
nor linked/nonregular/multiply-linked input files are accepted. POSIX key files
must have owner-only permissions. On Windows, provision a restricted ACL for
the operator; Node's file mode does not establish Windows ACL confidentiality.
Protect directory write access from unrelated processes throughout an operation.

The key is raw binary, not a password, hexadecimal text or a signing/session key.
Generate it once in the dedicated private key directory using a cryptographically
secure random generator. For example, after configuring its absolute path:

```powershell
node --input-type=module -e "import { randomBytes } from 'node:crypto'; import { writeFileSync } from 'node:fs'; writeFileSync(process.env.TINGO_BACKUP_KEY_FILE, randomBytes(32), { flag: 'wx', mode: 0o600 });"
```

Keep a separately protected recovery copy of the key and record which exports
use it. Never place the key in the encrypted package, Git, container images,
command arguments or log output. Key loss makes recovery impossible. Key
rotation uses a new key file and a different encrypted root; existing exports
retain their original key. Possession of a key permits both decryption and
creation of authenticated packages: this is not a separate origin signature.

## Export, copy and verify

Stop backup-store writers, including local expiry, before asserting offline mode.
The application database itself is not accessed by these commands. Export an
existing fully verified UUID bundle:

```powershell
node tools/database/backup-encryption.mjs export YOUR_BACKUP_UUID
node tools/database/backup-encryption.mjs verify YOUR_BACKUP_UUID
```

Export takes the existing backup root's `.backup-lock` and the encrypted root's
`.export-lock`; it refuses pending expiry and existing destinations. It validates
the source, encrypts to a private `.incomplete-UUID` directory, verifies all
ciphertext by decrypting/hashing it without writing plaintext, and publishes the
package under the original backup UUID only after successful checks and sync.
The source bundle, live media and independent ledger are never changed.

Use an approved transport to copy the entire published encrypted UUID directory
to separate storage. Download into a private destination and run `verify` there,
using the same dataset/backup UUID and separately obtained key. Verification
needs only the encrypted root and key; it does not read a database or original
stores, acquire locks, or write plaintext. Run it against a completed copy;
partial transfer, unexpected entries, wrong identities or authentication failure
return exit 1 with a fixed private error. Successful commands return safe JSON
identifiers/counts, without keys, payloads or original media names.

Keep transport completion, verified download and recovery-drill evidence outside
the package. This CLI does not perform a network transfer or enforce provider
retention. Local expiry does not consult an off-host receipt; review independent
verified copies and the current ledger before authorizing local expiry.

## Recover a bundle and restore its database

Prepare a separate empty private recovery root; keep application/offline writers
away from it. Configure the encrypted root, key, dataset and recovery root, then:

```powershell
node tools/database/backup-encryption.mjs recover YOUR_BACKUP_UUID
```

Recovery takes `.backup-lock` in that empty recovery root and authenticates the
receipt before creating any output. Members decrypt into a new private
`.incomplete-UUID` directory with exclusive file creation. Plaintext is
provisional until each authentication tag, expected size and SHA-256 passes.
Full coordinated-bundle verification and directory sync precede publication as
`RECOVERY_ROOT/BACKUP_UUID`. Existing recovery contents are refused. Recovery
requires no original stores and never restores PostgreSQL automatically.

Follow the [database/media recovery procedure](coordinated-backups.md) using
the recovered bundle, a fresh database/media destination and the **independently
retained current removal ledger**. The bundle contains only the historical ledger
hash, not current removal coverage. Encryption does not waive replay/reconciliation
or the runtime restore gate. Independent encrypted off-host ledger retention is
still required and is outside this package format.

## Format and interruption behavior

Version 1 is a directory containing canonical `envelope.json` and numbered
`00000.bin`, `00001.bin`, etc. The public envelope identifies version/algorithm,
backup UUID, dataset UUID and a random 32-byte salt. Times, original filenames
and payload hashes stay in the encrypted receipt. File count and ciphertext
lengths remain observable; no compression or padding is provided.

HKDF-SHA-256 derives a 32-byte package key from the master key, salt and context
`tingo-encrypted-backup-v1`. Each member uses AES-256-GCM, a fresh random 12-byte
nonce and a 16-byte tag. Its associated data is the exact canonical envelope
(including final LF) followed by the decimal member index in UTF-8. A member is
`nonce || ciphertext || tag`. Member zero is canonical `receipt.json`; member
one is `database.dump`; remaining members follow receipt media order. This binds
members to their package, identity and position. All expected names and hashes
are checked; unrecognized or missing members fail closed.

The receipt is bounded at 16 MiB; payload I/O uses fixed-size chunks. Existing
backup media/count/aggregate limits still apply. A single encrypted member must
not exceed 64 GiB minus 32 bytes, the GCM per-invocation plaintext bound. Larger
database backups need a future chunked format or reviewed external backup tool;
they are refused rather than silently split.

Failures preserve private incomplete bytes. Do not upload incomplete directories
or use provisional recovered plaintext. Inspect failures and choose a fresh
empty recovery root for retry; no automatic cleanup, stale-lock stealing or
recursive deletion is provided. A process crash can leave an operation lock;
investigate writer ownership before operator recovery. A rename followed by a
sync failure may already have published a complete package: inspect and verify
that UUID before retry. Windows directory-sync limitations from the coordinated
backup runbook apply. No remote deletion command is included.

## Verification — 2026-10-25

- TypeScript passes. The default suite discovers 212 tests: 211 pass on Windows
  and the POSIX permission test is skipped there.
- The existing networkless Linux fixture, UID 1000 with read-only source and
  private tmpfs, passes all 26 backup/retention/encryption cases, including POSIX
  permissions. It uses the existing reviewed image; no image/package download.
- The real disposable PostgreSQL erasure/restore test passes after routing its
  actual custom archive/media bundle through export, verification and recovery.
  Later independent-ledger replay removes erased bytes and retains the survivor.
- All 17 migration checksums and eight database artifact tests pass. Local CLI
  tests cover export, verification after copying the encrypted directory,
  recovery and fixed-error exits. Ciphertext corruption/truncation, cross-package
  swaps, wrong keys/identities, extra/missing files, hard links, unsafe roots,
  competing locks and pending expiry are refused.
- The default connected server build passes. Operational encryption tools remain
  outside the runtime dependency graph; no browser or application UI changed.

Linux evidence remains ignored at `.cache/backup-maintenance-linux-report.json`.
Test keys, bundles, media and the disposable database fixture are removed. No
production or remote durability claim follows from these local tests.

Cryptographic API reference: [Node 24 crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html),
including GCM final authentication, explicit tag length, random bytes and HKDF.
