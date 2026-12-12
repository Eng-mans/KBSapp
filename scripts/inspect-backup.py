#!/usr/bin/env python3
"""Offline, read-only inspection of a KBS workspace export. Never restores data."""
import argparse
import hashlib
import json
import re
import stat
import zipfile
from pathlib import PurePosixPath


def inspect(path):
    with zipfile.ZipFile(path) as archive:
        infos = archive.infolist()
        names = [i.filename for i in infos]
        if len(names) != len(set(names)) or len(names) > 20000:
            raise ValueError('Duplicate names or too many archive entries')
        if sum(i.file_size for i in infos) > 320 * 1024 * 1024:
            raise ValueError('Archive exceeds the verification size limit')
        for info in infos:
            parts = PurePosixPath(info.filename).parts
            if (info.filename.startswith('/') or '\\' in info.filename or '..' in parts
                    or ':' in info.filename or stat.S_ISLNK(info.external_attr >> 16)
                    or info.file_size > 160 * 1024 * 1024):
                raise ValueError('Unsafe path, symlink or oversized entry')
        manifest = json.loads(archive.read('manifest.json'))
        hashes = manifest.get('checksums')
        if (manifest.get('schema') != 'kbs-workspace-backup' or manifest.get('version') != 1
                or not isinstance(hashes, dict) or 'workspace.json' not in hashes):
            raise ValueError('Unsupported backup manifest')
        expected = set(names) - {'manifest.json', 'README.txt'}
        if set(hashes) != expected:
            raise ValueError('Missing or extra checksum entries')
        for name, digest in hashes.items():
            if not isinstance(digest, str) or not re.fullmatch('[a-f0-9]{64}', digest):
                raise ValueError('Invalid SHA-256 entry')
            if hashlib.sha256(archive.read(name)).hexdigest() != digest:
                raise ValueError('Content checksum mismatch')
        workspace = json.loads(archive.read('workspace.json'))
        for field in ['schema', 'version', 'ownerUid', 'projectId']:
            if workspace.get(field) != manifest.get(field):
                raise ValueError('Workspace identity differs from manifest')
        documents = workspace.get('documents')
        if not isinstance(documents, list) or len(documents) != manifest.get('documentCount'):
            raise ValueError('Document count mismatch')
        paths = [d.get('path') for d in documents if isinstance(d, dict)]
        if len(paths) != len(documents) or any(not isinstance(p, str) for p in paths) or len(set(paths)) != len(paths):
            raise ValueError('Missing or duplicate document paths')
        counts = {}
        for document in documents:
            if not isinstance(document.get('data'), dict):
                raise ValueError('Invalid document data')
            parts = document['path'].split('/')
            if any(p in ('', '.', '..') for p in parts) or len(parts) not in (2, 4, 6):
                raise ValueError('Invalid document path')
            if len(parts) > 2 and (parts[0] != 'users' or parts[1] != workspace['ownerUid']):
                raise ValueError('Document belongs to another workspace')
            if len(parts) == 4 and parts[3] == '_state':
                continue
            name = 'laborTicketHistory' if len(parts) == 6 and parts[2] == 'laborTickets' else parts[0] if len(parts) == 2 else parts[2]
            counts[name] = counts.get(name, 0) + 1
        if counts != manifest.get('counts'):
            raise ValueError('Collection counts differ from manifest')
        attachment_count = sum(n.startswith('attachments/') and not n.endswith('/') for n in names)
        if attachment_count != manifest.get('attachmentCount'):
            raise ValueError('Attachment count mismatch')
        return {
            'integrityVerified': True,
            'verifiedFiles': len(hashes),
            'documentCount': len(documents),
            'counts': counts,
            'attachmentCount': attachment_count,
            'externalLinkCount': len(manifest.get('externalLinks', [])),
            'migrationReady': False,
            'limitations': [
                'Checksums detect corruption, not authenticity or completeness against live production.',
                'Does not prove R2 vault, Drive originals, Auth identities or device pending edits were exported.',
                'No restore, network request, production access or source-file modification performed.',
            ],
        }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('backup')
    args = parser.parse_args()
    try:
        print(json.dumps(inspect(args.backup), ensure_ascii=False, indent=2))
    except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile) as error:
        parser.exit(1, 'Backup verification failed: ' + str(error) + '\n')
