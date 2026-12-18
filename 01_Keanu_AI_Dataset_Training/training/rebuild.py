"""Reproducible grouped rebuild: prepare, train, select on validation, diagnose test."""
import argparse,csv,json,random,hashlib,shutil,math
from pathlib import Path
from collections import Counter,defaultdict
from PIL import Image,ImageOps,ImageDraw,ImageEnhance
from validate_annotations import ROOT,validate
OUT=ROOT/'training/full_rebuild';DATA=OUT/'data';ANN=ROOT/'dataset/annotations'
TRIALS=[dict(name='seed42_640',seed=42,imgsz=640),dict(name='seed2026_800',seed=2026,imgsz=800)]
class SequentialPool:
    def __init__(self,*args,**kwargs):pass
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def imap(self,func,iterable):return map(func,iterable)
def dump(path,value):
    path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(value,indent=2),encoding='utf-8')
def read(path):return json.loads(path.read_text(encoding='utf-8'))
def upright(name):
    with Image.open(ROOT/'dataset/images'/name) as raw:return ImageOps.exif_transpose(raw).convert('RGB')
def signature():
    paths=[ANN/'catalog.json',ANN/'images.csv']+sorted(p for p in ANN.glob('*.json') if p.name not in ['catalog.json','provenance.json'])
    return hashlib.sha256(b''.join(p.name.encode()+p.read_bytes() for p in paths)).hexdigest()
def label(c,box,w,h):
    x1,y1,x2,y2=box;return f'{c} {(x1+x2)/2/w:.8f} {(y1+y2)/2/h:.8f} {(x2-x1)/w:.8f} {(y2-y1)/h:.8f}'
def prepare():
    if (OUT/'manifest.json').exists():
        assert read(OUT/'manifest.json')['annotation_signature']==signature(),'Annotations changed; use a new experiment directory'
        print('Prepared dataset already frozen',flush=True);return
    import yaml
    audit=validate(allow_resolved_crops=True);catalog=read(ANN/'catalog.json')['classes']
    supported=sorted(audit['class_instances']['train']);mapping={c:i for i,c in enumerate(supported)}
    modelcat=[dict(c,source_catalog_id=c['id'],id=mapping[c['id']]) for c in catalog if c['id'] in mapping]
    rows=list(csv.DictReader((ANN/'images.csv').open()));crops=[];byclass=defaultdict(list);full=[]
    for split in ['train','val','test']:
        for kind in ['images','labels']:(DATA/split/kind).mkdir(parents=True,exist_ok=True)
    for row in rows:
        name=row['image'];split=row['split'];ann=read(ANN/f'{Path(name).stem}.json');im=upright(name);w,h=im.size
        if split=='train':
            for i,b in enumerate(ann['boxes']):
                c=mapping[b['class_id']];patch=im.crop(b['xyxy']);patch.thumbnail((360,360))
                byclass[c].append(len(crops));crops.append((c,patch,name,i))
        if split!='train' or ann['full_image_training_allowed']:
            im.save(DATA/split/'images'/f'{Path(name).stem}.jpg',quality=95)
            lines=[label(mapping[b['class_id']],b['xyxy'],w,h) for b in ann['boxes'] if b['class_id'] in mapping]
            (DATA/split/'labels'/f'{Path(name).stem}.txt').write_text('\n'.join(lines))
            if split=='train':full.append(name)
    # Every resolved training box occurs at least once, followed by class-balanced sampling.
    rng=random.Random(20261216);indices=list(range(len(crops)));rng.shuffle(indices)
    for _ in range(128*16-len(indices)):
        c=rng.choice(sorted(byclass));indices.append(rng.choice(byclass[c]))
    rng.shuffle(indices);provenance=[]
    for n in range(128):
        size=768;canvas=Image.new('RGB',(size,size),tuple(rng.randint(80,190) for _ in range(3)));draw=ImageDraw.Draw(canvas);lines=[];used=[]
        for shelf in range(4):draw.rectangle((0,shelf*192+180,size,shelf*192+190),fill=(210,210,210))
        for k,index in enumerate(indices[n*16:(n+1)*16]):
            c,patch,name,boxid=crops[index];patch=patch.copy();patch.thumbnail((rng.randint(115,177),rng.randint(125,174)))
            patch=ImageEnhance.Brightness(patch).enhance(rng.uniform(.75,1.2))
            x=k%4*192+(192-patch.width)//2+rng.randint(-5,5);y=k//4*192+179-patch.height
            canvas.paste(patch,(x,y));lines.append(label(c,[x,y,x+patch.width,y+patch.height],size,size));used.append(dict(image=name,box_index=boxid,model_class_id=c))
        canvas.save(DATA/'train/images'/f'composite_{n:03d}.jpg',quality=92)
        (DATA/'train/labels'/f'composite_{n:03d}.txt').write_text('\n'.join(lines));provenance.append(dict(composite=n,sources=used))
    assert {i for i in indices}==set(range(len(crops)))
    (DATA/'data.yaml').write_text(yaml.safe_dump(dict(train='train/images',val='val/images',test='test/images',names={c['id']:c['sku_key'] for c in modelcat})))
    dump(OUT/'catalog.json',dict(classes=modelcat));dump(OUT/'source_catalog.json',dict(classes=catalog));dump(OUT/'augmentation_sources.json',provenance)
    frozen=OUT/'annotations';frozen.mkdir(exist_ok=True)
    for p in ANN.glob('*.json'):shutil.copy2(p,frozen/p.name)
    shutil.copy2(ANN/'images.csv',OUT/'images.csv')
    dump(OUT/'manifest.json',dict(annotation_signature=signature(),audit=audit,source_to_model=mapping,original_training_images=33,training_crops=len(crops),full_training_scenes=full,derived_composites=128,model_classes=len(modelcat),trials=TRIALS,limitations=['Composites are augmentations, not independent photos','Validation YOLO mAP uses supported labelled identities only; unresolved and unsupported targets are absent from YOLO labels','Custom evaluation retains all known, unknown and unsupported targets','Historical test family has been inspected in earlier development; not independent accuracy']))
    print('Prepared',len(crops),'crops,',len(full),'complete scenes,128 composites,',len(modelcat),'supported identities',flush=True)
def train():
    from ultralytics import YOLO
    from ultralytics.data import dataset
    import torch
    torch.set_num_threads(4);dataset.ThreadPool=SequentialPool
    assert torch.cuda.is_available(),'CUDA required for this configured experiment'
    assert read(OUT/'manifest.json')['annotation_signature']==signature(),'Frozen annotation mismatch'
    base=ROOT/'training/yolo11s.pt'
    for trial in TRIALS:
        marker=OUT/f"{trial['name']}.complete.json"
        if marker.exists():print('Already completed',trial['name'],flush=True);continue
        run=OUT/'runs'/trial['name'];last=run/'weights/last.pt'
        if last.exists():
            model=YOLO(str(last));model.train(resume=True,workers=0)
        else:
            model=YOLO(str(base));assert model.names[0]=='person','Expected generic COCO initialization'
            model.train(data=str(DATA/'data.yaml'),epochs=80,patience=18,imgsz=trial['imgsz'],batch=2,device=0,workers=0,project=str(OUT/'runs'),name=trial['name'],seed=trial['seed'],fliplr=0,flipud=0,degrees=3,scale=.25,mosaic=.2,close_mosaic=10,plots=False,amp=False,optimizer='AdamW',lr0=.001,cos_lr=True,exist_ok=True)
        dump(marker,dict(trial=trial,best=str(model.trainer.best),last=str(model.trainer.last)))
        print('TRIAL COMPLETE',trial['name'],flush=True)
def iou(a,b):
    inter=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
    return inter/max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-inter)
def match(pred,truth,identity):
    pairs=sorted([(iou(p['xyxy'],t['xyxy']),i,j) for i,p in enumerate(pred) for j,t in enumerate(truth) if not identity or p['class_id']==t.get('class_id')],reverse=True)
    pp=set();tt=set();result=[]
    for score,i,j in pairs:
        if score<.5:break
        if i not in pp and j not in tt:pp.add(i);tt.add(j);result.append((i,j,score))
    return result
def summarize(records):
    totals=Counter()
    for r in records:
        for k in ['predictions','correct_identities','supported_truth','known_truth','unresolved_truth','total_truth','localized','count_absolute_error']:totals[k]+=r[k]
    p=totals['correct_identities']/max(1,totals['predictions']);r=totals['correct_identities']/max(1,totals['supported_truth'])
    totals.update(identity_precision_lower_bound=p,supported_identity_recall=r,supported_identity_f1=2*p*r/max(1e-9,p+r),all_product_identity_recall_lower_bound=totals['correct_identities']/max(1,totals['total_truth']),localization_recall=totals['localized']/max(1,totals['total_truth']),count_absolute_error_fraction=totals['count_absolute_error']/max(1,totals['total_truth']))
    sos=[r['brand_sos_mae_pp'] for r in records if r['brand_sos_mae_pp'] is not None]
    return dict(totals,images=len(records),brand_sos_mae_pp_complete_images=sum(sos)/len(sos) if sos else None)
def score(predictions,rows,conf,catalog,supported):
    records=[];perclass=defaultdict(Counter)
    for row in rows:
        name=row['image'];ann=read(OUT/'annotations'/f'{Path(name).stem}.json');truth=ann['boxes'];unknown=ann.get('unsupported_products',[]);pred=[p for p in predictions[name] if p['confidence']>=conf]
        matched=match(pred,truth,True);localized=match(pred,truth+unknown,False);total=len(truth)+len(unknown)
        tb=Counter(catalog[b['class_id']]['brand'] for b in truth);pb=Counter(catalog[b['class_id']]['brand'] for b in pred);brands=sorted(set(tb)|set(pb))
        sos=sum(abs(tb[b]/max(1,total)-pb[b]/max(1,len(pred)))*100 for b in brands)/max(1,len(brands)) if not unknown else None
        records.append(dict(image=name,split=row['split'],predictions=len(pred),correct_identities=len(matched),supported_truth=sum(b['class_id'] in supported for b in truth),known_truth=len(truth),unresolved_truth=len(unknown),total_truth=total,localized=len(localized),count_absolute_error=abs(len(pred)-total),brand_sos_mae_pp=sos,missed_known=[b for j,b in enumerate(truth) if j not in {m[1] for m in matched}],false_or_unverified_predictions=[b for i,b in enumerate(pred) if i not in {m[0] for m in matched}]))
        for b in truth:perclass[b['class_id']]['truth']+=1
        for b in pred:perclass[b['class_id']]['predictions']+=1
        for i,j,_ in matched:perclass[truth[j]['class_id']]['correct']+=1
    return dict(summary=summarize(records),images=records,per_class={str(c):dict(v,sku_key=catalog[c]['sku_key'],training_supported=c in supported) for c,v in perclass.items()})
def infer(model,rows,imgsz):
    catalog=read(OUT/'catalog.json')['classes'];result={}
    for row in rows:
        name=row['image'];r=model.predict(upright(name),imgsz=imgsz,conf=.05,iou=.45,agnostic_nms=True,device=0,verbose=False,max_det=150)[0]
        result[name]=[dict(class_id=catalog[int(c)]['source_catalog_id'],confidence=float(s),xyxy=b) for b,c,s in zip(r.boxes.xyxy.cpu().tolist(),r.boxes.cls.cpu().tolist(),r.boxes.conf.cpu().tolist())]
    return result
def evaluate():
    from ultralytics import YOLO
    rows=list(csv.DictReader((OUT/'images.csv').open()));val=[r for r in rows if r['split']=='val'];cat=read(OUT/'source_catalog.json')['classes'];supported={c['source_catalog_id'] for c in read(OUT/'catalog.json')['classes']}
    candidates=[]
    for trial in TRIALS:
        assert (OUT/f"{trial['name']}.complete.json").exists(),'Training incomplete'
        for checkpoint in ['best','last']:
            path=OUT/'runs'/trial['name']/f'weights/{checkpoint}.pt';model=YOLO(str(path));pred=infer(model,val,trial['imgsz'])
            dump(OUT/f"validation_predictions_{trial['name']}_{checkpoint}.json",pred)
            for conf in [.15,.25,.35,.5]:
                report=score(pred,val,conf,cat,supported)
                candidates.append(dict(trial=trial['name'],checkpoint=checkpoint,path=str(path),confidence=conf,imgsz=trial['imgsz'],summary=report['summary']))
    best=max(candidates,key=lambda c:(c['summary']['supported_identity_f1'],c['summary']['identity_precision_lower_bound']))
    # Selection is frozen before any predictions on the historical test family.
    dump(OUT/'selection.json',dict(selected=best,candidates=candidates,criterion='Validation supported identity F1 at IoU 0.5; all predictions in precision denominator'))
    model=YOLO(best['path']);pred=infer(model,rows,best['imgsz']);dump(OUT/'all_source_predictions.json',pred)
    reports={s:score(pred,[r for r in rows if r['split']==s],best['confidence'],cat,supported) for s in ['train','val','test']}
    dump(OUT/'evaluation.json',dict(selected=best,reports=reports,release_status='experimental_not_approved',test_independent=False))
    preview=ROOT/'evaluation/full_review/predictions';preview.mkdir(exist_ok=True)
    for row in rows:
        name=row['image'];im=upright(name);w,h=im.size;im.thumbnail((1400,1100));draw=ImageDraw.Draw(im)
        for p in pred[name]:
            if p['confidence']<best['confidence']:continue
            box=[round(v*(im.width/w if i%2==0 else im.height/h)) for i,v in enumerate(p['xyxy'])];draw.rectangle(box,outline='cyan',width=2);draw.text((box[0],box[1]),f"{cat[p['class_id']]['sku_key']} {p['confidence']:.2f}",fill='cyan',stroke_width=1,stroke_fill='black')
        im.save(preview/f'{Path(name).stem}.jpg',quality=90)
    import yaml
    bundle=ROOT/'models';bundle.mkdir(parents=True,exist_ok=True)
    shutil.copy2(best['path'],bundle/'best.pt');shutil.copy2(OUT/'catalog.json',bundle/'sku_catalog.json')
    (bundle/'classes.yaml').write_text(yaml.safe_dump({'names':{c['id']:c['sku_key'] for c in read(OUT/'catalog.json')['classes']}},sort_keys=False),encoding='utf-8')
    dump(bundle/'model_config.json',dict(release_status='experimental_not_approved',confidence=best['confidence'],imgsz=best['imgsz'],iou=.45,agnostic_nms=True,model_sha256=hashlib.sha256((bundle/'best.pt').read_bytes()).hexdigest(),selected_trial=best['trial'],validation=reports['val']['summary'],historical_test=reports['test']['summary'],unsupported_source_catalog_ids=read(OUT/'manifest.json')['audit']['unsupported_catalog_ids']))
    dump(OUT/'COMPLETE.json',dict(engineering_workflow_complete=True,reliability_certified=False,selected=best))
    print(json.dumps({s:r['summary'] for s,r in reports.items()},indent=2),flush=True)
def main():
    parser=argparse.ArgumentParser();parser.add_argument('phase',choices=['prepare','train','evaluate','all']);args=parser.parse_args()
    if args.phase in ['prepare','all']:prepare()
    if args.phase in ['train','all']:train()
    if args.phase in ['evaluate','all']:evaluate()
if __name__=='__main__':main()
