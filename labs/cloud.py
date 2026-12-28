"""Where did the trail come from? Accumulate measurements from moving cameras.

Python 3.9+, standard library only. The embedded samples come from the course
RGB-D bundle. Use --test, then try --mode slide and implement carry().
All lengths inside the coordinate transforms are in meters. Y points down.
"""
from argparse import ArgumentParser
from math import sqrt,sin,cos,pi,dist,isfinite
from base64 import b64decode
from functools import lru_cache
from typing import NamedTuple
import struct
import zlib

MODES = ("camera","world","slide","rigid")
SIZE = (.24,.18,.14)


class Sample(NamedTuple):
    frame: int
    u: int
    v: int
    color: int
    depth: int
    camera: tuple
    world: tuple


class Result(NamedTuple):
    count: int
    past: int
    rms: float
    peak: float
    outside: int


def add(p,q):
    return tuple(a+b for a,b in zip(p,q))


def sub(p,q):
    return tuple(a-b for a,b in zip(p,q))


def yaw(t,p):
    x,y,z=p
    c,s=cos(t),sin(t)
    return c*x+s*z,y,c*z-s*x


def base(k,p):
    """Given camera center and rotation Ry(yaw) Rx(pitch)."""
    t=k/10-1
    x,y,z=p
    a=-.145
    pitched=x,cos(a)*y-sin(a)*z,sin(a)*y+cos(a)*z
    return add(yaw(-.16*t,pitched),(.12*t,-.22,.035*cos(2*t)))


def pose(k,kind):
    """Known object center x,y,z followed by local-to-base yaw in radians."""
    t=k/10-1
    if kind==1:
        return .49*t,.04,1.66,.42*t
    if kind==2:
        return .046-.32*t,-.01,1.10,-.18+.2*t
    raise ValueError("Only the two moving objects have poses.")


def group(color):
    """The synthetic palette encodes room 0, orange part 1 and blue screen 2."""
    return 0 if color<4 else 1 if color<9 else 2


@lru_cache(maxsize=1)
def frames():
    # Each little-endian word stores optical depth in mm above a 4-bit color.
    raw=zlib.decompress(b64decode(CLIP))
    if len(raw)!=21*64*44*2:
        raise ValueError("Expected 21 complete subsampled frames.")
    records=[[] for k in range(21)]
    for i,(word,) in enumerate(struct.iter_unpack("<H",raw)):
        k,index=divmod(i,64*44)
        row,col=divmod(index,64)
        u,v=2*col+1,2*row+1
        depth,color=divmod(word,16)
        z=depth/1000
        point=(u-63.5)*z/118,(v-43.5)*z/118,z
        records[k].append(Sample(k,u,v,color,depth,point,base(k,point)))
    return tuple(tuple(row) for row in records)


def carry(point,old,new):
    """Carry one base-frame position with a rigid object from old to new.

    Inputs are a finite 3-vector and two finite (cx,cy,cz,yaw) poses.
    Return a tuple of three values in meters. Reject invalid shapes and
    nonfinite coordinates with ValueError. Use the yaw() convention above.
    """
    raise NotImplementedError("Implement carry(point, old, new).")


def shell_mm(point,k):
    """Distance to the nearest face, edge or corner of the current orange box."""
    obj=pose(k,1)
    local=yaw(-obj[3],sub(point,obj))
    d=[abs(x)-h for x,h in zip(local,SIZE)]
    if max(d)<=0:
        return -1000*max(d)
    return 1000*sqrt(sum(max(0,a)**2 for a in d))


def assemble(frame=20,history=11,mode="world",bias=0,period=0,part_only=False):
    """Yield (measurement, displayed point). Drift is measured in mm/frame.

    A zero period means no absolute pose fixes. Unregistered camera mode
    deliberately stacks all measurements at the true final camera pose.
    """
    if mode not in MODES or not 0<=frame<=20 or not 1<=history<=21:
        raise ValueError("Use frame 0..20 and history 1..21 with a named mode.")
    if not 0<=period<=20 or not 0<=bias<=5:
        raise ValueError("Use correction period 0..20 and drift 0..5.")
    for j in range(max(0,frame-history+1),frame+1):
        offset=bias*(j%period if period else j)/1000
        for obs in frames()[j]:
            kind=group(obs.color)
            if part_only and kind!=1:
                continue
            if mode=="camera":
                yield obs,base(frame,obs.camera)
                continue
            q=add(obs.world,(offset,0,0))
            if kind and mode in ("slide","rigid"):
                old,new=pose(j,kind),pose(frame,kind)
                if mode=="slide":
                    q=add(q,sub(new[:3],old[:3]))
                else:
                    q=carry(q,old,new)
            yield obs,q


def evaluate(points,frame):
    """Pool orange returns by sample. A blank score is distinct from zero."""
    errors=[]
    past=0
    for obs,p in points:
        if group(obs.color)!=1:
            continue
        past+=int(obs.frame<frame)
        errors.append(shell_mm(p,frame))
    if not errors:
        return Result(0,0,None,None,0)
    return Result(len(errors),past,sqrt(sum(x*x for x in errors)/len(errors)),
                  max(errors),sum(e>25 for e in errors))


def report(frame=20,history=11,mode="world",bias=0,period=0):
    return evaluate(assemble(frame,history,mode,bias,period,True),frame)


def project(point,k):
    """Project one displayed point through the true current camera."""
    t=k/10-1
    c=(.12*t,-.22,.035*cos(2*t))
    x,y,z=yaw(.16*t,sub(point,c))
    a=.145
    y,z=cos(a)*y-sin(a)*z,sin(a)*y+cos(a)*z
    if z<=0:
        return None
    return 63.5+118*x/z,43.5+118*y/z,1000*z


def inspect_pixel(frame,source,mode="rigid",pick="center",under="world",bias=0,period=0):
    """Select one old orange sample, transfer and compare with the nearest odd pixel."""
    if not 0<=source<=frame<=20 or pick not in ("center","worst"):
        raise ValueError("Choose an available source frame and a valid selection rule.")
    def choices(method):
        stack=assemble(frame,frame-source+1,method,bias,period,True)
        for obs,p in stack:
            if obs.frame!=source:
                break
            yield obs,p
    if pick=="center":
        old=pose(source,1)
        center=add(old[:3],yaw(old[3],(0,0,-.14)))
        sample=min((o for o in frames()[source] if group(o.color)==1),key=lambda o:dist(o.world,center))
    else:
        sample=max(choices(under),key=lambda pair:shell_mm(pair[1],frame))[0]
    xyz=next(p for o,p in choices(mode) if o==sample)
    output=dict(source=(sample.u,sample.v,sample.depth),base_m=xyz,
                shell_mm=shell_mm(xyz,frame),projection=project(xyz,frame),
                nearest=None,gap_mm=None,state="outside")
    if output["projection"] is None:
        return output
    u,v,z=output["projection"]
    if not (0<=u<128 and 0<=v<88):
        return output
    obs=frames()[frame][int(v//2)*64+int(u//2)]
    gap=obs.depth-z
    output.update(nearest=(obs.u,obs.v,obs.depth,group(obs.color)),gap_mm=gap,
                  state="nearer" if gap < -12 else "farther" if gap > 12 else "consistent")
    return output


def export_ply(path,points):
    """ASCII point cloud. Open a new file only after assembling the rows."""
    data=list(points)
    if not str(path).lower().endswith(".ply"):
        raise ValueError("Use a new filename ending in .ply.")
    with open(path,"x",encoding="ascii",newline="\n") as f:
        print("ply\nformat ascii 1.0\ncomment base coordinates in meters, y down",file=f)
        print("element vertex",len(data),file=f)
        for axis in ("x","y","z"):
            print("property float",axis,file=f)
        for field in ("red","green","blue","source_frame","surface"):
            print("property uchar",field,file=f)
        print("end_header",file=f)
        for obs,p in data:
            print(*(f"{x:.8f}" for x in p),*COLORS[obs.color],obs.frame,group(obs.color),file=f)


def check():
    assert len(frames())==21 and all(len(row)==2816 for row in frames())
    for k in (0,10,20):
        assert report(k,1).peak<1
        assert report(k,1,"slide")==report(k,1)
    assert abs(shell_mm(pose(10,1)[:3],10)-140)<1e-8
    assert abs(shell_mm((.27,.26,1.8),10)-50)<1e-8
    assert report(20,11,"world").rms>report(20,11,"slide").rms
    print("PASS 21 images, single frames, surface geometry and translation control")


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
    start=(1,2,3,0.)
    end=(5,6,7,pi/2)
    expect(carry((1,2,3),start,end),(5,6,7),"Center · carry the origin into the new pose.")
    expect(carry((2,2,3),start,end),(5,6,6),"Yaw sign · positive 90 degrees turns +x into −z.")
    expect(carry((5,6,6),end,start),(2,2,3),"Inverse · first undo the old rotation.")
    expect(carry((7.,8.,9.),end,end),(7,8,9),"A repeated pose is the identity.")
    for j,k in [(0,20),(11,7),(16,2),(3,3)]:
        a,b=pose(j,1),pose(k,1)
        for q in [(0,.01,-.14),(.24,.17,.09),(-.23,0,-.12)]:
            x=add(a[:3],yaw(a[3],q))
            y=add(b[:3],yaw(b[3],q))
            expect(carry(x,a,b),y,"Material point · preserve local coordinates across the two poses.")
    for v in [(),(0,0),(0,0,0,0),(1,2,float("nan")),(float("inf"),0,0)]:
        expect_invalid(carry,(v,start,end),"Reject malformed or nonfinite points.")
    for v in [(0,0,0),[0,0,0,float("inf")]]:
        expect_invalid(carry,((0,0,0),v,end),"Reject an invalid source pose.")
        expect_invalid(carry,((0,0,0),start,v),"Reject an invalid destination pose.")
    if report(20,21,"rigid").peak>=1:
        raise AssertionError("A clean rigid transfer should stay within the depth rounding bound.")
    print("PASS carry, yaw signs, inverse, local invariance and frame stack")


def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("--frame",type=int,default=20)
    p.add_argument("--history",type=int,default=11)
    p.add_argument("--mode",choices=MODES,default="world")
    p.add_argument("--bias",type=int,default=0)
    p.add_argument("--period",type=int,default=0)
    p.add_argument("--inspect",type=int,metavar="SOURCE")
    p.add_argument("--pick",choices=("worst","center"),default="worst")
    p.add_argument("--select-under",choices=MODES,default="world")
    p.add_argument("--part-only",action="store_true")
    p.add_argument("--export",metavar="NEW.ply")
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    a=p.parse_args()
    try:
        if a.test:
            return check()
        if a.grade:
            return grade()
        opts=a.frame,a.history,a.mode,a.bias,a.period
        result=report(*opts)
        print("Frame, history, mode, bias, period",*opts)
        print("Orange sample errors in mm. Outside means strictly over 25 mm from the shell.")
        print(result)
        if a.inspect is not None:
            if not max(0,a.frame-a.history+1)<=a.inspect<=a.frame:
                p.error("Choose a source frame in the active window.")
            print(inspect_pixel(a.frame,a.inspect,a.mode,a.pick,a.select_under,a.bias,a.period))
        if a.export:
            export_ply(a.export,assemble(*opts,part_only=a.part_only))
            print("Saved",a.export)
    except (NotImplementedError,AssertionError,ValueError,TypeError,OSError) as e:
        p.error(str(e))


# BEGIN CLIP
COLORS = ((209, 216, 211), (185, 199, 199), (188, 201, 207), (230, 237, 238), (166, 60, 23), (255, 184, 96), (230, 102, 43), (255, 247, 207), (165, 57, 16), (81, 180, 209), (44, 138, 173), (18, 74, 104), (127, 207, 224), (25, 107, 147))
CLIP = (
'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'
)
# END CLIP

if __name__=="__main__":
    main()
