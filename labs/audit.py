"""Lab 5 | Workbench audit.

python3 audit.py --export trial.csv
python3 audit.py --test
Complete corrected() before --grade or --anchor.
Optional extension: python3 audit.py --band --target 90 --calibration 19
Complete holdouts() before --grade-band.
Optional worlds: --worlds and --grade-witness check a second landmark.
"""
from argparse import ArgumentParser
from typing import NamedTuple, Optional
from math import isclose
from fractions import Fraction


class Frame(NamedTuple):
    k:int
    center:float
    table_u:Optional[float]
    block_u:Optional[float]
    z:float


def simulate(period=20,gap=10,slip=0.0):
    """Generate inputs separately from the withheld block positions.
    period is the interval between usable table measurements.
    slip is table speed in m/s, a violation of the static landmark assumption.
    """
    if period<1 or not 0<=gap<=61:
        raise ValueError("period must be positive, gap must be 0..61")
    observations,truth=[],[]
    for k in range(101):
        t=k/10
        center=.04*t
        block=.1+.06*t
        table=.4+slip*t
        def pixel(x):
            u=320+500*(x-center)/2
            return u if 0<=u<640 else None
        frame=Frame(k, center+.002*k, pixel(table) if k%period==0 else None,
                    None if 40<=k<40+gap else pixel(block),2.)
        observations.append(frame)
        truth.append(block)
    return observations,truth


def lift(u,z):
    return (u-320)*z/500


def baseline(observations, use_pose):
    return [None if f.block_u is None else
            lift(f.block_u,f.z)+(f.center if use_pose else 0.) for f in observations]


def corrected(observations,survey):
    """Return one signed position in m per frame, or None if unobserved.
    Keep the last available table correction during each outage.
    Before the first valid table observation, return None. A frame with
    a table reading but no block still updates the correction.
    Do not use the analytic block trajectory or evaluation labels.
    """
    raise NotImplementedError("Apply the observed table discrepancy")


def evaluate(pred,truth):
    if len(pred)!=len(truth) or not truth:
        raise ValueError("check time axes")
    valid=[k for k,x in enumerate(pred) if x is not None]
    if not valid:
        return (None,None,0.,None)
    errors=[abs(pred[k]-truth[k]) for k in valid]
    first,last=valid[0],valid[-1]
    v=(pred[last]-pred[first])*10/(last-first) if last>first else None
    return (sum(errors)/len(errors),max(errors),len(valid)/len(pred),v)


def export_run(path, observations, truth, methods):
    """Write a new workbench CSV with the viewer's fixed column layout."""
    import csv
    if tuple(methods) not in (("camera","pose"),("camera","pose","anchor")):
        raise ValueError("Expected camera, pose and optionally anchor, in order")
    if len(observations) != 101 or len(truth) != len(observations):
        raise ValueError("Expected a full workbench trial")
    if any(len(values) != len(observations) for values in methods.values()):
        raise ValueError("Estimates must retain missing frames")
    for k, frame in enumerate(observations):
        if frame.k != k:
            raise ValueError("Keep the original frame order")
        if frame.block_u is None and any(values[k] is not None for values in methods.values()):
            raise ValueError(f"Frame {k} has no visible block")
    with open(path,"x",newline="",encoding="utf-8") as out:
        writer=csv.writer(out)
        writer.writerow([*Frame._fields,*methods,"truth_for_evaluation"])
        for k,frame in enumerate(observations):
            writer.writerow([*frame,*[values[k] for values in methods.values()],truth[k]])


# Study 05. Each residual is an absolute error in tenths of a millimeter.
# Freeze the estimator and marker period before calibrating the error band.
def installation(index):
    """Survey offset in mm and marker speed in mm/s for one synthetic run."""
    return (11*index)%29-14,(7*index+3)%9-4


def visible_errors(index,period,shift=0):
    """Evaluation-only errors after the anchor update, in integer 0.1 mm units.
    Exclude frames 40..49. A marker update is possible even during this gap.
    The test shift adds mm/s to the marker speed.
    """
    offset,speed=installation(index)
    return [abs(20*(k%period)+10*offset-(speed+shift)*(k-k%period))
            for k in range(101) if not 40<=k<50]


def validate_band(n,target,period,shift):
    if not all(type(x) is int for x in (n,target,period,shift)):
        raise ValueError("use integer run count, target percent, period and shift")
    if not (1<=n<=59 and 1<=target<=99 and 1<=period<=50 and -10<=shift<=10):
        raise ValueError("use 1..59 calibration runs, 1..99 percent, period 1..50 and shift -10..10")


def run_rank(n,target):
    """One-based rank, possibly n+1. Use integer arithmetic for exact percentages."""
    return ((n+1)*target+99)//100


def sorted_audit(n=19,target=90,period=10,shift=0):
    """Reference with one sorted inventory for each choice of calibration unit.
    Each row is (held ID, test peak, run limit, pooled limit, pooled frame hits).
    Scores and limits are integer tenths of a millimeter. None means unbounded.
    """
    from bisect import bisect_right
    validate_band(n,target,period,shift)
    base=[sorted(visible_errors(i,period)) for i in range(n+1)]
    pooled=sorted(x for row in base for x in row)
    peaks=sorted(row[-1] for row in base)

    def exclude(ordered,omitted):
        size=len(ordered)-len(omitted)
        rank=run_rank(size,target)
        if rank>size:
            return None
        # Find the first integer threshold with enough remaining observations.
        lo,hi=-1,ordered[-1]
        while hi-lo>1:
            mid=(lo+hi)//2
            count=bisect_right(ordered,mid)-bisect_right(omitted,mid)
            if count>=rank:
                hi=mid
            else:
                lo=mid
        return hi

    result=[]
    for i,omitted in enumerate(base):
        limit=exclude(peaks,[omitted[-1]])
        naive=exclude(pooled,omitted)
        test=visible_errors(i,period,shift)
        result.append((i,max(test),limit,naive,sum(naive is None or x<=naive for x in test)))
    return result


def score_bands(rows):
    """Counts for the run band, the frame band applied to runs, and pooled frames."""
    rows=list(rows)
    return (sum(q is None or peak<=q for _,peak,q,_,_ in rows),
            sum(p is None or peak<=p for _,peak,_,p,_ in rows),
            sum(hits for *_,hits in rows))


def band_report(n,target,period,shift):
    rows=sorted_audit(n,target,period,shift)
    def mm(x):
        return "unbounded" if x is None else f"{x/10:.1f}"
    print("test ID | peak mm | run limit mm | pooled limit mm | pooled hits of 91")
    for i,peak,q,p,hits in rows:
        print(i,mm(peak),mm(q),mm(p),hits)
    run,pooled,frames=score_bands(rows)
    print("one-based run rank",run_rank(n,target))
    print(f"all visible positions covered: run band {run}/{n+1}, pooled band {pooled}/{n+1}")
    print(f"individual positions covered by pooled band {frames}/{91*(n+1)}")
    if rows[0][2] is None:
        print("No finite run limit at this sample size and target.")
    if shift:
        print("The held-out marker speed changed. The rank argument no longer applies.")


def check_band():
    assert installation(0)==(-14,-1)
    assert len(visible_errors(0,10))==91
    assert visible_errors(0,10)[0]==140
    assert run_rank(19,90)==18 and run_rank(8,90)==9
    assert all(r[2] is None for r in sorted_audit(8))
    rows=sorted_audit()
    assert score_bands(rows)[0]>=18
    print("PASS: visible support, integer ranks, small samples and matched runs")


def holdouts(n,target,period,shift):
    """Recompute each fold by sorting only the calibration data.
    Use validate_band, run_rank and visible_errors. Match sorted_audit's row schema.
    Apply the speed shift only to the held-out trajectory. Do not call sorted_audit.
    """
    raise NotImplementedError("Calibrate separately for each test run")


def check():
    obs,y=simulate()
    assert len(obs)==len(y)==101
    assert sum(f.table_u is not None for f in obs)==6
    assert obs[40].block_u is None and obs[50].block_u is not None
    assert evaluate([None],[.1])==(None,None,0.,None)
    for pose,v in [(True,.08),(False,.02)]:
        m=evaluate(baseline(obs,pose),y)
        assert isclose(m[2],91/101) and isclose(m[3],v)
    print("PASS: table schedule, occlusion, coverage and baselines")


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
    # These independent inputs vary the depth and visibility schedule.
    def inspect(rows,survey,expected,description):
        got=corrected(rows,survey)
        if not isinstance(got,(list,tuple)) or len(got)!=len(rows):
            raise AssertionError("Time axis · return exactly one value or None per frame.")
        for row,x,y in zip(rows,got,expected):
            expect(x,y,description+f" At frame {row.k}, inspect when the correction was updated.")
    inspect([Frame(0,.1,395,345,2),Frame(1,.13,None,345,2)],.4,[.2,.23],
            "Sparse landmark · hold the last discrepancy, not the last block position.")
    inspect([Frame(0,.1,None,345,2),Frame(1,.1,395,345,2)],.4,[None,.2],
            "Cold start · no corrected position exists before the first reference.")
    inspect([Frame(0,.1,395,345,2),Frame(1,.2,395,None,2),Frame(2,.21,None,345,2)],
            .4,[.2,None,.21],
            "Independent visibility · a hidden block can coincide with a new table update.")
    inspect([Frame(0,.3,370,330,4),Frame(1,.33,None,370,1)],.45,[.13,.18],
            "Metric scale · use the recorded depth for each frame and the specified survey.")
    for period,offset,peak,v in ((1,0.,0.,.06),(20,0.,.038,.06),(1,.05,.05,.06),(14,0.,.026,.0604)):
        obs,y=simulate(period)
        pred=corrected(obs,.4+offset)
        mae,mx,c,speed=evaluate(pred,y)
        expect(mx,peak,f"Peak at period {period}, offset {offset} · apply a fresh correction before reporting.")
        expect(speed,v,"Velocity · a fixed survey bias cancels from the difference of endpoints.")
        expect(c,91/101,"Support · an unobserved block should remain missing for the entire gap.")
    obs,y=simulate(1,slip=.01)
    expect(evaluate(corrected(obs,.4),y)[3],.05,
           "Moving marker · the table slip affects the inferred velocity, even with dense updates.")
    print("PASS: sparse updates, cold start, independent gaps, variable depth, bias and slip")


def grade_band():
    for args,why in [
        ((1,99,1,0),"Small samples · keep unbounded limits even in the pooled calculation."),
        ((4,80,10,0),"Rank · count from one and hold out a complete trajectory."),
        ((8,90,6,0),"Unbounded · a finite frame limit can coexist with an unbounded run limit."),
        ((19,90,10,0),"Equality · include ties and preserve tenths of a millimeter."),
        ((20,95,13,6),"Shift · apply the change to test scores only."),
        ((26,83,17,-3),"Units · signed speeds and visible observations matter.")]:
        rows=list(holdouts(*args))
        expect(len(rows),args[0]+1,"Return every test ID exactly once, in order.")
        for got,ref in zip(rows,sorted_audit(*args)):
            expect(got,ref,why+f" Check held-out run {ref[0]}.")
    for args in [(0,90,3,0),(3,100,10,0),(8,90,0,1),(9,90,1,11),(4.5,80,2,0)]:
        expect_invalid(holdouts,args,"Validate the calibration size, target, marker schedule and shift.")
    print("PASS: complete folds, run and frame ranks, ties, unbounded cases and speed shift")


class Witness(NamedTuple):
    """Index and pose-lifted residual with uncertainty, in tenths of a millimeter."""
    k:int
    residual10:int
    radius10:int


def world_trace(speed=10,period=1,gap=10):
    """Generate the alternative world and return estimator inputs separately.
    speed is an integer mm/s. Positions in the records are metres.
    """
    if type(speed) is not int or not -20<=speed<=20:
        raise ValueError("speed must be a whole number from -20 through 20 mm/s")
    if type(period) is not int or period<1 or type(gap) is not int or not 0<=gap<=61:
        raise ValueError("invalid period or gap")
    obs,labels=[],[]
    for k in range(101):
        # Distances below are in tenths of a mm for exact matching of inputs.
        camera=(40+speed)*k
        reported=camera+(20-speed)*k
        table=4000+speed*k
        part=1000+(60+speed)*k
        table_u=None if k%period else 320+(table-camera)/40
        block_u=None if 40<=k<40+gap else 320+(part-camera)/40
        obs.append(Frame(k,reported/10000,table_u,block_u,2.))
        labels.append(part/10000)
    return obs,labels


def witness_log(speed=10,at=(0,50,100),bias_mm=6,tol_mm=4,co_moving=False,bad_mid_mm=0):
    """Synthetic extra observations. A fault at frame 50 can violate the error bound."""
    world_trace(speed)
    if type(co_moving) is not bool or any(type(v) is not int for v in (bias_mm,tol_mm,bad_mid_mm)) or tol_mm<0:
        raise ValueError("expected integer settings and a nonnegative tolerance")
    frames=list(at)
    if any(type(k) is not int or not 0<=k<=100 for k in frames) or len(set(frames))!=len(frames):
        raise ValueError("select distinct frame indices in 0..100")
    rows=[]
    for k in sorted(frames):
        center=(40+speed)*k
        extra=5000+10*bias_mm+(speed*k if co_moving else 0)
        # The nominal survey is 500 mm. One pixel represents 4 mm.
        displacement=extra-center+10*(bad_mid_mm if k==50 else 0)
        residual=60*k+displacement-5000
        rows.append(Witness(k,residual,10*tol_mm))
    return rows


def bands(rows,bound_mm,co_moving):
    """Prepare (slope, intercept, radius) in tenths of mm for beta(g).
    Input rows may be out of order. One physical reading per frame.
    """
    if type(bound_mm) is not int or bound_mm<0 or type(co_moving) is not bool:
        raise ValueError("invalid survey bound or mount")
    seen=set()
    parts=[(0,0,10*bound_mm)]
    for row in rows:
        k,y,e=row
        if any(type(v) is not int for v in (k,y,e)) or e<0 or not 0<=k<=100 or k in seen:
            raise ValueError("invalid frame, duplicate index or negative radius")
        seen.add(k)
        parts.append((0 if co_moving else k,y-20*k,e))
    return parts


def bias_slice(parts,speed):
    """Feasible interval of bias in mm at one candidate speed, or None."""
    g=Fraction(speed)
    if not -20<=g<=20:return None
    lo=max(s*g+c-e for s,c,e in parts)
    hi=min(s*g+c+e for s,c,e in parts)
    return None if lo>hi else (lo/10,hi/10)


def vertex_control(rows,bound_mm=60,co_moving=False):
    """Small exact baseline. Test endpoints and intersections of boundary lines.
    O(n³) work. Implement the quadratic projection separately.
    """
    parts=bands(rows,bound_mm,co_moving)
    sides=[(s,c+d) for s,c,e in parts for d in (-e,e)]
    candidates={Fraction(-20),Fraction(20)}
    for i,(m,a) in enumerate(sides):
        for n,b in sides[:i]:
            if m!=n:candidates.add(Fraction(b-a,m-n))
    allowed=[g for g in candidates if bias_slice(parts,g) is not None]
    return None if not allowed else (min(allowed),max(allowed))


def witness_interval(rows,bound_mm=60,co_moving=False):
    """Project the constraints onto speed in mm/s, closed interval or None.
    Return a pair of fractions.Fraction endpoints, including equality.
    Input is a single-pass iterable of (frame, residual10, radius10).
    Use bands() for validation. Do not call vertex_control or sweep a grid.
    Compare every lower line to every upper line in O(n²) time and O(n) space.
    """
    raise NotImplementedError("Implement witness_interval(rows, bound_mm, co_moving)")


def dense_decision(interval):
    """Exercise thresholds only. Dense table reads and a 10-frame part outage."""
    if interval is None:return "inconsistent"
    a,b=interval
    if a>-3 and b<3:return "all pass"
    if a>=3 or b<=-3:return "none pass"
    return "mixed"


def leave_one(rows,bound_mm=60,co_moving=False,solver=vertex_control):
    rows=list(rows)
    bands(rows,bound_mm,co_moving)
    return [(r[0],solver(rows[:i]+rows[i+1:],bound_mm,co_moving)) for i,r in enumerate(rows)]


def grade_witness():
    def inspect(rows,limit,coupled,goal,hint):
        value=witness_interval(iter(rows),limit,coupled)
        if value!=goal or value is not None and not all(isinstance(t,Fraction) for t in value):
            raise AssertionError(f"{hint}. Expected {goal!r}, observed {value!r}")
    inspect([],60,False,(-20,20),"An empty log keeps the prior and exact endpoint types")
    inspect([(0,100,0)],5,False,None,"A constant constraint can exclude every speed")
    inspect([(100,1060,40)],30,False,(6,Fraction(64,5)),"Keep the constant survey bound in the projection")
    inspect(witness_log(),60,False,(Fraction(46,5),Fraction(54,5)),
            "A single unknown survey offset is shared by every reading")
    inspect(witness_log(co_moving=True),60,True,(-20,20),"A marker on the table has the same unknown motion")
    inspect(witness_log(bad_mid_mm=20),60,False,None,"Check intermediate readings as well as the endpoints")
    inspect([(3,58,0),(0,0,0)],0,False,(Fraction(2,3),Fraction(2,3)),
            "Retain singleton solutions at fractional speeds")
    inspect([(100,0,0)],0,False,(20,20),"Keep the edge of the speed prior")
    inspect([(0,-20,10),(4,62,1),(10,180,2)],60,False,
            vertex_control([(10,180,2),(4,62,1),(0,-20,10)]),"Honor unequal radii in unordered input")
    for rows,b,c in [([(0,1,0),(0,1,0)],5,False),([(101,0,1)],5,False),([(True,0,0)],0,False),
                     ([(1,2.5,0)],5,False),([(1,0,-1)],5,False),([],False,True),([],5,1),([],-1,False)]:
        expect_invalid(witness_interval,(rows,b,c),"Validate frame indices, integer data, survey bound and mount.")
    print("PASS exact projection, uncertain survey, inconsistent readings, support and fractional ties")


def worlds_report(speed,at,bias_mm,tol_mm,co_moving,bad_mid_mm,bound_mm,solver):
    obs,truth=world_trace(speed)
    base,ref=world_trace(0)
    print("Identical input records",sum(a==b for a,b in zip(base,obs)),"of 101")
    print("Final true block centers (mm)",round(1000*ref[-1]),round(1000*truth[-1]))
    rows=witness_log(speed,at,bias_mm,tol_mm,co_moving,bad_mid_mm)
    result=solver(rows,bound_mm,co_moving)
    def label(interval):
        return "empty" if interval is None else "["+", ".join(map(str,interval))+"]"
    for row in rows:print("Frame",row.k,"residual ± radius (mm)",row.residual10/10,row.radius10/10)
    print("Speed (mm/s)",label(result),"dense",dense_decision(result))
    if len(rows)>1:
        for k,span in leave_one(rows,bound_mm,co_moving,solver):
            print("Without",k,label(span),dense_decision(span))


# A separate 10 Hz segment. Position bounds in mm, displacement in mm per frame.
def dropout_rows(cutoff=45,radius=2,jump=0):
    """Synthetic base-frame intervals released through the cutoff, including a trusted start."""
    if (any(type(v) is not int for v in (cutoff,radius,jump)) or
            not 36<=cutoff<=54 or not 0<=radius<=6 or abs(jump)>48):
        raise ValueError("Use integer cutoff 36..54, radius 0..6, and jump -48..48.")
    rows=[(36,300,330)]
    for k in (39,50,51,54):
        if k<=cutoff:
            x=100+6*k+(jump if k==50 else 0)
            rows.append((k,x-radius,x+radius))
    return rows


def check_series(rows,query,step,repair):
    """Consume one iterable of sorted triples. The first row is mandatory."""
    if (type(query) is not int or type(step) is not int or step<0 or type(repair) is not bool):
        raise ValueError("Integer query and nonnegative step with Boolean repair required.")
    result=[]
    for row in rows:
        if (not isinstance(row,(tuple,list)) or len(row)!=3 or any(type(x) is not int for x in row)
                or row[0]<0 or row[1]>row[2] or (result and row[0]<=result[-1][0])):
            raise ValueError("Expected increasing nonnegative integer frames and ordered integer bounds.")
        result.append(tuple(row))
    if not result or query<result[0][0]:
        raise ValueError("Supply a trusted starting interval at or before the query.")
    return result


def union_closed(parts):
    """Positions are continuous. Only overlapping or touching closed intervals merge."""
    out=[]
    for lo,hi in sorted(parts):
        if not out or lo>out[-1][1]:
            out.append((lo,hi))
        else:
            out[-1]=(out[-1][0],max(out[-1][1],hi))
    return tuple(out)


def cone_control(rows,query,step,repair=False):
    """Slow reference. Test all pairs after each legal deletion, then project to query."""
    data=check_series(rows,query,step,repair)
    result=[]
    for skip in range(len(data) if repair else 1):
        active=[r for i,r in enumerate(data) if i==0 or i!=skip]
        if any(a>d+step*abs(i-j) for i,a,b in active for j,c,d in active):
            continue
        lo=max(a-step*abs(i-query) for i,a,b in active)
        hi=min(b+step*abs(i-query) for i,a,b in active)
        assert lo<=hi
        result.append((lo,hi))
    return union_closed(result)


def dropout_set(rows,query,step,repair=False):
    """Return the exact union of closed position intervals at query.

    Validate with check_series. Keep the first reading. If repair is True,
    up to one later reading may be ignored. Use O(n) time after validation.
    Return () if inconsistent. Do not call cone_control or enumerate all skips.
    """
    raise NotImplementedError("Implement dropout_set · Track which readings constrain the interval.")


def dropout_summary(parts,probe):
    if not parts:
        return "Inconsistent",None,None
    low,high=parts[0][0],parts[-1][1]
    return ("Possible" if any(a<=probe<=b for a,b in parts) else "Excluded",
            (low+high)/2,(high-low)/2)


def grade_dropout():
    cases=[
        (dropout_rows(),45,8,False,((284,384),)),
        (dropout_rows(50),45,8,False,((358,384),)),
        (dropout_rows(50,2,38),50,8,False,()),
        (dropout_rows(50,2,38),50,8,True,((244,424),(436,440))),
        (dropout_rows(51,2,38),50,8,True,((396,416),)),
        ([(3,10,10)],7,3,True,((-2,22),)),
        ([(0,2,2),(1,3,3),(2,4,4)],1,1,True,((3,3),)),
        ([(0,-4,7),(1,1,2),(2,2,3)],2,0,True,((1,3),)),
        ([(0,0,10),(3,2,2),(5,3,3)],4,0,True,((2,2),(3,3))),
        ([(0,0,1),(1,9,9),(2,12,12)],10,1,True,()),
        ([(0,-20,20),(1,1,1),(2,1,1),(3,1,1)],4,1,True,((-1,3),))]
    for rows,q,s,r,goal in cases:
        actual=dropout_set(iter(rows),q,s,r)
        if actual!=goal:
            raise AssertionError(f"At query {q}, step {s}, repair {r}, expected {goal}, got {actual}.")
    for args in [([],0,1,False),([(0,1,0)],0,1,False),([(1,0,0)],0,2,True),
                 ([(0,0,0),(0,0,0)],1,2,False),([(0,1,1)],2,-1,False),
                 ([(0,1,1)],2,1,1),([(0,0,1.0)],1,1,False)]:
        try:
            dropout_set(*args)
        except ValueError:
            continue
        raise AssertionError("Pass the raw inputs to check_series before solving.")
    print("PASS: hidden target, separated feasible positions, trusted prior, ties, contradictions")


def report_dropout(a):
    import csv
    if not 36<=a.query<=54 or not 0<=a.step<=12:
        raise ValueError("Use query 36..54 and step 0..12.")
    rows=dropout_rows(a.cutoff,a.radius_mm,a.jump_mm)
    solve=dropout_set if a.student_dropout else cone_control
    parts=solve(iter(rows),a.query,a.step,a.repair)
    tag,mid,err=dropout_summary(parts,a.probe_mm)
    print("released intervals (frame, low mm, high mm)",rows)
    print("query",a.query,"cutoff",a.cutoff,"feasible mm",parts)
    print("probe",a.probe_mm,"mm",tag,"minimax center mm",mid,"worst error mm",err)
    if a.export:
        with open(a.export,"x",newline="",encoding="utf-8") as output:
            w=csv.writer(output)
            w.writerow(("cutoff","query","step_mm","radius_mm","jump_mm","repair","piece","low_mm","high_mm"))
            for k in range(36,55):
                pieces=solve(iter(rows),k,a.step,a.repair)
                values=(a.cutoff,k,a.step,a.radius_mm,a.jump_mm,int(a.repair))
                if not pieces:
                    w.writerow((*values,0,"",""))
                for i,(lo,hi) in enumerate(pieces,1):
                    w.writerow((*values,i,lo,hi))


# Fixed measurement protocol · generated from author/protocols
def protocol(blank):
    def trial(key,period,gap,survey,slip,method):
        values=[period,gap,survey,slip,method]
        if blank:
            return key,values+[""]*7
        frames,labels=simulate(period,gap,slip)
        if method=="anchor":
            predictions=list(corrected(frames,survey))
        else:
            predictions=baseline(frames,method=="pose")
        if len(predictions)!=len(frames) or any((f.block_u is None)!=(x is None)
                for f,x in zip(frames,predictions)):
            raise ValueError("Keep every timestamp and preserve the block visibility mask.")
        mae,peak,coverage,v=evaluate(predictions,labels)
        valid=[k for k,x in enumerate(predictions) if x is not None]
        at=next(k for k in valid if abs(abs(predictions[k]-labels[k])-peak)<1e-10)
        values+=[sum(f.table_u is not None for f in frames),len(valid),coverage,
                 1000*mae,1000*peak,at,1000*v]
        return key,values
    columns=["P","gap","survey m","slip m/s","method","marker reads","reports","coverage",
             "MAE mm","peak mm","first peak k","velocity mm/s"]
    base=[trial(name,20,10,.4,0.,name) for name in ("camera","pose","anchor")]
    for label,p,g,s,t in (("dense",1,10,.4,0.),("biased",1,10,.45,0.),
                          ("moving",1,10,.4,.01),("sparse bias",20,10,.45,0.),
                          ("sparse slip",20,10,.4,.01),("no gap",20,0,.4,0.)):
        base.append(trial(label,p,g,s,t,"anchor"))
    controls=("Estimator and stress controls",
              "101 frames at 10 Hz. Missing block frames start at 40. Period P controls marker availability. "
              "Report velocity between the first and last valid timestamps. First peak index allows 1e−10 m tie tolerance.",
              columns,base)
    search=("Update period search",
            "Anchor estimator, stationary marker and exact survey. Use full precision before rounding. "
            "Evaluate velocity relative to +60 mm/s and state which criteria are strict. Determine the feasible set yourself.",
            columns,[trial(f"P{i}",i,10,.4,0.,"anchor") for i in range(1,51)])
    trace=[]
    if not blank:
        frames,truth=simulate(20,10,0.)
        anchored=list(corrected(frames,.4))
    for k in (0,20,39,40,49,50,59,60,100):
        values=[k]
        if blank:
            values+=[""]*6
        else:
            f=frames[k]
            table=None if f.table_u is None else lift(f.table_u,f.z)+f.center
            values+=[1000*f.center,f.table_u,f.block_u,None if table is None else 1000*(table-.4),
                     None if anchored[k] is None else 1000*anchored[k],1000*truth[k]]
        trace.append((f"F{k}",values))
    audit=("Time audit",
           "Period 20, accurate survey, no slip. Marker error is reported world position minus survey. "
           "Block truth is for evaluation only. A marker can be present when the part is hidden.",
           ["k","center mm","marker u px","block u px","marker error mm","anchor mm","truth mm"],trace)
    return ("05 · Workbench decision","corrected",
            "Predict the signs of camera, pose and corrected position errors. Which stress should affect position without changing endpoint velocity?",
            ["Name the three criteria and the first failing period after your recommendation. Verify the boundary using unrounded errors.",
             "Use the time audit to compute observed and predicted marker flow between two updates and the two signed position errors.",
             "Change one of survey, motion or visibility at a time. Check the no-gap result at the recommended period as well.",
             "Attach a plot with separate visible segments, state what cannot be inferred in the gap and cite two primary readings."],
            [controls,search,audit])


def _field(value):
    """Keep undefined quantities distinct from an actual zero."""
    if value is None:
        return "undefined"
    if isinstance(value,float):
        from math import isfinite
        if not isfinite(value):
            raise ValueError("Reject nonfinite measurements. Use None for an undefined ratio.")
        return f"{value:.6f}" if abs(value)>=0.0000005 else "0.000000"
    return str(value)


def lab_log(blank=False):
    """Make a Markdown worksheet from the same protocol in both entry points.

    The blank version calls no learner functions. The filled version records
    observations only. It never supplies a prediction, test or interpretation.
    """
    if not blank:
        from contextlib import redirect_stdout
        from io import StringIO
        with redirect_stdout(StringIO()):
            grade()
    title,task,question,checks,sections=protocol(blank)
    state="Prediction sheet" if blank else "Recorded measurements"
    out=[f"# {title} · {state}","",
         "Synthetic inputs. The tables use the fixed controls specified below.",
         "Make predictions before running. Use a separate file for your observations.",
         "The two versions use the same row IDs. Report undefined values explicitly.",
         "",f"Core function · `{task}`","",
         "Run the core checks, then use the script or the notebook.","",
         "    python3 audit.py --grade","    python3 audit.py --log audit-run.md",
         "    # Notebook equivalent", "    save_log('audit-run.md')","",
         "Use a new filename each time. Save your code or notebook beside this record.",
         "Values are rounded for display. Use full-precision arrays for decisions.","",
         "## Before the run","",question,"","My predicted sign, ranking or bound and reason …",""]
    for heading,explain,labels,rows in sections:
        out.extend(["## "+heading,"",explain,"",
                    "| ID | "+" | ".join(labels)+" |",
                    "|---|"+"---:|"*len(labels)])
        for key,cells in rows:
            if len(cells)!=len(labels):
                raise ValueError(f"Check the number of outputs at {key}.")
            out.append("| "+key+" | "+" | ".join(map(_field,cells))+" |")
        out.append("")
    out.extend(["## Interpret the evidence",""])
    for i,s in enumerate(checks,1):
        out.extend([f"{i}. "+s,""])
    out.extend(["## Your independent check","",
                "Settings and units …","",
                "Prediction recorded before running …","",
                "Observed value and discrepancy …","",
                "New regression assertion, tolerance and failure it catches …","",
                "Reading, exact locator and one difference from this simulator …","",
                "Follow the lesson assessment for required files and length. The log is optional supporting evidence.",
                ""])
    return "\n".join(out)


def save_log(path):
    """Write a new UTF-8 Markdown file only after the checks and trials finish."""
    from pathlib import Path
    dest=Path(path)
    if dest.suffix.lower()!=".md":
        raise ValueError("Choose a fresh Markdown filename ending in .md.")
    text=lab_log()
    with dest.open("x",encoding="utf-8",newline="\n") as stream:
        stream.write(text)
    return dest


def _log_cli(parser,path):
    import sys
    if path is None:
        return
    argv=sys.argv[1:]
    if not (len(argv)==2 and argv[0]=="--log" or len(argv)==1 and argv[0].startswith("--log=")):
        parser.error("Use --log by itself. All settings are fixed in this protocol.")
    try:
        if path=="-":
            print(lab_log(),end="")
        else:
            dest=save_log(path)
            print("Saved",dest)
    except NotImplementedError:
        parser.error("Implement corrected first, then run --grade.")
    except (AssertionError,ValueError,TypeError,ArithmeticError,OSError) as error:
        parser.error(f"Check corrected or output filename. {error}")
    raise SystemExit(0)
# End fixed measurement protocol


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    for key,val in dict(period=20,gap=10,slip=0.,survey=.4).items():
        p.add_argument("--"+key,type=type(val),default=val)
    p.add_argument("--export",metavar="FRESH_PATH")
    for flag in ("test","grade","anchor"):
        p.add_argument("--"+flag,action="store_true")
    p.add_argument("--band",action="store_true")
    p.add_argument("--grade-band",action="store_true")
    for key,val in dict(calibration=19,target=90,spacing=10,shift=0).items():
        p.add_argument("--"+key,type=int,default=val)
    p.add_argument("--worlds",action="store_true",help="separate two-world experiment at 10 Hz")
    for flag in ("dropout","grade-dropout","student-dropout","repair"):
        p.add_argument("--"+flag,action="store_true")
    for key,val in dict(query=45,cutoff=45,radius_mm=2,step=8,jump_mm=0,probe_mm=370).items():
        p.add_argument("--"+key.replace("_","-"),type=int,default=val)
    p.add_argument("--grade-witness",action="store_true")
    p.add_argument("--student-witness",action="store_true")
    p.add_argument("--co-moving",action="store_true")
    p.add_argument("--at",type=int,nargs="*",default=[0,50,100],help="distinct witness frame IDs")
    for key,val in dict(speed=10,bias_mm=6,tol_mm=4,bad_mid_mm=0,bound_mm=60).items():
        p.add_argument("--"+key.replace("_","-"),type=int,default=val)
    p.add_argument("--log",metavar="NEW.md",help="record fixed lab trials after core checks. Use - for stdout")
    a=p.parse_args()
    _log_cli(p,a.log)
    if a.dropout or a.grade_dropout or a.student_dropout:
        try:
            if a.grade_dropout:
                grade_dropout()
            else:
                report_dropout(a)
        except (ValueError,AssertionError,NotImplementedError,OSError) as error:
            raise SystemExit(f"Dropout · {error}") from None
    elif a.grade_witness or a.worlds or a.student_witness:
        try:
            if a.grade_witness:grade_witness()
            else:worlds_report(a.speed,a.at,a.bias_mm,a.tol_mm,a.co_moving,a.bad_mid_mm,
                               a.bound_mm,witness_interval if a.student_witness else vertex_control)
        except (ValueError,AssertionError,NotImplementedError) as error:
            raise SystemExit(f"Witness · {error}") from None
    elif a.grade_band:
        check_band()
        try:
            grade_band()
        except (AssertionError,NotImplementedError) as error:
            raise SystemExit(f"Check holdouts · {error}") from None
    elif a.band:
        try:
            band_report(a.calibration,a.target,a.spacing,a.shift)
        except ValueError as error:
            p.error(str(error))
    elif a.test or a.grade:
        check()
        check_band()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · corrected · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check corrected · {error}") from None
    else:
        obs,y=simulate(a.period,a.gap,a.slip)
        methods={"camera":baseline(obs,False),"pose":baseline(obs,True)}
        if a.anchor:
            methods["anchor"]=corrected(obs,a.survey)
        print("method | MAE (m), peak (m), coverage, velocity (m/s)")
        for name,pred in methods.items():
            print(name,*[None if v is None else round(v,6) for v in evaluate(pred,y)])
        if a.export:
            export_run(a.export,obs,y,methods)
