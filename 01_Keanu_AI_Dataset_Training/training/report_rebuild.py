"""Produce a self-contained report and browsable review of all source images."""
import csv,json,html
from pathlib import Path
from urllib.parse import quote
from rebuild import ROOT,OUT,read,dump

def pct(x):return f'{100*x:.1f}%'
def main():
    result=read(OUT/'evaluation.json');manifest=read(OUT/'manifest.json');review=read(ROOT/'evaluation/full_review/review_summary.json');selected=result['selected'];cat=read(OUT/'source_catalog.json')['classes']
    unsupported=manifest['audit']['unsupported_catalog_ids'];reports=result['reports']
    lines=['# Completed rebuild and diagnostic evaluation','',
        'The annotation, training, model selection and diagnostic evaluation workflow is complete. **The model remains experimental; reliability is not certified and the backend model was not replaced.**','',
        f"All 61 source photos were reviewed at box level: {review['counts']['resolved']} resolved product fronts and {review['counts']['unresolved']} unresolved identities. Original photo SHA-256 hashes match the pre-rebuild audit. User-confirmed store-photo provenance is retained for Heagan and Richie; the Rak image remains unverified.",'',
        f"The catalog has {review['catalog_classes']} brand/variant identities, not package-size-specific SKUs. The model has {manifest['model_classes']} classes with actual training examples. {len(unsupported)} other catalog identities have no training support under the grouped split.",'',
        '## Training and selection','',
        '33 source images supply training crops; 25 Richie images form one related validation family; Bell, IMG_6421 and IMG_6422 form one historical test family. Heagan and the December 3 shelf photos are grouped together. All 61 images participate in review and evaluation; holdout photos are deliberately not used for fitting.','',
        f"Training uses all {manifest['training_crops']} resolved training crops, {len(manifest['full_training_scenes'])} fully resolved source scenes, and {manifest['derived_composites']} balanced composite augmentations. Unresolved regions never become guessed identities, and partially resolved scenes are not exported as complete training backgrounds. Composites are not new independent store photos.",'',
        'Both YOLO11s trials started from generic COCO weights, not an old ShelfAI model. Seeds 42 / 2026 use 640 / 800 input resolution, up to 80 epochs and early stopping. Best/last checkpoints and confidence thresholds 0.15, 0.25, 0.35 and 0.50 are compared using validation identity F1 only.','',
        f"Selected: **{selected['trial']} / {selected['checkpoint']}**, confidence **{selected['confidence']}**, image size **{selected['imgsz']}**. Test predictions were computed after this choice was saved.",'',
        '## Measured results','',
        '| Split | Correct / all target fronts | Identity precision lower bound | Supported identity recall | All-product identity recall lower bound | Count absolute error |',
        '|---|---:|---:|---:|---:|---:|']
    for split in ['val','test']:
        s=reports[split]['summary'];lines.append(f"| {split} | {s['correct_identities']} / {s['total_truth']} | {pct(s['identity_precision_lower_bound'])} | {pct(s['supported_identity_recall'])} | {pct(s['all_product_identity_recall_lower_bound'])} | {pct(s['count_absolute_error_fraction'])} |")
    lines+=['',
        'Identity requires the correct class and IoU >= 0.50 with one-to-one matching. Precision includes all predictions in its denominator: predictions on unresolved identities are unverified, not counted as correct. Supported recall excludes identities absent from training; all-product recall includes unsupported and unresolved fronts. Count error is the sum of absolute per-image count differences divided by all annotated fronts.','',
        'YOLO validation mAP omits unresolved and unsupported targets from its labels; it is a diagnostic on labelled supported identities, not whole-shelf accuracy. Training-set results are resubstitution diagnostics only.','',
        '### Historical test detail','',
        '| Photo | Correct / all fronts | Predictions | Count error | Brand SOS MAE |','|---|---:|---:|---:|---:|']
    for r in reports['test']['images']:
        lines.append(f"| {r['image']} | {r['correct_identities']} / {r['total_truth']} | {r['predictions']} | {r['count_absolute_error']} | {r['brand_sos_mae_pp']:.1f} pp |")
    previous=ROOT/'training/clean_pilot/evaluation.json'
    if previous.exists():
        old=read(previous)
        old_rows=old.get('results',[]) if isinstance(old,dict) else old
        for oldr in old_rows:
            if oldr.get('image')=='IMG_6422.jpg':
                now=next(r for r in reports['test']['images'] if r['image']=='IMG_6422.jpg')
                lines+=['',f"On the shared historical IMG_6422 photo, the pilot had {oldr['correct_identities']}/7 correct identities with {oldr['predictions']} predictions; this rebuild has {now['correct_identities']}/7 with {now['predictions']} predictions. This repeatedly inspected photo is a diagnostic comparison, not independent accuracy."]
    lines+=['','## Reliability limits and unresolved work','',
        'Release targets are >=90% identity precision and all-product recall, <=10% count error, and <=5 percentage points brand share MAE on varied independent real photos. This dataset has only one related validation family and one three-photo historical test family. It cannot establish deployment reliability, even if a small diagnostic exceeds those thresholds.','',
        'AI visual review is not independent human verification. Conflicting brand text, unclear variants and weak examples remain recorded explicitly. Several supported identities have only one or two training examples. Training longer cannot establish the true identity of an unreadable or contradictory package.','',
        'Unsupported catalog identities: '+', '.join(cat[c]['sku_key'] for c in unsupported)+'.','',
        'The remaining uncertainty is identity verification and independent performance evidence, not an unfinished training job. Do not use this model for unattended SKU decisions or brand-share reporting without review.','',
        '## Review and reproducibility','',
        '- [Interactive local review](review.html): all 61 annotations, predictions, split and unresolved counts.',
        '- [Coverage CSV](coverage.csv): every image, status and source hash.',
        '- [Evaluation JSON](../../training/full_rebuild/evaluation.json): every known miss, unverified prediction and per-class result.',
        '- [Selection JSON](../../training/full_rebuild/selection.json): all validation candidates.',
        '- [Verification JSON](../../training/full_rebuild/verification.json): leakage, geometry and mapping checks.',
        '- [Model config](../../models/model_config.json): matching weights/catalog/config.', '',
        'Commands from repository root:','',
        '```powershell',
        '& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/check_rebuild.py',
        '& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/report_rebuild.py',
        '```','']
    report=ROOT/'evaluation/full_review/RESULTS.md';report.write_text('\n'.join(lines),encoding='utf-8')
    rows=list(csv.DictReader((ROOT/'evaluation/full_review/coverage.csv').open()));cards=[]
    for r in rows:
        stem=Path(r['image']).stem;name=html.escape(r['image']);enc=quote(stem+'.jpg');split=r['split'];unknown=int(r['unresolved_boxes'])
        cards.append(f'<article data-split="{split}" data-unknown="{unknown}" data-name="{name.lower()}"><h2>{name}</h2><p>{split} · {r["resolved_boxes"]} resolved · {unknown} unresolved</p><div class="pair"><figure><img loading="lazy" src="../annotation_previews/{enc}" alt="Reviewed boxes for {name}"><figcaption>Review: green = resolved identity, orange = unresolved</figcaption></figure><figure><img loading="lazy" src="predictions/{enc}" alt="Predictions for {name}"><figcaption>Selected model predictions</figcaption></figure></div></article>')
    page='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShelfAI rebuild review</title><style>body{font:16px system-ui;margin:0;background:#101820;color:#eef4f5}header{padding:24px;position:sticky;top:0;background:#101820ee;z-index:1}h1{margin:0 0 8px}p{color:#becbd0}select,input{padding:9px;margin-right:12px}main{padding:0 24px}article{border-top:1px solid #40515d;padding:16px 0}h2{font-size:18px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0}img{width:100%;height:auto}figcaption{padding:8px}a{color:#75daeb}@media(max-width:800px){.pair{grid-template-columns:1fr}}</style><header><h1>ShelfAI: completed rebuild review</h1><p>Experimental model. Green boxes are AI-reviewed identities; orange boxes remain unresolved. Counts exclude rear stock and adjacent racks. See <a href="RESULTS.md">measured results and limitations</a>.</p><select id="split"><option value="">All splits</option><option>train</option><option>val</option><option>test</option></select><input id="query" placeholder="Find image"><label><input id="unknown" type="checkbox"> Unresolved only</label><span id="count"></span></header><main>'''+''.join(cards)+'''</main><script>const cards=[...document.querySelectorAll('article')];function filter(){let n=0;for(const c of cards){const yes=(!split.value||c.dataset.split===split.value)&&c.dataset.name.includes(query.value.toLowerCase())&&(!unknown.checked||Number(c.dataset.unknown)>0);c.hidden=!yes;n+=yes}count.textContent=`${n} images`}for(const id of ['split','query','unknown'])document.getElementById(id).addEventListener('input',filter);filter()</script></html>'''
    (ROOT/'evaluation/full_review/review.html').write_text(page,encoding='utf-8')
    print(report)
if __name__=='__main__':main()
