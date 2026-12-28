"""Two bearings for camera calibration. Synthetic measurements, Python 3.9+.

Run without flags for an example. Try --compare, --test and --help.
Implement propagate() for the optional --student check. No files are written.
"""
import argparse
from math import atan, degrees, hypot, isclose, sqrt, tan
from random import Random
from statistics import mean, pstdev

F=600.0
FIRST=(120,1000)
PROBE=(-360,1500)
LOW,HIGH=420,900

def row(u,z):
    """Derivative of robot X in mm with respect to f in px and yaw in rad."""
    return -z*u/F**2,z*(1+(u/F)**2)

def propagate(first,second,probe,sigma2):
    """Student task. Return predicted probe standard deviation in mm, or None.

    first, second and probe are derivative rows (dX/df, dX/dyaw).
    The independent calibration errors have standard deviations 1 mm and sigma2.
    A singular calibration has no unique two-parameter fit. Return None for it.
    Implement a two-by-two solve using only the inputs above.
    """
    raise NotImplementedError("Complete propagate before using --student")

def slopes(u,z):
    # Invert the geometry locally. First map a screen error to an angular error.
    return z/(z*z+(z*u/F)**2),-u/(F**2+u**2)

def local(u,z,n):
    """First-order sensitivities for unit screen errors at the two observations."""
    if u==FIRST[0]:
        return None
    a,b=slopes(*FIRST)
    c,d=slopes(u,z)
    # delta theta_i = b_i delta f + delta yaw
    df=(-a/(d-b),c/(d-b))
    yaw=(a-b*df[0],-b*df[1])
    px,py=row(*PROBE)
    screen=tuple(px*x+py*y for x,y in zip(df,yaw))
    uncertainty=lambda pair:hypot(pair[0],pair[1]/sqrt(n))
    return uncertainty(df),degrees(uncertainty(yaw)),uncertainty(screen),screen[1]

def fit(u,z,x1,x2):
    """Nonlinear fit. Return None if no unique solution in the focal interval."""
    if u==FIRST[0]:
        return None
    observed=atan(x2/z)-atan(x1/FIRST[1])
    def diff(f):
        return atan(u/f)-atan(FIRST[0]/f)
    lo,hi=LOW,HIGH
    a,b=diff(lo),diff(hi)
    if not min(a,b)-1e-14<=observed<=max(a,b)+1e-14:
        return None
    for _ in range(48):
        mid=(lo+hi)/2
        if (diff(mid)<observed)==(a<b):
            lo=mid
        else:
            hi=mid
    f=(lo+hi)/2
    return f,atan(x1/FIRST[1])-atan(FIRST[0]/f)

def screen(u,z,f,yaw):
    return z*tan(atan(u/f)+yaw)

def simulate(u,z,n,trials,offset=0.0,seed=13):
    """Average n independent second readings, each with the same fixed bias."""
    rng=Random(seed)
    accepted=[]
    for _ in range(trials):
        x1=screen(*FIRST,F,0)+rng.gauss(0,1)
        x2=screen(u,z,F,0)+offset+sum(rng.gauss(0,1) for _ in range(n))/n
        result=fit(u,z,x1,x2)
        if result is None:
            continue
        f,yaw=result
        error=screen(*PROBE,f,yaw)-screen(*PROBE,F,0)
        accepted.append((f-F,degrees(yaw),error))
    return accepted

def report(u,z,n,trials,offset,seed):
    print(f"Second u={u:+} px, Z={z} mm, n={n}, fixed offset={offset:g} mm")
    approx=local(u,z,n)
    if approx is None:
        print("Rank 1. Repeating this bearing cannot separate yaw and focal length.")
        return
    f,y,s,k=approx
    print(f"Linear SD   f {f:.4f} px   yaw {y:.5f} deg   probe {s:.4f} mm")
    print(f"Linear probe bias {k*offset:+.4f} mm")
    sample=simulate(u,z,n,trials,offset,seed)
    print(f"Unique fits in [{LOW}, {HIGH}] px   {len(sample)} / {trials}")
    if sample:
        a,b,c=zip(*sample)
        print(f"Kept mean   f {mean(a):+.4f} px   yaw {mean(b):+.5f} deg   probe {mean(c):+.4f} mm")
        if len(c)>=2:
            print(f"Kept SD     f {pstdev(a):.4f} px   yaw {pstdev(b):.5f} deg   probe {pstdev(c):.4f} mm")
    if len(sample)<trials:
        print("Conditional statistics exclude failed fits. Report the count as well.")

def student():
    cases=[(-120,1000,1),(120,2000,16),(0,750,2),(110,1500,4),
           (-300,2500,8),(230,500,1),(120,500,1),(-240,3000,16)]
    ok=True
    for u,z,n in cases:
        result=propagate(row(*FIRST),row(u,z),row(*PROBE),1/sqrt(n))
        reference=local(u,z,n)
        want=None if reference is None else reference[2]
        match=(result is None if want is None else
               type(result) in (float,int) and isclose(result,want,rel_tol=1e-7,abs_tol=1e-8))
        print("PASS" if match else "Revisit",u,z,n,"received",result,"expected",want)
        ok=ok and match
    return 0 if ok else 1

def self_test():
    count=0
    for u in range(-300,301,10):
        for f in (420,480,600,730,900):
            for yaw in (-.08,0,.04):
                result=fit(u,1250,screen(*FIRST,f,yaw),screen(u,1250,f,yaw))
                if u==FIRST[0]:
                    assert result is None
                else:
                    assert abs(result[0]-f)<1e-7 and abs(result[1]-yaw)<1e-10
                count+=1
    assert fit(-120,1000,200,200) is None
    assert local(120,3000,16) is None
    assert isclose(local(-120,1000,1)[0],sqrt(4.5))
    assert simulate(-120,1000,1,5)==simulate(-120,1000,1,5)
    print("PASS",count,"noiseless fits, singular design and replay")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--pixel",type=int,default=-120,help="second centered pixel, -300 to 300")
    p.add_argument("--depth",type=int,default=1000,help="second screen depth in mm, 500 to 3000")
    p.add_argument("--repeats",type=int,default=1,help="number of independent second readings, 1 to 16")
    p.add_argument("--trials",type=int,default=2000)
    p.add_argument("--offset",type=float,default=0,help="fixed second-screen offset in mm, -10 to 10")
    p.add_argument("--seed",type=int,default=13)
    mode=p.add_mutually_exclusive_group()
    mode.add_argument("--compare",action="store_true")
    mode.add_argument("--test",action="store_true")
    mode.add_argument("--student",action="store_true")
    a=p.parse_args()
    if not (-300<=a.pixel<=300 and 500<=a.depth<=3000 and 1<=a.repeats<=16
            and 1<=a.trials<=50000 and -10<=a.offset<=10):
        p.error("use the stated parameter ranges and 1 to 50000 trials")
    if a.test:
        self_test()
    elif a.student:
        try:
            return student()
        except NotImplementedError as e:
            print(e)
            return 2
    else:
        configs=[(120,2000,16),(110,1000,1),(-120,1000,1),(-120,2000,16),(-300,1000,1)]
        for config in configs if a.compare else [(a.pixel,a.depth,a.repeats)]:
            report(*config,a.trials,a.offset,a.seed)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
