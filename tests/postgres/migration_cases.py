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
                         'src/domain/identity.ts',
                         'src/infrastructure/postgres', 'src/infrastructure/security',
                         'docs/data-platform/schema.proposed.sql'):
            bundle.add(ROOT / relative, arcname=relative)
    container = docker(
        'create', '--pull', 'never', '--name', f'tingo-migration-tools-{uuid4().hex}',
        '--label', 'dev.tingo.purpose=migration-validation',
        '--network', f'container:{postgres_container}', '--read-only', '--user', 'node',
        '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges=true',
        '--memory', '384m', '--cpus', '1', '--pids-limit', '128',
        '--tmpfs', '/work:rw,noexec,nosuid,size=128m,mode=1777',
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
        for relative in ('tools/database/roles.mjs', 'tools/database/role-cases.mjs',
                         'tools/database/migrate.mjs', 'tools/database/disposable-cases.mjs')
    }
    report['identityInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('tools/database/identity-cases.mjs', 'tools/database/bootstrap-administrator.mjs',
                         'src/application/identity/account-service.ts', 'src/infrastructure/postgres/account-store.ts',
                         'tools/database/account-cases.mjs', 'src/application/identity/contracts.ts', 'src/application/identity/identity-service.ts',
                         'src/domain/identity.ts', 'src/infrastructure/postgres/identity-store.ts',
                         'src/infrastructure/security/identity-security.mjs')
    }
    report['ownershipInputSha256'] = {
        relative: hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()
        for relative in ('tools/database/ownership-cases.mjs',
                         'src/application/catalog/ownership-service.ts',
                         'src/infrastructure/postgres/ownership-store.ts')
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
        output = docker('exec', container, 'node', '/work/tools/database/disposable-cases.mjs', timeout=90).stdout.strip()
        result = json.loads(output)
        if len(result.get('passed', [])) != 8 or len(result.get('versions', [])) != 6:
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
        report['migrationCases'] = result
        return result
    finally:
        docker('rm', '--force', '--volumes', container)
        report['migrationSidecarRemoved'] = True
