import hashlib
import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import webadmin_channel as channel


class Channels(unittest.TestCase):
    base='https://updates.example.org/webadmin'
    server='dev-20261205.1'

    def setUp(self):
        self.key=Ed25519PrivateKey.generate()
        self.public=self.key.public_key().public_bytes_raw()
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as archive:
            archive.writestr('index.html','<title>WebAdmin</title>')
            archive.writestr('assets/index.js','export {}')
        self.archive=out.getvalue()
        self.document={
            'schema':'ultimate-odycer.webadmin-release/v1','version':'0.1.0',
            'server_versions':[self.server],'schema_min':109,
            'artifact':{'url':self.base+'/webadmin.zip','bytes':len(self.archive),
                        'sha256':hashlib.sha256(self.archive).hexdigest()},
        }

    def check(self, mode, current='0.0.0', pinned=None, schema=109, key=None, server_commit=None):
        data=json.dumps(self.document).encode()
        with patch.object(channel,'download',side_effect=[data,self.key.sign(data)]):
            return channel.verified_release(mode,self.base,key or self.public,current,self.server,schema,pinned,server_commit)

    def test_stable_rejects_candidate(self):
        self.assertIn('/latest/download',channel.channel_source('stable',None,None))
        self.assertEqual(self.check('stable')['version'],'0.1.0')
        self.document['version']='0.1.0-rc.1'
        with self.assertRaisesRegex(ValueError,'stable'):
            self.check('stable')

    def test_fixed_requires_exact_tag(self):
        self.assertIn('/download/v0.1.0-rc.1',channel.channel_source('fixed','0.1.0-rc.1',None))
        self.document['version']='0.1.0-rc.1'
        self.assertEqual(self.check('fixed',pinned='0.1.0-rc.1')['version'],'0.1.0-rc.1')
        with self.assertRaisesRegex(ValueError,'pinned'):
            self.check('fixed',pinned='0.1.0-rc.2')

    def test_signed_build_requirement_blocks_an_older_build_of_the_same_version(self):
        self.document['schema']='ultimate-odycer.webadmin-release/v2'
        self.document['server_commits']=['a'*40]
        self.assertEqual(self.check('stable',server_commit='a'*40),self.document)
        for commit in (None,'b'*40):
            with self.assertRaisesRegex(ValueError,'server commit'):
                self.check('stable',server_commit=commit)
        self.document['server_commits']='a'*40
        with self.assertRaisesRegex(ValueError,'commit requirements'):
            self.check('stable',server_commit='a'*40)

    def test_custom_with_explicit_key(self):
        self.assertEqual(channel.channel_source('custom',None,self.base),self.base)
        self.assertEqual(self.check('custom'),self.document)
        with self.assertRaisesRegex(ValueError,'HTTPS'):
            channel.channel_source('custom',None,'http://updates.example.org')

    def test_wrong_signer_is_rejected(self):
        from cryptography.exceptions import InvalidSignature
        different=Ed25519PrivateKey.generate().public_key().public_bytes_raw()
        with self.assertRaises(InvalidSignature):
            self.check('custom',key=different)

    def test_older_version_and_schema_are_rejected(self):
        with self.assertRaisesRegex(ValueError,'newer'):
            self.check('stable',current='1.0.0')
        with self.assertRaisesRegex(ValueError,'PostgreSQL'):
            self.check('stable',schema=99)

    def test_verified_bundle_is_staged_with_receipt(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(channel,'download',return_value=self.archive):
            target=channel.stage(self.document,Path(tmp))
            self.assertTrue((target/'webadmin/index.html').is_file())
            self.assertTrue((target/'verified-release.json').is_file())
            with self.assertRaises(FileExistsError):
                channel.stage(self.document,Path(tmp))


if __name__ == '__main__':
    unittest.main()
