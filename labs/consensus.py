"""Camera consensus from a dynamic pair. A 1D teaching model, not MonST3R.
Depth and displacement are meters, observed flow and tolerance are pixels.
"""
from argparse import ArgumentParser
from math import isfinite, isclose, sqrt
from typing import NamedTuple
from itertools import combinations
import csv

FOCAL=600.
TRAVEL=.10
EPS=1e-10


class Sample(NamedTuple):
    depth: float
    flow: float


def scene(foreground=4,motion=.06,noise=0.):
    """12 independent horizontal measurements with deterministic pixel perturbations.
    Truth labels are deliberately absent from the measurement records.
    """
    if not isinstance(foreground,int) or not 0<=foreground<=12:
        raise ValueError("foreground must be an integer in [0,12]")
    if not isfinite(motion) or not isfinite(noise) or noise<0:
        raise ValueError("invalid motion or noise")
    rows=[]
    factors=(-1.,.5,1.,-.5,.25,-.75,.75,-.25,1.,-.5,-1.,.5)
    for i,t in enumerate(factors):
        near=i>=12-foreground
        z=1.5 if near else 3.
        dx=motion if near else 0.
        rows.append(Sample(z,FOCAL*(dx-TRAVEL)/z+noise*t))
    return rows


def interval(row,tolerance):
    """Closed interval of camera travels under which a row passes."""
    if not isfinite(tolerance) or tolerance<0:
        raise ValueError("tolerance must be finite and nonnegative")
    if not isfinite(row.depth) or row.depth<=0 or not isfinite(row.flow):
        raise ValueError("finite flow and positive finite depth required")
    scale=row.depth/FOCAL
    return ((-row.flow-tolerance)*scale,(-row.flow+tolerance)*scale)


def residual(row,travel):
    return row.flow+FOCAL*travel/row.depth


def least_squares(rows):
    """Minimize sum of squared pixel residuals, assuming the entire set is static."""
    rows=list(rows)
    if not rows:
        raise ValueError("need a measurement")
    for r in rows:
        interval(r,0.)
    slopes=[FOCAL/r.depth for r in rows]
    return -sum(a*r.flow for a,r in zip(slopes,rows))/sum(a*a for a in slopes)


def exhaustive(rows,tolerance):
    """Control: search from largest subsets down. Suitable for this 12-row lab."""
    rows=list(rows)
    if not 1<=len(rows)<=12:
        raise ValueError("exhaustive control requires 1 to 12 measurements")
    bands=[interval(r,tolerance) for r in rows]
    for size in range(len(rows),0,-1):
        best=[]
        for group in combinations(range(len(rows)),size):
            lo=max(bands[i][0] for i in group)
            hi=min(bands[i][1] for i in group)
            if lo<=hi+EPS:
                best.append(group)
        if best:
            return best


def report_group(rows,group,tolerance):
    """Summarize an optimal support set. Return interval, constrained fit and RMS."""
    selected=[rows[i] for i in group]
    bands=[interval(r,tolerance) for r in selected]
    lo=max(a for a,b in bands)
    hi=min(b for a,b in bands)
    if lo>hi+EPS:
        raise ValueError("no shared motion")
    if lo>hi:
        lo=hi=(lo+hi)/2
    fit=min(hi,max(lo,least_squares(selected)))
    rms=sqrt(sum(residual(r,fit)**2 for r in selected)/len(selected))
    return lo,hi,fit,rms


def consensus(rows,tolerance):
    """Find every maximum-cardinality support set without enumerating subsets.

    Accept a one-shot iterable. Return a sorted list of distinct tuples of
    zero-based row indices in ascending order. Use closed intervals. For ties
    within EPS meters count an endpoint as included. Raise ValueError on empty
    input, invalid data or invalid tolerance. Each row counts once.
    """
    raise NotImplementedError("Search the closed interval boundaries")


def check():
    rows=scene()
    assert len(rows)==12
    assert rows[0]==Sample(3.,-20.)
    assert isclose(rows[-1].flow,-16.)
    assert isclose(least_squares(rows),.06)
    assert all(abs(residual(r,.06))>3 for r in rows)
    assert exhaustive(rows,3)==[tuple(range(8))]
    assert exhaustive(scene(6),3)==[tuple(range(6)),tuple(range(6,12))]
    assert exhaustive(rows,8)==[tuple(range(12))]
    assert exhaustive(scene(9,0),0)==[tuple(range(12))]
    lo,hi,c,rms=report_group(rows,tuple(range(12)),8)
    assert isclose(lo,.06) and isclose(hi,.06) and isclose(c,.06) and isclose(rms,8.)
    print("PASS: all-row compromise, split support, tie, exact contact and shared motion")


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
    expect(consensus(iter(scene()),3),[tuple(range(8))],
           "Maximum support · an all-row least-squares fit can reject both clusters.")
    expect(consensus(iter(scene(6)),3),[tuple(range(6)),tuple(range(6,12))],
           "Tied supports · preserve every different maximum set in sorted order.")
    expect(consensus(iter(scene()),8),[tuple(range(12))],
           "Closed endpoints · exact contact at 60 mm counts for both surfaces.")
    custom=[Sample(6.,-5.),Sample(6.,-6.),Sample(6.,-7.),Sample(6.,-8.)]
    expect(consensus(iter(custom),.5),[(0,1),(1,2),(2,3)],
           "Overlap · two winning sets can share a row. Check intervals between the centers.")
    expect(consensus(reversed(custom),0),[(0,),(1,),(2,),(3,)],
           "Exact matches · even an isolated measurement contributes its own index.")
    repeated=scene(4,0.)*8
    expect(consensus(iter(repeated),0),[tuple(range(96))],
           "Multiplicity · preserve distinct indices of duplicate measurements.")
    for n,h,jitter,dx in [(9,2.,0.,.06),(5,1.,2.,.08),(6,3.,1.,-.04),(7,.75,1.5,.03),(3,0.,.5,0.)]:
        trial=scene(n,dx,jitter)
        permuted=trial[::2]+trial[1::2]
        expect(consensus(iter(permuted),h),exhaustive(permuted,h),
               "Permutation · no part of the algorithm may assume surface order or a motion sign.")
    for args in [([],3),([Sample(0.,1.)],2),([Sample(float("nan"),0)],2),
                 ([Sample(1.,float("inf"))],3),(scene(),-1),(scene(),float("nan"))]:
        expect_invalid(consensus,args,"Domain · reject empty inputs and invalid physical values.")
    print("PASS: overlap, tied and repeated supports, permutation and invalid inputs")


class Iterate(NamedTuple):
    travel_mm: float
    kept: tuple
    cost_px2: float
    next_mm: object


def inputs(rows,limit,x,encoder,w):
    """Rows use original depths in m. Internal translations below are mm."""
    rows=list(rows)
    if not rows or not all(isfinite(v) for v in (limit,x,encoder,w)) or w<0 or limit<=0:
        raise ValueError("need rows, positive cutoff, finite positions and nonnegative weight")
    for r in rows:
        interval(r,limit)
    return rows


def capped(rows,limit,x,encoder,w):
    return sum(min(residual(r,x/1000)**2,limit**2) for r in rows)+w*((x-encoder)/5)**2


def refit(rows,limit,x,encoder,w):
    """One update, in mm, given the measurements and independent odometry.

    Use inputs() once to validate and materialize the iterable. Return the pair
    (tuple of retained indices in input order, fitted travel in mm or None).
    Use abs(residual) <= limit + 1e-9 in px for inclusion. A vacant set needs
    the encoder alone for w>0 and produces None for w=0. Keep every duplicate.
    Do not use scene labels or the initial global consensus solver.
    """
    raise NotImplementedError("Select rows and fit one weighted update in mm.")


def quadratic_update(rows,limit,x,encoder,w):
    """Independent control via a centered difference of the fixed-mask quadratic."""
    rows=inputs(rows,limit,x,encoder,w)
    keep=tuple(i for i,r in enumerate(rows) if abs(residual(r,x/1000))<=limit+1e-9)
    if not keep:
        return keep,encoder if w else None
    def frozen(t):
        return sum(residual(rows[i],t/1000)**2 for i in keep)+w*((t-encoder)/5)**2
    # For a quadratic the symmetric difference gives the exact slope.
    # Use a 100 mm interval to reduce cancellation on the classroom inputs.
    left,center,right=[frozen(t) for t in (-100.,0.,100.)]
    return keep,50*(left-right)/(left+right-2*center)


def refine(rows,limit=3.,start=40.,encoder=100.,w=0.,update=quadratic_update):
    """Return (history, status). Each row records the state before a proposal."""
    rows=inputs(rows,limit,start,encoder,w)
    x=start
    history=[]
    for k in range(2*len(rows)+5):
        keep,proposed=update(iter(rows),limit,x,encoder,w)
        history.append(Iterate(x,keep,capped(rows,limit,x,encoder,w),proposed))
        if proposed is None:
            return history,"no support"
        if abs(proposed-x)<1e-8:
            return history,"fixed"
        x=proposed
    return history,"iteration limit"


def global_fit(rows,limit=3.,encoder=100.,w=0.):
    """Global minima of capped pixel loss for positive cutoff and nonempty rows.

    Every interval between consecutive breakpoints has a fixed quadratic.
    Check all boundaries and the clamped vertex in each open interval.
    """
    rows=inputs(rows,limit,0,encoder,w)
    edges=sorted(set(1000*t for row in rows for t in interval(row,limit)))
    candidates=set(edges)
    # Outside all bands the only nonconstant term is the encoder penalty.
    if w:
        candidates.add(encoder)
    for lo,hi in zip(edges,edges[1:]):
        mid=(lo+hi)/2
        slopes=[(FOCAL/1000/r.depth,r.flow) for r in rows if abs(residual(r,mid/1000))<limit]
        den=sum(a*a for a,y in slopes)+w/25
        if den:
            num=w*encoder/25-sum(a*y for a,y in slopes)
            candidates.add(max(lo,min(hi,num/den)))
    scores=[(capped(rows,limit,t,encoder,w),t) for t in sorted(candidates)]
    best=min(c for c,t in scores)
    minima=[]
    for c,t in scores:
        if abs(c-best)<=1e-8 and (not minima or abs(t-minima[-1])>1e-7):
            minima.append(t)
    return best,tuple(minima)


def grade_refit():
    for point,weight,expected in [
        (40,0,(tuple(range(8,12)),40.)),(60,0,((),None)),(60,2,((),100.)),
        (40,2,(tuple(range(8,12)),140/3)),(85,0,(tuple(range(8)),100.))]:
        expect(refit(iter(scene()),3,point,100,weight),expected,
               "Keep the closed pixel band and give the encoder its own squared weight.")
    expect(refit(scene(),8,60,100,0),(tuple(range(12)),60.),
           "An endpoint contact may admit both surfaces.")
    for n,h,jitter,x,d,w in [(8,2,1.5,43,82,3),(3,4,3,90,74,1),(6,8,0,60,92,2),(0,3,2,99,104,0)]:
        data=scene(n,noise=jitter)
        data=data[1::2]+data[::2]+[data[0]]
        expect(refit(iter(data),h,x,d,w),quadratic_update(data,h,x,d,w),
               "Preserve order, duplicates and mixed depths. Convert mm before projection.")
    for args in [([],2,100,100,0),([Sample(-1,0)],2,100,100,0),(scene(),0,100,100,1),
                 (scene(),-1,0,0,0),(scene(),1,0,0,-1),(scene(),2,float("nan"),0,0),
                 (scene(),2,0,float("inf"),0),(scene(),1,0,0,float("nan"))]:
        expect_invalid(refit,args,"Validate data, limit, state, encoder and weight.")
    print("PASS: empty support, ties, depth weights, order and odometry")


def show_refinement(opt):
    data=scene(opt.foreground,opt.motion,opt.noise)
    h,d,w=opt.tolerance,opt.encoder_mm,opt.weight
    history,status=refine(data,h,opt.start_mm,d,w,refit if opt.mine else quadratic_update)
    print("iteration | travel mm | retained | capped px^2 | proposed mm")
    for i,row in enumerate(history):
        print(i,round(row.travel_mm,6),row.kept,round(row.cost_px2,6),
              "none" if row.next_mm is None else round(row.next_mm,6))
    lowest,winners=global_fit(data,h,d,w)
    print(status,"| global cost",round(lowest,6),"at mm",tuple(round(t,6) for t in winners))
    if opt.csv:
        with open(opt.csv,"x",encoding="utf-8",newline="") as f:
            out=csv.writer(f)
            out.writerow(("iteration","x_mm","proposal_mm","cost_px2","row","depth_m","flow_px",
                          "residual_px","kept","cutoff_px","encoder_mm","weight"))
            for j,part in enumerate(history):
                for i,r in enumerate(data):
                    out.writerow((j,part.travel_mm,part.next_mm,part.cost_px2,i,*r,
                                 residual(r,part.travel_mm/1000),int(i in part.kept),h,d,w))


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    for name,initial in dict(foreground=4,motion=.06,noise=0.,tolerance=3.).items():
        p.add_argument("--"+name,type=type(initial),default=initial)
    for name in ("test","grade","fast"):
        p.add_argument("--"+name,action="store_true")
    g=p.add_argument_group("refine a camera estimate from the current mask")
    g.add_argument("--refine",action="store_true")
    g.add_argument("--mine",action="store_true")
    g.add_argument("--grade-refit",action="store_true")
    g.add_argument("--csv",help="Write per-row residuals to a new file")
    g.add_argument("--start-mm",type=float,default=40.)
    g.add_argument("--encoder-mm",type=float,default=100.)
    g.add_argument("--weight",type=float,default=0.)
    opt=p.parse_args()
    target="refit" if opt.grade_refit or opt.mine else "consensus"
    try:
        if opt.grade_refit:
            grade_refit()
        elif opt.refine or opt.mine or opt.csv:
            show_refinement(opt)
        elif opt.test or opt.grade:
            check()
            if opt.grade:
                grade()
        else:
            rows=scene(opt.foreground,opt.motion,opt.noise)
            h=opt.tolerance
            best=(consensus if opt.fast else exhaustive)(iter(rows),h)
            print("All-row least squares (mm)",round(1000*least_squares(rows),5))
            print("Maximum support",len(best[0]),"of",len(rows),"| distinct best sets",len(best))
            for group in best:
                lo,hi,fit,rms=report_group(rows,group,h)
                print("indices",group,"interval and fit (mm)",*[round(1000*x,6) for x in (lo,hi,fit)],
                      "RMS (px)",round(rms,6))
    except NotImplementedError as e:
        raise SystemExit(f"To implement · {target} · {e}") from None
    except AssertionError as e:
        raise SystemExit(f"Check {target} · {e}") from None
    except (ValueError,OSError) as e:
        p.error(str(e))
