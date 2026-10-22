"""Storage races in the disposable database; no backend authorization claim."""
from concurrent.futures import ThreadPoolExecutor
import time
from uuid import uuid4


def run_concurrency_cases(psql):
    ids = {key: str(uuid4()) for key in ('route', 'actor', 'removal', 'request', 'category', 'place', 'revision')}
    application_name = 'tingo_redaction_' + uuid4().hex
    passed = []
    try:
        psql(f"""
BEGIN;
INSERT INTO metric_routes(id,route_kind) VALUES('{ids['route']}','discovery');
INSERT INTO accounts(id,email,password_hash,role_code)
VALUES('{ids['actor']}','{ids['actor']}@example.invalid','synthetic-not-a-login-hash','administrator');
INSERT INTO removal_operations(id,actor_id,reason_code) VALUES('{ids['removal']}','{ids['actor']}','privacy');
INSERT INTO change_requests(id,author_id) VALUES('{ids['request']}','{ids['actor']}');
INSERT INTO categories(id) VALUES('{ids['category']}');
INSERT INTO places(id) VALUES('{ids['place']}');
INSERT INTO place_revisions(id,place_id,change_request_id,base_head_version,action)
VALUES('{ids['revision']}','{ids['place']}','{ids['request']}',0,'upsert');
INSERT INTO place_revision_payloads(id,place_id,category_id,kind,latitude,longitude)
VALUES('{ids['revision']}','{ids['place']}','{ids['category']}','other',-9.3,-76.0);
COMMIT;
""")
        increment = f"""
BEGIN;
SET LOCAL statement_timeout = '5s';
INSERT INTO daily_page_views(route_id,utc_date,view_count) VALUES('{ids['route']}','2026-10-22',1)
ON CONFLICT (route_id,utc_date) DO UPDATE SET view_count=daily_page_views.view_count+EXCLUDED.view_count;
SELECT pg_sleep(0.2);
COMMIT;
"""
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(psql, increment) for _ in range(2)]
            for future in futures:
                future.result(timeout=15)
        count = psql(f"SELECT view_count FROM daily_page_views WHERE route_id='{ids['route']}';").stdout.strip()
        if count != '2':
            raise RuntimeError('Concurrent aggregate increments lost a write: ' + count)
        passed.append('C01 simultaneous aggregate upserts preserve both increments')

        # Observe the eraser sleeping *after* it took the envelope lock and marked
        # redaction, then start the writer. This avoids a timing-only race fixture.
        erase = f"""
SET application_name = '{application_name}';
BEGIN;
SET LOCAL statement_timeout = '8s';
SELECT id FROM place_revisions WHERE id='{ids['revision']}' FOR UPDATE;
DELETE FROM place_revision_payloads WHERE id='{ids['revision']}';
UPDATE place_revisions SET redacted_at=now(),removal_operation_id='{ids['removal']}' WHERE id='{ids['revision']}';
SELECT pg_sleep(3);
COMMIT;
"""
        with ThreadPoolExecutor(max_workers=2) as pool:
            eraser = pool.submit(psql, erase)
            deadline = time.monotonic() + 6
            while True:
                waiting = psql(f"SELECT count(*) FROM pg_stat_activity WHERE application_name='{application_name}' "
                               "AND state='active' AND wait_event='PgSleep';").stdout.strip()
                if waiting == '1':
                    break
                if eraser.done():
                    eraser.result()
                    raise RuntimeError('Redaction finished before race synchronization')
                if time.monotonic() >= deadline:
                    raise RuntimeError('Redaction race synchronization deadline exceeded')
                time.sleep(0.05)
            resurrect_sql = f"""\\set VERBOSITY verbose
SET application_name = '{application_name}_writer';
SET statement_timeout = '5s';
INSERT INTO place_revision_payloads(id,place_id,category_id,kind,latitude,longitude)
VALUES('{ids['revision']}','{ids['place']}','{ids['category']}','other',-9.3,-76.0);
"""
            writer = pool.submit(psql, resurrect_sql, check=False)
            deadline = time.monotonic() + 6
            while True:
                blocked = psql(f"SELECT count(*) FROM pg_stat_activity WHERE application_name='{application_name}_writer' "
                               "AND state='active' AND wait_event_type='Lock';").stdout.strip()
                if blocked == '1':
                    break
                if writer.done() or eraser.done():
                    raise RuntimeError('Resurrection writer did not demonstrably wait on the eraser lock')
                if time.monotonic() >= deadline:
                    raise RuntimeError('Writer lock-wait observation deadline exceeded')
                time.sleep(0.05)
            resurrection = writer.result(timeout=15)
            eraser.result(timeout=15)
        if resurrection.returncode == 0 or '23514' not in resurrection.stdout or 'Redacted revision' not in resurrection.stdout:
            raise RuntimeError('Concurrent resurrection did not fail at the redaction guard: ' + resurrection.stdout)
        remaining = psql(f"SELECT count(*) FROM place_revision_payloads WHERE id='{ids['revision']}';").stdout.strip()
        if remaining != '0':
            raise RuntimeError('Concurrent resurrection left a payload')
        passed.append('C02 committed redaction rejects a waiting payload resurrection')
        return passed
    finally:
        # Exact fresh fixture UUIDs only; no preexisting data or table-wide cleanup.
        psql(f"""
BEGIN;
DELETE FROM daily_page_views WHERE route_id='{ids['route']}';
DELETE FROM metric_routes WHERE id='{ids['route']}';
DELETE FROM place_revision_payloads WHERE id='{ids['revision']}';
DELETE FROM place_revisions WHERE id='{ids['revision']}';
DELETE FROM places WHERE id='{ids['place']}';
DELETE FROM categories WHERE id='{ids['category']}';
DELETE FROM change_requests WHERE id='{ids['request']}';
DELETE FROM removal_operations WHERE id='{ids['removal']}';
DELETE FROM accounts WHERE id='{ids['actor']}';
COMMIT;
""")
