"""Validate the review draft in a new local-only, disposable PostgreSQL container."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--context', default='desktop-linux')
    parser.add_argument('--image', required=True, help='Existing local official postgres image tag, digest or image ID; never pulled')
    args = parser.parse_args()

    def docker(*parts, sql=None, check=True, timeout=30):
        result = subprocess.run(
            ['docker', '--context', args.context, *parts], input=sql,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
            encoding='utf-8', errors='replace', timeout=timeout, cwd=ROOT,
        )
        if check and result.returncode:
            raise RuntimeError(result.stdout.strip())
        return result

    endpoint = json.loads(docker('context', 'inspect', args.context, '--format', '{{json .Endpoints.docker.Host}}').stdout)
    if not re.match(r'^(npipe://|unix://)', endpoint):
        raise RuntimeError('Only a local Docker named pipe or Unix socket is allowed')
    image = json.loads(docker('image', 'inspect', args.image).stdout)[0]
    image_id = image['Id']
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', image_id):
        raise RuntimeError('Unexpected local image ID')

    schema = ROOT / 'docs/data-platform/schema.proposed.sql'
    cases = Path(__file__).with_name('schema-cases.sql')
    schema_sql = schema.read_text(encoding='utf-8')
    cases_sql = cases.read_text(encoding='utf-8')
    # No configurable DSN, existing container, bind mount, named volume or port.
    name = f'tingo-schema-validation-{uuid4().hex}'
    container = docker(
        'create', '--pull', 'never', '--name', name,
        '--label', 'dev.tingo.purpose=schema-validation',
        '--network', 'none', '--read-only', '--user', 'postgres',
        '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges=true',
        '--memory', '384m', '--cpus', '1', '--pids-limit', '128',
        '--tmpfs', '/tmp:rw,noexec,nosuid,size=192m,mode=1777',
        '--tmpfs', '/var/run/postgresql:rw,noexec,nosuid,size=4m,mode=1777',
        '--env', 'PGDATA=/tmp/tingo-pgdata',
        '--env', 'POSTGRES_DB=tingo_schema_validation',
        '--env', 'POSTGRES_HOST_AUTH_METHOD=trust',
        image_id, 'postgres', '-c', 'listen_addresses=127.0.0.1',
        '-c', 'shared_buffers=16MB', '-c', 'max_connections=12',
    ).stdout.strip()
    if not re.fullmatch(r'[0-9a-f]{64}', container):
        raise RuntimeError(f'Unexpected container ID: {container}')

    report = {
        'startedAt': datetime.now(timezone.utc).isoformat(),
        'imageId': image_id, 'repoDigests': image.get('RepoDigests', []),
        'schemaSha256': hashlib.sha256(schema_sql.encode()).hexdigest(),
        'casesSha256': hashlib.sha256(cases_sql.encode()).hexdigest(),
        'scope': 'Draft DDL and database constraints; no backend, authorization or concurrency implementation',
        'containerRemoved': False,
    }
    report_dir = ROOT / '.cache/postgres-validation'
    report_dir.mkdir(parents=True, exist_ok=True)

    def psql(sql, check=True):
        return docker('exec', '-i', container, 'psql', '-X', '-qAt',
                      '-h', '127.0.0.1', '-U', 'postgres', '-d',
                      'tingo_schema_validation', '-v', 'ON_ERROR_STOP=1',
                      sql=sql, check=check)

    try:
        docker('start', container)
        deadline = time.monotonic() + 45
        while True:
            # TCP avoids connecting to the entrypoint's temporary Unix-only server.
            ready = psql('SELECT 1;', check=False)
            if ready.returncode == 0:
                break
            if time.monotonic() >= deadline:
                raise RuntimeError('PostgreSQL readiness deadline exceeded: ' + ready.stdout)
            time.sleep(0.5)
        state = json.loads(docker('inspect', container).stdout)[0]
        host = state['HostConfig']
        if host['NetworkMode'] != 'none' or host.get('PortBindings'):
            raise RuntimeError('Unexpected network configuration')
        if any(m.get('Type') not in ('tmpfs', 'volume') or
               (m.get('Type') == 'volume' and not re.fullmatch(r'[0-9a-f]{64}', m.get('Name', '')))
               for m in state['Mounts']):
            raise RuntimeError('Only tmpfs and fresh anonymous image volumes are allowed')
        report['isolation'] = {'networkMode': host['NetworkMode'], 'publishedPorts': False,
                               'readOnlyRoot': host['ReadonlyRootfs'], 'bindMounts': False}
        report['serverVersion'] = psql('SHOW server_version;').stdout.strip()
        empty = psql("SELECT count(*) FROM information_schema.tables WHERE table_schema='public';").stdout.strip()
        if empty != '0':
            raise RuntimeError('Test database was not empty')
        applied = psql(schema_sql)
        result = psql(cases_sql)
        output = applied.stdout + result.stdout
        (report_dir / 'output.txt').write_text(output, encoding='utf-8')
        passed = re.findall(r'NOTICE:\s+PASS ([^\r\n]+)', result.stdout)
        expected = int(re.search(r'-- EXPECTED_CASES: (\d+)', cases_sql)[1])
        if len(passed) != expected:
            raise RuntimeError(f'Expected {expected} case markers; got {len(passed)}')
        clean = psql('SELECT (SELECT count(*) FROM accounts) + (SELECT count(*) FROM places) + '
                     '(SELECT count(*) FROM change_requests) + (SELECT count(*) FROM media_assets);').stdout.strip()
        if clean != '0':
            raise RuntimeError('Synthetic fixtures did not roll back')
        report['fixturesRolledBack'] = True
        report.update(outcome='passed', passed=passed, caseCount=len(passed))
        print(f"PostgreSQL {report['serverVersion']}: draft DDL applied; {len(passed)} database cases passed.")
    except BaseException as error:
        report.update(outcome='failed', error=str(error))
        raise
    finally:
        # Only the exact ID created above is removed, including its own anonymous
        # image-declared volumes. No named or preexisting volume is ever attached.
        try:
            docker('rm', '--force', '--volumes', container)
            report['containerRemoved'] = True
        finally:
            report['finishedAt'] = datetime.now(timezone.utc).isoformat()
            (report_dir / 'report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print('Temporary container removed. Evidence: .cache/postgres-validation/report.json')


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, OSError, subprocess.SubprocessError) as error:
        print(f'Validation failed: {error}', file=sys.stderr)
        sys.exit(1)
