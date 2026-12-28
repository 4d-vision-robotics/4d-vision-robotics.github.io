"""Is another observation worth its delay? Python 3.9+ and the standard library.

Try --compare, --sweep and --test. For the optional --student exercise fill in
choose_after(). The demonstration uses all 64 deterministic policies instead.
Numbers are exact fractions. No file or network access is needed.
"""
from argparse import ArgumentParser, ArgumentTypeError
from fractions import Fraction as Q
from itertools import product
from typing import NamedTuple

STATES=("Left","Right","Absent")
LOCATIONS=(0,40,None)
PRIOR=(Q(55,100),Q(30,100),Q(15,100))
REPORTS=(0,20,40,None)
ACTIONS=("0 mm","20 mm","40 mm","Defer")
POLICIES=tuple(product(range(4),repeat=3))

class Trial(NamedTuple):
    radius:int=12
    growth:int=0
    hits:int=270
    fee:Q=Q("0.05")

EXAMPLES=(
    ("Useful signal",Trial()),
    ("Costly delay",Trial(9,3,240)),
    ("No information",Trial(12,0,100)),
    ("Strict edge",Trial(9,1,100,Q(0))),
    ("Too uncertain",Trial(27,3,300)),
    ("Exact tie",Trial(9,3,300,Q(".15")))
)

def losses(e):
    """Action rows by state columns. Any location report misses when the target is absent."""
    def loss(report,x):
        if report is None:
            return Q(1,4) if x is not None else Q(0)
        return Q(int(x is None or abs(report-x)+e>=30))
    return tuple(tuple(loss(a,x) for x in LOCATIONS) for a in REPORTS)

def evidence(hits):
    """Reading rows by state columns. Entry is the joint probability P(y,s)."""
    q=Q(hits,300)
    return tuple(tuple(prob*(q if s==y else (1-q)/2)
                       for s,prob in enumerate(PRIOR)) for y in range(3))

def choose_after(joint,costs):
    """Student exercise: (expected terminal loss, tuple of three action indices).

    Work one reading at a time. joint[y][s] is a joint probability.
    costs[a][s] is the state-specific loss for an action after waiting.
    Break ties by smaller index. Do not add a fee or call exhaustive().
    """
    raise NotImplementedError("Complete choose_after before running --student")

def scores(weights,costs):
    return tuple(sum(w*c for w,c in zip(weights,row)) for row in costs)

def exhaustive(joint,costs):
    """Enumerate 4**3 deterministic reading-to-action assignments."""
    matrix=[scores(mass,costs) for mass in joint]
    return min((sum(matrix[y][a] for y,a in enumerate(plan)),plan) for plan in POLICIES)

def decide(cfg):
    future=cfg.radius+cfg.growth
    current=scores(PRIOR,losses(cfg.radius))
    fixed=scores(PRIOR,losses(future))
    joint=evidence(cfg.hits)
    sensed,plan=exhaustive(joint,losses(future))
    info=min(fixed)-sensed
    delay=min(fixed)-min(current)
    net=info-delay-cfg.fee
    return dict(now=min(current),action=current.index(min(current)),fixed=min(fixed),
                sensed=sensed,plan=plan,info=info,delay=delay,wait=sensed+cfg.fee,net=net,
                verdict="Look" if net>0 else "Stop" if net<0 else "Tie")

def decimal(value):
    if len(value)>18 or any(c not in "0123456789+-." for c in value):
        raise ArgumentTypeError("use a decimal fee")
    try:
        return Q(value)
    except ValueError as err:
        raise ArgumentTypeError("expected a decimal") from err

def fmt(x):
    return f"{float(x):.6f}"

def report(cfg):
    result=decide(cfg)
    print(f"Radius {cfg.radius} -> {cfg.radius+cfg.growth} mm   q {cfg.hits}/300   fee {fmt(cfg.fee)}")
    print("Immediate",ACTIONS[result["action"]],fmt(result["now"]),"  Later without reading",fmt(result["fixed"]))
    costs=losses(cfg.radius+cfg.growth)
    print("Reading   Mass       Posterior L, R, absent      Action   Contribution")
    for y,w in enumerate(evidence(cfg.hits)):
        mass=sum(w)
        posterior=" ".join(fmt(x/mass) for x in w)
        a=result["plan"][y]
        print(f"{STATES[y]:8}  {fmt(mass)}   {posterior}  {ACTIONS[a]:7}  {fmt(scores(w,costs)[a])}")
    for name in ("sensed","info","delay","wait","net"):
        print(name,fmt(result[name]),end="   ")
    print(result["verdict"])

def custom(cfg,plan):
    costs=losses(cfg.radius+cfg.growth)
    joint=evidence(cfg.hits)
    # Compute each reading's contribution in the original state ordering.
    parts=tuple(sum(p*v for p,v in zip(row,costs[i])) for i,row in zip(plan,joint))
    return parts,sum(parts)+cfg.fee

def show_plan(cfg,plan):
    parts,total=custom(cfg,plan)
    best=decide(cfg)
    for name,index,part in zip(STATES,plan,parts):
        print(name,"->",ACTIONS[index],"contribution",fmt(part))
    print("With fee",fmt(total),"excess over best look",fmt(total-best["wait"]))
    print("Saving vs stop",fmt(best["now"]-total))

def sweep(cfg):
    """Identify contiguous bands on the discrete accuracy grid."""
    previous=None
    for k in range(100,302):
        tag=None
        if k<=300:
            d=decide(cfg._replace(hits=k))
            tag=(d["verdict"],d["plan"])
        if tag!=previous:
            if previous is not None:
                print(f"hits {start:3} to {k-1:3}   {previous[0]:7}",*(ACTIONS[a] for a in previous[1]))
            previous=tag
            start=k

def student():
    count=0
    for name,cfg in EXAMPLES:
        joint=evidence(cfg.hits)
        cost=losses(cfg.radius+cfg.growth)
        got=choose_after(joint,cost)
        want=exhaustive(joint,cost)
        ok=(isinstance(got,tuple) and len(got)==2 and isinstance(got[0],(int,float,Q))
            and abs(got[0]-want[0])<1e-10 and got[1]==want[1])
        print("PASS" if ok else "Revisit",name,"expected",fmt(want[0]),want[1])
        count+=int(ok)
    print(count,"of",len(EXAMPLES),"policies")
    return 0 if count==len(EXAMPLES) else 1

def check():
    count=0
    for _,cfg in EXAMPLES:
        d=decide(cfg)
        assert d["info"]>=0 and d["delay"]>=0
        assert d["net"]==d["now"]-d["wait"]
        weights=evidence(cfg.hits)
        assert tuple(map(sum,zip(*weights)))==PRIOR
        for a in range(4):
            loss=sum(scores(w,losses(cfg.radius+cfg.growth))[a] for w in weights)
            assert d["sensed"]<=loss
            count+=1
    assert decide(Trial())["sensed"]==Q("0.068125")
    assert decide(EXAMPLES[1][1])["net"]==Q("-0.03625")
    assert decide(EXAMPLES[-1][1])["verdict"]=="Tie"
    assert losses(9)[1]==(0,0,1) and losses(10)[1]==(1,1,1)
    print("PASS",count,"constant policies, mass, edge and value identities")

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("--radius",type=int,default=12,help="current bound in mm, 0 to 30")
    parser.add_argument("--growth",type=int,default=0,help="extra bound in mm, 0 to 30")
    parser.add_argument("--hits",type=int,default=270,help="accuracy numerator out of 300, 100 to 300")
    parser.add_argument("--fee",type=decimal,default=Q("0.05"),help="nonnegative observation cost")
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--plan",nargs=3,type=int,choices=range(4),metavar=("LEFT","RIGHT","ABSENT"),
                      help="action indices 0, 1, 2, 3 for 0 mm, 20 mm, 40 mm, Defer")
    for action in ("test","compare","sweep","student"):
        mode.add_argument("--"+action,action="store_true")
    args=parser.parse_args()
    if not(0<=args.radius<=30 and 0<=args.growth<=30 and 100<=args.hits<=300 and args.fee>=0):
        parser.error("check radius, growth, accuracy and fee ranges")
    cfg=Trial(args.radius,args.growth,args.hits,args.fee)
    if args.test:
        check()
    elif args.student:
        try:
            return student()
        except NotImplementedError as e:
            print(e)
            return 2
    elif args.compare:
        for name,trial in EXAMPLES:
            print(name)
            report(trial)
    elif args.plan is not None:
        show_plan(cfg,args.plan)
    elif args.sweep:
        sweep(cfg)
    else:
        report(cfg)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
