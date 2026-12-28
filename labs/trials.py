"""Research seminar lab. Python 3.9+, no dependencies.

--paper reads six published error pairs. All other modes use original
synthetic robot episodes, never pseudo-samples from a published table.
Start with --test, implement sign_counts, then use --grade and --copies 6.
"""
from argparse import ArgumentParser
from collections import Counter
from fractions import Fraction
from itertools import product
from typing import NamedTuple
import csv


# Keep trailing zeros. The last decimal place determines the rounding unit.
# https://arxiv.org/html/2410.03825v1 Table 5, mask removal to full
# https://arxiv.org/html/2504.13152v1 Table 6, feed-forward to per-sequence
# https://arxiv.org/html/2603.03269v1 Table 3, without TTT to hybrid
PAPERS = (
    ("MonST3R / ATE", "0.132", "0.108"),
    ("MonST3R / Abs Rel", "0.334", "0.335"),
    ("St4RTrack / DR EPE", "0.2682", "0.2472"),
    ("St4RTrack / PStudio EPE", "0.2637", "0.2243"),
    ("LoGeR / 500 ATE", "0.108", "0.087"),
    ("LoGeR / 1000 ATE", "0.162", "0.107"),
)


def precision(old, new):
    """Signed relative change in percent. Conservative closed bounds."""
    def read(raw):
        head,dot,tail=raw.partition(".")
        if not (head.isdecimal() and dot and tail.isdecimal()):
            raise ValueError("Expected a printed nonnegative decimal.")
        return Fraction(raw), Fraction(1,2*10**len(tail))
    a,ha=read(old)
    b,hb=read(new)
    if a<=ha or b<hb:
        raise ValueError("Use positive error ranges separated from zero.")
    return (100*((b-hb)/(a+ha)-1),100*(b/a-1),100*((b+hb)/(a-ha)-1))


def claim(bounds, gain):
    """Does the rounding interval guarantee a reduction of at least gain %?"""
    lo,point,hi=bounds
    if hi<=-gain:
        return "Guaranteed"
    if lo>-gain:
        return "Ruled out"
    return "Unresolved"


class Reading(NamedTuple):
    run:str
    frame:int
    truth_mm:int
    a_mm:int
    b_mm:int


def simulate(length=5, last=8):
    """Horizontal positions in a surveyed world. Dots are at equal y and z."""
    if type(length) is not int or not 1<=length<=8:
        raise ValueError("Use length 1..8.")
    if type(last) is not int or not -8<=last<=8:
        raise ValueError("Use last -8..8.")
    rows=[]
    for i,d in enumerate((-6,-5,-4,-3,-2,last)):
        n=4*length if i==5 else 4
        for k in range(n):
            true_x=200+30*i+5*k
            error_a=10+(0,1,2,1)[k%4]
            rows.append(Reading("ABCDEF"[i],k,true_x,true_x+error_a,true_x+error_a+d))
    return rows


def summarize(rows):
    """Return (run ID, frame count, A MAE, B MAE, B minus A) in mm."""
    groups={}
    for r in rows:
        group=groups.setdefault(r.run,{})
        if r.frame in group:
            raise ValueError("Duplicate (run, frame) key.")
        group[r.frame]=(abs(r.a_mm-r.truth_mm),abs(r.b_mm-r.truth_mm))
    if not groups:
        raise ValueError("Expected at least one episode.")
    summary=[]
    for name,group in sorted(groups.items()):
        n=len(group)
        a,b=(Fraction(sum(col),n) for col in zip(*group.values()))
        summary.append((name,n,a,b,b-a))
    return summary


def design(length=5, last=8, unit="episode"):
    """Weighting chooses a target, never the independent sign units."""
    if unit not in ("episode","frame"):
        raise ValueError("Use episode or frame.")
    rows=summarize(simulate(length,last))
    weights=[n//4 if unit=="frame" else 1 for run,n,a,b,d in rows]
    # These synthetic episodes have integer differences. Check before casting.
    if any(r[-1].denominator!=1 for r in rows):
        raise ValueError("The signs example needs integer steps.")
    return [int(r[-1])*w for r,w in zip(rows,weights)],sum(weights)


def enumerate_six(steps):
    """Small reference. Exhaustive enumeration becomes expensive above six."""
    if len(steps)!=6:
        raise ValueError("Use six real episodes here.")
    return Counter(sum(w*s for w,s in zip(steps,signs))
                   for signs in product((-1,1),repeat=6))


def tail(hist, observed):
    """Absolute two-sided statistic. Count ties as extreme."""
    return (sum(n for t,n in hist.items() if abs(t)>=abs(observed)),
            sum(hist.values()))


def leave_one(length=5, last=8, unit="episode"):
    """Descriptive influence check. Do not use it to select favorable runs."""
    steps,total=design(length,last,unit)
    return [Fraction(sum(steps)-s, total-(length if unit=="frame" and i==5 else 1))
            for i,s in enumerate(steps)]


def sign_counts(steps):
    """Return {signed integer sum: number of assignments} for independent ± signs.

    Input is a list or tuple of 1..36 plain integers with sum(abs(x)) <= 600.
    Reject invalid input with ValueError, including booleans. Count both signs
    of a zero. Each assignment contributes one, even if another reaches the
    same total. Keep positive counts only. Avoid exponential enumeration.
    """
    raise NotImplementedError("Implement sign_counts before --grade or --copies > 1.")


def check():
    rows=simulate()
    assert len(rows)==40 and rows[0]==Reading("A",0,200,210,204)
    assert summarize(rows)[-1]==("F",20,11,19,8)
    a,n=design()
    b,m=design(unit="frame")
    assert (sum(a),n,sum(b),m)==(-12,6,20,10)
    assert tail(enumerate_six(a),sum(a))==(26,64)
    assert tail(enumerate_six(b),sum(b))==(64,64)
    assert leave_one(unit="frame")[-1]==-4
    assert precision("0.334","0.335")[0]==0
    assert claim(precision("0.132","0.108"),18)=="Unresolved"
    print("PASS printed precision, paired episodes, weights and exact tails")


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
    expect(sign_counts([2]),{-2:1,2:1},"Each sign contributes once, starting at zero.")
    expect(sign_counts([0,0]),{0:4},"Zero steps still have two possible signs.")
    expect(sign_counts((1,-1,2)),{-4:1,-2:2,0:2,2:2,4:1},"Accumulate coincident totals before starting a new row.")
    for invalid in ([],[1,2.0],[True],None,"12",[0]*37,[-300,301]):
        expect_invalid(sign_counts,(invalid,),"Check the length, type and absolute sum before updating.")
    for length in (1,3,5,8):
        for last in (-8,-3,0,4,8):
            a,_=design(length,last,"frame")
            expect(sign_counts(a),enumerate_six(a),"Match the six-episode exact enumeration.")
    large=sign_counts([1]*36)
    if large.get(0)!=9075135300 or sum(large.values())!=2**36:
        raise AssertionError("Preserve exact integer masses at the 36-sign boundary.")
    expect(sign_counts([600]),{-600:1,600:1},"Include both absolute-sum endpoints.")
    if tail(sign_counts(design()[0]*6),-72)!=(1257568520,68719476736):
        raise AssertionError("Check the duplicated-summary counterexample. Include all ties.")
    print("PASS sign_counts, collisions, input bounds, 20 exact comparisons and 36-sign stress test")


def report(length,last,unit,copies,drop):
    rows=summarize(simulate(length,last))
    print("Run   n    A MAE   B MAE    difference (mm)")
    for key,n,a,b,d in rows:
        print(f"{key:3} {n:3} {float(a):8.2f} {float(b):7.2f} {float(d):+10.2f}")
    for mode in ("episode","frame"):
        v,w=design(length,last,mode)
        print(mode,"mean",f"{sum(v)/w:+.4f} mm")
    steps,total=design(length,last,unit)
    selected=sum(steps)
    print("Statistic",unit,"steps",steps,"divisor",total)
    n,d=tail(enumerate_six(steps),selected)
    print(f"Episode signs {n}/{d} = {n/d:.8f}")
    if copies>1:
        invalid=sign_counts(steps*copies)
        u,v=tail(invalid,selected*copies)
        print(f"INVALID independent copies {u}/{v} = {u/v:.8f}")
    if drop:
        for key,delta in zip("ABCDEF",leave_one(length,last,unit)):
            print(f"Omit {key}  {float(delta):+.4f} mm")


def main():
    p=ArgumentParser(description=__doc__)
    modes=p.add_mutually_exclusive_group()
    modes.add_argument("--test",action="store_true")
    modes.add_argument("--grade",action="store_true")
    modes.add_argument("--paper",action="store_true")
    p.add_argument("--gain",type=int,default=18,choices=range(41),metavar="0..40")
    p.add_argument("--reverse",action="store_true")
    p.add_argument("--length",type=int,default=5)
    p.add_argument("--last",type=int,default=8)
    p.add_argument("--unit",choices=("episode","frame"),default="episode")
    p.add_argument("--copies",type=int,choices=range(1,7),default=1)
    p.add_argument("--drop",action="store_true")
    p.add_argument("--export",metavar="NEW.csv")
    args=p.parse_args()
    try:
        if args.test:
            check()
        elif args.grade:
            grade()
        elif args.paper:
            print("Published pairs. Conservative rounding bounds only. Gain threshold",args.gain,"%")
            for name,a,b in PAPERS:
                if args.reverse:
                    a,b=b,a
                bounds=precision(a,b)
                print(name,a,"to",b,*(f"{float(t):+.5f}%" for t in bounds),claim(bounds,args.gain))
        else:
            report(args.length,args.last,args.unit,args.copies,args.drop)
            if args.export:
                with open(args.export,"x",newline="",encoding="utf-8") as f:
                    writer=csv.writer(f)
                    writer.writerow(Reading._fields)
                    writer.writerows(simulate(args.length,args.last))
                print("Wrote the six original episodes",args.export)
    except (NotImplementedError,AssertionError,ValueError,OSError) as exc:
        p.error(str(exc))


if __name__=="__main__":
    main()
