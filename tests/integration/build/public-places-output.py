"""Inspect generated public HTML without executing client JavaScript."""
import argparse
import json
from html.parser import HTMLParser
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--directory', default='dist')
parser.add_argument('--site')
args = parser.parse_args()

class Document(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.tags = []
        self.modal_tags = []
        self.in_modal = False
        self.text = []
        self.feed(content)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        if tag == 'dialog' and dict(attrs).get('id') == 'place-details':
            self.in_modal = True
        if self.in_modal:
            self.modal_tags.append((tag, dict(attrs)))

    def handle_endtag(self, tag):
        if tag == 'dialog':
            self.in_modal = False

    def handle_data(self, data):
        self.text.append(data)

root = Path(__file__).resolve().parents[3]
build = root / args.directory
places = json.loads((root / 'src/data/places.json').read_text(encoding='utf-8'))
approved_images = set(json.loads((root / 'src/config/public-media.json').read_text(encoding='utf-8'))['approvedImages'])
for lang in ('es', 'en'):
    generated = sorted(path.parent.name for path in (build / lang / 'places').glob('*/index.html'))
    assert generated == sorted(place['id'] for place in places)
    for place in places:
        path = f'/{lang}/places/{place["id"]}/'
        document = Document((build / path.lstrip('/') / 'index.html').read_text(encoding='utf-8'))
        name = place['nameEn'] if lang == 'en' else place['name']
        assert name in ''.join(document.text)
        description = place.get('descriptionEn') if lang == 'en' else place.get('description')
        if description:
            assert description in ''.join(document.text)
            assert any(tag == 'meta' and attrs.get('name') == 'description' and attrs.get('content') == description for tag, attrs in document.tags)
        for source in place.get('sources', []):
            assert any(tag == 'a' and attrs.get('href') == source['url'] for tag, attrs in document.tags)
        assert any(tag == 'time' and attrs.get('datetime') == place['sourceCheckedOn'] for tag, attrs in document.tags)
        links = [attrs for tag, attrs in document.tags if tag == 'link']
        canonical = [attrs['href'] for attrs in links if attrs.get('rel') == 'canonical']
        assert canonical == ([args.site.rstrip('/') + path] if args.site else [])
        alternates = {attrs['hreflang']: attrs['href'] for attrs in links if attrs.get('rel') == 'alternate'}
        assert alternates == ({locale: args.site.rstrip('/') + f'/{locale}/places/{place["id"]}/' for locale in ('es', 'en')} if args.site else {})
        assert not any(tag == 'meta' and attrs.get('name') == 'robots' for tag, attrs in document.tags)
        assert any(tag == 'dialog' and 'open' in attrs for tag, attrs in document.modal_tags)
        assert not any(tag == 'dd' or tag == 'script' for tag, attrs in document.modal_tags)
        images = [attrs for tag, attrs in document.modal_tags if tag == 'img']
        unavailable = any('data-photo-unavailable' in attrs for tag, attrs in document.modal_tags)
        if images:
            assert len(images) == 1 and images[0].get('alt', '').strip()
            assert images[0]['src'] in approved_images, 'Unapproved photo in public output'
            assert (build / images[0]['src'].lstrip('/')).is_file()
            assert not unavailable
        else:
            assert unavailable, 'Missing photo must have the unavailable state'
assert (build / '404.html').exists()
print(f'Passed: all {len(places) * 2} generated locale pages contain raw names, correct canonical/alternate policy and no unintended noindex; public ID set matches catalog.')
