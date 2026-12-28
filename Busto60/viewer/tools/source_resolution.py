"""Extract accepted pose groups at source resolution, registered to native atlas cell positions.
Only existing native art pixels are used; no repainting/recoloring.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import label, find_objects
from PIL import Image

def groups(source, n):
    im=np.asarray(source)
    labs, count=label(im[:,:,3]>16)
    slices=find_objects(labs)
    areas=np.bincount(labs.ravel())
    ids=sorted(range(1,count+1),key=lambda i:areas[i],reverse=True)[:n]
    if len(ids)<n or min(areas[ids])<.12*max(areas[ids]):return None
    def box(i):
        y,x=slices[i-1]
        return (x.start,y.start,x.stop,y.stop)
    ids.sort(key=lambda i:sum(box(i)[::2])/2)
    centers=np.array([sum(box(i)[::2])/2 for i in ids])
    assigned=[[i] for i in ids]
    for i in range(1,count+1):
        if i in ids or areas[i]<max(12,.002*max(areas[ids])):continue
        assigned[np.argmin(np.abs(centers-sum(box(i)[::2])/2))].append(i)
    result=[]
    for g in assigned:
        b=[box(i) for i in g]
        x0=min(z[0] for z in b);y0=min(z[1] for z in b);x1=max(z[2] for z in b);y1=max(z[3] for z in b)
        # Create exact original component group, following the official extractor's alpha threshold.
        a=np.array(im[y0:y1,x0:x1]);m=np.isin(labs[y0:y1,x0:x1],g)
        a[~m]=0
        result.append(Image.fromarray(a,'RGBA'))
    return result

def source_registered(path,cells,size):
    im=Image.open(path).convert('RGBA')
    n=len(cells)
    raw=groups(im,n)
    if raw is None:return None
    cell_boxes=[c.getchannel('A').point(lambda a:255 if a>16 else 0).getbbox() for c in cells]
    if any(b is None for b in cell_boxes):return None
    # Shared scale across a whole pose family, using final atlas's common registration.
    ratios=[]
    for r,b in zip(raw,cell_boxes):
        ratios+=[(b[2]-b[0])/r.width,(b[3]-b[1])/r.height]
    scale=float(np.median(ratios))
    sx,sy=size[0]/192,size[1]/208
    final=[]
    for r,b in zip(raw,cell_boxes):
        rw,rh=round(r.width*scale*sx),round(r.height*scale*sy)
        if rw<=0 or rh<=0:return None
        sprite=r.resize((rw,rh),Image.Resampling.LANCZOS)
        # Match each final atlas frame's position; no independent scale.
        cx=(b[0]+b[2])*sx/2;cy=(b[1]+b[3])*sy/2
        dst=Image.new('RGBA',size)
        left,top=round(cx-rw/2),round(cy-rh/2)
        if left<0 or top<0 or left+rw>size[0] or top+rh>size[1]:return None
        dst.alpha_composite(sprite,(left,top));final.append(dst)
    # Never choose an original strip group that does not match the accepted native cell.
    # This catches a stale row, clipped crop, double pose or source registration mismatch.
    for hi,low in zip(final,cells):
        a=np.asarray(hi.getchannel('A').resize((192,208),Image.Resampling.LANCZOS))>32
        b=np.asarray(low.getchannel('A'))>32
        union=np.count_nonzero(a|b)
        if union==0 or np.count_nonzero(a&b)/union<.92:return None
    return final
