#!/usr/bin/env python3
"""Package and sign a built WebAdmin archive for one release."""
import argparse
import hashlib
import json
import re
import zipfile
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from webadmin_channel import require_https, version


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--key',type=Path,required=True,help='private Ed25519 seed file, hex')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--artifact-url',required=True)
    parser.add_argument('--server',action='append',required=True)
    parser.add_argument('--server-commit', action='append', default=[])
    parser.add_argument('--linux-bundle', type=Path, help='companion Linux r8 archive in the same release')
    parser.add_argument('--schema',type=int,required=True)
    args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    target=json.loads((root/'package.json').read_bytes())['version']
    version(target)
    url=require_https(args.artifact_url)
    if any(not re.fullmatch(r'[0-9a-f]{40}', commit) for commit in args.server_commit):
        parser.error('--server-commit must be a full lowercase Git SHA')
    if args.linux_bundle and not args.server_commit:
        parser.error('the Linux bundle requires --server-commit')
    key=Ed25519PrivateKey.from_private_bytes(bytes.fromhex(args.key.read_text().strip()))
    dist=root/'dist'
    assets=sorted((dist/'assets').iterdir())
    if not assets or not all(p.is_file() for p in assets):
        raise ValueError('invalid asset directory')
    name=f'ultimate-odycer-webadmin-{target}.zip'
    args.out.mkdir(parents=True,exist_ok=False)
    archive=args.out/name
    with zipfile.ZipFile(archive,'x',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
        for notice in ('LICENSE','NOTICE'):
            z.write(root/notice,notice)
        for path in [dist/'index.html',dist/'THIRD-PARTY-NOTICES.txt',
                     dist/'THIRD-PARTY-NOTICES.json', *assets]:
            z.write(path,path.relative_to(dist).as_posix())
    content=archive.read_bytes()
    manifest={'schema':'ultimate-odycer.webadmin-release/v1','version':target,
              'server_versions':args.server,'schema_min':args.schema,
              'artifact':{'url':url,'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()}}
    if args.server_commit:
        manifest['schema'] = 'ultimate-odycer.webadmin-release/v2'
        manifest['server_commits'] = args.server_commit
    if args.linux_bundle:
        with args.linux_bundle.open('rb') as bundle:
            digest = hashlib.file_digest(bundle, 'sha256').hexdigest()
        manifest['linux_x86_64_bundle'] = {
            'url': require_https(url.rsplit('/', 1)[0] + '/' + args.linux_bundle.name),
            'bytes': args.linux_bundle.stat().st_size,
            'sha256': digest,
        }
    data=(json.dumps(manifest,indent=2)+'\n').encode()
    (args.out/'manifest.json').write_bytes(data)
    (args.out/'manifest.sig').write_bytes(key.sign(data))
    (args.out/'cle-candidate.pub').write_text(key.public_key().public_bytes_raw().hex()+'\n',encoding='ascii')


if __name__=='__main__':
    main()
