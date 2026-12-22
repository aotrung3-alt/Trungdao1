import re,json,subprocess,numpy as np
def ts(s): h,m,x=s.split(':'); return int(h)*3600+int(m)*60+float(x)
ev=[]
for l in open("v8.ass",encoding="utf8"):
    if not l.startswith("Dialogue"): continue
    p=l.rstrip("\n").split(",",9); st=p[3]
    if st in("Cap",) : continue
    y=re.search(r"\\pos\((\d+),(\d+)\)",p[9]); d=re.search(r"\\t\((\d+),",p[9])
    if not y: continue
    ev.append(dict(t0=ts(p[1]),t1=ts(p[2]),st=st,y=int(y.group(2)),dl=int(d.group(1))/1000 if d else 0,txt=re.sub(r"\{.*?\}","",p[9])))
ev=[e for e in ev if e["y"]<500]
# groups: by start of a Tag/TagDark/Big/Huge2 line; anchor preference
PREF=["Feat","Big","BigRed","Huge","Huge2","Tag","TagDark"]
groups={}
for e in ev:
    k=None
    for g in groups:
        if abs(g-e["t0"])<0.35 or (g<=e["t0"]<groups[g]["t1"]-0.1 and e["st"]!="Sub"): k=g;break
    if k is None: groups[e["t0"]]={"t1":e["t1"],"ev":[]}; k=e["t0"]
    groups[k]["ev"].append(e); groups[k]["t1"]=max(groups[k]["t1"],e["t1"])
out=[]
for g,v in sorted(groups.items()):
    out.append(dict(t0=g,t1=v["t1"],lines=[(e["st"],e["y"],e["dl"],e["txt"]) for e in v["ev"]]))
json.dump(out,open("icon_groups.json","w"),ensure_ascii=False,indent=0)
for o in out: print(round(o["t0"],2),round(o["t1"],2),[(a,b,d[:28]) for a,b,c,d in o["lines"]])
