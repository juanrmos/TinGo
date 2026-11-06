# Off-host encrypted backups with Amazon S3

Status: implemented locally, 2026-10-25. Offline contract tests pass; actual AWS
CLI installation, account/bucket configuration and live service acceptance are
pending. No account, bucket, policy, remote object or paid resource was created.
Extends [encrypted export/recovery](encrypted-backups.md) and
[local retention](backup-retention.md).

## Destination decision and scope

The owner delegated the destination choice. Use Amazon S3 Standard in a separate
backup account/bucket with Block Public Access, versioning and Object Lock. This
matches TinGO's immutable UUID recovery units and requires no backup endpoint or
SSH access on the application host. The existing local cipher/key format remains
the confidentiality boundary. An S3-compatible protocol alone does not guarantee
the conditional-write, checksum, version and retention behavior required here;
the initial adapter targets AWS commercial-region endpoints explicitly.

No region or account is invented for deployment. Choose the actual supported
commercial region alongside the host and record storage, request and full-readback
egress costs using [current S3 pricing](https://aws.amazon.com/s3/pricing/).
S3 Standard keeps recovery reads immediately available; no archive transition is
configured. Retention starts at an explicit 30–3650 days in GOVERNANCE mode.
That mode is enforced against the dedicated uploader by denying retention bypass
and deletion. A separately privileged account administrator can change access or
bypass governance; this is not COMPLIANCE-mode immutability.

Acceptance requires checksum-acknowledged conditional puts, exact object version
IDs, full ciphertext readback plus authenticated package verification, and a
version-pinned commit receipt before a successful upload result. Download needs
a separately trusted checkpoint and never replaces an existing local package.

Implementation order: isolated AWS CLI adapter; bucket-protection preflight;
bounded immutable member upload; download/readback and final commit receipt;
version-pinned recovery download; networkless failure and subprocess tests.
No source migration, package dependency, automatic backup creation, remote
deletion, lifecycle installation or task activation is included.

## Prerequisites and operator configuration

Install/review AWS CLI v2 separately on the operation host. Set an absolute
`TINGO_AWS_CLI_PATH` to its regular executable (`aws.exe` on Windows). This
implementation does not download a client or invoke a shell. Configure a dedicated
named AWS profile in that operator's default protected AWS configuration files;
review any profile credential helper. The child process removes ambient AWS
access keys, endpoint overrides, custom AWS config-file environment overrides,
application credentials and Node options, selects the named profile explicitly,
uses HTTPS and disables instance-metadata fallback and automatic CLI prompting.
Refresh expiring profile credentials before an operation; failed uploads are not
retried automatically.

Provision the bucket and access separately, then configure:

| Variable | Required value |
| --- | --- |
| `TINGO_AWS_CLI_PATH` | Absolute reviewed AWS CLI v2 executable. |
| `TINGO_BACKUP_S3_PROFILE` | Dedicated profile name. |
| `TINGO_BACKUP_S3_ACCOUNT_ID` | Expected 12-digit owner account ID. Every API request checks it. |
| `TINGO_BACKUP_S3_REGION` | Actual AWS commercial region, for example `us-east-1`. |
| `TINGO_BACKUP_S3_BUCKET` | Existing private bucket, lower-case letters/digits/hyphens. |
| `TINGO_BACKUP_S3_PREFIX` | Reviewed lower-case prefix, for example `tingo`; no empty, dot or parent segments. |
| `TINGO_BACKUP_S3_RETENTION_DAYS` | Explicit integer, 30–3650. |
| `TINGO_BACKUP_TRANSFER_SCRATCH_ROOT` | Existing private scratch root, separate from encrypted packages and key directory. |
| `TINGO_BACKUP_ENCRYPTED_ROOT` | Existing encrypted-package root; a download UUID must not already exist here. |
| `TINGO_BACKUP_KEY_FILE` | Existing separately protected raw encryption key. |
| `TINGO_STORAGE_DATASET_ID` | Existing dataset UUID. |

The [dedicated uploader policy template](../../../infra/aws/backup-transfer-policy.json)
scopes permissions to one bucket and dataset prefix. Replace its bucket/dataset
placeholders and match the prefix before review/installation. It allows inspection
of bucket protection, retained uploads and versioned readback; it explicitly denies
object/version deletion and governance bypass. Give a recovery-only principal just
`s3:GetObjectVersion` and `s3:GetObjectRetention` for that prefix. Bucket protection,
Object Lock activation, profile provisioning and IAM installation remain separate
operator actions. Do not attach broad administrator permissions to the uploader.

Upload refuses suspended/missing versioning, missing Object Lock or any disabled
bucket-level Block Public Access flag. Every object, including the final receipt,
is uploaded with SHA-256, `If-None-Match: *`, GOVERNANCE retention and an explicit
retain-until timestamp. GETs pin versions and verify returned retention metadata.
The tool never calls list, delete, bucket mutation or retention-bypass operations.

## Upload and preserve the checkpoint

Create and verify the [encrypted UUID package](encrypted-backups.md) first. Then:

```powershell
node tools/database/backup-transfer.mjs upload YOUR_BACKUP_UUID
```

Upload needs no application/database credentials or stopped application service.
It holds `.export-lock` in the local encrypted root and `.transfer-lock` in the
scratch root; keep manual encrypted-store writers stopped. It authenticates the
local package and preflights all object sizes before the first remote write.
Objects use a new transfer UUID below:

```text
PREFIX/DATASET_UUID/backups/BACKUP_UUID/TRANSFER_UUID/
```

Each member is uploaded once, read back by its returned version, matched to its
size/SHA-256 and authenticated with the local encryption key. Only then is a
canonical `receipt.json` uploaded and read back. That receipt names exact versions,
ciphertext sizes/hashes, destination identity and retention deadline. It contains
no keys, original media names, account/catalog payloads or removal history.

The success JSON includes `transferId`, receipt `versionId`, receipt `sha256` and
`retainUntil`, plus backup/dataset identity. Preserve this **complete checkpoint**
in separately protected recovery records with account/region/bucket/prefix and
key-custody information. Download trusts that checkpoint, not an unversioned
latest object or bucket listing. Losing the checkpoint requires operator
reconstruction and verification; no automatic discovery bypass is provided.

Readback downloads encrypted bytes, not plaintext. It costs additional requests
and potentially egress equal to the package size. Allow scratch space for a full
encrypted package. Successful readback removes only its known temporary files;
failure preserves private incomplete attempts for inspection.

## Download, decrypt and restore

On the recovery host, obtain the trusted checkpoint and key independently.
Configure the same destination identity, a private scratch directory and an
encrypted root without that backup UUID. Use the checkpoint's exact values:

```powershell
node tools/database/backup-transfer.mjs download YOUR_BACKUP_UUID YOUR_TRANSFER_UUID YOUR_RECEIPT_VERSION YOUR_RECEIPT_SHA256 YOUR_RETAIN_UNTIL_TIMESTAMP
node tools/database/backup-encryption.mjs verify YOUR_BACKUP_UUID
```

Download pins the receipt version and verifies its trusted hash before accepting
any member paths. It downloads exact member versions into a private incomplete
directory, validates lengths/hashes and the complete encrypted package, then
publishes the local UUID atomically. It never decrypts into active media or
restores a database. Continue with isolated `backup-encryption.mjs recover` and
the [coordinated database/media restore](coordinated-backups.md).

Always retain and recover the **current independent removal ledger** separately
from database/media backups, then replay/reconcile before serving. This transport
does not yet encrypt or upload that ledger; separate off-host ledger/key custody
remains a required operational gate. An uploaded historical database/media
package alone does not establish complete disaster recovery.

## Retention, failures and limits

Retention preserves each exact uploaded object version until its recorded
deadline. It does not guarantee a number of recent recovery points, run new
backups, monitor freshness or erase objects when the deadline passes. Configure
monitoring/creation and review inventory before introducing provider lifecycle
expiry. Keep independent ledger history and key/checkpoint records outside
database/media expiry. No remote delete or lifecycle template is installed.

Each ciphertext object is limited conservatively to 5,000,000,000 bytes; larger
members are refused before remote upload. Multipart support needs its own retry,
version and retention contract. Commit receipts are capped at 2 MiB and member
count follows the existing backup bounds. A process has a 15-minute deadline,
10-second connection and 60-second read timeout, bounded JSON output and fixed
private diagnostics. A failed/unknown result is not retried automatically.

Partial transfers have unique prefixes and remain retained remotely; no success
checkpoint is emitted. Failure after final receipt publication may have committed
a valid transfer even if acknowledgement/cleanup was lost. Preserve remote state
and inspect that attempt; a later upload uses a different transfer UUID. Local
publication followed by sync/cleanup failure may already have published the
downloaded UUID: verify it before retry. Never clear crashed locks or delete
private incomplete attempts without investigating writer ownership.

## Executed verification — 2026-10-25

- TypeScript and connected server build pass.
- Default Windows suite: 223 discovered, 222 passed, one POSIX case skipped.
- Restricted Linux fixture: all 37 backup/retention/encryption/S3 contract cases
  pass, with read-only source, UID 1000, no network and existing image
  `tingo-connected-test:1792900423235`. Suites run sequentially to stay within
  the existing 64-PID/256-MiB limits. An initial concurrent run failed to start a
  child; the sequential run passes without relaxing container restrictions.
- The injected S3 command adapter exercises actual ciphertext files, complete
  readback, version-pinned download and decryption to identical bundle receipts.
  Cases cover partial upload, corrupt/oversized/malformed/foreign data, wrong
  checkpoint/version, protection failures, retention loss, unsafe paths, locks,
  wrong keys and fixed private failures. Real Node subprocess tests exercise
  execution, output bounds, process deadlines and discarded stderr.
- No AWS CLI was installed or AWS service contacted. Live CLI argument support,
  profile/IAM/TLS/region acceptance, returned metadata, actual retention, billing,
  external ledger custody and deployed recovery remain unverified. These tests
  prove the local contract, not remote durability.

The ignored Linux report is `.cache/backup-maintenance-linux-report.json`.
Owned test containers, keys and filesystem fixtures are removed.

References: [conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html),
[Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html),
[PutObject CLI](https://docs.aws.amazon.com/cli/latest/reference/s3api/put-object.html)
and [GetObject CLI](https://docs.aws.amazon.com/cli/latest/reference/s3api/get-object.html).
