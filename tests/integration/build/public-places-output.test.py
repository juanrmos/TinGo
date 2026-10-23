"""Exercise the generated-HTML verifier against a built release and invalid copies."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--directory', default='dist')
parser.add_argument('--site')
args = parser.parse_args()
root = Path(__file__).resolve().parents[3]
build = root / args.directory
cache = root / '.cache/public-output-verifier'
cache.mkdir(parents=True, exist_ok=True)


class PublicOutputVerifierTests(unittest.TestCase):
    def verify(self, directory):
        command = [sys.executable, str(root / 'tests/integration/build/public-places-output.py'), '--directory', str(directory)]
        if args.site:
            command.extend(['--site', args.site])
        return subprocess.run(command, cwd=root, capture_output=True, text=True, timeout=15)

    def test_approved_release_passes(self):
        result = self.verify(build)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_unapproved_photo_is_rejected_even_when_file_exists(self):
        with tempfile.TemporaryDirectory(dir=cache, prefix='unapproved-') as directory:
            fixture = Path(directory)
            shutil.copytree(build, fixture, dirs_exist_ok=True)
            shutil.copyfile(fixture / 'images/places/cueva-lechuzas.jpg', fixture / 'images/places/test-only-unapproved.jpg')
            page = fixture / 'es/places/sample-01/index.html'
            page.write_text(page.read_text(encoding='utf-8').replace(
                '/images/places/cueva-lechuzas.jpg', '/images/places/test-only-unapproved.jpg'), encoding='utf-8')
            result = self.verify(fixture)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Unapproved photo in public output', result.stderr)

    def test_missing_photo_requires_unavailable_state(self):
        with tempfile.TemporaryDirectory(dir=cache, prefix='missing-state-') as directory:
            fixture = Path(directory)
            shutil.copytree(build, fixture, dirs_exist_ok=True)
            page = fixture / 'es/places/sample-02/index.html'
            page.write_text(page.read_text(encoding='utf-8').replace(
                'data-photo-unavailable', 'data-test-only-missing-state'), encoding='utf-8')
            result = self.verify(fixture)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Missing photo must have the unavailable state', result.stderr)


if __name__ == '__main__':
    unittest.main(argv=[sys.argv[0]])
