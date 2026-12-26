# Independent door march, 27 Dec 03:00.
# Reads the JSON that tools-run-carve.mjs writes (faces + carved boxes) and marches each of the
# 23 declared doors at 21 points: residual = how far inside the declared frontage the first
# collision begins; a door fails if residual exceeds 0.30 m at any point or if the wall is open
# 0.15 m inside at any point.
# Result on the module's output: at step 1.2 m, 5 of 23 fail (Merwans 0.68, Maaji's 0.49,
# Persian Darbar 0.39, Eat Around 0.19, Kuuraku 0.16); at step 0.3 m, 1 of 23 fails (Merwans 0.18,
# 2 points open inside). The module's own header reports 23 of 23 at 1.2 m with 0.02-0.04 m, so
# the two marches are measuring different quantities and that has to be settled before promotion.
import json, math
D=json.load(open('/tmp/carved03b.json'))
boxes=D['boxes']; faces=D['faces']
def near_boxes(bx):
    return [b for b in bx]
def solid(bs,x,z):
    for b in bs:
        if x>=b[0] and x<=b[2] and z>=b[1] and z<=b[3]: return True
    return False
def report(bx,label):
    fails=[]
    for dd in faces:
        x0,z0,x1,z1=dd['face']; L=math.hypot(x1-x0,z1-z0)
        ux,uz=(x1-x0)/L,(z1-z0)/L; nx,nz=-uz,ux
        mx,mz=(x0+x1)/2,(z0+z1)/2
        if (dd['stand'][0]-mx)*nx+(dd['stand'][1]-mz)*nz<0: nx,nz=-nx,-nz
        worst=0.0; openin=0
        for i in range(21):
            t=i*L/20; px,pz=x0+ux*t,z0+uz*t
            local=[b for b in bx if px>b[0]-4 and px<b[2]+4 and pz>b[1]-4 and pz<b[3]+4]
            # residual: how far inside the wall the first collision begins
            res=None
            s=0.0
            while s>=-3.0:
                if solid(local,px+nx*s,pz+nz*s): res=-s; break
                s-=0.01
            if res is None: res=3.0
            if res>worst: worst=res
            if not solid(local,px-nx*0.15,pz-nz*0.15): openin+=1
            # street side must be clear at 0.15 m out
            if solid(local,px+nx*0.15,pz+nz*0.15): openin+=1
        if worst>0.30 or openin>0: fails.append((dd['name'][:26],round(worst,2),openin))
    print(label,'boxes',len(bx),'fails',len(fails),'of',len(faces))
    for f in fails: print('   ',f)
report(boxes,'CARVED (module, 0.3 m)')
