"""Register original generated RGBA artwork and estimate optical flow for the optional standalone 60 Hz viewer.
This does not produce or alter the native Pets sprite sheet.
"""
import argparse, hashlib, json, math, os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from source_resolution import source_registered

STATES=['idle','running-right','running-left','waving','jumping','failed','waiting','running','review','look-row-9','look-row-10']
COUNTS=[6,8,8,4,5,8,6,6,6,8,8]
W,H=384,416
FLOW_W,FLOW_H=192,208
ROOT=Path(__file__).parent.parent

def rgba(path): return Image.open(path).convert('RGBA')
def luma(im):
    im=np.asarray(im.resize((FLOW_W,FLOW_H),Image.Resampling.LANCZOS),dtype=np.float32)/255
    return (im[:,:,:3]@np.array([0.299,0.587,0.114],np.float32))*im[:,:,3]+0.55*(1-im[:,:,3])

def warp(im,u,v,grid):
    y,x=grid
    return map_coordinates(im,[y+v,x+u],order=1,mode='nearest',prefilter=False)

def estimate(A,B):
    """Pyramidal Lucas-Kanade in image space, with robust weighting and mild field regularization."""
    u=v=None
    for s in [8,4,2,1]:
        a=zoom(gaussian_filter(A,0.6*s),1/s,order=1); b=zoom(gaussian_filter(B,0.6*s),1/s,order=1)
        h,w=a.shape; ny,nx=np.mgrid[:h,:w].astype(np.float32); grid=(ny,nx)
        if u is None: u=np.zeros_like(a);v=np.zeros_like(a)
        else:
            oh,ow=u.shape
            u=zoom(u,(h/oh,w/ow),order=1)*(w/ow)
            v=zoom(v,(h/oh,w/ow),order=1)*(h/oh)
        by,bx=np.gradient(b)
        ay,ax=np.gradient(a)
        for _ in range(9 if s==8 else 5):
            bw=warp(b,u,v,grid)
            ix=0.5*(warp(bx,u,v,grid)+ax)
            iy=0.5*(warp(by,u,v,grid)+ay)
            e=a-bw
            weight=1/np.sqrt(1+(e/0.15)**2)
            def g(z):return gaussian_filter(z,2.1,mode='nearest')
            aa=g(weight*ix*ix)+1.8e-4; cc=g(weight*iy*iy)+1.8e-4; bb=g(weight*ix*iy)
            xx=g(weight*ix*e); yy=g(weight*iy*e)
            d=np.maximum(aa*cc-bb*bb,1e-10)
            du=np.clip((cc*xx-bb*yy)/d,-2.5,2.5); dv=np.clip((aa*yy-bb*xx)/d,-2.5,2.5)
            u=gaussian_filter(u+du,.85);v=gaussian_filter(v+dv,.85)
    return u,v

def register_from_atlas(atlas_path,assets,decoded=None):
    atlas=rgba(atlas_path); assert atlas.size==(1536,2288)
    rows={}; provenance={}
    for row,(state,n) in enumerate(zip(STATES,COUNTS)):
        cells=[];frames=[]
        for i in range(n):
            left=i*192; top=row*208
            cells.append(atlas.crop((left,top,left+192,top+208)))
        source=decoded/f'{state}.png' if decoded else None
        native=source_registered(source,cells,(W,H)) if source and source.exists() else None
        images=native if native is not None else [im.resize((W,H),Image.Resampling.LANCZOS) for im in cells]
        provenance[state]={'type':'source-strip' if native is not None else 'encoded-atlas','sha256':hashlib.sha256(source.read_bytes()).hexdigest() if native is not None else hashlib.sha256(atlas_path.read_bytes()).hexdigest()}
        for i,im in enumerate(images):
            path=assets/f'{state}-{i:02}.png'; im.save(path)
            frames.append(path)
        rows[state]=frames
    return rows,provenance

def process_pair(args):
    a,b,assets=args
    aa,bb=luma(rgba(a)),luma(rgba(b))
    x,y=estimate(aa,bb);rx,ry=estimate(bb,aa)
    blank=np.zeros_like(x)
    enc=np.concatenate([np.stack([x,y,blank],axis=-1),np.stack([rx,ry,blank],axis=-1)],axis=0)
    enc=np.uint8(np.clip(np.rint(128+np.clip(enc,-31.75,31.75)*4),0,255))
    p=assets/f'{a.stem}__{b.stem}.png';Image.fromarray(enc,'RGB').save(p)
    return p.name,{'max_forward_pixels':float(np.max(np.hypot(x,y))),'max_backward_pixels':float(np.max(np.hypot(rx,ry))),'rms_forward_pixels':float(np.sqrt(np.mean(x*x+y*y)))}

def make_flows(rows,assets):
    pairs=set()
    for row,paths in rows.items():
        for a,b in zip(paths,paths[1:]+paths[:1]): pairs.add((a,b))
    if 'idle' in rows:
        p=rows['idle']
        pairs.add((p[3],p[2]));pairs.add((p[2],p[4]))
    if 'look-row-9' in rows and 'look-row-10' in rows:
        pairs.add((rows['look-row-9'][-1],rows['look-row-10'][0]))
        pairs.add((rows['look-row-10'][-1],rows['look-row-9'][0]))
    args=[(a,b,assets) for a,b in sorted(pairs)]
    with ProcessPoolExecutor(max_workers=min(5,os.cpu_count() or 1)) as workers:
        return dict(workers.map(process_pair,args))

def main():
    p=argparse.ArgumentParser();p.add_argument('--atlas',type=Path,required=True);p.add_argument('--assets',type=Path,default=ROOT/'assets');p.add_argument('--only',nargs='*'); p.add_argument('--decoded',type=Path); args=p.parse_args()
    args.assets.mkdir(parents=True,exist_ok=True)
    rows,provenance=register_from_atlas(args.atlas,args.assets,args.decoded)
    if args.only:
        rows={k:v for k,v in rows.items() if k in args.only}
    report=make_flows(rows,args.assets)
    manifest={'version':1,'size':[W,H],'flow_size':[FLOW_W,FLOW_H],'source_sha256':hashlib.sha256(args.atlas.read_bytes()).hexdigest(),'rows':{k:[p.name for p in v] for k,v in rows.items()},'provenance':provenance,'flow_report':report}
    (args.assets/'manifest.json').write_text(json.dumps(manifest,indent=2))
    (ROOT/'assets.js').write_text('window.ASMODAY_MANIFEST='+json.dumps(manifest,separators=(',',':'))+';\n')
    print('Registered',sum(map(len,rows.values())),'native poses and computed',len(report),'bidirectional optical-flow fields.')
if __name__=='__main__':main()
