from io import BytesIO
import json
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import zipfile

root = Path(__file__).resolve().parent
manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
version = manifest.get('version')
if not isinstance(version, str) or len(version) > 50 or not re.fullmatch(r'[0-9]+(?:\.[0-9]+)+', version):
    raise SystemExit('Expected a dotted numeric source version in manifest.json')

bundle = root / 'bundled' / version / 'netease.meisource'
payload = BytesIO()
with zipfile.ZipFile(payload, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
    for name in ('manifest.json', 'index.js', 'LICENSE', 'NOTICE'):
        info = zipfile.ZipInfo(name, date_time=(2026, 11, 7, 0, 0, 0))
        info.create_system = 3
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        package.writestr(info, (root / name).read_bytes())

archive = payload.getvalue()
bundle.parent.mkdir(parents=True, exist_ok=True)
with TemporaryDirectory(dir=bundle.parent) as directory:
    staged = Path(directory) / bundle.name
    staged.write_bytes(archive)
    try:
        os.link(staged, bundle)
    except FileExistsError:
        if bundle.read_bytes() != archive:
            raise SystemExit(f'Bundle {version} already exists with different bytes. Bump the source version in package.json.')
