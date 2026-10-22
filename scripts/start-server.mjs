// The connected build contains its pool/config checks. No automatic migration.
process.env.HOST??='127.0.0.1';
process.env.PORT??='4322';
await import('../.cache/connected-dist/server/entry.mjs');
