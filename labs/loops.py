"""Two returns, one false match. Python 3.9+, standard library only.

All displacements are complex numbers x + 1j*y in millimeters. Orientation
is known in the two-lap problem. Run --test, inspect the nominal and least-squares routes, then
implement choose_branch and use --grade and --robust.
For a separate heading experiment, use --turns and --turns --shift-mm -150.
Implement fit_turns before --grade-turns.
"""
from argparse import ArgumentParser
from itertools import accumulate
from math import sqrt,isclose,isfinite,radians,sin,cos
from typing import NamedTuple
import csv

M=60
SIGNS=(1,1j,-1,-1j)
SHAPES=(1j,-1j,1,-1)


class Data(NamedTuple):
    steps: tuple
    links: tuple
    weights: tuple
    cap: float


def make_trial(bias=2.,bend=2.,offset=500.,copies=1,cap=50.):
    """Return observations and a separate reference for scoring only."""
    if type(copies) is not int or not 1<=copies<=8:
        raise ValueError("copies must be an integer from one to eight")
    if not all(isfinite(x) for x in (bias,bend,offset,cap)) or cap<=0:
        raise ValueError("use finite inputs and a positive cap")
    steps=[]
    reference=[0j]
    for i in range(2*M):
        side=(i%M)//15
        sign=1 if i<M else -1
        delta=100*sign*SIGNS[side]
        reference.append(reference[-1]+delta)
        constant=bias*((1+.5j) if i<M else (.6-.3j))
        steps.append(delta+constant+sign*bend*SHAPES[side])
    # A and B are individual lap displacements, C spans both laps.
    return Data(tuple(steps),(0j,0j,complex(offset)),(1.,1.,float(copies)),cap),reference


def totals(data):
    return sum(data.steps[:M]),sum(data.steps[M:])


def integrated(steps):
    return list(accumulate(steps,initial=0j))


def smooth(data,ab):
    """Reconstruct all states from two fitted lap displacements."""
    d=totals(data)
    correction=[(a-b)/M for a,b in zip(ab,d)]
    return integrated(z+correction[i//M] for i,z in enumerate(data.steps))


def arrivals(data):
    """Deliver one step at a time. The simple online policy uses only A and B."""
    for k,step in enumerate(data.steps,1):
        if k in (M,2*M):
            i=k//M-1
            yield step,data.links[i],data.weights[i]
        else:
            yield step,None,None


def stream(events):
    """Emit the initial anchor and one current position per event, with no lookahead."""
    anchor=0j
    pending=0j
    length=0
    yield anchor
    for step,link,weight in events:
        pending+=step
        length+=1
        if link is not None:
            if weight is None or not isfinite(weight) or weight<=0:
                raise ValueError("a return needs a finite positive weight")
            anchor+=(pending+length*weight*link)/(1+length*weight)
            pending=0j
            length=0
        yield anchor+pending


def online(data):
    """Causal control. Use A at 60 and B at 120. Never revise earlier states."""
    return list(stream(arrivals(data)))


def fit(data,mask):
    """Solve fixed branch, with bits A=1, B=2, C=4 choosing quadratic terms."""
    u,v,w=[weight if mask&(1<<i) else 0. for i,weight in enumerate(data.weights)]
    a,b,c=data.links
    d,e=totals(data)
    m,n=1/M+u+w,1/M+v+w
    h,k=d/M+u*a+w*c,e/M+v*b+w*c
    det=m*n-w*w
    return (n*h-w*k)/det,(m*k-w*h)/det


def residuals(data,ab):
    a,b=ab
    return tuple(abs(x-y) for x,y in zip((a,b,a+b),data.links))


def odometry_cost(data,ab):
    return sum(abs(a-b)**2/M for a,b in zip(ab,totals(data)))


def objective(data,ab):
    """Truncated objective evaluated at any two proposed lap displacements."""
    return odometry_cost(data,ab)+sum(
        weight*min(r*r,data.cap**2) for weight,r in zip(data.weights,residuals(data,ab)))


def metrics(route,reference):
    if not route or len(route)!=len(reference):
        raise ValueError("require equal nonempty paths")
    values=[abs(a-b) for a,b in zip(route,reference)]
    return sqrt(sum(v*v for v in values)/len(values)),max(values),values[-1]


def check():
    data,ref=make_trial()
    assert len(ref)==121 and ref[0]==ref[M]==ref[-1]==0j
    d,e=totals(data)
    assert abs(d-(120+60j))<1e-8 and abs(e-(72-36j))<1e-8
    assert max(abs(a-b) for a,b in zip(integrated(data.steps),smooth(data,fit(data,0))))<1e-9
    for mask in range(8):
        ab=fit(data,mask)
        path=smooth(data,ab)
        assert abs(path[M]-ab[0])<1e-8 and abs(path[-1]-sum(ab))<1e-8
        direct=sum(abs(b-a-z)**2 for a,b,z in zip(path,path[1:],data.steps))
        assert isclose(direct,odometry_cost(data,ab),abs_tol=1e-8)
    assert len(online(data))==121
    print("PASS two returns, eight linear solves, reconstructed paths and correction cost")


def choose_branch(data):
    """Return the integer mask minimizing the eight fixed-branch minima.

    For mask i compute fit(data,i). Pay odometry_cost once. Each selected
    link costs its weight times squared residual, each other link its weight
    times cap squared. Reject nonpositive or nonfinite caps and weights with
    ValueError. Treat scores within 1e-7 mm^2 of the minimum as tied. Use
    the smallest tied mask. Never use simulation labels in this function.
    """
    raise NotImplementedError("Implement choose_branch(data) before --grade or --robust.")


def expect(actual, expected, hint, tolerance=1e-8):
    """Compare a numeric result or a short structured record and explain failures."""
    from math import isclose as close

    def matches(a, b):
        if b is None:
            return a is None
        if isinstance(b, dict):
            return isinstance(a, dict) and a.keys()==b.keys() and all(matches(a[k], b[k]) for k in b)
        if isinstance(b, (list, tuple)):
            return isinstance(a, (list, tuple)) and len(a)==len(b) and all(
                matches(x, y) for x, y in zip(a, b))
        if isinstance(a, bool):
            return False
        try:
            return close(a, b, abs_tol=tolerance, rel_tol=tolerance)
        except (TypeError, ValueError, OverflowError):
            return False

    if not matches(actual, expected):
        raise AssertionError(f"{hint}\nExpected {expected!r}\nObserved {actual!r}")


def expect_invalid(function, args, hint):
    """Missing information must be distinguished from a valid numeric estimate."""
    try:
        value = function(*args)
    except ValueError:
        return
    except Exception as error:
        raise AssertionError(f"{hint}\nExpected ValueError, got {type(error).__name__}") from error
    raise AssertionError(f"{hint}\nExpected ValueError, got {value!r}")


def grade():
    clean,_=make_trial(offset=0.)
    bad,_=make_trial()
    repeated,_=make_trial(copies=2)
    expect(choose_branch(clean),7,"All three clean links should be quadratic at the default cap.")
    expect(choose_branch(bad),3,"Compare all eight fixed-branch scores. The spanning link should be capped.")
    expect(choose_branch(repeated),6,"Weight both the quadratic penalty and the cap for repeated C.")
    expect(choose_branch(bad._replace(cap=2.)),0,"At a tiny cap even valid links may be saturated.")
    expect(choose_branch(bad._replace(cap=400.)),7,"An expensive rejection can make the least-squares branch win.")
    tied=Data(tuple([0j]*(2*M)),(sqrt(61)*10+0j,10000j,20000+0j),(1.,1.,1.),10.)
    expect(choose_branch(tied),0,"Break equal scores using the smallest mask.")
    expect(choose_branch(tied._replace(links=(78+0j,10000j,20000+0j))),1,"Retain a strictly better first link.")
    for x in (0.,-1.,float("inf"),float("nan")):
        expect_invalid(choose_branch,(bad._replace(cap=x),),"Require a positive finite cap.")
        expect_invalid(choose_branch,(bad._replace(weights=(1.,x,1.)),),"Check every link weight.")
    print("PASS clean and corrupted loops, copies, cap, exact tie and invalid settings")


def run(data,robust=False):
    paths={"raw":integrated(data.steps),"online":online(data),
           "least_squares":smooth(data,fit(data,7))}
    if robust:
        mask=choose_branch(data)
        paths["truncated"]=smooth(data,fit(data,mask))
    return paths


def export_paths(filename,paths,reference):
    """Write frozen predictions first in each row, then the reference."""
    with open(filename,"x",encoding="utf-8",newline="") as output:
        w=csv.writer(output)
        keys=[*paths,"reference"]
        w.writerow(["step"]+[key+"_"+a+"_mm" for key in keys for a in ("x","y")])
        for i,truth in enumerate(reference):
            points=[p[i] for p in paths.values()]+[truth]
            w.writerow([i]+[v for p in points for v in (p.real,p.imag)])


def four_turns(shear,common=0.,alternating=0.):
    """Angles in degrees. Travel one whole side before each turn."""
    return tuple(90+common+sign*(shear+alternating) for sign in (1,-1,1,-1))


def drive(turns):
    """Compose four local translations and rotations from a fixed base pose."""
    values=tuple(turns)
    if len(values)!=4 or not all(isfinite(v) for v in values):
        raise ValueError("four finite angles required")
    pos=[0j]
    heading=1+0j
    for angle in values:
        pos.append(pos[-1]+1500*heading)
        heading*=complex(cos(radians(angle)),sin(radians(angle)))
    return tuple(pos)


def diagonal(q):
    return 3000*cos(radians(90+q)/2)


def turn_inputs(turns,survey,sigma):
    values=tuple(turns)
    if not(len(values)==4 and all(isfinite(v) and 45<=v<=135 for v in values)):
        raise ValueError("need four unwrapped turns from 45 to 135 degrees")
    if not (0<=survey<=4000 and 25<=sigma<=200):
        raise ValueError("survey in 0..4000 mm and scale in 25..200 mm required")
    return values


def turn_cost(q,turns,survey,sigma):
    errors=[(a-b)/2 for a,b in zip(turns,four_turns(q))]
    return sum(v*v for v in errors)+((diagonal(q)-survey)/sigma)**2


def reference_shear(turns,survey,sigma):
    """Direct scalar search on the full cost. No derivatives required."""
    values=turn_inputs(turns,survey,sigma)
    a,b=-30.,30.
    for _ in range(75):
        u,v=(2*a+b)/3,(a+2*b)/3
        if turn_cost(u,values,survey,sigma)<=turn_cost(v,values,survey,sigma):
            b=v
        else:
            a=u
    return min((a,b,-30.,30.),key=lambda q:turn_cost(q,values,survey,sigma))


def fit_turns(turns,survey,sigma):
    """Return the minimizing q in [-30,30] degrees. Use turn_inputs first.
    Solve the first-order condition with a bracket and handle both endpoints.
    Only the four measured turns and the one fitted survey may enter this fit.
    """
    raise NotImplementedError("Implement fit_turns from the measured turns and fitted survey")


def turn_trial(shear=0.,common=3.,alternating=8.,shift=0.,sigma=25.,fit=reference_shear):
    """A separate one-lap experiment. Survey diagonal 02, reserve diagonal 13."""
    if not(-15<=shear<=15 and -5<=common<=5 and -12<=alternating<=12
           and -250<=shift<=250 and 25<=sigma<=200):
        raise ValueError("use shear ±15, common ±5, alternating ±12, shift ±250 mm and scale 25..200 mm")
    reference=drive(four_turns(shear))
    readings=four_turns(shear,common,alternating)
    survey=abs(reference[2]-reference[0])+shift
    raw=drive(readings)
    estimate=(readings[0]-readings[1]+readings[2]-readings[3])/4
    combined=fit(readings,survey,sigma)
    routes=(raw,drive(four_turns(estimate)),drive(four_turns(combined)))
    def evaluate(route):
        rms,peak,end=metrics(route,reference)
        return (end,peak,rms,abs(route[2]-route[0])-survey,
                abs(route[3]-route[1])-abs(reference[3]-reference[1]))
    return readings,survey,estimate,combined,reference,routes,tuple(map(evaluate,routes))


def grade_turns():
    for q in (-30.,-17.,0.,9.5,30.):
        expect(fit_turns(iter(four_turns(q,3)),diagonal(q),75.),q,
               "A common turn offset does not change the alternating component.",1e-7)
    for turns,survey,sigma in [(four_turns(8,3),diagonal(0),25.),
            ((96,91,88,97),2040,50.),(four_turns(26),4000,25.),
            (four_turns(-26),4000,25.),(four_turns(26),0,25.),
            (four_turns(-24),0,25.),(four_turns(38),2100,180.)]:
        q=fit_turns(turns,survey,sigma)
        if not isinstance(q,(float,int)) or not isfinite(q) or not -30<=q<=30:
            raise AssertionError("return a bounded finite angle")
        expect(q,reference_shear(turns,survey,sigma),
               "Check the chain rule for degrees, signed residual and endpoint tests",1e-5)
    for args in [((90,90),2000,50),((88,90,90,91),1900,24),((90,)*4,-1,25),
                 ((90,90,90,float("nan")),2000,50),((90,)*4,2000,float("inf"))]:
        expect_invalid(fit_turns,args,"Reject invalid turns or distance inputs")
    print("PASS angular projection, asymmetric readings, constrained endpoints and validation")


def show_turns(opt):
    if opt.grade_turns:grade_turns()
    data=turn_trial(opt.shear,opt.common,opt.alternating,opt.shift_mm,opt.sigma_mm,
                    fit_turns if opt.grade_turns else reference_shear)
    turns,survey,q0,q,ref,routes,values=data
    print("Measured turns (deg)",*turns,"heading closure defect (deg)",sum(turns)-360)
    print("Survey 02 (mm)",round(survey,4),"turn fit and fused fit (deg)",round(q0,5),round(q,5))
    print("Method | end, peak, RMS, signed survey 02 residual, signed test 13 residual (mm)")
    for label,stats in zip(("Raw","Closed","Fused"),values):
        print(label,*(round(v,4) for v in stats))
    if opt.export:export_paths(opt.export,dict(zip(("raw","closed","fused"),routes)),ref)


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("--bias",type=float,default=2.)
    parser.add_argument("--bend",type=float,default=2.)
    parser.add_argument("--offset",type=float,default=500.)
    parser.add_argument("--copies",type=int,default=1)
    parser.add_argument("--cap",type=float,default=50.)
    parser.add_argument("--step",type=int,default=30,choices=range(121),metavar="0..120")
    parser.add_argument("--robust",action="store_true")
    parser.add_argument("--test",action="store_true")
    parser.add_argument("--grade",action="store_true")
    parser.add_argument("--export",metavar="NEW.csv")
    parser.add_argument("--turns",action="store_true")
    parser.add_argument("--grade-turns",action="store_true")
    parser.add_argument("--shear",type=float,default=0.)
    parser.add_argument("--common",type=float,default=3.)
    parser.add_argument("--alternating",type=float,default=8.)
    parser.add_argument("--shift-mm",type=float,default=0.)
    parser.add_argument("--sigma-mm",type=float,default=25.)
    args=parser.parse_args()
    try:
        if args.turns or args.grade_turns:return show_turns(args)
        if args.test:return check()
        if args.grade:return grade()
        data,ref=make_trial(args.bias,args.bend,args.offset,args.copies,args.cap)
        paths=run(data,args.robust)
        print("Odometry totals (mm)",*totals(data))
        print("Method | RMS, peak and final error (mm) | selected step x,y (mm)")
        for key,route in paths.items():
            p=route[args.step]
            print(key,*(round(x,3) for x in metrics(route,ref)),"|",round(p.real,3),round(p.imag,3))
        if args.robust:
            mask=choose_branch(data)
            ab=fit(data,mask)
            print("Selected branch",mask,"absolute closure residuals (mm)",[round(r,3) for r in residuals(data,ab)])
            print("Truncated objective (mm^2)",round(objective(data,ab),3))
        if args.export:export_paths(args.export,paths,ref)
    except (ValueError,NotImplementedError,AssertionError,OSError) as error:
        raise SystemExit(str(error)) from None


if __name__=="__main__":
    main()
