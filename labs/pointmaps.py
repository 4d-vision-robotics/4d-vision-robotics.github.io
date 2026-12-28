"""Pointmaps through time | Standard-library extension to lessons 2 and 3.

Coordinates: integer pixel centers, x right, y down, z forward.
This is a geometric simulator with oracle material IDs, not a learned tracker.
Run python3 pointmaps.py --help. Distances in metres, time in seconds.
"""
import argparse
import csv
from math import dist, isclose
from typing import NamedTuple

WIDTH, HEIGHT, F = 96, 64, 80.0
CX, CY = (WIDTH - 1)/2, (HEIGHT - 1)/2
NEAR, FAR = 2.0, 4.0
CARD_WIDTH, CARD_HEIGHT = 0.6, 0.5


class SurfacePoint(NamedTuple):
    surface: str
    local_x: float
    local_y: float


class Row(NamedTuple):
    u: int
    v: int
    surface: str
    source: tuple
    tracked: tuple
    landing: tuple
    state: str
    fixed_pixel: tuple
    predicted_static: tuple


def card_center(t, travel):
    return -.45 + travel*t


def on_card(x, y, t, travel):
    return (abs(x-card_center(t,travel)) <= CARD_WIDTH/2 + 1e-12 and
            abs(y) <= CARD_HEIGHT/2 + 1e-12)


def surface_at(u,v,t,camera=.4,travel=.9):
    """Intersect a camera ray with the near rectangle, otherwise the far wall."""
    if not (-.5 <= u < WIDTH-.5 and -.5 <= v < HEIGHT-.5):
        return None
    sx,sy=(u-CX)/F,(v-CY)/F
    x,y=camera*t+sx*NEAR,sy*NEAR
    if on_card(x,y,t,travel):
        return SurfacePoint("card", x-card_center(t,travel), y)
    return SurfacePoint("wall",camera*t+sx*FAR,sy*FAR)


def position(point,t,travel=.9):
    """Maintain the material identity while varying the evaluation time."""
    if point.surface=="card":
        return (point.local_x+card_center(t,travel),point.local_y,NEAR)
    return (point.local_x,point.local_y,FAR)


def project(p,t,camera=.4):
    x,y,z=p
    if z<=0:
        raise ValueError("positive optical depth required")
    return CX+F*(x-camera*t)/z, CY+F*y/z


def observation(u,v,t,camera=.4,travel=.9):
    """Test geometry and correspondence at one source pixel."""
    point=surface_at(u,v,0,camera,travel)
    if point is None:
        raise ValueError("source lies outside the sensor")
    start=position(point,0,travel)
    target=position(point,t,travel)
    landing=project(target,t,camera)
    front=surface_at(*landing,t,camera,travel)
    if front is None:
        state="outside"
    elif position(front,t,travel)[2] < target[2]-1e-9:
        state="occluded"
    else:
        state="visible"
    fixed=position(surface_at(u,v,t,camera,travel),t,travel)
    return Row(u,v,point.surface,start,target,landing,state,fixed,project(start,t,camera))


def grid(t,camera=.4,travel=.9):
    for v in range(HEIGHT):
        for u in range(WIDTH):
            yield observation(u,v,t,camera,travel)


def summarize(rows):
    """Baseline scores only visible queries. Never score an empty set as zero."""
    counts={"visible":0,"occluded":0,"outside":0}
    total=0.
    for row in rows:
        counts[row.state]+=1
        if row.state=="visible":
            total+=dist(row.tracked,row.fixed_pixel)
    n=counts["visible"]
    return counts,total/n if n else None


def evaluate_static(rows):
    """Group visible queries by source surface.

    For each surface return (count, mean 3D endpoint error in metres,
    mean 2D flow residual magnitude in px) for the frozen-world baseline.
    Use the source 3D point and predicted_static projection as the estimates.
    When a group has no valid rows use (0, None, None). Accept one-shot iterators.
    """
    raise NotImplementedError("Filter by state and accumulate two norms per surface")


def check():
    row=observation(30,31,1)
    assert row.surface=="card" and row.state=="visible"
    assert isclose(row.tracked[0]-row.source[0],.9)
    assert isclose(row.landing[0]-row.u,20.)
    assert isclose(row.predicted_static[0]-row.u,-16.)
    assert row.fixed_pixel[2]==FAR
    assert observation(56,31,1).state=="occluded"
    assert observation(0,31,1).state=="outside"
    counts,mean=summarize(grid(0))
    assert counts=={"visible":WIDTH*HEIGHT,"occluded":0,"outside":0}
    assert mean<1e-12
    for t,camera,travel in ((1,.4,.9),(.6,-.15,.8),(.25,0,0)):
        for r in grid(t,camera,travel):
            if r.state=="visible":
                q=surface_at(*r.landing,t,camera,travel)
                assert dist(position(q,t,travel),r.tracked)<1e-9
    print("PASS: source indexing, static flow, occlusion, image bounds and subpixel visibility")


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
    empty={"card":(0,None,None),"wall":(0,None,None)}
    expect(evaluate_static(iter([])),empty,
           "No queries · keep both group labels. A missing mean is not a measured zero.")
    hidden=[observation(56,31,1),observation(0,31,1)]
    expect(evaluate_static(iter(hidden)),empty,
           "Support · exclude both occluded and out-of-view source queries.")
    card=observation(30,31,1)
    expect(evaluate_static(iter([card])),{"card":(1,.9,36.),"wall":(0,None,None)},
           "Card · use the material displacement in meters and the frozen projection in pixels.")
    custom=card._replace(tracked=tuple(v+d for v,d in zip(card.source,(.03,.04,0.))),
                        predicted_static=(10.,11.),landing=(13.,15.))
    expect(evaluate_static(iter([custom])),{"card":(1,.05,5.),"wall":(0,None,None)},
           "Endpoint norm · include both image axes and all three world axes.")
    custom=card._replace(tracked=(card.source[0],card.source[1],card.source[2]+.2))
    expect(evaluate_static(iter([card,custom])),{"card":(2,.55,36.),"wall":(0,None,None)},
           "Mean distance · average individual Euclidean norms and retain the depth component.")
    for t,camera,travel in ((1,.4,.9),(.6,-.15,.8),(.25,0,0),(1,.4,.4)):
        rows=list(grid(t,camera,travel))
        results=evaluate_static(iter(rows))
        expected={}
        for name in ("card","wall"):
            count=sum(r.surface==name and r.state=="visible" for r in rows)
            displacement=abs(travel*t) if name=="card" else 0.
            expected[name]=(count,displacement,displacement*F/NEAR)
        expect(results,expected,
               "Compare the two surfaces on their own support and check camera-motion cancellation.")
    print("PASS: support, empty groups, full-dimensional errors and camera cancellation")


def export(rows,path):
    with open(path,"x",newline="") as f:
        out=csv.writer(f)
        out.writerow(["u","v","surface","state","source_x","source_y","source_z",
                      "track_x","track_y","track_z","landing_u","landing_v",
                      "fixed_x","fixed_y","fixed_z","static_u","static_v"])
        for r in rows:
            out.writerow([r.u,r.v,r.surface,r.state,*r.source,*r.tracked,*r.landing,
                          *r.fixed_pixel,*r.predicted_static])


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--time",type=float,default=1,help="target time in [0,1]")
    p.add_argument("--camera",type=float,default=.4,help="camera velocity in m/s")
    p.add_argument("--travel",type=float,default=.9,help="card velocity in m/s")
    p.add_argument("--pixel",nargs=2,type=int,default=(30,31),metavar=("U","V"))
    p.add_argument("--export",help="create a new per-query CSV")
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--groups",action="store_true")
    a=p.parse_args()
    if not (0<=a.time<=1 and -.4<=a.camera<=.4 and 0<=a.travel<=1.2):
        p.error("time must be 0..1, camera −0.4..0.4, travel 0..1.2")
    if a.test or a.grade:
        check()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · evaluate_static · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check evaluate_static · {error}") from None
    else:
        rows=list(grid(a.time,a.camera,a.travel))
        print(observation(*a.pixel,a.time,a.camera,a.travel))
        print("Counts and fixed-pixel mean visible error (m)",summarize(rows))
        if a.groups:
            print(evaluate_static(iter(rows)))
        if a.export:
            export(rows,a.export)
