"""A map at a deadline. Original synthetic example, Python 3.9+.
Try --timeline and --compare. Complete feasible() to run --student.
The reference model counts distinct source votes at endpoints and between them.
"""
from argparse import ArgumentParser
from math import radians,sin
from typing import NamedTuple

PRIOR=(-12,12)

class Row(NamedTuple):
    source:str
    finish:int
    lo:int
    hi:int

class Trial(NamedTuple):
    deadline:int=190
    schedule:str="survey"
    frames:int=4
    camera:int=1
    copy:bool=False
    limit:int=150
    trial:float=5

CASES=(
    ("Still waiting",Trial(180)),
    ("Two islands",Trial()),
    ("Camera ready",Trial(240)),
    ("Two points",Trial(240,camera=4,trial=4)),
    ("Conflict",Trial(330)),
    ("Copied packet",Trial(330,frames=6,copy=True,trial=8)),
)

def packets(t):
    survey=190 if t.schedule=="survey" else 275
    last=Row("turns",330,6,10) if t.copy else Row("audit",330,7,9)
    return (Row("turns",110,6,10),Row("survey",survey,-2,2),
            Row("camera",60*t.frames,t.camera-2,t.camera+2),last)

def feasible(rows,deadline):
    """Student exercise. Return the ordered list of maximal closed intervals.

    Consume the rows once. Count only distinct sources completed by deadline.
    At most one source may be wrong. Keep isolated angles as (q,q).
    Duplicate source IDs denote exact copies. Validate consistency of
    duplicates that have already arrived. Use PRIOR. Do not call votes().
    """
    raise NotImplementedError("Complete feasible before running --student")

def active(rows,deadline,naive=False):
    ready={}
    for j,row in enumerate(rows):
        if row.finish>deadline:
            continue
        key=str(j) if naive else row.source
        if key in ready and ready[key]!=(row.lo,row.hi):
            raise ValueError("contradictory copies of one source")
        ready[key]=(row.lo,row.hi)
    return list(ready.values())

def votes(rows,deadline,naive=False):
    """Reference using twice the angle as an integer sample coordinate."""
    data=active(rows,deadline,naive)
    edges=sorted({*PRIOR,*(p for pair in data for p in pair if PRIOR[0]<=p<=PRIOR[1])})
    def covered(twice):
        return sum(2*l<=twice<=2*r for l,r in data)>=len(data)-1
    spans=[]
    for j,lo in enumerate(edges):
        if covered(2*lo):
            hi=lo
            if j+1<len(edges) and covered(lo+edges[j+1]):
                hi=edges[j+1]
            if spans and spans[-1][1]==lo:
                spans[-1]=(spans[-1][0],hi)
            else:
                spans.append((lo,hi))
    return spans

def peak(delta):
    return 3000*abs(sin(radians(delta)/2))

def worst(report,spans):
    if not spans:
        return None
    return peak(max(abs(report-spans[0][0]),abs(report-spans[-1][1])))

def solve(spans):
    if not spans:
        return None
    mid=(spans[0][0]+spans[-1][1])/2
    candidates={max(lo,min(hi,mid)) for lo,hi in spans}
    distance=min(abs(x-mid) for x in candidates)
    closest=sorted(x for x in candidates if abs(x-mid)==distance)
    return mid,worst(mid,spans),closest,worst(closest[0],spans)

def report(t):
    data=packets(t)
    available=active(data,t.deadline)
    spans=votes(data,t.deadline)
    print("At",t.deadline,"ms   distinct sources",len(available),"  feasible",spans)
    if t.copy and t.deadline>=330:
        print("Counting a duplicate as another source would give",votes(data,t.deadline,True))
    estimate=solve(spans)
    if estimate is None:
        print("Conflict. No guarantee under this fault model.")
        return
    mid,a,near,b=estimate
    show=lambda value:f"{value:.3f} mm  "+("passes" if value<=t.limit else "exceeds limit")
    print(f"Unrestricted report {mid:g} deg   worst {show(a)}")
    print("Best feasible reports",near,"  best worst",show(b))
    print(f"Trial {t.trial:g} deg   worst {show(worst(t.trial,spans))}")

def student():
    total=0
    checks=[]
    for label,t in CASES:
        checks.append((label,packets(t),t.deadline))
    checks.extend([
        ("empty",[],0),
        ("touch",[Row("a",0,-4,1),Row("b",0,1,8)],0),
        ("outside",[Row("a",0,-24,-13),Row("b",0,11,17)],0),
        ("future copy",[Row("a",0,1,2),Row("a",2,-1,2)],1),
        ("unordered",[Row("b",70,3,4),Row("a",10,0,3),Row("c",0,3,5)],70)])
    for label,data,deadline in checks:
        expected=votes(data,deadline)
        answer=feasible(iter(data),deadline)
        ok=answer==expected
        print("PASS" if ok else "Revisit",label,"expected",expected,"received",answer)
        total+=int(ok)
    conflict=[Row("a",0,1,2),Row("a",2,-1,2)]
    try:
        feasible(iter(conflict),2)
    except ValueError:
        total+=1
        print("PASS inconsistent copies")
    else:
        print("Revisit inconsistent copies")
    print(total,"of",len(checks)+1,"deadline checks")
    return 0 if total==len(checks)+1 else 1

def self_test():
    expected=[[PRIOR],[(-2,2),(6,10)],[(-1,2)],[(2,2),(6,6)],[],[(-2,2),(6,10)]]
    for (_,t),truth in zip(CASES,expected):
        assert votes(packets(t),t.deadline)==truth
    assert solve(expected[1])[2]==[2,6]
    assert worst(4,[]) is None
    assert votes(packets(CASES[-1][1]),330,True)==[(6,10)]
    count=0
    for schedule in ("survey","preview"):
        for n in range(2,7):
            for offset in range(-10,11):
                for copy in (False,True):
                    cfg=Trial(schedule=schedule,frames=n,camera=offset,copy=copy)
                    data=packets(cfg)
                    old=[PRIOR]
                    for ms in sorted({r.finish for r in data}):
                        current=votes(reversed(data),ms)
                        assert all(any(x<=l<=h<=y for x,y in old) for l,h in current)
                        old=current
                        count+=1
    print("PASS",count,"release transitions, isolated points, duplicate and conflict")

def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("--deadline",type=int,default=190)
    p.add_argument("--schedule",choices=("survey","preview"),default="survey")
    p.add_argument("--frames",type=int,default=4)
    p.add_argument("--camera",type=int,default=1,help="camera center angle in degrees")
    p.add_argument("--copy",action="store_true",help="replace the audit with a duplicate of the turns packet")
    p.add_argument("--limit",type=int,default=150,help="inclusive error limit in mm")
    p.add_argument("--trial",type=float,default=5,help="report angle in degrees")
    group=p.add_mutually_exclusive_group()
    for arg in ("timeline","compare","test","student"):
        group.add_argument("--"+arg,action="store_true")
    a=p.parse_args()
    if not (0<=a.deadline<=400 and 2<=a.frames<=6 and -10<=a.camera<=10 and
            0<=a.limit<=650 and -12<=a.trial<=12):
        p.error("deadline 0..400, frames 2..6, camera -10..10, limit 0..650, trial -12..12")
    cfg=Trial(a.deadline,a.schedule,a.frames,a.camera,a.copy,a.limit,a.trial)
    if a.test:
        self_test()
    elif a.student:
        try:
            return student()
        except NotImplementedError as e:
            print(e)
            return 2
    elif a.timeline:
        for time in sorted({0,*(r.finish for r in packets(cfg))}):
            report(cfg._replace(deadline=time))
    elif a.compare:
        for title,t in CASES:
            print(title)
            report(t)
    else:
        report(cfg)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
