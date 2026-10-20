const value = process.env.PUBLIC_SITE_URL;
try {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new Error();
} catch {
  console.error('PUBLIC_SITE_URL must be an absolute HTTPS origin without credentials, path, query or fragment.');
  process.exit(1);
}
