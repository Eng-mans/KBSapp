from zipfile import ZipFile
from lxml import etree
from copy import deepcopy
from pathlib import Path
import base64,json
p='/workspace/scratch/bfcfbc0580a7/upload/FA 340(1).docx'
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'};W='{'+ns['w']+'}'
def text(n,v):
 ts=n.findall('.//w:t',ns)
 if ts:
  ts[0].text=v
  for t in ts[1:]:t.text=''
 else:
  para=n.find('w:p',ns)
  if para is None:para=etree.SubElement(n,W+'p')
  run=etree.SubElement(para,W+'r');etree.SubElement(run,W+'t').text=v
def cells(t,r):return t.findall('w:tr',ns)[r].findall('w:tc',ns)
with ZipFile(p) as z:files={n:z.read(n) for n in z.namelist()}
r=etree.fromstring(files['word/document.xml']);body=r.find('w:body',ns);original=list(body);tables=body.findall('w:tbl',ns)
for n in list(body):body.remove(n)
text(original[0],'Production test description: {{PRODUCT}}   Date: {{DATE}}')
text(original[1],'Planet: {{PLANT}}                    Trail NO: ( {{NUMBER}} )')
body.append(original[0]);body.append(original[1])
t=tables[2];row=deepcopy(t.findall('w:tr',ns)[2]);
for c,k in zip(row.findall('w:tc',ns),['QTY','GRADE','NAME']):text(c,'{{'+k+'}}')
rowTemplate=etree.tostring(row,encoding='unicode')
for tr in t.findall('w:tr',ns)[2:16]:t.remove(tr)
marker=deepcopy(row);text(marker,'{{INGREDIENT_ROWS}}');t.insert(t.index(t.findall('w:tr',ns)[2]),marker)
text(cells(t,3)[0],'Mixing conditions  For Mixer No : {{MIX_MACHINE}}')
for c,k in zip(cells(t,5),['COOL','LOAD','TIME','MIX_TEMP']):text(c,'{{'+k+'}}')
body.append(t);separator=deepcopy(original[29]);pr=separator.find('w:pPr',ns);etree.SubElement(pr,W+'pageBreakBefore');body.append(separator);t=tables[3];text(cells(t,0)[0],'Operation conditions: (Temperatures) for pelletizing machine {{PEL_MACHINE}}')
for ri,phase in [(2,'before'),(3,'during')]:
 for c,k in zip(cells(t,ri)[2:],[f'zone{i}' for i in range(1,8)]+['adapter']):text(c,'{{PEL_'+k+'_'+phase+'}}')
for ri,phase in [(4,'before'),(5,'during')]:
 for ci,c in enumerate(cells(t,ri)[2:]):text(c,'{{PEL_die_'+phase+'}}' if ci==0 else '')
body.append(t);body.append(deepcopy(original[41]));t=tables[4]
for ri,phase in [(2,'before'),(3,'during')]:
 for c,k in zip(cells(t,ri)[1:],['tm','pressure','speed','feeding','load','rate','cutting']):text(c,'{{PEL_'+k+'_'+phase+'}}')
body.append(t);text(original[45],'Processing Notes: {{NOTES}}');body.append(original[45]);body.append(original[48]);body.append(original[49])
body.find('w:sectPr/w:pgMar',ns).set(W+'top','720')
# Keep the original branded heading inline so Word and other viewers agree.
header=etree.fromstring(files['word/header1.xml']);headerTable=deepcopy(header.find('w:tbl',ns))
for floating in headerTable.findall('.//w:tblpPr',ns):floating.getparent().remove(floating)
relNS='http://schemas.openxmlformats.org/package/2006/relationships';rel=etree.fromstring(files['word/_rels/document.xml.rels']);hrel=etree.fromstring(files['word/_rels/header1.xml.rels'])
for i,item in enumerate(hrel):
 newId='rIdExportHeader'+str(i)
 for node in headerTable.iter():
  for attr,val in list(node.attrib.items()):
   if attr.startswith('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}') and val==item.get('Id'):node.set(attr,newId)
 item=deepcopy(item);item.set('Id',newId);rel.append(item)
files['word/_rels/document.xml.rels']=etree.tostring(rel,encoding='UTF-8',xml_declaration=True)
for ref in body.findall('w:sectPr/w:headerReference',ns):ref.getparent().remove(ref)
body.insert(0,deepcopy(headerTable))
separatorIndex=body.index(separator);body.insert(separatorIndex+1,deepcopy(headerTable))
for table in body.findall('w:tbl',ns):
 pr=table.find('w:tblPr',ns)
 floating=pr.find('w:tblpPr',ns)
 if floating is not None:
  pr.remove(floating);etree.SubElement(pr,W+'jc').set(W+'val','center')
# Narrow template entry cells contain a 1-inch indent, which hides their values.
for para in body.findall('.//w:tc/w:p',ns):
 for ind in para.findall('w:pPr/w:ind',ns):ind.set(W+'left','0');ind.set(W+'right','0')
for para in body.findall('w:p',ns):
 if not ''.join(para.xpath('.//w:t/text()',namespaces=ns)):
  pr=para.find('w:pPr',ns)
  if pr is None:pr=etree.SubElement(para,W+'pPr')
  spacing=pr.find('w:spacing',ns)
  if spacing is None:spacing=etree.SubElement(pr,W+'spacing')
  spacing.set(W+'before','0');spacing.set(W+'after','0');spacing.set(W+'line','20');spacing.set(W+'lineRule','exact')
files['word/document.xml']=etree.tostring(r,encoding='UTF-8',xml_declaration=True,standalone=True)
# Strip identifying reference metadata, retain formatting and document parts.
if 'docProps/core.xml' in files:
 core=etree.fromstring(files['docProps/core.xml'])
 for el in core:
  if etree.QName(el).localname in ['creator','lastModifiedBy','title','description']:el.text=''
 files['docProps/core.xml']=etree.tostring(core,encoding='UTF-8',xml_declaration=True)
for filename in list(files):
 if filename.startswith('word/header') and filename.endswith('.xml'):
  header=etree.fromstring(files[filename])
  for floating in header.findall('.//w:tblpPr',ns):floating.getparent().remove(floating)
  files[filename]=etree.tostring(header,encoding='UTF-8',xml_declaration=True,standalone=True)
# Exact serialized marker from final XML, with inherited namespace serialization.
final=etree.fromstring(files['word/document.xml']);markerNode=final.xpath('//w:tr[.//w:t[text()="{{INGREDIENT_ROWS}}"]]',namespaces=ns)[0]
# Extract row XML as substring using unique token and preceding/following boundaries.
xml=files['word/document.xml'].decode();at=xml.index('{{INGREDIENT_ROWS}}');start=xml.rfind('<w:tr',0,at);end=xml.index('</w:tr>',at)+len('</w:tr>')
markerXml=xml[start:end]
Path('src/operating-template.json').write_text(json.dumps({'files':{n:base64.b64encode(v).decode() for n,v in files.items()},'rowTemplate':rowTemplate,'rowMarker':markerXml},ensure_ascii=False))
