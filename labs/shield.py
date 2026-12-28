"""Crossing the shield | A causal RGB-D point-tracking case study.

Run python3 shield.py --test, then try --lag 3 --period 8 --policy left.
No packages, model files, real robot data or network access are needed.
Lengths are meters, angles radians, time is an integer frame at 20 Hz.
"""
from argparse import ArgumentParser
from math import sin, cos, dist, floor, isfinite, ceil, isclose
from typing import NamedTuple, Optional

F = 510.
MARK = (-.22, -.14, 1.12)
ZERO = (0., 0., 0.)
HZ = 20


class Pose(NamedTuple):
    center: tuple
    yaw: float
    pitch: float


class Frame(NamedTuple):
    k: int
    previous: Pose
    latest: Pose
    lag: int
    marker: Optional[tuple]
    detections: tuple
    seed: Optional[int]


class Label(NamedTuple):
    target: tuple
    slot: Optional[int]


class Answer(NamedTuple):
    slot: Optional[int]
    point: Optional[tuple]
    pose: Pose
    prediction: Optional[tuple]


def add(a,b):
    return tuple(x+y for x,y in zip(a,b))


def sub(a,b):
    return tuple(x-y for x,y in zip(a,b))


def mul(s,a):
    return tuple(s*x for x in a)


def turn(pose,q,inverse=False):
    """Camera to base rotation Ry(yaw) Rx(pitch). Invert in reverse order."""
    def rx(a,x,y,z):
        return (x,cos(a)*y-sin(a)*z,sin(a)*y+cos(a)*z)
    def ry(a,x,y,z):
        return (cos(a)*x+sin(a)*z,y,-sin(a)*x+cos(a)*z)
    if inverse:
        return rx(-pose.pitch,*ry(-pose.yaw,*q))
    return ry(pose.yaw,*rx(pose.pitch,*q))


def project(pose,p):
    x,y,z=turn(pose,sub(p,pose.center),True)
    if z<=0:
        raise ValueError("point behind camera")
    return (320+F*x/z,240+F*y/z,z)


def lift(pose,uvz):
    u,v,z=uvz
    if not all(map(isfinite,uvz)) or z<=0:
        raise ValueError("need a finite pixel and positive optical depth")
    q=((u-320)*z/F,(v-240)*z/F,z)
    return add(pose.center,turn(pose,q))


def physical(k):
    t=k/HZ
    return Pose((.07*sin(1.5*t),-.012+.015*cos(2*t),.02*cos(t)),
                .16*sin(2.2*t),.08*cos(1.3*t))


def reported(k):
    p=physical(k)
    return p._replace(center=add(p.center,mul(k/HZ,(.012,-.004,.002))))


def obstructed(pose,p):
    """Opaque rectangle in base plane z=0.70, tested along the viewing segment."""
    d=sub(p,pose.center)
    if d[2]==0:
        return False
    r=(.70-pose.center[2])/d[2]
    x,y,_=add(pose.center,mul(r,d))
    return 0<r<1 and abs(x)<=.035 and -.002<=y<=.055


def observe(pose,p,quantize):
    if obstructed(pose,p):
        return None
    uvz=project(pose,p)
    if not (0<=uvz[0]<640 and 0<=uvz[1]<480):
        return None
    if quantize:
        return tuple(floor(x*scale+.5)/scale for x,scale in zip(uvz,(4,4,500)))
    return uvz


def sequence(lag=2,period=8,quantize=True):
    """Return measurement rows and a separate answer key. A seed is given once."""
    if not isinstance(lag,int) or not 0<=lag<=6 or not isinstance(period,int) or not 1<=period<=81:
        raise ValueError("lag must be 0..6 frames, period 1..81 frames")
    rows,truth=[],[]
    for k in range(81):
        t=k/HZ
        target=(.14*(t-2),.026,1.+.02*sin(t))
        other=(-.14*(t-2),-.035,1.045)
        pose=physical(k)
        visible=[(observe(pose,p,quantize),j) for j,p in enumerate((target,other))]
        visible=sorted((m,j) for m,j in visible if m is not None)
        detections=tuple(m for m,_ in visible)
        slot=next((i for i,(_,j) in enumerate(visible) if j==0),None)
        marker=observe(pose,MARK,quantize) if k%period==0 else None
        rows.append(Frame(k,reported(k-lag-1),reported(k-lag),lag,marker,detections,
                          slot if k==0 else None))
        truth.append(Label(target,slot))
    return rows,truth


def pose_at_exposure(row,advance):
    """Apply a first-order rate prediction to translation and unwrapped angles."""
    a,b=row.previous,row.latest
    if not advance:
        return b
    return Pose(add(b.center,mul(row.lag,sub(b.center,a.center))),
                b.yaw+row.lag*(b.yaw-a.yaw),b.pitch+row.lag*(b.pitch-a.pitch))


def forecast(history,k):
    """Secant over the last six accepted measurements in robot coordinates."""
    if not history:
        return None
    j,y=history[-1]
    if len(history)==1:
        return y
    i,x=history[-6] if len(history)>=6 else history[0]
    return add(y,mul((k-j)/(j-i),sub(y,x)))


def track(rows,policy="gate",gate_mm=40,advance=True,anchor=True):
    """Only measurement rows enter. The first frame supplies the initial identity."""
    if policy not in ("gate","left","student") or not 0<gate_mm<=500:
        raise ValueError("unknown policy or invalid gate")
    answers,history=[],[]
    correction=ZERO
    for row in rows:
        pose=pose_at_exposure(row,advance)
        if anchor and row.marker is not None:
            correction=sub(MARK,lift(pose,row.marker))
        pose=pose._replace(center=add(pose.center,correction))
        points=[lift(pose,q) for q in row.detections]
        mu=forecast(history,row.k)
        if row.k==0:
            i=row.seed
        elif policy=="left":
            i=0 if points else None
        elif policy=="student":
            i=associate(mu,points,gate_mm/1000)
        else:
            i=min(range(len(points)),key=lambda j:dist(mu,points[j])) if points and mu is not None else None
            if i is not None and dist(mu,points[i])>gate_mm/1000:
                i=None
        p=points[i] if i is not None else None
        if p is not None:
            history.append((row.k,p))
        answers.append(Answer(i,p,pose,mu))
    return answers


def residual(row0,a0,row1,a1):
    """Observed pixel minus the pixel predicted if the previous point stayed fixed."""
    if a0.point is None or a1.slot is None:
        return None
    if row1.k<=row0.k:
        raise ValueError("need increasing timestamps")
    pred=project(a1.pose,a0.point)
    return sub(row1.detections[a1.slot][:2],pred[:2])


def score(answers,truth,tolerance_mm=15):
    """Report identity separately from position. A wrong ID is never successful."""
    if not truth or len(answers)!=len(truth) or not (isfinite(tolerance_mm) and tolerance_mm>0):
        raise ValueError("check timeline and positive tolerance")
    errors=[]
    visible=hidden_calls=wrong=correct=success=0
    for a,y in zip(answers,truth):
        visible+=int(y.slot is not None)
        if (a.slot is None)!=(a.point is None):
            raise ValueError("slot and point must be jointly present or missing")
        if a.slot is None:
            continue
        e=1000*dist(a.point,y.target)
        if not isfinite(e):
            raise ValueError("nonfinite answer")
        errors.append(e)
        if y.slot is None:
            hidden_calls+=1
        elif a.slot!=y.slot:
            wrong+=1
        else:
            correct+=1
            success+=int(e<=tolerance_mm)
    return dict(visible=visible,answered=len(errors),hidden_calls=hidden_calls,wrong=wrong,
                correct=correct,success=success,
                p95_mm=sorted(errors)[ceil(.95*len(errors))-1] if errors else None)


def associate(mu,points,radius):
    """Nearest within an inclusive ellipsoid of radii (r,r/2,r/2).
    Return a zero-based index or None. Reject tied minimum squared scores
    within 1e-12. Validate the radius first. All coordinates use meters.
    """
    raise NotImplementedError("Normalize by the three radii and check ambiguity")


def check():
    rows,y=sequence()
    assert len(rows)==len(y)==81 and rows[0].seed==0
    assert all(row.seed is None for row in rows[1:])
    assert [i for i,t in enumerate(y) if t.slot is None]==list(range(29,50))
    assert all(len(row.detections)==1+int(t.slot is not None) for row,t in zip(rows,y))
    for k in range(81):
        p=physical(k)
        assert dist(lift(p,project(p,MARK)),MARK)<1e-12
    trial=track(rows)
    for stop in [1,16,29,38,51,73]:
        assert track(rows[:stop])==trial[:stop]
    assert score(trial,y)["success"]==60
    assert score(track(rows,"left"),y)["hidden_calls"]==21
    assert score(track(rows,gate_mm=80),y)["wrong"]==31
    assert score(track(rows,anchor=False),y)["success"]==14
    assert score(track(rows,advance=False),y)["answered"]==16
    assert residual(rows[49],trial[49],rows[50],trial[50]) is None
    assert isclose(residual(rows[0],trial[0],rows[1],trial[1])[0],4.5408951877,abs_tol=1e-8)
    print("PASS: camera round trips, visibility, prefix causality, drift, lag and crossing")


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
    def inspect(mu,points,radius,answer,why):
        value=associate(mu,points,radius)
        if value is not None and type(value) is not int:
            raise AssertionError("Return an integer detection index or None.")
        expect(value,answer,why)
    inspect(None,[ZERO],.04,None,"No forecast · do not restart from a nearby point.")
    inspect(ZERO,[],.04,None,"Missing observations · never return a predicted slot.")
    inspect(ZERO,[(.04,0,0)],.04,0,"Boundary · equality is admitted on x.")
    inspect(ZERO,[(0,.021,0)],.04,None,"Lateral scale · y has half the radius of x.")
    inspect(ZERO,[(0,0,.021)],.04,None,"Depth scale · z also has half the radius of x.")
    inspect(ZERO,[(.03,.015,0)],.04,None,"Joint budget · a box admits corners outside the ellipsoid.")
    inspect((1,2,3),[(1,2.018,3),(1.03,2,3)],.04,1,
            "Weighted ranking · subtract the forecast before comparing normalized distances.")
    inspect(ZERO,[(.01,0,0),(0,-.005,0)],.04,None,"Tie · retain neither identity.")
    inspect(ZERO,[(.01,0,0),(.01+1e-14,0,0)],.04,None,"Numerical tie · compare squared scores within 1e-12.")
    for r in (0.,-.1,float("inf"),float("nan")):
        expect_invalid(associate,(ZERO,[],r),"Invalid radius · reject before inspecting candidates.")
    for lag,r,n,h,w,s in [(2,20,29,0,0,29),(2,80,60,0,0,60),(2,150,74,14,31,29),
                          (5,60,60,0,0,44),(6,80,29,0,0,19)]:
        rows,y=sequence(lag)
        m=score(track(rows,"student",r),y)
        expect((m["answered"],m["hidden_calls"],m["wrong"],m["success"]),(n,h,w,s),
               f"Sequence lag {lag}, radius {r} mm · preserve gaps and units.")
    print("PASS: missing data, anisotropic distance, ties, boundaries and five complete tracks")


def export_run(path,rows,answers,truth):
    """Export estimates, intermediate checks and evaluation labels. Never overwrite a run."""
    import csv
    if len(rows)!=len(answers) or len(answers)!=len(truth):
        raise ValueError("length mismatch")
    with open(path,"x",newline="",encoding="utf-8") as stream:
        out=csv.writer(stream)
        out.writerow(("k","time_s","marker","n","slot","x_m","y_m","z_m","du_px","dv_px",
                      "truth_slot","truth_x_m","truth_y_m","truth_z_m","error_mm"))
        for j,(row,a,label) in enumerate(zip(rows,answers,truth)):
            r=residual(rows[j-1],answers[j-1],row,a) if j else None
            err=1000*dist(a.point,label.target) if a.point is not None else None
            out.writerow((row.k,row.k/HZ,int(row.marker is not None),len(row.detections),a.slot,
                          *(a.point or (None,)*3),*(r or (None,None)),label.slot,*label.target,err))


if __name__=="__main__":
    cli=ArgumentParser(description=__doc__)
    cli.add_argument("--lag",type=int,default=2)
    cli.add_argument("--period",type=int,default=8)
    cli.add_argument("--gate",type=float,default=40,help="radius in mm")
    cli.add_argument("--policy",choices=["gate","left","student"],default="gate")
    cli.add_argument("--export",metavar="NEW_PATH")
    for option in ("stale","no-anchor","exact","test","grade"):
        cli.add_argument("--"+option,action="store_true")
    opt=cli.parse_args()
    try:
        if opt.test or opt.grade:
            check()
            if opt.grade:
                grade()
        else:
            frames,labels=sequence(opt.lag,opt.period,not opt.exact)
            answers=track(frames,opt.policy,opt.gate,not opt.stale,not opt.no_anchor)
            print("81 frames · 20 Hz · success requires the correct visible ID within 15 mm")
            for key,value in score(answers,labels).items():
                print(key,round(value,4) if isinstance(value,float) else value)
            if opt.export:
                export_run(opt.export,frames,answers,labels)
    except NotImplementedError as err:
        raise SystemExit(f"To implement · associate · {err}") from None
    except AssertionError as err:
        raise SystemExit(f"Failed check · {err or 'review the baseline assumptions'}") from None
    except (ValueError,FileExistsError) as err:
        cli.error(str(err))
