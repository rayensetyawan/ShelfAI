"""Export per-identity support and a compact training progress chart."""
import csv,json
from pathlib import Path
from rebuild import ROOT,OUT,read
def main():
    manifest=read(OUT/'manifest.json');cat=read(OUT/'source_catalog.json')['classes'];rows=[]
    for c in cat:
        support={s:manifest['audit']['class_instances'][s].get(str(c['id']),0) for s in ['train','val','test']}
        rows.append(dict(source_catalog_id=c['id'],sku_key=c['sku_key'],brand=c['brand'],**support,training_support='unsupported' if not support['train'] else 'very_sparse' if support['train']<5 else 'present'))
    with (ROOT/'evaluation/full_review/class_support.csv').open('w',newline='',encoding='utf-8') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig,axes=plt.subplots(1,2,figsize=(11,4))
    for trial in manifest['trials']:
        p=OUT/'runs'/trial['name']/'results.csv'
        if not p.exists():continue
        data=list(csv.DictReader(p.open()));data=[{k.strip():v for k,v in row.items()} for row in data]
        for ax,key,title in zip(axes,['metrics/mAP50(B)','metrics/mAP50-95(B)'],['mAP50 (supported labelled identities)','mAP50-95 (supported labelled identities)']):
            ax.plot([int(r['epoch']) for r in data],[float(r[key]) for r in data],label=trial['name']);ax.set(title=title,xlabel='Epoch',ylabel='Validation metric',ylim=(0,1));ax.grid(alpha=.2);ax.legend()
    fig.suptitle('Diagnostic validation curves — excludes unresolved and unsupported labels')
    fig.tight_layout();fig.savefig(ROOT/'evaluation/full_review/training_curves.png',dpi=160);plt.close(fig)
    print('Class support and training curves saved')
if __name__=='__main__':main()
