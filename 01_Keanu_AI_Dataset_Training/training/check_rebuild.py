"""Check leakage, export coverage, class mapping and identity-matching semantics."""
import csv,json
from collections import Counter
from pathlib import Path
from rebuild import OUT,DATA,read,match,signature
from validate_annotations import validate

def main():
    audit=validate(allow_resolved_crops=True)
    manifest=read(OUT/'manifest.json');assert manifest['annotation_signature']==signature()
    rows={r['image']:r for r in csv.DictReader((OUT/'images.csv').open())}
    catalog=read(OUT/'catalog.json')['classes'];assert [c['id'] for c in catalog]==list(range(len(catalog)))
    assert len({c['source_catalog_id'] for c in catalog})==len(catalog)
    used=set()
    for composite in read(OUT/'augmentation_sources.json'):
        for source in composite['sources']:
            assert rows[source['image']]['split']=='train','Holdout leakage into augmentation'
            ann=read(OUT/'annotations'/f"{Path(source['image']).stem}.json")
            assert ann['boxes'][source['box_index']]['class_id']==catalog[source['model_class_id']]['source_catalog_id']
            used.add((source['image'],source['box_index']))
    expected={(name,i) for name,row in rows.items() if row['split']=='train' for i,_ in enumerate(read(OUT/'annotations'/f'{Path(name).stem}.json')['boxes'])}
    assert used==expected,'A resolved training crop is missing'
    for name in manifest['full_training_scenes']:
        ann=read(OUT/'annotations'/f'{Path(name).stem}.json');assert not ann['unsupported_products']
    support=Counter()
    for split in ['train','val','test']:
        images={p.stem for p in (DATA/split/'images').glob('*.jpg')}
        labels={p.stem for p in (DATA/split/'labels').glob('*.txt')};assert images==labels
        for p in (DATA/split/'labels').glob('*.txt'):
            for line in p.read_text().splitlines():
                c,x,y,w,h=map(float,line.split());assert c.is_integer() and 0<=c<len(catalog)
                assert 0<w<=1 and 0<h<=1 and -1e-7<=x-w/2 and x+w/2<=1+1e-7 and -1e-7<=y-h/2 and y+h/2<=1+1e-7
                if split=='train':support[int(c)]+=1
    assert set(support)==set(range(len(catalog)))
    truth=[dict(class_id=0,xyxy=[0,0,100,100])]
    correct=dict(class_id=0,xyxy=[0,0,100,100]);wrong=dict(class_id=1,xyxy=[0,0,100,100])
    assert len(match([correct,correct],truth,True))==1,'Duplicate detections must not inflate true positives'
    assert len(match([wrong],truth,True))==0,'Wrong identities are not correct detections'
    assert len(match([wrong],truth,False))==1,'Localization and identity must be separate'
    assert len(match([correct],[dict(xyxy=[0,0,100,100])],True))==0,'Unknown identities cannot be scored correct'
    result=dict(passed=True,source_images=sum(audit['images'].values()),unique_training_crops=len(used),supported_model_classes=len(catalog),checks=['source hashes and exact inventory','shelf groups and duplicate hashes separated','all training crops represented','no holdout crops in composites','partial scenes never full training backgrounds','class remapping and YOLO geometry','one-to-one matching and unknown identity semantics'])
    (OUT/'verification.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
if __name__=='__main__':main()
