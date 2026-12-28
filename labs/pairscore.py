"""Pair two workbench exports on their actual common timestamps.

Run without arguments for a reproducible example using two visibility patterns.
No packages or private reference implementation are required. Reads local files only.
"""
from argparse import ArgumentParser
from math import fsum, isfinite, isclose
from pathlib import Path
from typing import NamedTuple, Optional
import csv
import re


class Estimate(NamedTuple):
    k: int
    truth: float                  # meters, evaluation only
    x: Optional[float]            # meters, missing stays None


def read(path,method):
    """Read one audit.py method, preserving blanks and the full 101-frame index."""
    path=Path(path)
    if path.stat().st_size>256*1024:
        raise ValueError("Input exceeds 256 KiB")
    with path.open(encoding="utf-8-sig",newline="") as stream:
        table=list(csv.reader(stream,quoting=csv.QUOTE_NONE))
    if len(table)!=102:
        raise ValueError("Expected header and 101 data rows")
    names=table[0]
    base="k center table_u block_u z camera pose".split()
    truth=["truth_for_evaluation"]
    if names not in (base+truth,base+["anchor"]+truth):
        raise ValueError("Use the original audit.py header")
    if method not in ("camera","pose","anchor") or method not in names:
        raise ValueError("Missing or unknown method "+method)
    out=[]
    for k,row in enumerate(table[1:]):
        if len(row)!=len(names):
            raise ValueError(f"Wrong column count at frame {k}")
        r={}
        for name,s in zip(names,row):
            s=s.strip()
            if s=="" and name in ("table_u","block_u","camera","pose","anchor"):
                r[name]=None
                continue
            if not re.fullmatch(r"[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?",s):
                raise ValueError(f"Bad number in {name} at frame {k}")
            val=float(s)
            if not isfinite(val) or abs(val)>1e5:
                raise ValueError(f"Out of range in {name} at frame {k}")
            r[name]=val
        if r["k"]!=k or r["z"]<=0:
            raise ValueError(f"Check frame number and depth at {k}")
        if any(r[c] is not None and not 0<=r[c]<640 for c in ["table_u","block_u"]):
            raise ValueError(f"Out-of-view observation at frame {k}")
        if r["block_u"] is None and any(r.get(c) is not None for c in ["camera","pose","anchor"]):
            raise ValueError(f"Hidden target has a prediction at frame {k}")
        out.append(Estimate(k,r["truth_for_evaluation"],r[method]))
    return out


def demo(gap,method="pose"):
    """Exact course geometry. Gaps start at frame 40."""
    if method not in ("pose","camera") or not 0<=gap<=61:
        raise ValueError("Demo requires camera or pose and a gap in 0..61")
    out=[]
    for k in range(101):
        true=.1+.006*k
        camera=true-.004*k
        reported=camera+(.006*k if method=="pose" else 0.)
        out.append(Estimate(k,true,None if 40<=k<40+gap else reported))
    return out


def mean(x):
    return fsum(x)/len(x) if x else None


def difference(a,b):
    return a-b if a is not None and b is not None else None


def compare(a,b,penalty=150.):
    """Absolute errors in mm. All differences use B minus A."""
    if len(a)!=101 or len(b)!=101:
        raise ValueError("Keep the full time axis")
    if not isfinite(penalty) or penalty<0:
        raise ValueError("Supply a nonnegative finite omission cost")
    errors=[[],[]]
    common=[[],[]]
    lines=[]
    for k,(ra,rb) in enumerate(zip(a,b)):
        if ra.k!=k or rb.k!=k or abs(ra.truth-rb.truth)>1e-9:
            raise ValueError(f"Frame or reference mismatch at {k}")
        pair=[]
        for j,r in enumerate((ra,rb)):
            value=None if r.x is None else 1000*abs(r.x-r.truth)
            if value is not None:
                errors[j].append(value)
            pair.append(value)
        delta=difference(pair[1],pair[0])
        if delta is not None:
            common[0].append(pair[0])
            common[1].append(pair[1])
        lines.append((k,*pair,delta))
    av,bv=map(mean,errors)
    ac,bc=map(mean,common)
    na,nb=map(len,errors)
    # Unconditional expected loss of a uniformly selected scheduled frame.
    la,lb=[fsum((v if v is not None else penalty) / 101 for v in col)
           for col in zip(*(r[1:3] for r in lines))]
    intercept=(fsum(errors[1])-fsum(errors[0]))/101
    slope=(na-nb)/101
    crossing=-intercept/slope if slope else None
    ds=[r[-1] for r in lines if r[-1] is not None]
    return dict(n_a=na,n_b=nb,shared=len(ds),a=av,b=bv,a_common=ac,b_common=bc,
                raw=difference(bv,av),paired=difference(bc,ac),
                selection_a=difference(ac,av),selection_b=difference(bv,bc),
                wins_b=sum(d < -1e-6 for d in ds),wins_a=sum(d > 1e-6 for d in ds),
                ties=sum(abs(d)<=1e-6 for d in ds),loss_a=la,loss_b=lb,
                intercept=intercept,slope=slope,crossing=crossing,rows=lines)


def export(report,path):
    with open(path,"x",encoding="utf-8",newline="") as stream:
        writer=csv.writer(stream)
        writer.writerow(["k","abs_a_mm","abs_b_mm","delta_b_minus_a_mm"])
        for k,*values in report["rows"]:
            writer.writerow([k,*["" if x is None else round(x,8) for x in values]])


def check():
    x,y=demo(10),demo(61)
    r=compare(x,y)
    assert (r["n_a"],r["n_b"],r["shared"])==(91,40,40)
    assert isclose(r["raw"],39-9210/91)
    assert r["ties"]==40 and abs(r["paired"])<1e-9
    assert isclose(r["loss_a"],r["loss_b"]) and isclose(r["crossing"],150)
    assert compare(x,y,151)["loss_a"]<compare(x,y,151)["loss_b"]
    s=compare(x,demo(10,"camera"))
    assert s["crossing"] is None and s["wins_a"]==90 and s["ties"]==1
    empty=[v._replace(x=None) for v in x]
    w=compare(x,empty,100)
    assert w["paired"] is None and w["raw"] is None and isclose(w["loss_b"],100)
    print("PASS matched frames, missing outputs, sign, crossing and ties")


def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("a",nargs="?",help="first workbench CSV")
    p.add_argument("b",nargs="?",help="second CSV, defaults to the same file")
    p.add_argument("--left",choices=["pose","camera","anchor"],default="pose")
    p.add_argument("--right",choices=["pose","camera","anchor"],default="pose")
    p.add_argument("--cost",type=float,default=150,help="mm-equivalent loss per missing frame")
    p.add_argument("--export",metavar="NEW.csv")
    p.add_argument("--test",action="store_true")
    opt=p.parse_args()
    if opt.test:
        check()
        return
    try:
        a=read(opt.a,opt.left) if opt.a else demo(10,opt.left)
        b=read(opt.b or opt.a,opt.right) if opt.a else demo(61,opt.right)
        r=compare(a,b,opt.cost)
        if opt.export:
            export(r,opt.export)
    except (OSError,ValueError,csv.Error,OverflowError) as exc:
        p.error(str(exc))
    print("Units mm. Differences B minus A. Counts are frames.")
    for key,value in r.items():
        if key=="rows":continue
        print(key,"unavailable" if value is None else round(value,8))
    if r["crossing"] is None:
        print("Equal availability counts. The loss difference is independent of cost.")
    elif r["crossing"]<0:
        print("The algebraic crossing is outside the nonnegative cost range.")
    else:
        print("Equal loss at the indicated omission cost, under this illustrative loss.")


if __name__=="__main__":
    main()
