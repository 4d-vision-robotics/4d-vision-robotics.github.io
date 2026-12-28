"""Optional 3D extension. Rectified stereo, yaw and a real visibility test.
Standard library only. Run stereo.py --test or stereo.py --help.
All coordinates use metres, pixels, seconds and degrees unless specified.
"""
from argparse import ArgumentParser
from math import sin, cos, radians, pi, dist, isclose, sqrt
from typing import NamedTuple
import csv

FOCAL=500.
CX,CY=320.,240.
POST_Z=1.4
HALF_WIDTH=.055
HALF_HEIGHT=.19


class Pair(NamedTuple):
    k:int
    center:tuple
    yaw:float
    u:float
    v:float
    right_u:float


def rotate(p,angle):
    x,y,z=p
    c,s=cos(radians(angle)),sin(radians(angle))
    return (c*x+s*z,y,-s*x+c*z)


def add(a,b):
    return tuple(x+y for x,y in zip(a,b))


def sub(a,b):
    return tuple(x-y for x,y in zip(a,b))


def in_view(p):
    return 0<=p[0]<640 and 0<=p[1]<480


def project(point,center,yaw):
    x,y,z=rotate(sub(point,center),-yaw)
    if z<=0:
        return None
    uv=(CX+FOCAL*x/z,CY+FOCAL*y/z)
    return uv if in_view(uv) else None


def blocked(center,point):
    """Intersect a line segment with a rectangular panel in world coordinates."""
    if point[2]==center[2]:
        return False
    t=(POST_Z-center[2])/(point[2]-center[2])
    if not 0<t<1:
        return False
    x=center[0]+t*(point[0]-center[0])
    y=center[1]+t*(point[1]-center[1])
    return abs(x)<=HALF_WIDTH and abs(y)<=HALF_HEIGHT


def scene(k,baseline=.12):
    """Frame interval 0.1 s. The two optical axes are always parallel."""
    t=k/40
    left=(-.22+.44*t,0.,0.)
    yaw=6-12*t
    right=add(left,rotate((baseline,0.,0.),yaw))
    point=(-.45+.9*t,.12*sin(2*pi*t),2.4+.4*t)
    return left,right,yaw,point


def observe(k,baseline=.12):
    left,right,yaw,truth=scene(k,baseline)
    a=project(truth,left,yaw)
    b=project(truth,right,yaw)
    if a is None or b is None or blocked(left,truth) or blocked(right,truth):
        return None,truth
    return Pair(k,left,yaw,a[0],a[1],b[0]),truth


def triangulate(pair,baseline,disparity_bias=0.):
    """Return a point in the LEFT camera frame for a valid rectified pair."""
    disparity=pair.u-pair.right_u+disparity_bias
    if disparity<=0 or baseline<=0:
        raise ValueError("positive disparity and baseline required")
    z=FOCAL*baseline/disparity
    return ((pair.u-CX)*z/FOCAL,(pair.v-CY)*z/FOCAL,z)


def estimate(pair,baseline,disparity_bias=0.,yaw_bias=0.):
    """Map a triangulated point into world coordinates, using only pair and calibration."""
    raise NotImplementedError("Apply the camera-to-world rotation and translation")


def evaluate(baseline=.12,disparity_bias=0.,yaw_bias=0.,model="oracle_pose"):
    if baseline<=0:
        raise ValueError("baseline must be positive")
    rows=[]
    for k in range(41):
        pair,truth=observe(k,baseline)
        if pair is None:
            rows.append((k,None,None,None,None,None,None))
            continue
        d=pair.u-pair.right_u
        if d+disparity_bias<=0:
            rows.append((k,d,None,None,None,None,None))
            continue
        pc=triangulate(pair,baseline,disparity_bias)
        if model=="student":
            p=estimate(pair,baseline,disparity_bias,yaw_bias)
        elif model=="ignore_yaw":
            p=add(pc,pair.center)
        elif model=="oracle_pose":
            p=add(rotate(pc,pair.yaw+yaw_bias),pair.center)
        else:
            raise ValueError("unknown estimator")
        rows.append((k,d,pc[2],*p,1000*dist(p,truth)))
    return rows


def metrics(rows):
    errors=[row[-1] for row in rows if row[-1] is not None]
    return (len(errors),sqrt(sum(e*e for e in errors)/len(errors)) if errors else None,
            max(errors) if errors else None)


def check():
    assert blocked((0,0,0),(0,0,2.6))
    assert not blocked((0,0,0),(0,0,1.2))
    assert not blocked((0,0,0),(.4,0,2.6))
    assert not blocked((0,0,0),(0,.5,2.6))
    assert project((0,0,-1),(0,0,0),0) is None
    assert observe(20)[0] is None
    for b in (.06,.12,.2):
        for k in range(41):
            left,right,yaw,p=scene(k,b)
            uv=project(p,left,yaw)
            other=project(p,right,yaw)
            assert isclose(uv[1],other[1],abs_tol=1e-8)
            assert isclose(dist(left,right),b,abs_tol=1e-10)
        count,rms,peak=metrics(evaluate(b))
        assert 0<count<41 and peak<1e-8
    assert metrics(evaluate(model="ignore_yaw"))[1]>100
    assert metrics(evaluate(disparity_bias=-200))==(0,None,None)
    print("PASS: panel bounds, valid projections, row alignment, pose and invalid disparity")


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


def grade():
    for b in (.06,.12,.2):
        for db,dy in ((0,0),(.5,0),(0,2),(-1,-2)):
            for k in (0,7,25,31,40):
                pair,_=observe(k,b)
                if pair is None:
                    continue
                reference=add(rotate(triangulate(pair,b,db),pair.yaw+dy),pair.center)
                got=estimate(pair,b,db,dy)
                hint="Frame "+str(k)+" · "
                if dy:
                    hint+="apply the yaw perturbation in degrees alongside the measured camera orientation."
                elif db:
                    hint+="use perturbed disparity in the camera frame before transforming the point."
                else:
                    hint+="rotate the 3D camera point first. The camera center is already in world coordinates."
                expect(got,reference,hint)
    pair=Pair(17,(.2,.04,-.1),0.,330.,230.,310.)
    expect(estimate(pair,.12),(.26,-.02,2.9),
           "Independent sample · the pair may come from another trajectory. Use all three center components.")
    print("PASS: independent poses, calibrated disparity and yaw perturbations")


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    p.add_argument("--baseline",type=float,default=.12,help="stereo baseline in metres")
    p.add_argument("--disparity-bias",type=float,default=0,help="added pixel bias")
    p.add_argument("--yaw-bias",type=float,default=0,help="camera-to-world yaw error in degrees")
    p.add_argument("--model",choices=("oracle_pose","ignore_yaw","student"),default="oracle_pose")
    p.add_argument("--export",help="new CSV path, existing files are preserved")
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    a=p.parse_args()
    if a.test or a.grade:
        check()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · estimate · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check estimate · {error}") from None
    else:
        rows=evaluate(a.baseline,a.disparity_bias,a.yaw_bias,a.model)
        print("valid / 41, RMS (mm), peak (mm)",*[round(v,5) if v is not None else None for v in metrics(rows)])
        print("unavailable frames",[r[0] for r in rows if r[-1] is None])
        if a.export:
            with open(a.export,"x",newline="") as out:
                writer=csv.writer(out)
                writer.writerow(("k","disparity_px","depth_m","x_m","y_m","z_m","error_mm"))
                writer.writerows(rows)
