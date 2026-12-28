"""Three moving marks, anonymous observations and one-to-one assignment.
Python 3.9+, standard library only. World X and Z are in mm, costs in mm².
Try --test, --frame 5, --reverse, --hide --clutter. Implement assign for --grade.
Independent experiment: --mass --temp 100. Implement marginals for --grade-mass.
"""
from argparse import ArgumentParser
from functools import lru_cache
from math import exp, fsum, log
from itertools import product
from typing import NamedTuple

IDS="ABC"
FRAMES=11


class Mark(NamedTuple):
    x:int
    z:int
    tag:str


class Result(NamedTuple):
    cost:int
    path:tuple
    ties:int


def forecast(k):
    """Open-loop predictions in world coordinates. Never corrected during the clip."""
    if type(k) is not int or not 0<=k<FRAMES:
        raise ValueError("frame must be an integer in 0..10")
    return (Mark(20*(k-5),2000,"a"),Mark(20*(5-k),2010,"b"),Mark(10+5*k,2070,"c"))


def packet(k,bias=-8,hide=False,clutter=False,flip=False):
    """Only the first tuple is observable. Keep the second tuple for scoring."""
    if type(bias) is not int or not -20<=bias<=20:
        raise ValueError("integer bias from -20 to 20 mm required")
    events=4<=k<=6
    rows=[]
    for i,p in enumerate(forecast(k)):
        if events and hide and i==1:
            continue
        tag="bac"[i] if events and flip else p.tag
        rows.append((Mark(p.x,p.z+bias,tag),IDS[i]))
    if events and clutter:
        rows.append((Mark(0,2011+bias,"?"),"*"))
    rows.sort(key=lambda item:item[0][:2])
    return tuple(p for p,_ in rows),tuple(name for _,name in rows)


def matrix(tracks,detections,gate=45,penalty=0):
    """None is a prohibited edge. Gate on position before applying the tag cost."""
    if type(gate) is not int or gate<0 or type(penalty) is not int or penalty<0:
        raise ValueError("gate and tag penalty must be nonnegative integers")
    def edge(a,b):
        d=(a.x-b.x)**2+(a.z-b.z)**2
        if d>gate**2:return None
        return d+(penalty if b.tag not in ("?",a.tag) else 0)
    return tuple(tuple(edge(a,b) for b in detections) for a in tracks)


def local(rows,miss,exclusive=False,reverse=False):
    """Independent or greedy matching. Prefer a skip at equal cost."""
    used=set()
    path=[-1]*len(rows)
    total=0
    order=range(len(rows))
    if reverse:order=reversed(order)
    for i in order:
        choices=[(miss,-1)]+[(cost,j) for j,cost in enumerate(rows[i])
                if cost is not None and (not exclusive or j not in used)]
        cost,j=min(choices)
        total+=cost
        path[i]=j
        if j>=0:used.add(j)
    return Result(total,tuple(path),1)


def exhaustive(rows,miss):
    """Small teaching control. List legal solutions in (cost, path) order."""
    ordered=[]
    for path in product(*(tuple([-1]+[j for j,v in enumerate(row) if v is not None]) for row in rows)):
        chosen=[j for j in path if j>=0]
        if len(chosen)!=len(set(chosen)):continue
        cost=sum(miss if j<0 else row[j] for row,j in zip(rows,path))
        ordered.append((cost,path))
    ordered.sort()
    return ordered


def oracle(rows,miss):
    ranked=exhaustive(rows,miss)
    cost,path=ranked[0]
    return Result(cost,path,sum(v==cost for v,_ in ranked))


def assign(rows,miss):
    """Return (minimum cost, lexicographically first path tuple, number of optima).
    A path has one index per row. Use -1 for a skip. Nonnegative indices
    must be unique. Each table entry is None (forbidden) or a nonnegative
    integer. miss is an integer cost per skipped track. Reject booleans,
    negative or nonintegral costs and ragged rows with ValueError.
    Rectangular input may be a single-pass iterable of iterables.
    Implement without enumerating all paths or calling exhaustive or oracle.
    """
    raise NotImplementedError("Implement assign(rows, miss)")


def score(path,truth):
    real=[j for j in path if j>=0]
    answer=tuple(truth[j] if j>=0 else "-" for j in path)
    valid=sum(a==b for a,b in zip(answer,IDS))
    return dict(visible=sum(name in truth for name in IDS),
                answered=len(real),correct=valid,wrong=len(real)-valid,
                duplicates=len(real)-len(set(real)),clutter=answer.count("*"))


def compare(k=5,bias=-8,gate=45,miss=625,penalty=0,hide=False,clutter=False,flip=False,reverse=False,solver=oracle):
    if type(miss) is not int or miss<0:
        raise ValueError("miss must be a nonnegative integer")
    observations,labels=packet(k,bias,hide,clutter,flip)
    costs=matrix(forecast(k),observations,gate,penalty)
    chosen={"free":local(costs,miss),"greedy":local(costs,miss,True,reverse),
            "joint":Result(*solver(costs,miss))}
    return costs,labels,chosen


def sequence(**options):
    totals={}
    for k in range(FRAMES):
        _,truth,chosen=compare(k=k,**options)
        for name,r in chosen.items():
            current=score(r.path,truth)
            total=totals.setdefault(name,dict.fromkeys(current,0))
            for key,n in current.items():total[key]+=n
    return totals


def replay(gain,next_miss,solver=oracle):
    """Recompute frame 6 after frame 5, with a fixed false assignment to B.
    gain is an integer percent. Use hundredths of a millimeter for exact ties.
    Both frames hide B and contain clutter. Frame 5 always uses M=625.
    """
    if type(gain) is not int or not 0<=gain<=100:
        raise ValueError("gain must be a whole percentage in 0..100")
    if type(next_miss) is not int or next_miss<0:
        raise ValueError("frame 6 skip cost must be a nonnegative integer")
    prev=forecast(5)
    z5,_=packet(5,hide=True,clutter=True)
    previous=Result(*solver(matrix(prev,z5),625))
    def update(i,prior):
        j=previous.path[i]
        innovation=(0,0) if j<0 else (z5[j].x-prev[i].x,z5[j].z-prev[i].z)
        return Mark(100*prior.x+gain*innovation[0],
                    100*prior.z+gain*innovation[1],prior.tag)
    pred=tuple(update(i,p) for i,p in enumerate(forecast(6)))
    z6,labels=packet(6,hide=True,clutter=True)
    measured=tuple(Mark(100*q.x,100*q.z,q.tag) for q in z6)
    rows=matrix(pred,measured,4500)
    decision=Result(*solver(rows,10000*next_miss))
    # Labels enter only after the decision to identify the diagnostic edge.
    price=rows[1][labels.index("*")]
    j=decision.path[1]
    return dict(depth=pred[1].z/100,price=price/10000,
                ties=decision.ties,origin=labels[j] if j>=0 else "-",
                path=decision.path)


def check():
    costs,truth,chosen=compare()
    assert costs==((64,4,None),(324,64,None),(None,None,64))
    assert chosen["free"].path==(1,1,2)
    assert chosen["greedy"].cost==392
    assert chosen["joint"]==Result(192,(0,1,2),1)
    assert compare(reverse=True)[2]["greedy"].cost==192
    assert compare(flip=True,penalty=100)[2]["joint"].ties==2
    assert sequence(hide=True)["joint"]["visible"]==30
    assert score((1,1,2),truth)["duplicates"]==1
    print("PASS crossing, duplicate, order, tie and visibility controls")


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
    expect(assign(iter([]),4),(0,(),1),"The empty assignment has one realization.")
    expect(assign((iter(()) for _ in range(3)),7),(21,(-1,-1,-1),1),"Allow every track to defer independently.")
    expect(assign(((5,None),(None,2)),3),(5,(-1,1),1),"A forbidden edge cannot win at zero cost.")
    expect(assign(((1,2),(1,20)),9),(3,(1,0),1),"Reserve a scarce detection for the track that needs it most.")
    expect(assign(((0,0),(0,0)),0),(0,(-1,-1),7),"Count all optimal partial matchings and prefer a skip on a tie.")
    expect(assign(((2,),(2,),(2,)),4),(10,(-1,-1,0),3),"Never give the same detection to multiple rows.")
    expect(assign(((2,1,1),(2,1,1)),4),(2,(1,2),2),"Use lexicographic tie-breaking in input order.")
    for bad in [(((1,2),(0,)),3),(((-1,),),2),(((True,),),1),(((1.0,),),1),
                (((None,),),-1),([],False),([],2.0),(((float("nan"),),),1)]:
        expect_invalid(assign,bad,"Reject ragged rows, booleans and invalid costs.")
    for bias,gate,miss,penalty,hide,extra,flip in [(-8,45,625,0,False,False,False),
        (9,20,50,80,True,True,False),(-8,45,625,100,False,False,True)]:
        for k in range(FRAMES):
            detections,_=packet(k,bias,hide,extra,flip)
            rows=matrix(forecast(k),detections,gate,penalty)
            expect(assign(map(iter,rows),miss),oracle(rows,miss),"Use every row once, including missing and ambiguous cases.")
    print("PASS partial assignment, exact tie counts, validation and 33 crossing frames")


def check_mass_inputs(rows,miss,temp):
    """Materialize iterators once. Ordinary costs are integer squared mm."""
    table=tuple(tuple(row) for row in rows)
    n=len(table[0]) if table else 0
    if any(len(row)!=n for row in table):
        raise ValueError("rows must have the same length")
    def valid(v):
        return type(v) is int and 0<=v<=1000000
    if not valid(miss) or any(v is not None and not valid(v) for row in table for v in row):
        raise ValueError("use integer costs in 0..1000000, or None for a forbidden edge")
    if type(temp) not in (float,int) or not 1<=temp<=10000:
        raise ValueError("temperature must be in 1..10000 square mm")
    return table


def weighted_paths(rows,miss,temp):
    """Enumerated teaching control. Use only on tiny tables."""
    ordered=exhaustive(check_mass_inputs(rows,miss,temp),miss)
    reference=ordered[0][0]
    weights=[exp((reference-cost)/temp) for cost,_ in ordered]
    total=fsum(weights)
    return tuple((path,cost,w/total) for (cost,path),w in zip(ordered,weights))


def mass_control(rows,miss,temp):
    rows=check_mass_inputs(rows,miss,temp)
    cases=weighted_paths(rows,miss,temp)
    return tuple(tuple(fsum(w for path,_,w in cases if path[i]==j)
                       for j in range(-1,len(row))) for i,row in enumerate(rows))


def marginals(rows,miss,temp):
    """Return a tuple of per-query tuples in (skip, 0, 1, ...) order.
    Use check_mass_inputs. Normalize exp(-cost / temp) over legal paths.
    Forbidden entries have zero probability. Avoid listing complete paths.
    Handle costs large enough for all raw weights to underflow.
    """
    raise NotImplementedError("Implement marginals(rows, miss, temp)")


def decision_trial(left=-8,right=2,miss=100,temp=100,solver=mass_control):
    """Two open-loop forecasts at frame five, no appearance or truth input."""
    if type(left) is not int or type(right) is not int or not -20<=left<=0 or not 0<=right<=15:
        raise ValueError("use integer offsets in -20..0 and 0..15 mm")
    det=tuple(Mark(0,2000+z,"?") for z in (left,right))
    rows=matrix(forecast(5)[:2],det,45,0)
    cases=weighted_paths(rows,miss,temp)
    probs=solver(rows,miss,temp)
    def gain(path):
        return fsum(p[j+1] for p,j in zip(probs,path))
    results=tuple((path,cost,p,gain(path)) for path,cost,p in cases)
    joint=min(path for path,cost,p,g in results if cost==results[0][1])
    top=max(g for path,cost,p,g in results)
    best=min(path for path,cost,p,g in results if g>=top-1e-10)
    votes=tuple(next(j-1 for j,p in enumerate(r) if p>=max(r)-1e-10) for r in probs)
    return rows,results,probs,joint,best,votes


def grade_mass():
    test=marginals
    expect(test([],0,1),(),"One empty path, no rows to report")
    expect(test([[],[]],5,1),((1.,),(1.,)),"Only skip is legal")
    expect(test([[0,0],[0,0]],0,1),((3/7,2/7,2/7),)*2,
           "Seven legal paths with equal mass. Skips can be reused.")
    expect(test([[None],[None]],1000000,1),((1.,0.),)*2,"Avoid exp(-1000000)")
    expect(test([[999999,1000000]],1000000,1),
           ((1/(2+exp(1)),exp(1)/(2+exp(1)),1/(2+exp(1))),),
           "Use a local reference cost even if all weights are tiny")
    for rows,miss,temp in [(((64,4),(324,64)),100,100),
            (((400,9),(900,49)),400,100),
            (((0,None,50),(300,70,1),(99,80,None),(1,40,7)),80,51.5),
            (((0,), (0,), (2,)),99999,1)]:
        expect(test((iter(row) for row in rows),miss,temp),mass_control(rows,miss,temp),
               "Sum over every legal completion, including unclaimed columns")
    for args in [([[2],[2,3]],3,5),([[False]],3,2),([[0]],-1,1),([[0]],0,0),([[0]],0,float("nan"))]:
        expect_invalid(test,args,"Validate the table, skip and temperature")
    print("PASS event probabilities, exclusion, underflow and input checks")


def main():
    p=ArgumentParser(description=__doc__)
    for key,v in dict(frame=5,bias=-8,gate=45,miss=None,penalty=0).items():
        p.add_argument("--"+key,type=int,default=v)
    for key in ("hide","clutter","flip","reverse","student","test","grade"):
        p.add_argument("--"+key,action="store_true")
    p.add_argument("--replay",nargs=2,type=int,metavar=("GAIN_PERCENT","NEXT_MISS"),
                   help="separate two-frame occlusion, overrides scene options")
    p.add_argument("--mass",action="store_true",help="two-query probabilities from frame 5")
    p.add_argument("--grade-mass",action="store_true",help="verify your marginals and apply them")
    p.add_argument("--left",type=int,default=-8,help="first column Z offset in mm")
    p.add_argument("--right",type=int,default=2,help="second column Z offset in mm")
    p.add_argument("--temp",type=float,default=100,help="cost temperature in squared mm")
    args=p.parse_args()
    if args.mass or args.grade_mass:
        if args.grade_mass:grade_mass()
        skip=args.miss if args.miss is not None else 100
        values=decision_trial(args.left,args.right,skip,args.temp,marginals if args.grade_mass else mass_control)
        rows,results,probs,joint,best,votes=values
        print("Frame 5, two queries. Costs",rows,"miss",skip,"temperature",args.temp)
        print("Path (-1 means skip), cost, probability, expected agreements")
        for path,c,p0,g in results:print(path,c,f"{p0:.6f}",f"{g:.6f}")
        print("Rows in skip, 0, 1 order")
        for name,row in zip("AB",probs):print(name,*(f"{v:.6f}" for v in row))
        print("Best whole path",joint,"Best per-row sum",best)
        print("Separate votes",votes,"legal",votes[0]<0 or votes[0]!=votes[1])
        return
    if args.miss is None:args.miss=625
    if args.replay is not None:
        print("Two-frame occlusion",replay(*args.replay,solver=assign if args.student else oracle))
        return
    if args.test:return check()
    if args.grade:return grade()
    fields=("bias","gate","miss","penalty","hide","clutter","flip","reverse")
    options={name:getattr(args,name) for name in fields}
    if args.student:options["solver"]=assign
    costs,truth,chosen=compare(k=args.frame,**options)
    print("Frame",args.frame,"costs (mm²)",costs)
    for name,r in chosen.items():
        print(name,"cost",r.cost,"path",r.path,"duplicates",score(r.path,truth)["duplicates"])
    print("Joint optima",chosen["joint"].ties)
    print("Evaluation only, column IDs",truth)
    for name,row in sequence(**options).items():print("Clip",name,row)


if __name__=="__main__":
    try:main()
    except (ValueError,AssertionError,NotImplementedError) as exc:
        raise SystemExit(str(exc)) from None
