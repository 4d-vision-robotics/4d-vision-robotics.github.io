"""Two frames, a moving target and a static explanation. Python 3.9+.
Use pixels, mm and degrees. No camera model is learned. Try --test, --dx 60
and --dx 16 --dy 20 --dz 400. Implement depth_interval for --grade and --fit.
For the independent square experiment run --patch --depth-mm 1500 --tilt 60.
Use --grade-patch after implementing patch_bounds.
"""
from argparse import ArgumentParser
from math import cos,sin,radians,hypot,sqrt,isclose,isfinite,inf,dist
from typing import NamedTuple

F=500.
CX=320.
CY=240.
SOURCE=(370.,265.)
Z0=2000.
EPS=1e-9


class Pair(NamedTuple):
    source: tuple
    target: tuple
    center: tuple
    yaw: float


class Evidence(NamedTuple):
    rectified: tuple
    line: tuple
    distance: float
    disparity: float
    cross: float
    candidate: float
    prediction: tuple
    residual: float


def turn(point,angle):
    """Active y rotation. Pass negative yaw to map world vectors to the camera."""
    x,y,z=point
    a=radians(angle)
    c,s=cos(a),sin(a)
    return c*x+s*z,y,c*z-s*x


def ray(pixel):
    u,v=pixel
    return (u-CX)/F,(v-CY)/F,1.


def project(point):
    x,y,z=point
    if not all(map(isfinite,point)) or z<=0:
        raise ValueError("need a finite point in front of the camera")
    return CX+F*x/z,CY+F*y/z


def center(baseline,heading):
    a=radians(heading)
    return baseline*cos(a),baseline*sin(a),0.


def image(point,c,yaw):
    return project(turn(tuple(a-b for a,b in zip(point,c)),-yaw))


def world(pixel,depth):
    return tuple(depth*d for d in ray(pixel))


def example(baseline=120.,heading=0.,yaw=0.,dx=60.,dy=0.,dz=0.):
    values=(baseline,heading,yaw,dx,dy,dz)
    if not all(map(isfinite,values)) or not (0<=baseline<=200 and abs(heading)<=180
            and abs(yaw)<=10 and abs(dx)<=240 and abs(dy)<=120 and abs(dz)<=400):
        raise ValueError("use baseline 0..200, |heading| ≤ 180, |yaw| ≤ 10, |dx| ≤ 240, |dy| ≤ 120 and |dz| ≤ 400")
    c=center(baseline,heading)
    p=world(SOURCE,Z0)
    q=tuple(a+b for a,b in zip(p,(dx,dy,dz)))
    return Pair(SOURCE,image(q,c,yaw),c,yaw)


def epiline(pair):
    """Line in actual second-image pixels, normalized to a unit normal."""
    t=turn(tuple(-x for x in pair.center),-pair.yaw)
    d=turn(ray(pair.source),-pair.yaw)
    i,j,k=t
    x,y,z=d
    a,b,c=j*z-k*y,k*x-i*z,i*y-j*x
    length=hypot(a,b)
    if length==0:
        return None
    return a/length,b/length,(F*c-CX*a-CY*b)/length


def evidence(pair,depth=Z0):
    if not isfinite(depth) or depth<=0 or pair.center[2]!=0:
        raise ValueError("need a positive reference depth and lateral baseline")
    line=epiline(pair)
    u,v=pair.target
    err=None if line is None else abs(line[0]*u+line[1]*v+line[2])
    rect=project(turn(ray(pair.target),pair.yaw))
    bu,bv,_=pair.center
    B=hypot(bu,bv)
    h,k=(bu/B,bv/B) if B else (1.,0.)
    du,dv=(a-b for a,b in zip(pair.source,rect))
    disparity=h*du+k*dv
    cross=k*du-h*dv
    predicted=image(world(pair.source,depth),pair.center,pair.yaw)
    candidate=F*B/disparity if B>0 and disparity>EPS else None
    return Evidence(rect,line,err,disparity,cross,candidate,predicted,dist(predicted,pair.target))


def rect_error(pair,depth):
    if not isfinite(depth) or depth<=0:
        raise ValueError("positive finite depth required")
    p=world(pair.source,depth)
    expected=image(p,pair.center,0.)
    measured=project(turn(ray(pair.target),pair.yaw))
    return dist(expected,measured)


def witness(fraction=.2,spacing=120.):
    """Two simultaneous views of a displacement parallel to the ray of A.
    spacing is a component in mm. A and W are sqrt(2)*spacing mm apart.
    Return world travel and static-prediction residual vectors at A and W.
    """
    if not isfinite(fraction) or not isfinite(spacing) or not -.2<=fraction<=.2 or not 0<=spacing<=120:
        raise ValueError("use fraction within ±0.2 and spacing 0..120 mm")
    a=(120.,0.,0.)
    w=(120.-spacing,spacing,0.)
    p=world(SOURCE,Z0)
    q=tuple(x+fraction*(x-y) for x,y in zip(p,a))
    def difference(c):
        return tuple(v-u for u,v in zip(image(p,c,0),image(q,c,0)))
    return dist(p,q),difference(a),difference(w)


def depth_interval(delta,cross,baseline,tolerance):
    """Bounds (near_mm, far_mm) of all positive static depths within a
    rectified Euclidean pixel tolerance. Return None for an empty set.
    Use inf for an unbounded upper end. At zero baseline the valid set
    contains either all positive depths (0., inf) or none. Zero is excluded.
    Inputs must be finite and baseline and tolerance nonnegative.
    See the lab for the exact EPS rules around zero disparity and tangency.
    """
    raise NotImplementedError("Implement depth_interval(delta, cross, baseline, tolerance)")


def check():
    base=example()
    a=evidence(base)
    assert a.distance==0 and a.candidate==4000 and a.residual==15
    assert rect_error(base,4000.)==0
    for heading in (-90,0,30,90):
        for yaw in (-10,0,10):
            pair=example(120,heading,yaw,dx=0)
            v=evidence(pair)
            assert v.distance<1e-9 and abs(v.cross)<1e-9 and abs(v.candidate-Z0)<1e-8
            assert rect_error(pair,Z0)<1e-10
    invisible=evidence(example(dx=16,dy=20,dz=400))
    assert isclose(invisible.residual,0.,abs_tol=EPS)
    assert evidence(example(baseline=0)).line is None
    assert evidence(example(dx=140)).candidate is None
    travel,a,w=witness()
    assert isclose(travel,hypot(16,20,400)) and a==(0.,0.) and w==(-5.,5.)
    print("PASS static geometry, collinear motion, ray ambiguity, pure rotation and signed disparity")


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
    test=depth_interval
    expect(test(15,0,120,1),(3750.,60000/14),"Invert both positive endpoints and order by depth.")
    expect(test(15,-3,120,5),(60000/19,60000/11),"Spend the perpendicular error before using the remaining radius.")
    expect(test(15,1,120,1),(4000.,4000.),"Keep a valid tangent as a singleton.")
    expect(test(15,1+EPS/2,120,1),(4000.,4000.),"Tolerate floating-point tangency and clamp the radius.")
    expect(test(15,-1.01,120,1),None,"Reject a perpendicular miss of either sign.")
    expect(test(-1,0,120,1),None,"A point at infinity alone is not a finite positive depth.")
    expect(test(-1,0,120,3),(30000.,inf),"A negative central disparity can still admit positive disparity.")
    expect(test(0,0,120,0),None,"An exact zero disparity cannot supply positive finite depth.")
    expect(test(0,0,120,1),(60000.,inf),"An arbitrarily distant point may pass a nonzero tolerance.")
    expect(test(3,-4,0,5),(0.,inf),"With no translation compare the whole displacement.")
    expect(test(3,-4,0,4),None,"Pure rotation can contradict a static ray.")
    for bad in [(1,2,-1,3),(1,0,12,-1),(inf,0,1,1),(0,float("nan"),1,2),(0,0,inf,0),(0,0,0,inf)]:
        expect_invalid(test,bad,"Reject non-finite inputs and invalid physical limits.")
    print("PASS finite intervals, boundary contact, sign, unbounded depths and zero translation")


def patch_measure(depth=1500.,angle=60.,size=100.,kick=0.):
    """Return observed left and right heights and width, all in pixels.
    size is the side length as a percent of the 200 mm reference.
    kick changes only the measured height of the right edge.
    """
    if not (1200<=depth<=3000 and -60<=angle<=60 and 80<=size<=120 and -6<=kick<=6):
        raise ValueError("depth 1200..3000 mm, angle -60..60 deg, size 80..120 percent, kick -6..6 px")
    # The nominal half side is 100 mm, so size also equals the new half side in mm.
    edges=[]
    for x in (-size,size):
        endpoints=[]
        for y in (-size,size):
            X,Y,Z=turn((x,y,0),angle)
            endpoints.append(project((X,Y,depth+Z)))
        (uo,vo),(ub,vb)=endpoints
        edges.append((uo,vb-vo))
    return edges[0][1],edges[1][1]+kick,edges[1][0]-edges[0][0]


def patch_read(left,right,width):
    """Return area ratio, area-based depth, Z/s, apparent sine and cosine."""
    if not all(isfinite(x) and x>0 for x in (left,right,width)):
        raise ValueError("need three positive image lengths")
    area=width*(left+right)/2
    ratio=area/(F*200/Z0)**2
    return (ratio,Z0/sqrt(ratio),100*F*(1/left+1/right),
            F*(1/left-1/right),2*width/(left+right))


def patch_inputs(left,right,budget):
    if not (all(isfinite(v) for v in (left,right,budget)) and 0<=budget<min(left,right)):
        raise ValueError("height intervals must stay finite and strictly positive")


def patch_control(left,right,budget=0.,rigid=False):
    """Reference geometry. Intersect the box with two diagonal boundaries.
    The fitting data are heights only. Width is reserved for a check.
    """
    patch_inputs(left,right,budget)
    bound=200*sin(radians(60))
    scale=200*F
    (a,b),(c,d)=[(scale/(v+budget),scale/(v-budget)) for v in (left,right)]
    corners=[(a,c),(b,c),(b,d),(a,d)]
    candidates=list(corners)
    for (x,y),(u,v) in zip(corners,corners[1:]+corners[:1]):
        den=(u-x)-(v-y)
        if abs(den)<1e-12:
            continue
        for k in (-bound,bound):
            t=(k-x+y)/den
            if -1e-10<=t<=1+1e-10:
                candidates.append((x+t*(u-x),y+t*(v-y)))
    values=[(x+y)/2 for x,y in candidates if abs(x-y)<=bound+1e-9]
    if not values:
        return None
    return (min(values),max(values)) if rigid else (.8*min(values),1.2*max(values))


def patch_bounds(left,right,budget=0.,rigid=False):
    """Return tight Z bounds in mm from measured heights, or None if empty.
    A measured height h admits [h-budget,h+budget] in px, independently.
    Only |yaw| <= 60 degrees is known. Use s=1 if rigid else [0.8,1.2].
    Call patch_inputs first. Do not use width or simulator control settings.
    """
    raise NotImplementedError("Implement patch_bounds for the two-height experiment")


def grade_patch():
    test=patch_bounds
    expect(test(50,50,0,True),(2000,2000),"A 50 px side with no yaw")
    expect(test(50,50,0,False),(1600,2400),"Allow both size endpoints")
    expect(test(50,50,1,True),(100000/51,100000/49),"Invert each positive height interval")
    expect(test(50,60,0,False),None,"The allowed tilt cannot produce this height difference")
    for args in [(50,50,-1),(0,8,0),(1,2,1),(50,inf,0),(50,50,float("nan"))]:
        expect_invalid(test,args,"Reject invalid height bounds")
    for z,theta,scale,kick,budget in [(1500,60,100,0,0),(1750,30,100,0,1),
            (2100,-60,120,.5,1),(2400,60,110,1,1),(2000,0,100,5,1)]:
        a,b,_=patch_measure(z,theta,scale,kick)
        for rigid in (True,False):
            answer=patch_control(a,b,budget,rigid)
            for l,r in ((a,b),(b,a)):
                expect(test(l,r,budget,rigid),answer,
                       f"Check both boundaries and left-right symmetry at {(l,r,budget,rigid)}")
    print("PASS reciprocal heights, clipped bounds, empty cases and yaw reversal")


def main():
    p=ArgumentParser(description=__doc__)
    for k,v in dict(baseline=120.,heading=0.,yaw=0.,dx=60.,dy=0.,dz=0.,tolerance=1.).items():
        p.add_argument("--"+k,type=float,default=v)
    p.add_argument("--witness",type=float,help="separate synchronized camera experiment with fractional ray change")
    p.add_argument("--spacing",type=float,default=120.,help="witness offset component in mm")
    for k in ("test","grade","fit"):
        p.add_argument("--"+k,action="store_true")
    p.add_argument("--patch",action="store_true",help="project a square and estimate its motion")
    p.add_argument("--depth-mm",type=float,default=1500)
    p.add_argument("--tilt",type=float,default=60,help="square yaw in degrees")
    p.add_argument("--size",type=float,default=100,help="side as a percent of its initial size")
    p.add_argument("--kick",type=float,default=0,help="height perturbation in px")
    p.add_argument("--budget",type=float,default=0,help="allowed error per measured height, px")
    p.add_argument("--rigid",action="store_true",help="assume the square kept its physical size")
    p.add_argument("--grade-patch",action="store_true",help="check and run your interval function")
    opt=p.parse_args()
    if opt.patch or opt.grade_patch:
        if opt.grade_patch:
            grade_patch()
        dims=patch_measure(opt.depth_mm,opt.tilt,opt.size,opt.kick)
        measures=patch_read(*dims)
        bounds=(patch_bounds if opt.grade_patch else patch_control)(*dims[:2],opt.budget,opt.rigid)
        def columns(vals):
            return " ".join(f"{x:.6f}" for x in vals)
        print("Left, right, width (px)",columns(dims))
        print("Area ratio, area depth (mm), Z/s (mm), sine, cosine",columns(measures))
        print("Height-only Z bounds (mm)",columns(bounds) if bounds else "empty")
        return
    if opt.test:return check()
    if opt.grade:return grade()
    if opt.witness is not None:
        length,a,w=witness(opt.witness,opt.spacing)
        print("Travel (mm)",round(length,6))
        print("Camera A residual (px)",*(round(x,6) for x in a))
        print("Camera W residual (px)",*(round(x,6) for x in w))
        print("W norm (px)",round(hypot(*w),6))
        return
    if not isfinite(opt.tolerance) or opt.tolerance<0:
        raise ValueError("use a finite nonnegative tolerance")
    pair=example(opt.baseline,opt.heading,opt.yaw,opt.dx,opt.dy,opt.dz)
    a=evidence(pair)
    def fmt(x):
        return "unavailable" if x is None else round(0. if abs(x)<EPS else x,6)
    print("Observed target (px)",*map(fmt,pair.target))
    print("Rectified target (px)",*map(fmt,a.rectified))
    print("Line distance (px)",fmt(a.distance))
    print("Rectified disparity and cross (px)",fmt(a.disparity),fmt(a.cross))
    print("Along-line candidate (mm)",fmt(a.candidate))
    print("Known-depth residual (px)",fmt(a.residual))
    print("Rectified errors at 2 m and 4 m (px)",fmt(rect_error(pair,2000)),fmt(rect_error(pair,4000)))
    if opt.fit:
        ab=depth_interval(a.disparity,a.cross,opt.baseline,opt.tolerance)
        print("Feasible static depth (mm)",tuple(map(fmt,ab)) if ab is not None else "empty")


if __name__=="__main__":
    try:main()
    except (ValueError,AssertionError,NotImplementedError) as exc:
        raise SystemExit(str(exc)) from None
