"""Stereo timing and moving surfaces. Python 3.9+ with the standard library.
Run --compare for examples and --test for checks. The optional --student
exercise asks for a decision from the two original disparities.
"""
from argparse import ArgumentParser, ArgumentTypeError
from fractions import Fraction as Q
from itertools import product
from typing import NamedTuple

DEPTHS=(1600,1920)
F=500
class Setup(NamedTuple):
    baseline:Q=Q(120)
    ms:Q=Q(20)
    speed:Q=Q(400)
    accel:Q=Q(0)
    error:Q=Q(1)

def components(cfg,z):
    """Return nominal disparity, half-difference bound and mean shift bound."""
    k=Q(F,z)
    t=cfg.ms*Q(1,1000)
    return k*cfg.baseline,k*cfg.speed*t,k*cfg.accel*t*t/2

def bounds(cfg,z,mode):
    c,p,a=components(cfg,z)
    width=cfg.error+{"sync":0,"late":p+a,"mean":a}[mode]
    return c-width,c+width

def minimum_baseline(cfg,mode):
    """Strict lower limit. Touching closed intervals share an observation."""
    first=bounds(cfg,DEPTHS[0],mode)
    second=bounds(cfg,DEPTHS[1],mode)
    sum_radii=(first[1]-first[0]+second[1]-second[0])/2
    return sum_radii/(Q(F,DEPTHS[0])-Q(F,DEPTHS[1]))

def joint(cfg,z,early,late):
    """Student task. Is the pair feasible at this depth?

    Inputs are a Setup, a depth in mm and two exact disparity values in px.
    Use both observations. Return a bool including closed boundaries.
    Use components(cfg,z) if helpful. Do not call witness() or report().
    """
    raise NotImplementedError("Complete joint before running --student")

def forward(cfg,z,v,a,early_error=0,late_error=0):
    """Simulate the two raw right images using a left reference at t=0."""
    t=cfg.ms*Q(1,1000)
    x0=Q(-20*z,F)
    left=F*x0/z
    def disparity(dt,noise):
        x=x0+v*dt+a*dt*dt/2
        right=F*(x-cfg.baseline)/z
        return left-right+noise
    return disparity(-t,early_error),disparity(t,late_error)

def witness(cfg,z,early,late):
    """Construct an admissible motion and errors, or return None."""
    # Recover the parameters implied by the noiseless pair. Saturate each
    # physical parameter at its bound then check both projected measurements.
    t=cfg.ms*Q(1,1000)
    k=Q(F,z)
    clip=lambda x,r:max(-r,min(x,r))
    if t:
        v=clip((early-late)/(2*k*t),cfg.speed)
        a=clip((2*k*cfg.baseline-early-late)/(k*t*t),cfg.accel)
    else:
        v=a=Q(0)
    l,r=forward(cfg,z,v,a)
    e1,e2=early-l,late-r
    if max(abs(e1),abs(e2))>cfg.error:
        return None
    return v,a,e1,e2

def contains(pair,x):
    return pair[0]<=x<=pair[1]
def fmt(x):
    return f"{float(x):.4f}"

def report(cfg,m,h):
    early,late=m+h,m-h
    print("Baseline",fmt(cfg.baseline),"mm   lag",fmt(cfg.ms),"ms")
    print("Speed bound",fmt(cfg.speed),"mm/s   acceleration bound",fmt(cfg.accel),"mm/s^2")
    print("Error budget per disparity",fmt(cfg.error),"px")
    print("Early",fmt(early),"px   late",fmt(late),"px")
    for mode in ("sync","late","mean"):
        pairs=[bounds(cfg,z,mode) for z in DEPTHS]
        intervals="  ".join("["+fmt(l)+", "+fmt(r)+"]" for l,r in pairs)
        gap=pairs[0][0]-pairs[1][1]
        print(f"{mode:4}  {intervals} px   B > {fmt(minimum_baseline(cfg,mode))} mm",
              "separated" if gap>0 else "touch" if gap==0 else "overlap")
    for z in DEPTHS:
        result=witness(cfg,z,early,late)
        print("Z",z,"mm   mean",contains(bounds(cfg,z,"mean"),m),"  joint",result is not None)
        if result is not None:
            v,a,e1,e2=result
            print("  v",fmt(v),"mm/s   a",fmt(a),"mm/s^2   errors",fmt(e1),fmt(e2),"px")
            assert forward(cfg,z,*result)==(early,late)

PRESETS=("Reference","Mean tie","Speed limit","Shared error","Just touching","Accelerate")

def examples():
    return [
        (Setup(),Q("31.25"),Q(2)),
        (Setup(Q(36)),Q("10.3"),Q("2.4")), # Mean tie
        (Setup(accel=Q(8000)),Q("31.25"),Q("3.25")),
        (Setup(),Q(32),Q("2.5")),
        (Setup(Q("38.4"),Q(0)),Q(11),Q(0)),
        (Setup(Q("52.8"),accel=Q(8000)),Q("15.1"),Q(0)),
    ]

def student():
    count=correct=0
    for cfg,m,h in examples():
        for z in DEPTHS:
            got=joint(cfg,z,m+h,m-h)
            expected=witness(cfg,z,m+h,m-h) is not None
            ok=got is expected
            print("PASS" if ok else "Revisit","Z",z,"m",fmt(m),"h",fmt(h),"expected",expected)
            count+=1
            correct+=int(ok)
    print(correct,"of",count,"pair decisions")
    return 0 if count==correct else 1

def self_test():
    checks=0
    for cfg,m,h in examples():
        for z in DEPTHS:
            for s in product((-1,0,1),repeat=4):
                v,a,e1,e2=[sgn*bound for sgn,bound in zip(s,(cfg.speed,cfg.accel,cfg.error,cfg.error))]
                y=forward(cfg,z,v,a,e1,e2)
                test=witness(cfg,z,*y)
                assert test is not None and forward(cfg,z,*test)==y
                checks+=1
    for mode,want in [("sync","38.4"),("late","126.4"),("mean","38.4")]:
        assert minimum_baseline(Setup(),mode)==Q(want)
    print("PASS",checks,"motion and error replays plus strict baseline limits")

def decimal(s):
    # Use the exact text supplied, including tenths on a decision boundary.
    if len(s)>18 or any(c not in "0123456789+-." for c in s):
        raise ArgumentTypeError("use an ordinary signed decimal")
    try:
        return Q(s)
    except (ZeroDivisionError,ValueError) as e:
        raise ArgumentTypeError("expected a decimal") from e

def main():
    p=ArgumentParser(description=__doc__)
    for name,default,unit in zip(Setup._fields,Setup(),("mm","ms","mm/s","mm/s^2","px")):
        p.add_argument("--"+name,type=decimal,default=default,help=unit)
    p.add_argument("--mean",type=decimal,default=Q("31.25"),help="average of the two disparities in px")
    p.add_argument("--half",type=decimal,default=Q(2),help="half of early minus late disparity in px")
    mode=p.add_mutually_exclusive_group()
    mode.add_argument("--student",action="store_true")
    mode.add_argument("--compare",action="store_true")
    mode.add_argument("--test",action="store_true")
    a=p.parse_args()
    cfg=Setup(*(getattr(a,k) for k in Setup._fields))
    if min(cfg)<0:
        p.error("baseline, lag, speed, acceleration and error bounds must be nonnegative")
    if a.test:
        self_test()
    elif a.student:
        try:
            return student()
        except NotImplementedError as e:
            print(e)
            return 2
    elif a.compare:
        for name,(setup,m,h) in zip(PRESETS,examples()):
            print(name)
            report(setup,m,h)
            print()
    else:
        report(cfg,a.mean,a.half)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
