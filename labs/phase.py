"""Two disks on the same circular track. Original synthetic model, Python 3.9+.
Run --compare and --grid, then fill in find_miss() for --student.
All angles are in degrees and all internal times are in seconds.
"""
from argparse import ArgumentParser
from math import asin,degrees,radians,sin,isfinite
from typing import NamedTuple

D=2*degrees(asin(24/480))

class Setup(NamedTuple):
    center:int=30
    spread:int=10
    speed:int=60
    steps:int=3
    offset:int=0
    ms:int=500

CASES=(
    ("Same speed",Setup(30,0,120,4)),
    ("Different times",Setup()),
    ("Shared instant",Setup(30,2,60,4)),
    ("Some phases",Setup(64,6,60,6,-4,1000)),
    ("Other direction",Setup(-15,4,180,3,0,250)),
    ("Between samples",Setup(30,0,60,3)),
)

def find_miss(center,spread,speed,steps):
    """Return a phase with continuous contact and zero sampled contacts, else None.
    Cover every real phase in the given closed prior. Include both endpoints
    of the second in the sampling grid. Do not call witness() or analyze().
    """
    raise NotImplementedError("Complete find_miss before running --student")

def clip(a,b,l,h):
    lo=max(a,l)
    hi=min(b,h)
    return (lo,hi) if lo<=hi else None

def window(p,w,d=D):
    if d<0:
        return None
    if not w:
        return (0.,1.) if abs(p)<=d else None
    a,b=sorted(((p-d)/w,(p+d)/w))
    return clip(a,b,0.,1.)

def clearance(p,w,t):
    return 480*abs(sin(radians(p-w*t)/2))-24

def analyze(s):
    a,b=s.center-s.spread,s.center+s.spread
    w=120-s.speed
    phase=clip(a,b,min(0,w)-D,max(0,w)+D)
    every=phase==(a,b)
    any_time=window(s.center,w,D+s.spread)
    common=window(s.center,w,D-s.spread)
    trial=window(s.center+s.offset,w)
    assert (any_time is None)==(phase is None)
    assert common is None or every
    return phase,every,any_time,common,trial

def witness(s):
    """Reference. Test breakpoints and representatives of every open cell."""
    a,b=s.center-s.spread,s.center+s.spread
    w=120-s.speed
    samples=[w*j/s.steps for j in range(s.steps+1)]
    edges=sorted({a,b,*(x for y in samples for x in (y-D,y+D) if a<x<b)})
    for p in [a,b]+[(l+h)/2 for l,h in zip(edges,edges[1:])]:
        if window(p,w) and all(abs(p-y)>D for y in samples):
            return p
    return None

def show(interval,factor=1,unit="deg"):
    if interval is None:
        return "none"
    a,b=interval
    return f"[{factor*a:.3f}, {factor*b:.3f}] {unit}"

def report(s,grid=False):
    phase,every,possible,common,trial=analyze(s)
    print("Contact phases",show(phase),"  Every phase contacts",every)
    for name,span in [("Possible",possible),("Common",common),("Trial",trial)]:
        print(name,show(span,1000,"ms"))
    w=120-s.speed
    p=s.center+s.offset
    print(f"Trial phase {p} deg at {s.ms} ms   clearance {clearance(p,w,s.ms/1000):.3f} mm")
    missed=witness(s)
    if phase is None:
        print("No phase makes contact.")
    elif missed is None:
        print("Every contacting phase is sampled.")
    else:
        print(f"Missed phase {missed:.6f} deg   contact",show(window(missed,w),1000,"ms"))
    if grid:
        print("ms        clearance mm     phases with sampled contact")
        for j in range(s.steps+1):
            t=j/s.steps
            span=clip(s.center-s.spread,s.center+s.spread,w*t-D,w*t+D)
            print(f"{1000*t:8.3f}  {clearance(p,w,t):12.3f}     {show(span)}")

def reliable(s,jitter):
    """A fixed phase is guaranteed an image if some image cannot miss it.
    Interior time errors are independent and the first and last exposures
    stay fixed. Test cells in the phase prior, even for a singleton.
    """
    a,b=s.center-s.spread,s.center+s.spread
    w=120-s.speed
    spans=[]
    for j in range(s.steps+1):
        margin=0 if j in (0,s.steps) else abs(w)*jitter/1000
        d=D-margin
        x=w*j/s.steps
        spans.append((x-d,x+d))
    edges=sorted({a,b,*(x for band in spans for x in band if a<x<b)})
    for p in [a,b]+[(l+h)/2 for l,h in zip(edges,edges[1:])]:
        if window(p,w) and not any(l<=p<=r for l,r in spans):
            return p
    return None

def scan(s,jitter):
    if analyze(s)[0] is None:
        print("No continuous contact. Sampling comparison does not apply.")
        return
    print("Interior jitter +/-",jitter,"ms. Endpoints fixed.")
    for steps in range(1,25):
        cfg=s._replace(steps=steps)
        nominal=witness(cfg)
        missed=reliable(cfg,jitter)
        print(f"{steps:2d}","Nominal miss" if nominal is not None else "Timing miss" if missed is not None else "Covered",
              "" if missed is None else f" phase {missed:.6f} deg")

def grade(fn):
    total=0
    extra=(Setup(0,0,120,1),Setup(0,10,120,1),Setup(-20,20,0,1),
           Setup(90,10,0,24),Setup(-18,6,110,4),Setup(4,14,141,1),
           Setup(100,24,180,1),Setup(60,24,0,2))
    cases=[s for _,s in CASES]+list(extra)
    for j,s in enumerate(cases,1):
        ans=fn(*s[:4])
        if ans is None:
            ok=witness(s) is None
        elif isinstance(ans,(int,float)) and not isinstance(ans,bool) and isfinite(ans):
            w=120-s.speed
            inside=abs(s.center-ans)<=s.spread
            t=max(0,min(1,ans/w)) if w else 0.
            closest=clearance(ans,w,t)
            sampled=min(clearance(ans,w,k/s.steps) for k in range(s.steps+1))
            ok=inside and closest<=1e-8 and sampled>1e-8
        else:
            ok=False
        total+=int(ok)
        print("PASS" if ok else "Revisit",j,s[:4],"answer",ans)
    print(total,"of",len(cases),"sampling checks")
    return 0 if total==len(cases) else 1

def self_test():
    expected=[(False,False,False,False),(True,True,False,True),
              (True,True,True,False),(True,False,False,False),
              (True,True,True,True),(True,True,True,True)]
    for (_,s),result in zip(CASES,expected):
        _,every,possible,common,_=analyze(s)
        assert (bool(possible),every,bool(common),witness(s) is not None)==result
    checks=0
    for center in range(-20,101,5):
        for spread in (0,1,5,6,12,24):
            for speed in (0,60,119,120,121,150,180):
                s=Setup(center,spread,speed,24)
                assert witness(s) is None
                span,every,any_time,common,trial=analyze(s)
                assert every==(window(center-spread,120-speed) is not None and
                               window(center+spread,120-speed) is not None)
                checks+=1
    print("PASS",checks,"dense grids and six presets")

def main():
    parser=ArgumentParser(description=__doc__)
    for key,default in zip(Setup._fields,Setup()):
        parser.add_argument("--"+key,type=int,default=default)
    parser.add_argument("--jitter",type=int,choices=range(21),default=20,help="maximum interior timing error in ms for --scan")
    group=parser.add_mutually_exclusive_group()
    for name in ("grid","compare","test","student","scan"):
        group.add_argument("--"+name,action="store_true")
    opt=parser.parse_args()
    s=Setup(*(getattr(opt,k) for k in Setup._fields))
    if not (-20<=s.center<=100 and 0<=s.spread<=24 and 0<=s.speed<=180 and
            1<=s.steps<=24 and abs(s.offset)<=s.spread and 0<=s.ms<=1000):
        parser.error("center -20..100, spread 0..24, speed 0..180, steps 1..24, |offset| <= spread, ms 0..1000")
    if opt.scan:
        scan(s,opt.jitter)
        return 0
    if opt.student:
        try:
            return grade(find_miss)
        except NotImplementedError as e:
            print(e)
            return 2
    if opt.test:
        self_test()
    elif opt.compare:
        for name,s in CASES:
            print(name)
            report(s)
    else:
        report(s,opt.grid)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
