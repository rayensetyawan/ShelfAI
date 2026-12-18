"""Run the isolated rebuilt model using its exact catalog and inference settings."""
import argparse,json
from pathlib import Path
from PIL import Image,ImageOps
from validate_annotations import ROOT

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('image',type=Path)
    parser.add_argument('--output',type=Path,default=ROOT/'evaluation/manual_prediction')
    args=parser.parse_args();bundle=ROOT/'models'
    config=json.loads((bundle/'model_config.json').read_text());catalog=json.loads((bundle/'sku_catalog.json').read_text())['classes']
    from ultralytics import YOLO
    model=YOLO(str(bundle/'best.pt'))
    assert model.names=={c['id']:c['sku_key'] for c in catalog},'Weights/catalog mismatch'
    with Image.open(args.image) as raw:im=ImageOps.exif_transpose(raw).convert('RGB')
    r=model.predict(im,imgsz=config['imgsz'],conf=config['confidence'],iou=config['iou'],agnostic_nms=config['agnostic_nms'],verbose=False)[0]
    detections=[dict(**catalog[int(c)],confidence=float(s),xyxy=b) for b,c,s in zip(r.boxes.xyxy.cpu().tolist(),r.boxes.cls.cpu().tolist(),r.boxes.conf.cpu().tolist())]
    args.output.mkdir(parents=True,exist_ok=True)
    Image.fromarray(r.plot()[:,:,::-1]).save(args.output/'prediction.jpg')
    (args.output/'prediction.json').write_text(json.dumps(dict(image=str(args.image),release_status=config['release_status'],detections=detections,note='Predictions require review; confidence is not measured SKU accuracy'),indent=2))
    print(f'{len(detections)} predictions: {args.output}')
if __name__=='__main__':main()
