import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from '../../../src/infrastructure/http/load-catalog.ts';
import { categories, usePublishedCategories } from '../../../src/config/categories.ts';

test('connected discovery requests the canonical Astro endpoint and accepts a newly provisioned empty catalog', async () => {
  const previous = categories;
  try {
    const places = await loadCatalog(new AbortController().signal, async (url) => {
      // Astro's trailingSlash=always rejects this API URL without the final slash.
      if (url !== '/api/v1/public/catalog/') return new Response(null, { status: 404 });
      return Response.json({ revision: '0', categories: [], places: [] });
    }, true);
    assert.deepEqual(places, []);
  } finally { usePublishedCategories(previous); }
});
