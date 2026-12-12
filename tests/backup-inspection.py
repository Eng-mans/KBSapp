import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import zipfile

spec = importlib.util.spec_from_file_location('inspector', 'scripts/inspect-backup.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
workspace = {'schema':'kbs-workspace-backup','version':1,'ownerUid':'test','projectId':'demo-kbs','documents':[{'path':'users/test/materials/sample','data':{'id':'sample'}}]}
data = json.dumps(workspace).encode()
manifest = {k:workspace[k] for k in ['schema','version','ownerUid','projectId']}
manifest.update(documentCount=1, counts={'materials':1}, attachmentCount=0, externalLinks=[], checksums={'workspace.json':hashlib.sha256(data).hexdigest()})
with tempfile.TemporaryDirectory() as folder:
    path = Path(folder)/'fixture.zip'
    def save(body=data, summary=manifest, extra=None):
        with zipfile.ZipFile(path,'w') as archive:
            archive.writestr('workspace.json',body)
            archive.writestr('manifest.json',json.dumps(summary))
            if extra:archive.writestr(*extra)
    save();before=path.read_bytes();assert module.inspect(path)['integrityVerified'];assert path.read_bytes()==before
    for body, summary, extra in [(data+b' ',manifest,None),(data,{**manifest,'counts':{'materials':2}},None),(data,manifest,('../escape','x')),(data,manifest,('unchecked.txt','x'))]:
        save(body,summary,extra)
        try:module.inspect(path)
        except ValueError:pass
        else:raise AssertionError('Corrupt export accepted')
print('PASS backup integrity, unchanged input, tampering, count mismatch, unsafe paths and unhashed files; synthetic fixtures only.')
