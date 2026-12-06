#!/usr/bin/env python3
"""Verify and stage a WebAdmin-only release. The active web root stays untouched."""
import argparse
import hashlib
import io
import json
import re
import shutil
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

GITHUB = 'https://github.com/zedarvates/ultimate-odycer-webadmin/releases'
VERSION = re.compile(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-rc\.([1-9]\d*))?')
MAX_ARCHIVE = 64 * 1024**2


def version(value):
    match = VERSION.fullmatch(value) if isinstance(value, str) else None
    if not match:
        raise ValueError('invalid WebAdmin version')
    return (*map(int, match.groups()[:3]), match[4] is None, int(match[4] or 0))


def require_https(url):
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.fragment:
        raise ValueError('an HTTPS URL without credentials or fragment is required')
    return url


class HttpsRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        require_https(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url, limit):
    with urllib.request.build_opener(HttpsRedirect()).open(require_https(url), timeout=15) as result:
        content = result.read(limit + 1)
    if len(content) > limit:
        raise ValueError('response exceeds its size limit')
    return content


def channel_source(mode, pinned, custom):
    if mode == 'stable' and not pinned and not custom:
        return GITHUB + '/latest/download'
    if mode == 'fixed' and pinned and not custom:
        version(pinned)
        return GITHUB + f'/download/v{pinned}'
    if mode == 'custom' and custom and not pinned:
        return require_https(custom.rstrip('/'))
    raise ValueError('invalid channel options for this mode')


def verified_release(mode, source, public_key, current, server, schema, pinned=None, server_commit=None):
    raw = download(source + '/manifest.json', 16384)
    signature = download(source + '/manifest.sig', 64)
    Ed25519PublicKey.from_public_bytes(public_key).verify(signature, raw)
    manifest = json.loads(raw)
    manifest_type = manifest.get('schema')
    if manifest_type not in ('ultimate-odycer.webadmin-release/v1', 'ultimate-odycer.webadmin-release/v2'):
        raise ValueError('incompatible manifest type')
    target = manifest['version']
    ordered = version(target)
    if mode == 'fixed' and target != pinned:
        raise ValueError('manifest does not match the pinned version')
    if mode == 'stable' and not ordered[3]:
        raise ValueError('the stable channel rejects release candidates')
    if server not in manifest['server_versions'] or schema < manifest['schema_min']:
        raise ValueError('incompatible Zig server or PostgreSQL schema')
    if manifest_type == 'ultimate-odycer.webadmin-release/v2':
        commits = manifest.get('server_commits')
        if not isinstance(commits, list) or not commits or any(
            not isinstance(commit, str) or not re.fullmatch(r'[0-9a-f]{40}', commit) for commit in commits
        ):
            raise ValueError('invalid Zig server commit requirements')
        if server_commit not in commits:
            raise ValueError('incompatible Zig server commit (supply --server-commit from the live server)')
    artifact = manifest['artifact']
    if not re.fullmatch(r'[0-9a-f]{64}',artifact['sha256']) or not 0 < artifact['bytes'] <= MAX_ARCHIVE:
        raise ValueError('invalid artifact metadata')
    require_https(artifact['url'])
    if ordered < version(current):
        raise ValueError('the installed WebAdmin is newer')
    return manifest


def stage(manifest, directory):
    artifact = manifest['artifact']
    data = download(artifact['url'], artifact['bytes'])
    if len(data) != artifact['bytes'] or hashlib.sha256(data).hexdigest() != artifact['sha256']:
        raise ValueError('archive integrity verification failed')
    directory.mkdir(parents=True, exist_ok=True)
    candidate = directory / manifest['version']
    if candidate.exists() or candidate.is_symlink():
        raise FileExistsError(candidate)
    root_files = {'index.html','LICENSE','NOTICE','THIRD-PARTY-NOTICES.txt','THIRD-PARTY-NOTICES.json'}
    with tempfile.TemporaryDirectory(prefix='.webadmin-stage-', dir=directory) as tmp:
        root = Path(tmp) / 'payload'
        root.mkdir()
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            members = archive.infolist()
            if not 1 <= len(members) <= 1500 or sum(f.file_size for f in members) > 3 * MAX_ARCHIVE:
                raise ValueError('archive expansion exceeds its budget')
            seen = set()
            for entry in members:
                name = entry.filename
                path = PurePosixPath(name)
                permitted = (name in root_files or re.fullmatch(r'assets/[A-Za-z0-9_-]+\.[A-Za-z0-9]+',name))
                if not permitted or name.lower() in seen or entry.is_dir():
                    raise ValueError('unexpected or duplicate archive entry')
                seen.add(name.lower())
                file = root.joinpath(*path.parts)
                file.parent.mkdir(exist_ok=True)
                with archive.open(entry) as source, file.open('xb') as destination:
                    shutil.copyfileobj(source,destination)
        if not (root/'index.html').is_file() or not (root/'assets').is_dir():
            raise ValueError('WebAdmin entry point or assets missing')
        # Claim the final path without reusing another process's directory.
        candidate.mkdir()
        root.rename(candidate/'webadmin')
        (candidate/'verified-release.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    return candidate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=('stable','fixed','custom'))
    parser.add_argument('--pin')
    parser.add_argument('--channel')
    parser.add_argument('--public-key', type=Path, required=True, help='trusted Ed25519 public key, hexadecimal')
    parser.add_argument('--current',required=True)
    parser.add_argument('--server',required=True)
    parser.add_argument('--server-commit', help='full Zig commit reported by /api/server/version')
    parser.add_argument('--schema',type=int,required=True)
    parser.add_argument('--stage',type=Path)
    args=parser.parse_args()
    source=channel_source(args.mode,args.pin,args.channel)
    manifest=verified_release(args.mode,source,bytes.fromhex(args.public_key.read_text().strip()),
                              args.current,args.server,args.schema,args.pin,args.server_commit)
    result={'target':manifest['version'],'mode':args.mode,
            'status':'up-to-date' if manifest['version']==args.current else 'available'}
    if args.stage and result['status']=='available':
        result['staged']=str(stage(manifest,args.stage))
    print(json.dumps(result))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        sys.exit(f'WebAdmin release refused: {error or type(error).__name__}')
