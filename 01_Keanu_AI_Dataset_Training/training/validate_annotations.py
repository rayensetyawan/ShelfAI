"""Fail closed until reviewed identities, complete annotations and grouped splits exist."""
import csv,json,hashlib,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def validate(allow_resolved_crops=False):
    catalog_path=ROOT/'dataset/annotations/catalog.json'
    manifest=ROOT/'dataset/annotations/images.csv'
    if not catalog_path.exists() or not manifest.exists():
        raise ValueError('Missing fresh reviewed catalog or annotation manifest. No training is authorized by this check.')
    catalog=json.loads(catalog_path.read_text());classes=catalog['classes']
    if not classes or [c['id'] for c in classes]!=list(range(len(classes))):raise ValueError('Classes must be nonempty and contiguous')
    if any(not c.get('identity_reviewed') for c in classes):raise ValueError('Unreviewed SKU identities')
    groups={};hash_splits={};counts={s:{} for s in ['train','val','test']};splits={s:0 for s in counts};seen=set();unknown={s:0 for s in counts}
    for row in csv.DictReader(manifest.open(encoding='utf-8')):
        name=row['image'];split=row['split'];group=row['shelf_group']
        if name in seen:raise ValueError('Duplicate image in manifest')
        seen.add(name)
        if split=='exclude':continue
        if split not in counts or not group:raise ValueError('Missing split or shelf group')
        if groups.setdefault(group,split)!=split:raise ValueError('Shelf group crosses splits')
        permitted=['reviewed_complete','reviewed_with_unresolved'] if allow_resolved_crops else ['reviewed_complete']
        if row['annotation_status'] not in permitted:raise ValueError('Partial or unreviewed image: '+name)
        if row['source_type']!='real' and split=='test':raise ValueError('Real-world test must contain real photos')
        source=(ROOT/'dataset/images'/name).resolve()
        if source.parent!=(ROOT/'dataset/images').resolve() or not source.is_file():raise ValueError('Invalid image path')
        annotation=json.loads((ROOT/'dataset/annotations'/f'{Path(name).stem}.json').read_text())
        if annotation.get('image')!=name or annotation.get('reviewed') is not True:raise ValueError('Annotation review missing')
        digest=hashlib.sha256(source.read_bytes()).hexdigest()
        if annotation.get('source_sha256',digest)!=digest:raise ValueError('Source hash mismatch: '+name)
        if hash_splits.setdefault(digest,split)!=split:raise ValueError('Duplicate image crosses splits')
        unresolved=annotation.get('unsupported_products',[])
        if unresolved and row['annotation_status']=='reviewed_complete':raise ValueError('Unresolved identities marked complete')
        if unresolved and annotation.get('full_image_training_allowed'):raise ValueError('Unresolved scene allowed as complete training image')
        unknown[split]+=len(unresolved)
        from PIL import Image,ImageOps
        with Image.open(source) as im:w,h=ImageOps.exif_transpose(im).size
        for box in annotation['boxes']:
            c=box['class_id'];x1,y1,x2,y2=box['xyxy']
            if not isinstance(c,int) or c not in range(len(classes)) or not (0<=x1<x2<=w and 0<=y1<y2<=h):raise ValueError('Invalid class or box: '+name)
            counts[split][c]=counts[split].get(c,0)+1
        for box in annotation['boxes']+unresolved:
            x1,y1,x2,y2=box['xyxy']
            if not all(math.isfinite(x) for x in box['xyxy']) or not (0<=x1<x2<=w and 0<=y1<y2<=h):raise ValueError('Invalid geometry: '+name)
        coordinates=[tuple(b['xyxy']) for b in annotation['boxes']+unresolved]
        if len(coordinates)!=len(set(coordinates)):raise ValueError('Duplicate box: '+name)
        splits[split]+=1
    if not all(splits.values()):raise ValueError('Every split needs reviewed images')
    missing=set(range(len(classes)))-set(counts['train'])
    if missing and not allow_resolved_crops:raise ValueError('No training examples for classes: '+str(sorted(missing)))
    inventory={p.name for p in (ROOT/'dataset/images').iterdir() if p.is_file()}
    if inventory!=seen:raise ValueError('Manifest does not cover exact source inventory')
    return dict(images=splits,class_instances=counts,unresolved_boxes=unknown,unsupported_catalog_ids=sorted(missing),groups=groups,warning='Passing structural checks does not establish label accuracy or model reliability. In crop mode unresolved scenes are never exported as complete training backgrounds.')
if __name__=='__main__':
    import sys
    try:print(json.dumps(validate('--resolved-crops' in sys.argv),indent=2))
    except (ValueError,KeyError,FileNotFoundError) as exc:raise SystemExit('BLOCKED: '+str(exc))
