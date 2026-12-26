# SCRATCH PROTOTYPE, NOT A RESULT, 27 Dec 02:55.
# Purpose: check the door march in plain python against the raw payload before writing any JS.
# What works: the march itself. On the raw payload it fails 22 of 23 doors with the slab's street
# face 0.6 to 3.0 m out in the street (ELCO 1.90, Merwans 3.00, Maaji's 2.15, Persian Darbar 3.00,
# Eat Around the Corner 2.63, Bombay Coffee House 1.51), which agrees with the independent checker.
# What is WRONG in it: the slice carve. It splits each crossing box over its whole length
# (9,261 boxes instead of about 3,294) and after carving no box is within 3 m of the wall at the
# 21 points, so it cuts the wrong edge. Do not read the CARVED line as a result. The carve has to
# be rewritten: slice only the run of box that crosses the frontage, and set the street edge from
# the wall line at the slice's own centre along the other axis.
import gzip, json, math, re, sys
P='/tmp/games-repo/bandra-next12ap195/'
d=json.load(gzip.open(P+'bandra-world-2km.087b2993b724.gz'))
import base64, array
raw=base64.b64decode(d['bldbox'])
a=array.array('h'); a.frombytes(raw)
boxes=[[a[i]*0.1,a[i+1]*0.1,a[i+2]*0.1,a[i+3]*0.1] for i in range(0,len(a),4)]
print('raw boxes',len(boxes))
src=open(P+'collect/doors-linking.js').read()
doors=[]
for m in re.finditer(r"\{ id: '([^']+)', name: '([^']+)'.*?stand: \[([-\d.]+), ([-\d.]+)\].*?face: \[([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+)\].*?fascia: \[([-\d.]+), ([-\d.]+)\]", src):
    gid,name,sx,sz,x0,z0,x1,z1,fx,fz=m.groups()
    doors.append(dict(id=gid,name=name,stand=(float(sx),float(sz)),face=(float(x0),float(z0),float(x1),float(z1)),fascia=(float(fx),float(fz))))
print('doors with face',len(doors))
def solid(bs,x,z):
    for b in bs:
        if x>=b[0] and x<=b[2] and z>=b[1] and z<=b[3]: return True
    return False
def march(bs,x,z,nx,nz,r0,r1,step=0.01):
    t=r0
    while (step>0 and t<=r1) or (step<0 and t>=r1):
        if solid(bs,x+nx*t,z+nz*t): return t
        t+=step
    return None
def report(bs,label):
    fails=[]
    for dd in doors:
        x0,z0,x1,z1=dd['face']; L=math.hypot(x1-x0,z1-z0)
        ux,uz=(x1-x0)/L,(z1-z0)/L
        nx,nz=-uz,ux
        mx,mz=(x0+x1)/2,(z0+z1)/2
        if (dd['stand'][0]-mx)*nx+(dd['stand'][1]-mz)*nz < 0: nx,nz=-nx,-nz
        worst=0.0; openin=0
        for i in range(21):
            t=i*L/20; px,pz=x0+ux*t,z0+uz*t
            r=march(bs,px,pz,nx,nz,3.0,0.0,-0.01)
            if r is None: r=3.0
            if r>worst: worst=r
            if not solid(bs,px-nx*0.15,pz-nz*0.15): openin+=1
        if worst>0.30 or openin>0:
            fails.append((dd['name'],round(worst,2),openin))
    print(label,'boxes',len(bs),'fails',len(fails),'of',len(doors))
    for f in fails: print('   ',f)
report(boxes,'RAW')
# slice carve
STEP=float(sys.argv[1]) if len(sys.argv)>1 else 1.2
def carve(bs,step):
    out=[]
    for b in bs:
        x0,z0,x1,z1=b
        hit=None
        for dd in doors:
            fx0,fz0,fx1,fz1=dd['face']; L=math.hypot(fx1-fx0,fz1-fz0)
            ux,uz=(fx1-fx0)/L,(fz1-fz0)/L; nx,nz=-uz,ux
            mx,mz=(fx0+fx1)/2,(fz0+fz1)/2
            if (dd['stand'][0]-mx)*nx+(dd['stand'][1]-mz)*nz<0: nx,nz=-nx,-nz
            corners=[(x0,z0),(x1,z0),(x0,z1),(x1,z1)]
            proj=[(cx-fx0)*nx+(cz-fz0)*nz for cx,cz in corners]
            along=[(cx-fx0)*ux+(cz-fz0)*uz for cx,cz in corners]
            if min(proj)>0.05: continue
            if max(along)<-0.5 or min(along)>L+0.5: continue
            hit=(dd,ux,uz,nx,nz,fx0,fz0,L)
            break
        if hit is None: out.append(b); continue
        dd,ux,uz,nx,nz,fx0,fz0,L=hit
        if abs(nx)>=abs(nz):
            # street edge is x; slice along z
            lo,hi=z0,z1
            k=max(1,int(math.ceil((hi-lo)/step))); w=(hi-lo)/k
            for i2 in range(k):
                a2=lo+i2*w; b2=a2+w
                cz=(a2+b2)/2
                wallx=fx0-(cz-fz0)*nz/nx
                nb=[x0,a2,x1,b2]
                if nx>0:
                    if wallx<nb[2]: nb[2]=max(wallx,nb[0]+0.02)
                else:
                    if wallx>nb[0]: nb[0]=min(wallx,nb[2]-0.02)
                out.append(nb)
        else:
            lo,hi=x0,x1
            k=max(1,int(math.ceil((hi-lo)/step))); w=(hi-lo)/k
            for i2 in range(k):
                a2=lo+i2*w; b2=a2+w
                cx=(a2+b2)/2
                wallz=fz0-(cx-fx0)*nx/nz
                nb=[a2,z0,b2,z1]
                if nz>0:
                    if wallz<nb[3]: nb[3]=max(wallz,nb[1]+0.02)
                else:
                    if wallz>nb[1]: nb[1]=min(wallz,nb[3]-0.02)
                out.append(nb)
    return out
cb=carve(boxes,STEP)
report(cb,'CARVED step %.1f'%STEP)
