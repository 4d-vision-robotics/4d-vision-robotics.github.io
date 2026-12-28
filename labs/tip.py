"""When a good trajectory misses the tool. Planar poses in mm and degrees.
python3 tip.py
python3 tip.py --profile flip --lag 2
python3 tip.py --profile pulse --gap --export trial.csv
Use --arc for a separate one-second turn. Implement arc_window before --grade-arc.
After editing score(), use --grade and --student.
"""
from argparse import ArgumentParser
from math import sin,cos,hypot,radians,sqrt,isfinite,asin,degrees
from typing import NamedTuple
import csv

PROFILES=("fixed","ramp","flip","pulse")
N=17


class Pose(NamedTuple):
    x:float
    y:float
    angle:float


def wrap(angle):
    """Degrees in [-180,180)."""
    return (angle+180)%360-180


def rotate(angle,x,y):
    a=radians(angle)
    return x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)


def tip(p,length):
    dx,dy=rotate(p.angle,length,0)
    return p.x+dx,p.y+dy


def rms(samples):
    x=list(samples)
    if not x:
        return None
    return sqrt(sum(v*v for v in x)/len(x))


def bias(k,profile,amplitude):
    return amplitude*{"fixed":1,"ramp":k/16,"flip":(-1)**k,"pulse":int(6<=k<=10)}[profile]


def observe(profile="fixed",amplitude=12,travel=0,gap=False):
    """Return (truth, A or None, B) at each original index. Never compact gaps."""
    if profile not in PROFILES or not -40<=amplitude<=40 or not 0<=travel<=25:
        raise ValueError("Use a known profile, -40..40 degrees and 0..25 mm per step")
    out=[]
    for k in range(N):
        q=Pose(travel*k,0.,wrap(165+5*k))
        a=Pose(q.x,0.,wrap(q.angle+bias(k,profile,amplitude)))
        b=Pose(q.x,12.,q.angle)
        out.append((q,None if gap and 6<=k<=10 else a,b))
    return out


def score(rows,lag,length):
    """Return (poses, pairs, center_mm, heading_deg, tip_mm, relative_mm, relative_deg).

    rows is a one-pass iterable of (truth, prediction or None) pairs at equal
    time intervals. Each nonmissing pose is a Pose with finite real fields.
    Five errors are RMS, with None for an empty denominator. Tip lies along
    local positive x. Angles are degrees. Compare displacements in each pose
    pair's own starting frame. Use end index i+lag on the original timeline.
    Require a positive integer lag below the row count and finite nonnegative
    length in mm. Reject invalid values and nonfinite fields with ValueError.
    """
    raise NotImplementedError("Implement score(rows,lag,length) in your copy")


def subsets(observations):
    """Score each method on its own availability, then B on A's support."""
    data=list(observations)
    return {"A":[(q,a) for q,a,b in data],
            "B":[(q,b) for q,a,b in data],
            "B paired":[(q,b if a is not None else None) for q,a,b in data]}


def baseline(profile="fixed",amplitude=12,travel=0,gap=False,lag=1,length=240):
    """Closed-form controls for these two synthetic systems only."""
    data=observe(profile,amplitude,travel,gap)
    if type(lag) is not int or not 1<=lag<N or not isfinite(length) or length<0:
        raise ValueError("Use lag 1..16 and a finite nonnegative length")
    indices=[k for k,(_,a,_) in enumerate(data) if a is not None]
    starts=[i for i in indices if i+lag in indices]
    angles=[bias(i,profile,amplitude) for i in range(N)]
    chord=lambda a:2*abs(sin(radians(a)/2))
    return {"A":(len(indices),len(starts),0.,rms(angles[i] for i in indices),
                 rms(length*chord(angles[i]) for i in indices),
                 rms(travel*lag*chord(angles[i]) for i in starts),
                 rms(angles[i+lag]-angles[i] for i in starts)),
            "B":(N,N-lag,12.,0.,12.,0.,0.),
            "B paired":(len(indices),len(starts),12.,0.,12.,0.,0.)}


def export_log(filename,observations):
    """Save a new observation file with all indices. Missing A has three blanks."""
    with open(filename,"x",encoding="utf-8",newline="") as f:
        writer=csv.writer(f)
        writer.writerow(["index"]+[f"{key}_{col}" for key in ("truth","A","B") for col in ("x_mm","y_mm","yaw_deg")])
        for k,(q,a,b) in enumerate(observations):
            writer.writerow([k,*q,*(a if a is not None else ("","","")),*b])


def check():
    assert wrap(-179-179)==2 and wrap(179-(-179))==-2
    assert abs(tip(Pose(0,0,90),200)[1]-200)<1e-8
    assert len(observe())==17
    assert baseline()["A"][:4]==(17,16,0.,12.)
    assert abs(baseline()["A"][4]-50.17366236847)<1e-7
    assert baseline("flip",lag=2)["A"][-1]==0.
    assert baseline("flip",lag=1)["A"][-1]==24.
    assert baseline("pulse",gap=True)["A"]==(12,10,0.,0.,0.,0.,0.)
    assert baseline("pulse",gap=True,lag=6)["A"][:2]==(12,1)
    print("PASS wrapped angles, lever, odd/even lag and uncompressed gaps")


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
    q=Pose(0,0,0)
    a=Pose(0,0,90)
    expect(score(iter([(q,a),(q,a)]),1,10),(2,1,0,90,sqrt(200),0,0),
           "Lever · two different headings rotate the same tool about an exact center.")
    r=Pose(0,0,179)
    p=Pose(0,0,-179)
    expect(score([(r,p),(p,r)],1,0),(2,1,0,2,0,0,4),
           "Wrap both absolute and relative differences around 180 degrees.")
    data=[(q,a),(q,None),(q,q)]
    expect(score(iter(data),1,0),(2,0,0,90/sqrt(2),0,None,None),
           "Missing endpoints · keep the original indices and mark empty pair metrics unavailable.")
    expect(score(iter(data),2,0),(2,1,0,90/sqrt(2),0,0,90),
           "A longer interval can bridge a missing interior sample.")
    expect(score([(q,None)]*3,1,40),(0,0,None,None,None,None,None),
           "A missing trajectory has no zero-error evidence.")
    # A common shift cancels in the relative motion but not in base-frame tip error.
    x=Pose(3,4,90)
    expect(score([(q,x),(Pose(10,0,0),Pose(13,4,90))],1,3),
           (2,1,5,90,7,sqrt(200),0),
           "Frame chain · rotate displacements into each starting frame and add the tool vector before taking the norm.")
    for profile in PROFILES:
        args=profile,-17,9,True
        for h in (1,2,5,6,14):
            control=baseline(*args,h,170)
            for key,rows in subsets(observe(*args)).items():
                expect(score(iter(rows),h,170),control[key],"Check angle units, lag and RMS denominators.")
    for lag in (0,2,True,1.0,-1):
        expect_invalid(score,([(q,q)]*2,lag,1),"Reject invalid lag.")
    for length in (-1,float("nan"),float("inf")):
        expect_invalid(score,([(q,q)]*2,1,length),"Validate tool length even when only centers move.")
    bad=Pose(0,float("nan"),0)
    for pair in ((q,bad),(bad,None)):
        expect_invalid(score,([pair,(q,q)],1,1),"Validate all provided poses before omitting unavailable rows.")
    print("PASS score, lever geometry, wrap, lag, missing data, starting frames, RMS and validation")


def arc_inputs(span,length,rho,bearing,radius):
    """One synthetic turn, starting at -60 degrees. Distances in mm."""
    if not (-170<=span<=170 and 100<=length<=360 and 0<=rho<=400
            and -180<=bearing<=180 and 5<=radius<=80):
        raise ValueError("span ±170, length 100..360, range 0..400, bearing ±180, disk 5..80")


def arc_point(length,angle):
    return complex(*rotate(angle,length,0))


def arc_minimum(span,length,rho,bearing,radius):
    """Evaluate endpoints and every interior alignment with the center ray."""
    arc_inputs(span,length,rho,bearing,radius)
    center=arc_point(rho,bearing)
    def gap(t):
        return abs(arc_point(length,-60+span*t)-center)-radius
    candidates=[0.,1.]
    if span and rho:
        candidates.extend(t for t in ((bearing+360*k+60)/span for k in (-1,0,1)) if 0<t<1)
    d=min(map(gap,candidates))
    return d,min(t for t in candidates if abs(gap(t)-d)<1e-9)


def arc_control(span,length,rho,bearing,radius):
    """Find entry and exit times in fractions of a turn by sign bisection."""
    best,t=arc_minimum(span,length,rho,bearing,radius)
    if best>1e-9:return None
    if not span:return (0.,1.)
    if abs(best)<=1e-9:return (t,t)
    center=arc_point(rho,bearing)
    def hit(v):
        return abs(arc_point(length,-60+span*v)-center)<=radius
    def edge(outside):
        if hit(outside):return outside
        inside=t
        for _ in range(58):
            mid=(inside+outside)/2
            if hit(mid):inside=mid
            else:outside=mid
        return inside
    return edge(0.),edge(1.)


def arc_window(span,length,rho,bearing,radius):
    """Return None or (first,last) normalized times of nominal disk contact.

    Call arc_inputs. Heading is -60 + span*t degrees. Contact includes tangency.
    Derive the angular interval, include periodic copies and intersect with
    the signed sweep. No queries to arc_control, arc_minimum or sampling.
    """
    raise NotImplementedError("Implement arc_window in your copy")


def arc_report(span=120,length=240,rho=240,bearing=0,radius=24,count=1,budget=0,solver=arc_control):
    """Compare discrete points, chords and continuous minimum over one turn."""
    arc_inputs(span,length,rho,bearing,radius)
    if type(count) is not int or not 1<=count<=32 or not 0<=budget<=40:
        raise ValueError("use 1..32 intervals and 0..40 mm of position uncertainty")
    center=arc_point(rho,bearing)
    samples=tuple(arc_point(length,-60+span*i/count) for i in range(count+1))
    lines=[]
    for a,b in zip(samples,samples[1:]):
        u=b-a
        weight=max(0.,min(1.,((center-a)/u).real)) if u else 0.
        lines.append(abs(a+weight*u-center)-radius)
    sample=min(abs(p-center)-radius for p in samples)
    chord=min(lines)
    sag=length*(1-cos(radians(span)/(2*count)))
    bound=(chord-sag-budget,min(sample,chord+sag)+budget)
    gap,time=arc_minimum(span,length,rho,bearing,radius)
    contact=solver(span,length,rho,bearing,radius)
    return (samples,tuple(lines),sample,chord,sag,bound,gap,time,contact)


def grade_arc():
    for values,result in [
            ((120,240,240,0,24),(.5-2*degrees(asin(.05))/120,.5+2*degrees(asin(.05))/120)),
            ((120,240,264,0,24),(.5,.5)),((120,240,270,0,24),None),
            ((0,240,240,-60,24),(0.,1.)),((0,240,264,-60,24),(0.,1.)),
            ((120,240,0,0,24),None),((120,240,216,60,24),(1.,1.))]:
        expect(arc_window(*values),result,"Check endpoints, tangencies and stationary poses.",1e-7)
    for values in [(-160,240,240,170,24),(110,240,230,-59,24),(-15,100,110,-67,80),
                   (152,175,182,96,34),(-169,231,255,-180,32)]:
        expect(arc_window(*values),arc_control(*values),"Check signed sweep and periodic copies.",1e-7)
    for inputs in [(171,100,0,0,5),(0,99,10,0,10),(0,100,float("nan"),0,5),
                   (0,100,12,181,20),(0,100,0,0,0)]:
        expect_invalid(arc_window,inputs,"Check the five input ranges")
    print("PASS contact windows, signed travel, clipping, tangency and stationary poses")


def show_arc(a):
    if a.grade_arc:grade_arc()
    data=arc_report(a.span,a.length,a.rho,a.bearing,a.disk,a.intervals,a.budget,
                    arc_window if a.grade_arc else arc_control)
    points,lines,sample,chord,sag,band,gap,t,window=data
    print("Samples / chord / arc minima (mm)",*(round(v,6) for v in (sample,chord,gap)))
    print("Sagitta (mm)",round(sag,6),"possible minimum bracket (mm)",*(round(v,6) for v in band))
    print("First nominal minimum (ms)",round(1000*t,5))
    print("Nominal contact (ms)",None if window is None else tuple(round(1000*i,5) for i in window))
    if a.export:
        center=arc_point(a.rho,a.bearing)
        with open(a.export,"x",encoding="utf-8",newline="") as f:
            out=csv.writer(f)
            out.writerow(["index","time_ms","tip_x_mm","tip_y_mm","sample_gap_mm","next_chord_min_mm"])
            for i,p in enumerate(points):
                out.writerow([i,1000*i/a.intervals,p.real,p.imag,abs(p-center)-a.disk,
                              lines[i] if i<a.intervals else ""])


def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("--profile",choices=PROFILES,default="fixed")
    p.add_argument("--amplitude",type=int,default=12)
    p.add_argument("--travel",type=int,default=0)
    p.add_argument("--lag",type=int,default=1)
    p.add_argument("--length",type=int,default=240)
    p.add_argument("--export")
    for option,n in [("span",120),("rho",240),("bearing",0),("disk",24),("intervals",1),("budget",0)]:
        p.add_argument("--"+option,type=int,default=n)
    p.add_argument("--arc",action="store_true")
    p.add_argument("--grade-arc",action="store_true")
    for key in ("gap","student","test","grade"):
        p.add_argument("--"+key,action="store_true")
    a=p.parse_args()
    try:
        if a.arc or a.grade_arc:return show_arc(a)
        if a.test:
            return check()
        if a.grade:
            return grade()
        args=a.profile,a.amplitude,a.travel,a.gap
        data=observe(*args)
        results=baseline(*args,a.lag,a.length)
        if a.student:
            results={name:score(iter(rows),a.lag,a.length) for name,rows in subsets(data).items()}
        print("System    poses pairs center_mm heading_deg tip_mm relative_mm relative_deg")
        for name,row in results.items():
            print(f"{name:9}",*row[:2],*(f"{v:.6f}" if v is not None else "missing" for v in row[2:]))
        if a.export:
            export_log(a.export,data)
            print("Wrote",a.export)
    except (AssertionError,ValueError,NotImplementedError,OSError) as err:
        p.error(str(err))


if __name__=="__main__":
    main()
