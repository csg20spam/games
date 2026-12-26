# Venue ring sweep, 27 Dec 04:04, against the served 196 array (/tmp/boxes-b196srv.json).
# For each door in collect/doors-linking.js: free car positions (radius 1.05) on rings around the
# door's stand point at 16 angles per radius, plus a street-side protrusion count.
# RESULTS on the 23 declared doors: worst free-angle share at 1 m is Pomodoro 7 of 16, then Tamari 8,
# Kunafa World 11, Chocolateria and Vietnom 12, Bombay Brioche 13; everything else 16 of 16.
# The street-side protrusion column in this script is UNRELIABLE (600 to 1,300 m) because big block
# boxes span the tile and the along-face filter does not clip them; the trustworthy number is the
# outward march at 41 points per door, which is 0.00 m. Do not quote maxProtru from this file.
# NOTE: Doner Shack (BDR-125) and Masa Bakery (BDR-113) are NOT in doors-linking.js, so they are not
# in this sweep, not in the carve and not in the 23-door march. doors-quad.json has 24 doors; the
# carve and the march use the 23 in doors-linking.js.
import json, math, re
bf=json.load(open('/tmp/boxes-b196srv.json'))
boxes=[[bf[i],bf[i+1],bf[i+2],bf[i+3]] for i in range(0,len(bf),4)]
src=open('/tmp/games-repo/bandra-next12ap196/collect/doors-linking.js').read()
doors=[]
for m in re.finditer(r"\{ id: '([^']+)', name: '((?:[^'\\]|\\.)*)'.*?stand: \[([-\d.]+), ([-\d.]+)\].*?face: \[([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+)\]", src):
    doors.append(dict(id=m.group(1),name=m.group(2).replace("\\'","'"),stand=(float(m.group(3)),float(m.group(4))),
                      face=(float(m.group(5)),float(m.group(6)),float(m.group(7)),float(m.group(8)))))
def solid(x,z,r):
    for b in boxes:
        if x+r>b[0] and x-r<b[2] and z+r>b[1] and z-r<b[3]: return True
    return False
rows=[]
for d in doors:
    x0,z0,x1,z1=d['face']; L=math.hypot(x1-x0,z1-z0)
    ux,uz=(x1-x0)/L,(z1-z0)/L; nx,nz=-uz,ux
    mx,mz=(x0+x1)/2,(z0+z1)/2
    if (d['stand'][0]-mx)*nx+(d['stand'][1]-mz)*nz<0: nx,nz=-nx,-nz
    protr=[]; street=[]
    for b in boxes:
        cs=[(b[0],b[1]),(b[2],b[1]),(b[0],b[3]),(b[2],b[3])]
        proj=[(cx-x0)*nx+(cz-z0)*nz for cx,cz in cs]
        along=[(cx-x0)*ux+(cz-z0)*uz for cx,cz in cs]
        if max(along)<-6 or min(along)>L+6: continue
        if max(proj)<=0.02: continue          # nothing on the street side
        if min(proj)>0.02 and min(proj)<=6: street.append((round(min(proj),2),round(max(proj),2)))
        protr.append(max(proj))
    sx,sz=d['stand']
    ring={}
    for r in [1.0,1.5,2.0,3.0,4.0,5.0,7.0]:
        ring[r]=sum(1 for a in range(16) if not solid(sx+math.cos(a*math.pi/8)*r, sz+math.sin(a*math.pi/8)*r, 1.05))
    rows.append(dict(id=d['id'],name=d['name'],maxProtrusion=round(max(protr),2) if protr else 0.0,
                     streetOnly=len(street),streetWorst=min([s[0] for s in street]) if street else None,ring=ring))
json.dump(rows,open('/tmp/streetsweep2.json','w'))
print('%-28s %10s %7s %8s   free car angles at stand: 1 / 1.5 / 2 / 3 / 4 / 5 / 7 m'%('door','maxProtru','streetN','nearest'))
for r in sorted(rows,key=lambda r:-r['maxProtrusion']):
    print('%-28s %10.2f %7d %8s   %s'%(r['name'][:28],r['maxProtrusion'],r['streetOnly'],r['streetWorst'],
      ' '.join(str(r['ring'][k]) for k in [1.0,1.5,2.0,3.0,4.0,5.0,7.0])))
