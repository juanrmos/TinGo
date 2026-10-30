"""Run the pinned Node migration tooling beside the networkless disposable DB."""
import hashlib
import json
from pathlib import Path
import re
import tarfile
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]


def run_migration_cases(docker, postgres_container, node_image, report, report_dir):
    metadata = json.loads(docker('image', 'inspect', node_image).stdout)[0]
    image_id = metadata['Id']
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', image_id):
        raise RuntimeError('Unexpected migration Node image ID')
    archive = report_dir / 'migration-tools.tar'
    with tarfile.open(archive, 'w') as bundle:
        for relative in ('tools/database', 'database', 'src/application/identity', 'src/application/catalog',
                         'src/domain',
                         'src/data/province-region.ts', 'src/data/leoncio-prado-boundary.json', 'src/config/server.ts',
                         'src/infrastructure/postgres', 'src/infrastructure/security', 'src/infrastructure/media', 'src/infrastructure/http', 'src/infrastructure/removal',
                         'docs/data-platform/schema.proposed.sql', '.cache/connected-dist', 'package.json'):
            bundle.add(ROOT / relative, arcname=relative)
        # Stream local JS runtime dependencies only. Native build/dev packages
        # are unnecessary for the no-op image service and are platform-specific.
        def runtime_files(info):
            parts = Path(info.name).parts
            if any(part in {'.bin', '@types', '@img', '@esbuild', '@rollup',
                            'typescript', 'sharp', 'esbuild'} for part in parts):
                return None
            return info
        bundle.add(ROOT / 'node_modules', arcname='node_modules', filter=runtime_files)
    container = docker(
        'create', '--pull', 'never', '--name', f'tingo-migration-tools-{uuid4().hex}',
        '--label', 'dev.tingo.purpose=migration-validation',
        '--network', f'container:{postgres_container}', '--read-only', '--user', 'node',
        '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges=true',
        '--memory', '512m', '--cpus', '1', '--pids-limit', '128',
        '--tmpfs', '/work:rw,noexec,nosuid,size=256m,mode=1777',
        '--tmpfs', '/tmp:rw,noexec,nosuid,size=32m,mode=1777',
        '--env', 'TINGO_DISPOSABLE_TEST=1', '--workdir', '/work',
        image_id, 'node', '-e', 'setInterval(() => {}, 1000)',
    ).stdout.strip()
    if not re.fullmatch(r'[0-9a-f]{64}', container):
        raise RuntimeError('Unexpected migration sidecar ID')
    report['migrationNodeImageId'] = image_id
    report['migrationSidecarRemoved'] = False
    report['migrationManifestSha256'] = hashlib.sha256((ROOT / 'database/migration-manifest.json').read_bytes()).hexdigest()
    report['migrationLockfileSha256'] = hashlib.sha256((ROOT / 'tools/database/package-lock.json').read_bytes()).hexdigest()
    report['roleInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('tools/database/roles.mjs', 'tools/database/validation/role-cases.mjs',
                         'tools/database/migrate.mjs', 'tools/database/validation/disposable-cases.mjs')
    }
    report['identityInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('tools/database/validation/identity-cases.mjs', 'tools/database/bootstrap-administrator.mjs',
                         'src/application/identity/account-service.ts', 'src/infrastructure/postgres/account-store.ts',
                         'tools/database/validation/account-cases.mjs', 'src/application/identity/contracts.ts', 'src/application/identity/identity-service.ts',
                         'src/domain/identity/identity.ts', 'src/infrastructure/postgres/identity-store.ts', 'src/infrastructure/postgres/database.ts',
                         'src/infrastructure/security/identity-security.mjs')
    }
    report['ownershipInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('tools/database/validation/ownership-cases.mjs',
                         'src/application/catalog/ownership-service.ts',
                         'src/infrastructure/postgres/ownership-store.ts')
    }
    report['contentInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('tools/database/validation/content-cases.mjs',
                         'src/application/catalog/content-service.ts',
                         'src/infrastructure/postgres/content-store.ts',
                         'src/domain/discovery/region.ts', 'src/domain/discovery/radius.ts',
                         'src/data/province-region.ts', 'src/data/leoncio-prado-boundary.json')
    }
    report['publicInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('tools/database/validation/public-cases.mjs', 'src/application/catalog/public-catalog.ts',
                         'src/infrastructure/postgres/public-store.ts', 'src/infrastructure/postgres/runtime-database.ts',
                         'src/server/runtime.ts', 'src/config/server.ts',
                         'src/server/http.ts', 'src/infrastructure/media/approved-images.ts', 'src/middleware.ts',
                         'src/server/routes/api.ts', 'src/server/routes/media.ts',
                         'src/components/places/ApprovedPlaceDetails.astro', 'astro.config.mjs', 'package-lock.json')
    }
    report['authInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('src/server/auth.ts', 'src/server/identity/account-http.ts', 'src/server/catalog/ownership-http.ts', 'src/infrastructure/postgres/auth-throttle.ts',
                         'src/server/catalog/owner-business-http.ts', 'src/application/catalog/owner-business-service.ts',
                         'src/infrastructure/postgres/owner-business-store.ts', 'src/infrastructure/http/owner-business-client.ts',
                         'src/application/catalog/price-report-service.ts', 'src/server/catalog/price-report-http.ts',
                         'src/infrastructure/postgres/price-report-store.ts', 'src/infrastructure/http/price-report-client.ts',
                         'src/application/catalog/dashboard-service.ts', 'src/infrastructure/postgres/dashboard-store.ts',
                         'src/server/catalog/page-views-http.ts',
                         'src/application/catalog/removal-service.ts', 'src/domain/catalog/removal-manifest.ts',
                         'src/infrastructure/postgres/removal-store.ts', 'src/infrastructure/postgres/removal-restore.ts',
                         'src/infrastructure/removal/manifest-files.ts', 'src/server/catalog/removal-http.ts',
                         'tools/database/removal-manifest.mjs',
                         'tools/database/removal-workflow.mjs', 'src/infrastructure/removal/cleanup-files.ts',
                         'src/infrastructure/security/identity-security.d.mts',
                         'tools/database/validation/http-identity-cases.mjs',
                         'tools/database/validation/ownership-http-cases.mjs',
                         'src/infrastructure/http/ownership-client.ts', 'src/infrastructure/http/auth-client.ts',
                         'database/migrations/1792627200008_http_identity.sql')
    }
    try:
        docker('start', container)
        state = json.loads(docker('inspect', container).stdout)[0]
        if state['HostConfig']['NetworkMode'] != f'container:{postgres_container}' or state['HostConfig'].get('PortBindings'):
            raise RuntimeError('Unexpected migration sidecar network configuration')
        if any(mount.get('Type') != 'tmpfs' for mount in state['Mounts']):
            raise RuntimeError('Migration sidecar must not attach host directories or volumes')
        # Docker cp writes through the rootfs and fails with a read-only root.
        # Stream into the running process instead; only /work tmpfs is written.
        docker('exec', '-i', container, 'tar', '--no-same-owner', '-xf', '-', '-C', '/work',
               stdin_bytes=archive.read_bytes())
        output = docker('exec', container, 'node', '/work/tools/database/validation/disposable-cases.mjs', timeout=90).stdout.strip()
        result = json.loads(output)
        if len(result.get('passed', [])) != 8 or len(result.get('versions', [])) != 23:
            raise RuntimeError('Unexpected migration case result: ' + output)
        roles = result.get('roleCases', {})
        if len(roles.get('passed', [])) != 16 or not roles.get('databaseRemoved') or not roles.get('rolesRemoved'):
            raise RuntimeError('Unexpected role isolation result: ' + output)
        if len(roles.get('identityCases', {}).get('passed', [])) != 12:
            raise RuntimeError('Unexpected identity transaction result: ' + output)
        if len(roles.get('identityCases', {}).get('accountCases', {}).get('passed', [])) != 12:
            raise RuntimeError('Unexpected account lifecycle result: ' + output)
        if len(roles.get('identityCases', {}).get('ownershipCases', {}).get('passed', [])) != 17:
            raise RuntimeError('Unexpected ownership workflow result: ' + output)
        if len(roles.get('identityCases', {}).get('contentCases', {}).get('passed', [])) != 21:
            raise RuntimeError('Unexpected content review result: ' + output)
        public_cases = roles.get('identityCases', {}).get('publicCases', {})
        if len(public_cases.get('passed', [])) != 7 or not public_cases.get('serverStopped'):
            raise RuntimeError('Unexpected connected public server result: ' + output)
        auth_cases = public_cases.get('authCases', {})
        if len(auth_cases.get('passed', [])) != 24 or not auth_cases.get('serverStopped'):
            raise RuntimeError('Unexpected HTTP identity result: ' + output)
        report['migrationCases'] = result
        return result
    finally:
        docker('rm', '--force', '--volumes', container)
        report['migrationSidecarRemoved'] = True
