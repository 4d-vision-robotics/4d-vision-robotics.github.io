"""Row timing lab. Coordinates in pixels, times in ms and velocities in m/s.
python3 scan.py
python3 scan.py --pitch 1 --layout band
python3 scan.py --test
python3 scan.py --case all
Complete solve_clock(), run --grade, then inspect --fit.
"""
from argparse import ArgumentParser
from math import floor, fsum, isclose, isfinite, sqrt
from typing import NamedTuple
import csv

F=500.
Z=2.
CY=240.
SPAN=480.        # last row index minus first
SCALE=F/Z/1000.  # px/ms per m/s


class Mark(NamedTuple):
    u0: float
    v0: float
    u: float
    v: float


def snap(x,pitch):
    """Round half up to the next detector coordinate. Pitch 0 means continuous."""
    if pitch not in (0,.25,1):
        raise ValueError("Choose 0, 0.25 or 1 pixel quantization")
    return pitch*floor(x/pitch+.5+1e-10) if pitch else x


def expose(u0,v0,a,b,offset,readout,pitch=0.):
    """Solve the point/row intersection before rounding any measured value.

    The sensor spans inclusive centers 0..640 and 0..480. a and b are px/ms.
    Positive readout scans toward increasing v. Return None if outside.
    """
    if not all(isfinite(x) for x in (u0,v0,a,b,offset,readout)):
        raise ValueError("Finite projection inputs required")
    d=1-readout*b/SPAN
    if abs(d)<1e-12:
        raise ValueError("No unique intersection with the scan")
    t=(offset+readout*(v0-CY)/SPAN)/d
    u,v=u0+a*t,v0+b*t
    if not (0<=u<=640 and 0<=v<=480):
        return None
    return Mark(u0,v0,snap(u,pitch),snap(v,pitch))


def trial(readout=24.,offset=2.,cx=2.,cy=-4.,speed=0.,row=390.,pitch=0.,layout="spread"):
    """Return static controls separately from the query. No time labels."""
    sets={"spread":(60,150,240,330,420),"band":(238,239,240,241,242),"single":(240,)}
    if layout not in sets or not (-40<=readout<=40 and -8<=offset<=8 and -4<=cx<=4 and
        -6<=cy<=6 and -3<=speed<=3 and 60<=row<=420):
        raise ValueError("Keep inputs inside the ranges on the lab page")
    a,b=-SCALE*cx,-SCALE*cy
    controls=[expose(u,v,a,b,offset,readout,pitch) for v in sets[layout] for u in (120,320,520)]
    query=expose(420.,row,a+SCALE*speed,b,offset,readout,pitch)
    if None in controls or query is None:
        raise ValueError("Projection left the detector")
    return controls,query


def observations(controls,cx,cy):
    """Each record is (normalized observed row, delay in ms)."""
    a,b=-SCALE*cx,-SCALE*cy
    if a*a+b*b==0:
        return []
    return [((m.v-CY)/SPAN,((m.u-m.u0)*a+(m.v-m.v0)*b)/(a*a+b*b)) for m in controls]


def solve_clock(samples):
    """Return (offset_ms, signed_readout_ms) minimizing squared time error.

    Accept a one-pass iterable of finite pairs. For a valid sample set with
    fewer than two distinct rows or centered row sum of squares <= 1e-12,
    return None. Raise ValueError for non-finite data before testing rank.
    """
    raise NotImplementedError("Complete solve_clock(samples) in the student copy")


def diagnose(query,cx,clock):
    """Compare to a known reference spot at t=0. No motion label is used."""
    if clock is None:
        return None
    offset,readout=clock
    t=offset+readout*(query.v-CY)/SPAN
    residual=(query.u-query.u0)+SCALE*cx*t
    velocity=residual/(SCALE*t) if abs(t)>1e-9 else None
    return t,residual,velocity


def rms(samples,clock):
    if not samples or clock is None:
        return None
    d,r=clock
    return sqrt(fsum((t-d-q*r)**2 for q,t in samples)/len(samples))


def export(path,controls,query):
    with open(path,"x",encoding="utf-8",newline="") as f:
        w=csv.writer(f)
        w.writerow(["role","u0_px","v0_px","u_px","v_px"])
        for m in controls:
            w.writerow(["control",*m])
        w.writerow(["query",*query])


# Embedded measurements also appear in scan-trials.csv.
MEASUREMENTS="""case,role,camera_x_m_s,camera_y_m_s,step_px,u0_px,v0_px,u_px,v_px
A,control,1.5,-3,0,120,60,113.9285714286,72.1428571429
A,control,1.5,-3,0,320,60,313.9285714286,72.1428571429
A,control,1.5,-3,0,520,60,513.9285714286,72.1428571429
A,control,1.5,-3,0,120,150,116.0714285714,157.8571428571
A,control,1.5,-3,0,320,150,316.0714285714,157.8571428571
A,control,1.5,-3,0,520,150,516.0714285714,157.8571428571
A,control,1.5,-3,0,120,240,118.2142857143,243.5714285714
A,control,1.5,-3,0,320,240,318.2142857143,243.5714285714
A,control,1.5,-3,0,520,240,518.2142857143,243.5714285714
A,control,1.5,-3,0,120,330,120.3571428571,329.2857142857
A,control,1.5,-3,0,320,330,320.3571428571,329.2857142857
A,control,1.5,-3,0,520,330,520.3571428571,329.2857142857
A,control,1.5,-3,0,120,420,122.5,415.0
A,control,1.5,-3,0,320,420,322.5,415.0
A,control,1.5,-3,0,520,420,522.5,415.0
A,probe,1.5,-3,0,280,420,282.5,415.0
A,probe,1.5,-3,0,245,60,238.9285714286,72.1428571429
A,query,1.5,-3,0,420.0,390,422.9761904762,386.4285714286
B,control,2,-4,1,120,238,119,240
B,control,2,-4,1,320,238,319,240
B,control,2,-4,1,520,238,519,240
B,control,2,-4,1,120,239,119,241
B,control,2,-4,1,320,239,319,241
B,control,2,-4,1,520,239,519,241
B,control,2,-4,1,120,240,119,242
B,control,2,-4,1,320,240,319,242
B,control,2,-4,1,520,240,519,242
B,control,2,-4,1,120,241,119,243
B,control,2,-4,1,320,241,319,243
B,control,2,-4,1,520,241,519,243
B,control,2,-4,1,120,242,119,244
B,control,2,-4,1,320,242,319,244
B,control,2,-4,1,520,242,519,244
B,probe,2,-4,1,280,420,274,432
B,probe,2,-4,1,245,60,249,53
B,query,2,-4,1,420.0,390,415,400
C,control,2,0,0,120,240,119.5,240.0
C,control,2,0,0,320,240,319.5,240.0
C,control,2,0,0,520,240,519.5,240.0
C,probe,2,0,0,280,420,276.5,420.0
C,probe,2,0,0,245,60,247.5,60.0
C,query,2,0,0,420.0,300,419.4375,300.0
D,control,2,4,0.25,120,60,123.75,67.5
D,control,2,4,0.25,320,60,323.75,67.5
D,control,2,4,0.25,520,60,523.75,67.5
D,control,2,4,0.25,120,150,122.0,154.25
D,control,2,4,0.25,320,150,322.0,154.25
D,control,2,4,0.25,520,150,522.0,154.25
D,control,2,4,0.25,120,240,120.5,241.0
D,control,2,4,0.25,320,240,320.5,241.0
D,control,2,4,0.25,520,240,520.5,241.0
D,control,2,4,0.25,120,330,118.75,327.75
D,control,2,4,0.25,320,330,318.75,327.75
D,control,2,4,0.25,520,330,518.75,327.75
D,control,2,4,0.25,120,420,117.25,414.5
D,control,2,4,0.25,320,420,317.25,414.5
D,control,2,4,0.25,520,420,517.25,414.5
D,probe,2,4,0.25,280,420,277.25,414.5
D,probe,2,4,0.25,245,60,248.75,67.5
D,query,2,4,0.25,420.0,405,419.5,400.0
E,control,3,1,0,120,60,120.0,60.0
E,control,3,1,0,320,60,320.0,60.0
E,control,3,1,0,520,60,520.0,60.0
E,control,3,1,0,120,150,120.0,150.0
E,control,3,1,0,320,150,320.0,150.0
E,control,3,1,0,520,150,520.0,150.0
E,control,3,1,0,120,240,120.0,240.0
E,control,3,1,0,320,240,320.0,240.0
E,control,3,1,0,520,240,520.0,240.0
E,control,3,1,0,120,330,120.0,330.0
E,control,3,1,0,320,330,320.0,330.0
E,control,3,1,0,520,330,520.0,330.0
E,control,3,1,0,120,420,120.0,420.0
E,control,3,1,0,320,420,320.0,420.0
E,control,3,1,0,520,420,520.0,420.0
E,probe,3,1,0,280,420,280.0,420.0
E,probe,3,1,0,245,60,245.0,60.0
E,query,3,1,0,420.0,370,420.0,370.0
F,control,2,0,1,120,60,118,60
F,control,2,0,1,320,60,318,60
F,control,2,0,1,520,60,518,60
F,control,2,0,1,120,150,118,150
F,control,2,0,1,320,150,318,150
F,control,2,0,1,520,150,518,150
F,control,2,0,1,120,240,118,240
F,control,2,0,1,320,240,318,240
F,control,2,0,1,520,240,518,240
F,control,2,0,1,120,330,118,330
F,control,2,0,1,320,330,318,330
F,control,2,0,1,520,330,518,330
F,control,2,0,1,120,420,118,420
F,control,2,0,1,320,420,318,420
F,control,2,0,1,520,420,518,420
F,probe,2,0,1,280,420,278,420
F,probe,2,0,1,245,60,243,60
F,query,2,0,1,420.0,390,419,390
"""
# End measurement table


def case_inputs(case):
    """Separate calibration data, validation probes and one independent query."""
    rows=[r for r in csv.DictReader(MEASUREMENTS.splitlines()) if r["case"]==case]
    if not rows:
        raise ValueError("Choose case A to F")
    camera=(float(rows[0]["camera_x_m_s"]),float(rows[0]["camera_y_m_s"]))
    groups={"control":[],"probe":[],"query":[]}
    for r in rows:
        groups[r["role"]].append(Mark(*(float(r[field]) for field in ("u0_px","v0_px","u_px","v_px"))))
    return camera,groups["control"],groups["probe"],groups["query"][0]


def probe_error(probe,cx,cy,clock):
    """2D residual magnitude in px for an independent stationary probe."""
    if clock is None:return None
    t=clock[0]+clock[1]*(probe.v-CY)/SPAN
    return sqrt((probe.u-probe.u0+SCALE*cx*t)**2+(probe.v-probe.v0+SCALE*cy*t)**2)


def inspect_case(case,fit):
    camera,controls,probes,query=case_inputs(case)
    samples=observations(controls,*camera)
    clock=fit(iter(samples))
    if clock is None:return {"decision":"no fit"}
    t,rx,v=diagnose(query,camera[0],clock)
    worst=max(probe_error(p,*camera,clock) for p in probes)
    if worst>.75+1e-9:decision="reject clock"
    elif abs(t)<1-1e-9:decision="delay too short"
    else:decision="report estimate"
    return {"center_ms":clock[0],"readout_ms":clock[1],"rms_ms":rms(samples,clock),
            "probe_px":worst,"delay_ms":t,"residual_px":rx,"candidate_m_s":v,
            "decision":decision,"report_m_s":v if decision=="report estimate" else None}


def check():
    marks,q=trial()
    assert len(marks)==15 and q==Mark(420.,390.,415.,400.)
    assert diagnose(q,2,(2,24))==(10.,0.,0.)
    for r in (-40,0,24,40):
        controls,m=trial(readout=r,speed=1.5)
        samples=observations(controls,2,-4)
        assert rms(samples,(2,r))<1e-10
        t,dx,s=diagnose(m,2,(2,r))
        assert isclose(dx,.375*t,abs_tol=1e-9) and isclose(s,1.5,abs_tol=1e-9)
    assert observations(marks,0,0)==[]
    assert diagnose(q,2,(0,0))[2] is None
    assert expose(100,470,0,2,5,30) is None
    try:expose(100,240,1,10,0,48)
    except ValueError:pass
    else:raise AssertionError("Singular scan should not produce a unique point")
    print("PASS signed capture, readout, movement, visibility and timing degeneracy")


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
    expect(solve_clock(iter([])),None,"Empty input has no observable clock.")
    expect(solve_clock([(.1,3)]),None,"One row supplies only one constraint.")
    expect(solve_clock(iter([(.25,7),(.25,7),(.25,6)])),None,"Duplicate rows do not create a baseline.")
    expect(solve_clock([(0,1),(1e-7,2)]),None,"Respect the small-spread cutoff.")
    expect(solve_clock(iter([(-.25,-1),(.25,5)])),(2.,12.),"Fit an offset as well as the signed readout.")
    expect(solve_clock(iter([(.125,-3),(.375,-7),(0,-1)])),(-1.,-16.),"Retain scan direction and account for off-center sampling.")
    expect(solve_clock(iter([(-.25,1),(0,3),(.25,9),(0,7)])),(5.,16.),"Keep every noisy observation, including repeated row coordinates.")
    marks,_=trial(readout=-20.,offset=3.,cx=-1.,cy=-5.)
    expect(solve_clock(iter(observations(marks,-1.,-5.))),(3.,-20.),"Check the observed row convention.")
    for s in [[(float("nan"),0.)],[(0.,float("inf"))],[(0.,3.),(.1,-float("inf"))]]:
        expect_invalid(solve_clock,(iter(s),),"Reject non-finite readings even when rank is low.")
    print("PASS rank, sign, offset, repeated measurements and finite inputs")


def main():
    p=ArgumentParser(description=__doc__)
    for key,default in dict(readout=24.,offset=2.,cx=2.,cy=-4.,speed=0.,row=390.,pitch=0.).items():
        p.add_argument("--"+key,type=float,default=default)
    p.add_argument("--layout",choices=["spread","band","single"],default="spread")
    for flag in ["fit","test","grade"]:
        p.add_argument("--"+flag,action="store_true")
    p.add_argument("--export",metavar="NEW.csv")
    p.add_argument("--case",choices=[*"ABCDEF","all"],help="use embedded measurements instead of simulator settings")
    opt=p.parse_args()
    if opt.test:check()
    if opt.grade:grade()
    if opt.test or opt.grade:return
    if opt.case:
        for key in ("ABCDEF" if opt.case=="all" else opt.case):
            cam,controls,probes,query=case_inputs(key)
            print("Case",key,"camera",cam,"controls",len(controls),"probes",len(probes),"query",query)
            if opt.fit:
                for label,value in inspect_case(key,solve_clock).items():
                    print(" ",label,round(value,6) if isinstance(value,float) else value)
        return
    controls,q=trial(opt.readout,opt.offset,opt.cx,opt.cy,opt.speed,opt.row,opt.pitch,opt.layout)
    if opt.export:export(opt.export,controls,q)
    samples=observations(controls,opt.cx,opt.cy)
    print("Control count",len(controls),"usable timing pairs",len(samples))
    print("Query",q,"horizontal change (px)",round(q.u-q.u0,6))
    clocks=[("Nominal frame",(0.,0.)),("Supplied clock",(opt.offset,opt.readout))]
    if opt.fit:
        clocks.append(("Estimated clock",solve_clock(iter(samples))))
    for name,clock in clocks:
        if clock is None:
            print(name,"unavailable")
            continue
        print(name,"offset and signed span (ms)",[round(v,6) for v in clock])
        values=(*diagnose(q,opt.cx,clock),rms(samples,clock))
        print("delay ms, residual px, speed m/s, control RMS ms",
              tuple(None if v is None else round(v,6) for v in values))


if __name__=="__main__":
    try:main()
    except (ValueError,OSError,NotImplementedError,AssertionError) as exc:
        raise SystemExit(str(exc)) from None
