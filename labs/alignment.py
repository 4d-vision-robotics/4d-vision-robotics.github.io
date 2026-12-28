"""Chunk alignment in a plane. Python 3.9+, standard library only.

A complex value x + 1j*y denotes a top-down point in metres.
This deterministic simulator is independent of any learned model.
"""
from argparse import ArgumentParser
from cmath import exp, phase
from math import pi, sin, cos, degrees, sqrt, isclose, isfinite
from typing import NamedTuple
import csv


class Similarity(NamedTuple):
    a: complex = 1+0j
    b: complex = 0j

    def apply(self,p):
        return self.a*p+self.b

    def inverse(self,p):
        return (p-self.b)/self.a


def fit(rows):
    """Minimize weighted squared Euclidean errors over orientation-preserving similarities."""
    rows=list(rows)
    if any(w<0 for _,_,w in rows):
        raise ValueError("weights must be nonnegative")
    weight=sum(w for _,_,w in rows)
    if weight<=0:
        raise ValueError("positive total weight required")
    p0=sum(w*p for p,_,w in rows)/weight
    q0=sum(w*q for _,q,w in rows)/weight
    spread=sum(w*abs(p-p0)**2 for p,_,w in rows)
    if spread/weight<1e-12:
        raise ValueError("source points have insufficient spread")
    a=sum(w*(p-p0).conjugate()*(q-q0) for p,q,w in rows)/spread
    if abs(a)<1e-10:
        raise ValueError("fit collapsed the map")
    return Similarity(a,q0-a*p0)


def truth(k,n):
    angle=2*pi*k/n
    center=2*(cos(angle)-1)+1j*1.4*sin(angle)
    return Similarity((1+.08*sin(3*angle))*exp(.35j*sin(angle)),center)


def landmarks(k,n,span):
    # The four shared points are distributed around the boundary between maps.
    p=(truth(k-1,n).b+truth(k,n).b)/2
    return [p+span*d for d in (-.5-.1j,-.1+.4j,.15-.35j,.5+.15j)]


def pairs(k,n,previous,span,noise,period,weight,offset):
    """Measurements in the new chart paired with previous-map or surveyed targets."""
    current=truth(k,n)
    prior=truth(k-1,n)
    rows=[]
    for j,world in enumerate(landmarks(k,n,span)):
        # Synthetic perturbation in the previous chart's observed coordinates.
        shift=noise*complex(.4+sin(2.7*k+1.1*j),cos(.9*k+1.7*j))
        local=current.inverse(world)
        target=previous.apply(prior.inverse(world)+shift)
        rows.append((local,target,1.))
    if period and k%period==0 and weight>0:
        # Two independent surveyed positions with a shared calibration offset.
        for delta in (-.46-.24j,.46+.24j):
            position=current.b+delta
            rows.append((current.inverse(position),position+offset,weight))
    return rows


def run(n=24,span=.8,noise=.005,period=6,weight=4.,offset=0.):
    if n<2 or span<=0 or noise<0 or period<0 or weight<0:
        raise ValueError("invalid simulation parameters")
    transforms=[Similarity()]
    residuals=[0.]
    for k in range(1,n+1):
        rows=pairs(k,n,transforms[-1],span,noise,period,weight,offset)
        transform=fit(rows)
        # Intentionally evaluate only the adjacent measurements here.
        local=sqrt(sum(abs(transform.apply(p)-q)**2 for p,q,_ in rows[:4])/4)
        transforms.append(transform)
        residuals.append(local)
    return [(k,truth(k,n),pred,residuals[k]) for k,pred in enumerate(transforms)]


def metrics(sequence):
    errors=[abs(actual.b-estimate.b) for _,actual,estimate,_ in sequence]
    rms=sqrt(sum(e*e for e in errors)/len(errors))
    adjacent=sqrt(sum(row[-1]**2 for row in sequence[1:])/(len(sequence)-1))
    return rms, errors[-1], adjacent


def weighted_spread(rows):
    """Return weighted mean squared source radius, in square metres.

    Reject negative weights and zero total weight. A collapsed location has
    zero spread. Accept a one-shot iterable and normalize by total weight.
    """
    raise NotImplementedError("Implement the centered second moment")


def check():
    correct=Similarity(1.7*exp(.7j),.2-1j)
    points=(-2-.5j,0j,1j,2+.7j)
    rows=[(p,correct.apply(p),j+1) for j,p in enumerate(points)]
    assert abs(fit(rows).a-correct.a)<1e-10
    assert abs(fit(rows).b-correct.b)<1e-10
    assert abs(fit(rows+[(1j,100j,0)]).b-correct.b)<1e-10
    for rows in ([],[(0j,1j,1)],[(0j,1j,1),(1j,1j,1)],[(0j,0j,1),(1j,1j,-1)]):
        try:
            fit(rows)
        except ValueError:
            continue
        raise AssertionError("degenerate constraints accepted")
    for period in (0,1,6):
        assert max(metrics(run(noise=0.,period=period)))<1e-9
    assert metrics(run())[0]<metrics(run(period=0))[0]
    assert all(isclose(x,y) for x,y in zip(metrics(run(weight=0)),metrics(run(period=0))))
    print("PASS: weighted similarity, degenerate inputs, exact recovery and zero-weight control")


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
    expect(weighted_spread(iter([(0j,0j,1),(2+0j,0j,3)])),.75,
           "Unequal weights · use weighted centering and normalize by the total weight.")
    expect(weighted_spread([(1j,2j,1),(1j,3j,2)]),0.,
           "Repeated sources · target variation must not change source spread.")
    expect(weighted_spread([(2+1j,0j,3),(5+5j,0j,3),(-90j,0j,0)]),6.25,
           "Planar distances · include both axes and ignore zero-weight outliers.")
    for span in (.3,.8,1.2):
        a=pairs(1,24,Similarity(),span,.005,0,0,0)
        b=pairs(1,24,Similarity(),2*span,.005,0,0,0)
        expect(weighted_spread(b),4*weighted_spread(a),
               "Scale · doubling the radius quadruples the second moment.")
    for rows in ([],[(0j,0j,0)],[(1j,0j,-1),(2j,0j,3)]):
        expect_invalid(weighted_spread,(rows,),
                       "Weight domain · reject negative weights and zero total mass.")
    print("PASS: weighted spread, 2D geometry, scale behavior and invalid weights")


def corridor(scale_pct=102,yaw_deg=0,shift_mm=0,jump_mm=0,ripple_mm=0):
    """25 poses. The reference advances 0.2 m per sample along +x.
    A constant yaw rotates both the prediction and its reported headings.
    Each consecutive block has five poses. The alternating offset starts positive.
    """
    for value,lo,hi in ((scale_pct,90,110),(yaw_deg,-15,15),(shift_mm,-250,250),
                        (jump_mm,-100,100),(ripple_mm,0,50)):
        if type(value) is not int or not lo<=value<=hi:
            raise ValueError("settings must be integers within the corridor limits")
    yaw=exp(1j*yaw_deg*pi/180)
    rows=[]
    for i in range(25):
        lateral=(i//5)*jump_mm+(-1)**i*ripple_mm
        predicted=1j*shift_mm+yaw*complex(2*i*scale_pct,lateral)
        rows.append((Similarity(1+0j,complex(.2*i)),Similarity(yaw,predicted/1000)))
    return rows


def registrations(rows,prefix=5):
    """Five position-only scoring protocols. Estimate to reference, errors in mm.
    The final 13 poses never participate in the prefix fit.
    """
    rows=list(rows)
    if len(rows)!=25 or type(prefix) is not int or not 2<=prefix<=12:
        raise ValueError("need 25 samples and a prefix from 2 through 12")
    pairs=[(guess.b,true.b,1) for true,guess in rows]
    full=fit(pairs)
    unit=full.a/abs(full.a)
    rigid=Similarity(unit,sum(q-unit*p for p,q,w in pairs)/len(rows))
    pieces=[fit(pairs[i:i+5]) for i in range(0,25,5)]
    maps={"world":[Similarity()]*25,"rigid":[rigid]*25,"global":[full]*25,
          "prefix":[fit(pairs[:prefix])]*25,
          "blocks":[pieces[i//5] for i in range(25)]}
    reports={}
    for mode,charts in maps.items():
        errors=[1000*abs(chart.apply(p)-q) for chart,(p,q,_) in zip(charts,pairs)]
        rms=lambda values:sqrt(sum(x*x for x in values)/len(values))
        reports[mode]=dict(all=rms(errors),tail=rms(errors[12:]),end=errors[-1],
                           errors=errors,scales=[abs(chart.a) for chart in charts])
    return reports


def corridor_pairs(scale_pct=102,jump_mm=0,ripple_mm=0,lag=1):
    """Closed form for the straight route only, before any registration.
    Each entry is (first pose, last pose, crosses a block boundary, error in mm).
    """
    corridor(scale_pct,0,0,jump_mm,ripple_mm)
    if type(lag) is not int or not 1<=lag<=24:raise ValueError("lag must be in 1..24")
    result=[]
    for i in range(25-lag):
        j=i+lag
        steps=j//5-i//5
        dx=2*lag*(scale_pct-100)
        dy=steps*jump_mm+((-1)**j-(-1)**i)*ripple_mm
        result.append((i,j,steps>0,sqrt(dx*dx+dy*dy)))
    return result


def summarize_pairs(pairs):
    """All, same-block and cross-block counts and RMS in mm."""
    pairs=list(pairs)
    def group(flag):
        errors=[e for _,_,cross,e in pairs if flag is None or cross==flag]
        if not errors:return (0,None)
        return len(errors),sqrt(sum(e*e for e in errors)/len(errors))
    return group(None),group(False),group(True)


def relative_rms(poses,lag,width):
    """Return ((n_all,rms_all),(n_inside,rms_inside),(n_across,rms_across)).
    poses is a single-pass iterable of (reference, estimate) Similarity pairs.
    Field b is a center in metres. Field a gives heading and a nuisance scale.
    Express each track's displacements in its own starting orientation, without
    scaling. Use every i and j=i+lag. Compare i//width to j//width.
    Return RMS Euclidean translation errors in mm and (0,None) for empty groups.
    Raise ValueError for noninteger or nonpositive lag or width, booleans,
    lag >= number of poses, nonfinite coordinates or zero heading magnitude.
    """
    raise NotImplementedError("Implement relative_rms(poses, lag, width)")


def grade_relative():
    straight=corridor(102,12,170)
    expect(relative_rms(iter(straight),1,5),((24,4),(20,4),(4,4)),
           "Cancel translation and yaw, but do not fit away the scale error.")
    jumps=corridor(100,0,0,80)
    expect(relative_rms(jumps,1,5),((24,80/sqrt(6)),(20,0),(4,80)),
           "Count every transition once and pool squared lengths before taking roots.")
    expect(relative_rms(jumps,5,5),((20,80),(0,None),(20,80)),
           "Compare endpoint block numbers even when a lag spans a whole block.")
    expect(relative_rms(jumps,1,25),((24,80/sqrt(6)),(24,80/sqrt(6)),(0,None)),
           "Respect the width parameter and distinguish a missing group from zero.")
    moving=[(Similarity(2+0j,0j),Similarity(3j,1j)),
            (Similarity(4j,1+0j),Similarity(-2+0j,2j)),
            (Similarity(1,1+1j),Similarity(1,-1.03+2j))]
    expect(relative_rms(iter(moving),1,2),((2,30/sqrt(2)),(1,0),(1,30)),
           "Use each pair's starting heading and ignore both heading magnitudes.")
    # Identical centers, but one reported heading fails to turn at sample 1.
    turn=[(Similarity(1,0j),Similarity(1,0j)),
          (Similarity(1j,1+0j),Similarity(1,1+0j)),
          (Similarity(1j,1+1j),Similarity(1j,1+1j))]
    expect(relative_rms(turn,1,2),((2,1000),(1,0),(1,1000*sqrt(2))),
           "Use the starting heading of each pair even when centers are identical.")
    for h in (1,2,4,5,7,13,24):
        expect(relative_rms(corridor(98,-5,40,-35,17),h,5),
               summarize_pairs(corridor_pairs(98,-35,17,h)),
               "Check the boundaries, signs and final eligible pair.")
    for args in [(straight,25,1),(straight,0,1),(straight,2,0),(straight,1,False),
                 (straight,True,2),(straight,2.0,3),(straight,1,2.5),([],1,5)]:
        expect_invalid(relative_rms,args,"Validate lag and width before grouping.")
    for bad in [Similarity(0,0j),Similarity(float("nan"),0),Similarity(1,complex(0,float("inf")))]:
        expect_invalid(relative_rms,([straight[0],(straight[1][0],bad)],1,2),
                       "Reject invalid poses, including an invalid final orientation.")
    print("PASS reference directions, scale, lag, seam counts, empty strata and input checks")


def protocol_report(settings,prefix,lag):
    rows=corridor(*settings)
    table=registrations(rows,prefix)
    print("Protocol | all RMS | tail RMS | last error (mm) | first correction scale")
    for mode,report in table.items():
        print(mode,*(round(report[k],3) for k in ("all","tail","end")),
              round(report["scales"][0],6))
    pairs=corridor_pairs(settings[0],settings[3],settings[4],lag)
    print("Lag",lag,"all, inside, across (count, mm RMS)",summarize_pairs(pairs))


def export(sequence,path):
    with open(path,"x",newline="") as f:
        writer=csv.writer(f)
        writer.writerow(["chunk","x_m","y_m","estimated_x_m","estimated_y_m",
                         "error_mm","relative_scale","angle_error_deg","adjacent_rmse_mm"])
        for k,actual,pred,adjacent in sequence:
            writer.writerow([k,actual.b.real,actual.b.imag,pred.b.real,pred.b.imag,
                             1000*abs(pred.b-actual.b),abs(pred.a/actual.a),
                             degrees(phase(pred.a/actual.a)),1000*adjacent])


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    for name,default in dict(n=24,span=.8,noise_mm=5.,period=6,weight=4.,offset_mm=0.).items():
        p.add_argument("--"+name.replace("_","-"),type=type(default),default=default)
    p.add_argument("--export",help="fresh CSV path")
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--protocol",action="store_true",help="independent 25-pose corridor experiment")
    p.add_argument("--grade-relative",action="store_true",help="check relative_rms")
    p.add_argument("--relative",action="store_true",help="apply your relative_rms to the corridor or loop")
    for name,default in dict(scale_pct=102,yaw_deg=0,shift_mm=0,jump_mm=0,
                             ripple_mm=0,prefix=5,lag=1).items():
        p.add_argument("--"+name.replace("_","-"),type=int,default=default)
    a=p.parse_args()
    if a.grade_relative or a.protocol or a.relative:
        try:
            if a.grade_relative:
                grade_relative()
            elif a.protocol:
                settings=(a.scale_pct,a.yaw_deg,a.shift_mm,a.jump_mm,a.ripple_mm)
                protocol_report(settings,a.prefix,a.lag)
                if a.relative:print("Student corridor",relative_rms(corridor(*settings),a.lag,5))
            else:
                loop=run(a.n,a.span,a.noise_mm/1000,a.period,a.weight,a.offset_mm/1000)
                print("Student loop",relative_rms(((t,p) for _,t,p,_ in loop),a.lag,5))
        except (ValueError,AssertionError,NotImplementedError) as error:
            raise SystemExit(f"Protocol · {error}") from None
    elif a.test or a.grade:
        check()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · weighted_spread · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check weighted_spread · {error}") from None
    else:
        sequence=run(a.n,a.span,a.noise_mm/1000,a.period,a.weight,a.offset_mm/1000)
        print("trajectory RMS, endpoint and adjacent RMS (mm)",*[round(1000*v,3) for v in metrics(sequence)])
        if a.export:
            export(sequence,a.export)
