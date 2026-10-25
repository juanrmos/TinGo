#!/bin/sh
# Disposable PostgreSQL initialization only; never installed by the app image.
set -eu
cp /run/tingo-test/cert.pem "$PGDATA/server.crt"
cp /run/tingo-test/key.pem "$PGDATA/server.key"
chmod 600 "$PGDATA/server.key"
printf '\nssl = on\n' >> "$PGDATA/postgresql.conf"
{
  printf 'hostnossl all all 0.0.0.0/0 reject\nhostnossl all all ::/0 reject\n'
  cat "$PGDATA/pg_hba.conf"
} > "$PGDATA/pg_hba.tls"
mv "$PGDATA/pg_hba.tls" "$PGDATA/pg_hba.conf"
