"""What if the first marker arrives late? Optional workbench extension.

Use Python 3.9 or later with no external packages. This is a new synthetic
experiment, independent of any loaded CSV or completed core implementation.

    python3 startup.py --period 15 --gap 10
    python3 startup.py --period 15 --gap 10 --carry
    python3 startup.py --test
    python3 startup.py --grade

First predict the rows for phases 0 and 1. Run --test to check the reference
observation replay. Implement closed_form without calling replay, trace or
reading the scoring labels. Use --grade to compare with the simulation.
"""
from argparse import ArgumentParser
from fractions import Fraction
from typing import NamedTuple


class Score(NamedTuple):
    peak: int             # largest absolute position error, mm
    reports: int          # count among all 101 opportunities
    speed: Fraction       # absolute endpoint speed error, mm/s


def closed_form(period, phase, gap, carry):
    """TODO Return a Score in constant time using integer frame indices.

    Frames 0..100. Markers occur at phase + j*period. A gap removes only
    block measurements at 40 <= k < 40+gap. A cold system has no estimate
    until the first marker. If carry is true an earlier marker is available
    at phase-period. At each frame, update before reporting. Derive the
    first eligible report, including when the first marker is inside the
    gap. Prove the last 50 frames cover every possible correction age.
    Speed uses the time between first and last reports. Use Fraction, e.g.
    Fraction(1, 3), to avoid rounding at the decision threshold.
    """
    raise NotImplementedError("Complete closed_form before using --grade")


def measurements(k, marker, visible):
    # A synthetic moving camera. At 2 m depth with f=500, one pixel spans
    # four mm. Extend the scene to negative k for the carried observation.
    center = 4*k
    camera_readout = center + 2*k
    table_u = 320 + (400-center)//4 if marker else None
    block_u = 320 + Fraction(100 + 6*k - center, 4) if visible else None
    return camera_readout, table_u, block_u


def trace(period, phase, gap, carry):
    """Generate reports in time order, retaining all 101 evaluation slots."""
    if not (1 <= period <= 50 and 0 <= phase < period and 0 <= gap <= 11):
        raise ValueError("Use 1..50, 0..period-1, 0..11")
    correction = None
    markers = set(range(phase, 101, period))
    if carry:
        markers.add(phase-period)
    timeline = ([phase-period] if carry else []) + list(range(101))
    for k in timeline:
        visible = k >= 0 and not 40 <= k < 40+gap
        reported, marker, block = measurements(k, k in markers, visible)
        if marker is not None:
            correction = (marker-320)*4 + reported - 400
        if k >= 0:
            if block is None or correction is None:
                yield k, None
            else:
                yield k, int((block-320)*4 + reported - correction)


def replay(period, phase, gap, carry):
    """Use world truth only here, after receiving the issued estimates."""
    valid = [(k,x) for k,x in trace(period,phase,gap,carry) if x is not None]
    (a,xa), (b,xb) = valid[0], valid[-1]
    speed = Fraction(10*(xb-xa), b-a)
    peak = max(abs(x-(100+6*k)) for k,x in valid)
    return Score(peak,len(valid),abs(speed-60))


def passes(row):
    return row.peak < 30 and 10*row.reports >= 9*101 and row.speed < 5


def test():
    assert replay(15,1,10,False) == Score(28,90,Fraction(20,11))
    assert replay(15,1,10,True) == Score(28,91,Fraction(1))
    assert replay(16,0,10,False).peak == 30
    assert not passes(replay(16,0,10,False))
    assert not passes(Score(10,91,Fraction(5)))
    assert passes(Score(10,91,Fraction(4999,1000)))
    assert replay(1,0,11,True).reports == 90
    assert dict(trace(50,44,10,False))[50] == 412
    assert all(x is None for k,x in trace(50,44,10,False) if k < 50)
    print("PASS restart, missing block, carried observation and strict thresholds")


def grade(candidate=closed_form):
    total = 0
    for period in range(1,51):
        for phase in range(period):
            for gap in (0,5,10,11):
                for carry in (False,True):
                    inputs = period,phase,gap,carry
                    answer = candidate(*inputs)
                    if not isinstance(answer,Score) or not isinstance(answer.speed,Fraction):
                        raise ValueError("Return a Score with exact Fraction speed error.")
                    expected = replay(*inputs)
                    if answer != expected:
                        field = next(s for s in Score._fields if getattr(answer,s) != getattr(expected,s))
                        raise ValueError(f"Check {field} for period, phase, gap, carry = {inputs}")
                    total += 1
    print(f"PASS {total} phase and availability comparisons")


def main():
    p = ArgumentParser(description="Restart study for the synthetic workbench.")
    p.add_argument("--period",type=int,default=15)
    p.add_argument("--gap",type=int,default=10)
    p.add_argument("--carry",action="store_true")
    group = p.add_mutually_exclusive_group()
    group.add_argument("--test",action="store_true")
    group.add_argument("--grade",action="store_true")
    args=p.parse_args()
    if args.test:
        return test()
    if args.grade:
        return grade()
    if not 1 <= args.period <= 50 or not 0 <= args.gap <= 11:
        p.error("Period must be 1..50, gap must be 0..11.")
    print("Phase   Peak mm   Count/101   Speed error mm/s   Pass")
    count = 0
    for r in range(args.period):
        row = replay(args.period,r,args.gap,args.carry)
        ok = passes(row)
        count += ok
        print(f"{r:5d} {row.peak:9d} {row.reports:11d} {float(row.speed):18.3f}   {ok}")
    print(f"{count}/{args.period} phases pass")


if __name__ == "__main__":
    try:
        main()
    except (NotImplementedError, ValueError) as exc:
        raise SystemExit(str(exc)) from None
