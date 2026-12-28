"""A two-parameter pose problem and an independent tracked query.
Python 3.9+ standard library. Pose in meters and radians. World evaluation in mm.
"""
from argparse import ArgumentParser
from math import cos, sin, sqrt, hypot, radians, degrees, isfinite, isclose
from typing import NamedTuple
from fractions import Fraction
import csv

FOCAL=500.
CX=320.
TRUE_POSE=(.18,radians(6.))
LANDMARKS=((-0.42,1.65),(-0.5,3.8),(-.16,2.3),(.02,4.4),
           (.29,1.9),(.4,3.1),(.62,2.2),(.8,4.))
QUERY=(.38,2.6)


class Observation(NamedTuple):
    point: tuple
    pixel: float


class Estimate(NamedTuple):
    iteration: int
    center: float
    yaw: float
    rms: float
    query_error: float
    first_weight: float


def local(point,pose):
    """Apply the inverse camera pose to a world point in the horizontal plane."""
    x,z=point
    center,yaw=pose
    if not all(isfinite(v) for v in (x,z,center,yaw)):
        raise ValueError("finite point and pose required")
    c,s=cos(yaw),sin(yaw)
    u=c*(x-center)-s*z
    v=s*(x-center)+c*z
    if v<=0:
        raise ValueError("nonpositive depth in the camera frame")
    return u,v


def project(point,pose):
    x,z=local(point,pose)
    return CX+FOCAL*x/z


def trial(scale=1.,outlier=0.,ray=1.):
    """The query is kept outside the correspondences supplied to the pose fit."""
    if not all(isfinite(v) for v in (scale,outlier,ray)) or scale<=0 or ray<=0:
        raise ValueError("positive finite scale and ray factor, finite offset required")
    data=[]
    for i,p in enumerate(LANDMARKS):
        u=project(p,TRUE_POSE)+(outlier if i==0 else 0.)
        data.append(Observation((scale*p[0],scale*p[1]),u))
    x,z=QUERY
    c=TRUE_POSE[0]
    predicted=(scale*(c+ray*(x-c)),scale*ray*z)
    query=Observation(predicted,project(QUERY,TRUE_POSE))
    return data,query


def finite_difference(point,pose,step=1e-6):
    """Derivative of predicted horizontal pixel with respect to C and theta."""
    c,t=pose
    dx=project(point,(c+step,t))-project(point,(c-step,t))
    dt=project(point,(c,t+step))-project(point,(c,t-step))
    return dx/(2*step),dt/(2*step)


def jacobian(point,pose):
    """Return analytic (du/dC, du/dtheta), in px/m and px/radian.

    Use the predicted-minus-measured residual. Validate points exactly as
    local() does. Never perturb the inputs or call finite_difference here.
    """
    raise NotImplementedError("Differentiate the horizontal projection")


def weight(residual,cutoff):
    """Zero cutoff selects ordinary least squares. Otherwise use Huber weights."""
    if cutoff<0 or not isfinite(cutoff):
        raise ValueError("nonnegative finite cutoff required")
    return 1. if not cutoff or abs(residual)<=cutoff else cutoff/abs(residual)


def step_pose(rows,pose,cutoff,derivative):
    """Solve the 2x2 weighted Gauss-Newton normal equations for one step."""
    a=b=d=g=h=0.
    for point,pixel in rows:
        r=project(point,pose)-pixel
        w=weight(r,cutoff)
        p,q=derivative(point,pose)
        a+=w*p*p
        b+=w*p*q
        d+=w*q*q
        g+=w*p*r
        h+=w*q*r
    det=a*d-b*b
    if a<=0 or d<=0 or det<=1e-12*a*d:
        raise ValueError("pose poorly constrained at this linearization")
    return pose[0]+(b*h-d*g)/det, pose[1]+(b*g-a*h)/det


def solve(rows,query,iterations=8,cutoff=0.,derivative=finite_difference):
    """Use only rows to update pose. The held-out query is for diagnostics."""
    rows=list(rows)
    if not rows or not isinstance(iterations,int) or iterations<0:
        raise ValueError("need data and a nonnegative iteration count")
    pose=(0.,0.)
    for j in range(iterations+1):
        errors=[project(r.point,pose)-r.pixel for r in rows]
        rms=sqrt(sum(r*r for r in errors)/len(errors))
        yield Estimate(j,*pose,rms,project(query.point,pose)-query.pixel,weight(errors[0],cutoff))
        if j<iterations:
            pose=step_pose(rows,pose,cutoff,derivative)


def check():
    assert isclose(project((.2,2.),(0.,0.)),370.)
    assert isclose(weight(80.,4.),.05)
    for scale in (.5,1.,1.5,2.):
        for ray in (.5,1.,1.4):
            rows,query=trial(scale,0,ray)
            final=list(solve(rows,query))[-1]
            assert isclose(final.center,.18*scale,abs_tol=1e-8)
            assert isclose(final.yaw,TRUE_POSE[1],abs_tol=1e-8)
            assert final.rms<1e-7 and abs(final.query_error)<1e-7
    rows,query=trial(1.,50.,1.)
    ordinary=list(solve(rows,query))[-1]
    robust=list(solve(rows,query,cutoff=4.))[-1]
    assert abs(robust.center-.18)<abs(ordinary.center-.18)
    assert robust.rms>ordinary.rms
    try:
        step_pose([rows[0]]*5,(0.,0.),0.,finite_difference)
    except ValueError:
        pass
    else:
        raise AssertionError("repeated copies of one landmark cannot identify two unknowns")
    print("PASS: scale, along-ray ambiguity, robust fit and repeated observations")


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
    expect(jacobian((.2,2.),(0.,0.)),(-250.,-505.),
           "Origin · the derivative uses predicted minus measured and positive camera yaw.")
    for pose in ((.15,radians(13)),(-.25,radians(-9)),(.05,radians(24))):
        for point in LANDMARKS+((.8,1.7),(-.2,2.6)):
            expect(jacobian(point,pose),finite_difference(point,pose),
                   "Rotation · distinguish world Z from camera z and use radians.",tolerance=2e-7)
    for point in ((0.,0.),(1.,-2.),(float("nan"),2.)):
        expect_invalid(jacobian,(point,(0.,0.)),"Projection domain · reject invalid depth and nonfinite coordinates.")
    for scale,offset,ray in ((1,0,1),(.7,20,.8),(1.5,45,1.2),(2,70,.5)):
        for cutoff in (0,4):
            data,query=trial(scale,offset,ray)
            baseline=list(solve(data,query,8,cutoff))
            actual=list(solve(data,query,8,cutoff,jacobian))
            for j,(a,b) in enumerate(zip(actual,baseline)):
                expect(a,b,"Iteration "+str(j)+" · verify both columns, their units and update signs.",tolerance=1e-5)
    print("PASS: analytic derivatives, invalid inputs, ordinary and robust iterates")


LEVELS=(100,300,500,1000)
POLICIES=("hold","follow","scale")


class WorldRow(NamedTuple):
    frame: int
    point: str
    target: tuple            # xyz in mm
    output: tuple            # xyz in hundredths of mm


def world_tracks(method, background=8, step=20, offset=20, gain=125):
    """Return a fully labeled 64-step synthetic sequence. gain is a percentage."""
    if method not in POLICIES:
        raise ValueError("Choose hold, follow or scale.")
    for name,value,lo,hi,stride in (("background",background,1,8,1),("step",step,5,40,5),
                                    ("offset",offset,0,150,5),("gain",gain,50,150,5)):
        if type(value) is not int or not lo<=value<=hi or value%stride:
            raise ValueError(f"{name} needs an integer in [{lo}, {hi}] divisible by {stride}.")
    fixed=[(str(i),(round(x*1000),0,round(z*1000))) for i,(x,z) in enumerate(LANDMARKS[:background])]
    rows=[]
    for k in range(64):
        for name,truth in fixed+[("Q",(380+k*step,0,2600))]:
            x,y,z=truth
            if method=="hold":
                pred=(380 if name=="Q" else x,y,z)
            elif method=="follow":
                pred=(x+3*offset//5,y+4*offset//5,z) if name=="Q" else (x+120,y,z)
            else:
                pred=truth
            multiplier=gain if method=="scale" else 100
            rows.append(WorldRow(k,name,truth,tuple(v*multiplier for v in pred)))
    return rows


def world_scale(rows,align):
    """One positive world-Z ratio per clip. Ground truth is available only offline."""
    if not align:
        return Fraction(1)
    def twice_median(values):
        z=sorted(values)
        return z[(len(z)-1)//2]+z[len(z)//2]
    return Fraction(100*twice_median(r.target[2] for r in rows),
                    twice_median(r.output[2] for r in rows))


def residuals(rows,factor):
    # The common denominator cancels from both sides of a threshold comparison.
    return [tuple(factor.numerator*v-100*factor.denominator*t
                  for v,t in zip(r.output,r.target)) for r in rows]


def within_counts(errors,limits):
    """Return one strict 3D hit count per positive integer limit, in given order.

    errors is a one-pass iterable of signed integer (dx,dy,dz) tuples.
    limits is a nonempty tuple of positive integers in the same units.
    Raise ValueError for a bad length, non-integer component, boolean or bad limit.
    Empty errors means zero hits. Preserve repeated and unordered thresholds.
    """
    raise NotImplementedError("Return exact hit counts for each limit.")


def world_scores(rows,align=False,counter=None):
    """Count hits on all tracks and on Q. Always use the original mm for the task."""
    factor=world_scale(rows,align)
    units=100*factor.denominator
    query=[r for r in rows if r.point=="Q"]
    if counter is None:
        # A baseline for this bounded classroom clip. Use exact arithmetic in the task.
        def counter(vectors,bounds):
            distances=[hypot(*v) for v in vectors]
            return tuple(sum(d<t for d in distances) for t in bounds)
    def score(part):
        hits=counter(residuals(part,factor),tuple(t*units for t in LEVELS))
        return hits,100*sum(hits)/(len(part)*len(LEVELS))
    all_hits,overall=score(rows)
    q_hits,moving=score(query)
    raw=counter(residuals(query,Fraction(1)),(3000,))[0]
    return factor,all_hits,overall,q_hits,moving,raw


def comparison(background=8,step=20,offset=20,gain=125,align=False,counter=None):
    return {m:world_scores(world_tracks(m,background,step,offset,gain),align,counter) for m in POLICIES}


def save_tracks(path,background=8,step=20,offset=20,gain=125):
    """CSV keeps the integer inputs, so threshold ties survive the export."""
    data={m:world_tracks(m,background,step,offset,gain) for m in POLICIES}
    with open(path,"x",newline="",encoding="utf-8") as f:
        out=csv.writer(f)
        out.writerow(("method","frame","id","x_mm","y_mm","z_mm","x_times100_mm",
                      "y_times100_mm","z_times100_mm","step_mm","offset_mm","gain_pct","background"))
        for m,rows in data.items():
            for r in rows:
                out.writerow((m,r.frame,r.point,*r.target,*r.output,step,offset,gain,background))


def grade_counts():
    for rows,limits,expected,hint in (
        ([(3,4,0),(0,0,0),(0,-4,3)],(5,6,1,5),(1,3,1,1),"Equal distances fail. Keep order and duplicates."),
        ([],(1,10),(0,0),"Empty support gives zero hits. Rates need nonempty support."),
        ([(2,3,-6),(-1,0,0),(0,0,2)],(7,8,1,2),(2,3,0,1),"Use all three coordinates, including negative depth errors."),
        ([(10**18-1,0,0),(10**18,0,0)],(10**18,),(1,),"Compare integer squares to preserve one-unit differences.")):
        got=within_counts(iter(rows),limits)
        if type(got) is not tuple or got!=expected or not all(type(n) is int for n in got):
            raise AssertionError(f"{hint} Expected {expected}, got {got!r}")
    for args in (([(1,2)],(1,)), ([(0,0,2,0)],(10,)), ([(0,False,0)],(2,)),
                 ([(1.,1,1)],(3,)), ([],()), ([],(2,-1)), ([],(0,)), ([],(True,)), ([],(1.5,))):
        expect_invalid(within_counts,args,"Require xyz integer triples and nonempty positive integer limits.")
    for args in ((1,5,0,50,True),(8,20,20,125,False),(4,40,100,95,False)):
        expect(comparison(*args,counter=within_counts),comparison(*args),
               "Check threshold order, denominators and independent scoring of Q.")
    print("PASS: one-pass counts, strict ties, exact squares and full clip")


def show_world(opt):
    methods=comparison(opt.background,opt.travel,opt.offset,opt.gain,opt.align,
                       within_counts if opt.mine else None)
    print("Thresholds (mm)",LEVELS,"| task stays in raw coordinates")
    for name,(factor,hits,overall,q_hits,moving,raw) in methods.items():
        print(name,"factor",factor,"all",hits,f"{overall:.3f}%","Q",q_hits,
              f"{moving:.3f}%","Q under 30 mm",f"{raw}/64")
    if opt.csv:
        save_tracks(opt.csv,opt.background,opt.travel,opt.offset,opt.gain)


if __name__=="__main__":
    parser=ArgumentParser(description=__doc__)
    for name,default in dict(scale=1.,outlier=0.,ray=1.,cutoff=0.,iterations=8).items():
        parser.add_argument("--"+name,type=type(default),default=default)
    for option in ("grade","test","analytic"):
        parser.add_argument("--"+option,action="store_true")
    world=parser.add_argument_group("64-frame world tracking")
    for name,default in dict(background=8,travel=20,offset=20,gain=125).items():
        world.add_argument("--"+name,type=int,default=default)
    for optname in ("world","align","mine","grade-counts"):
        world.add_argument("--"+optname,action="store_true")
    world.add_argument("--csv",help="Write the raw tracks to a new CSV file")
    opt=parser.parse_args()
    target="within_counts" if opt.grade_counts or opt.mine else "jacobian"
    try:
        if opt.grade_counts:
            grade_counts()
        elif opt.world or opt.mine or opt.csv or opt.align:
            show_world(opt)
        elif opt.test or opt.grade:
            check()
            if opt.grade:
                grade()
        else:
            rows,query=trial(opt.scale,opt.outlier,opt.ray)
            method=jacobian if opt.analytic else finite_difference
            print("iteration | C (mm) | yaw (deg) | raw RMS (px) | query residual (px) | weight 0")
            for result in solve(rows,query,opt.iterations,opt.cutoff,method):
                print(result.iteration,*[round(x,6) for x in (1000*result.center,degrees(result.yaw),
                      result.rms,result.query_error,result.first_weight)])
            print("Query world error (mm)",round(1000*hypot(query.point[0]-QUERY[0],query.point[1]-QUERY[1]),6))
    except NotImplementedError as e:
        raise SystemExit(f"To implement · {target} · {e}") from None
    except AssertionError as e:
        raise SystemExit(f"Check {target} · {e}") from None
    except (ValueError,OSError) as e:
        parser.error(str(e))
