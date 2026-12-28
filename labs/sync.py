"""Wrist or camera first? A synthetic, single-exposure pose interpolation lab.
Units are mm, ms, degrees. Quaternion convention is (w,x,y,z), active rotations.
python3 sync.py
python3 sync.py --delay 5 --bend 2
python3 sync.py --test
After editing short_arc(), try --grade and --student.
"""
from argparse import ArgumentParser
from math import acos, cos, sin, radians, dist, isfinite, hypot, sqrt

POINT=(0.,0.,1000.)


def add(a,b):
    return tuple(x+y for x,y in zip(a,b))


def sub(a,b):
    return tuple(x-y for x,y in zip(a,b))


def scale(k,a):
    return tuple(k*x for x in a)


def blend(a,b,t):
    return add(scale(1-t,a),scale(t,b))


def cross(a,b):
    x,y,z=a
    r,s,t=b
    return (y*t-z*s,z*r-x*t,x*s-y*r)


def rotate(q,p):
    """Apply an active unit quaternion without forming a matrix."""
    v=q[1:]
    twice=scale(2,cross(v,p))
    return add(add(p,scale(q[0],twice)),cross(v,twice))


def yaw(deg):
    a=radians(deg)/2
    return (cos(a),0.,sin(a),0.)


def center(s):
    return (-40+80*s,0.,0.)


def short_arc(a,b,s):
    """Interpolate two rotations at fraction s. Return a unit (w,x,y,z) tuple.

    a and b are real 4-tuples. Reject nonfinite entries or norms outside
    [1e-12,1e12], nonfinite s or s outside [0,1] with ValueError. Normalize
    both inputs. If abs(dot)<=1e-12 reject this half-turn, even at endpoints.
    Pick the sign of normalized b giving positive dot with normalized a.
    Return a sample along that shorter great circle, starting at normalized a.
    For corrected dot > 1-1e-10 use normalized linear interpolation.
    """
    raise NotImplementedError("Implement short_arc(a,b,s) in the student copy")


def capture(ms,turn,lever,bend):
    """One RGB-D measurement. The wrist moves from -turn/2 to +turn/2."""
    s=ms/200.
    angle=(s-.5)*turn+4*bend*s*(1-s)
    cam=add(center(s),rotate(yaw(angle),(lever,0,0)))
    p=rotate(yaw(-angle),sub(POINT,cam))
    assert p[2]>0 and abs(p[0]/p[2])<1.6
    # Focal length 300 px, principal column 480 px, row fixed at center.
    return 480+300*p[0]/p[2],p[2]


def reconstruct(pixel,depth,stamp,turn,lever,student=False):
    """Estimate using the two endpoint poses, mount and timestamp only."""
    if not 0<=stamp<=200:
        return None
    s=stamp/200.
    v=((pixel-480)*depth/300,0.,depth)
    arm=(lever,0.,0.)
    a,b=yaw(-turn/2),yaw(turn/2)
    q=short_arc(a,scale(-1,b),s) if student else yaw((s-.5)*turn)
    c0,c1=add(center(0),rotate(a,arm)),add(center(1),rotate(b,arm))
    w=add(center(s),rotate(q,arm))
    c=blend(c0,c1,s)
    n,h=(c0,a) if s<=.5 else (c1,b)
    return {"wrist":add(w,rotate(q,v)), "chord":add(c,rotate(q,v)),
            "nearest":add(n,rotate(h,v))}


def trial(ms=100,turn=90,lever=100,delay=0,bend=0,student=False):
    """Report base-frame offsets and norms only after making predictions."""
    if not (0<=ms<=200 and -90<=turn<=90 and 0<=lever<=150
            and -20<=delay<=20 and -8<=bend<=8):
        raise ValueError("Use the ranges in the worksheet")
    u,d=capture(ms,turn,lever,bend)
    rows=reconstruct(u,d,ms+delay,turn,lever,student)
    if rows is None:
        return None
    return {name:(p[0]-POINT[0],p[2]-POINT[2],dist(p,POINT)) for name,p in rows.items()}


def check():
    assert capture(100,90,100,0)==(450.,1000.)
    assert trial()["wrist"]==(0.,0.,0.)
    assert abs(trial()["chord"][0]+100*(1-sqrt(.5)))<1e-9
    assert trial(ms=1,delay=-2) is None
    assert trial(ms=200,delay=1) is None
    for ms in (0,200):
        for row in trial(ms,bend=6).values():
            assert row[2]<1e-8
    assert abs(trial(turn=0,delay=5)["wrist"][2]-2)<1e-10
    print("PASS midpoint, signed chord, bracket, endpoints and clock")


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
    a=(1.,0.,0.,0.)
    b=(.5,.5,.5,.5)
    expect(short_arc(a,scale(-3,a),.5),a,"Same rotation · correct sign before computing the angle.")
    expect(short_arc(scale(-2,a),b,.5),scale(-1/sqrt(3),(1.5,.5,.5,.5)),
           "Sign continuity · the starting quaternion fixes the representative.")
    r=sin(radians(15))/sqrt(3)
    expect(short_arc(a,scale(-4,b),.25),(cos(radians(15)),r,r,r),
           "Quarter step · normalized chords can agree at the midpoint but change angular velocity.")
    for s in (0,.3,.8,1):
        expect(short_arc(scale(3,yaw(170)),yaw(-170),s),yaw(170+20*s),
               "Wraparound · in this case the shorter turn crosses 180 degrees.")
        expect(short_arc(a,yaw(.0001),s),yaw(.0001*s),
               "Nearly aligned · use normalized blending for small angles.")
    for bad in (float("nan"),float("inf"),-1.,1.1):
        expect_invalid(short_arc,(a,b,bad),"Reject queries outside the closed interval.")
    for v in ((0.,0.,0.,0.),(0.,1.,0.,0.),(float("nan"),0.,0.,1.),
              (float("inf"),0.,0.,0.),scale(2e12,a),scale(1e-13,a)):
        for x,y in [(a,v),(v,a)]:
            expect_invalid(short_arc,(x,y,0.),"Check both norms and the half-turn ambiguity.")
    print("PASS short_arc, arbitrary axis, sign, quarter step, wrap, near identity and validation")


def main():
    p=ArgumentParser(description=__doc__)
    for key,value in [("ms",100),("turn",90),("lever",100),("delay",0),("bend",0)]:
        p.add_argument("--"+key,type=int,default=value)
    for key in ("test","grade","student"):
        p.add_argument("--"+key,action="store_true")
    a=p.parse_args()
    try:
        if a.test:
            return check()
        if a.grade:
            return grade()
        rows=trial(a.ms,a.turn,a.lever,a.delay,a.bend,a.student)
        u,d=capture(a.ms,a.turn,a.lever,a.bend)
        print(f"Column {u:.4f} px, depth {d:.4f} mm, lookup {a.ms+a.delay} ms")
        if rows is None:
            print("No bracket. No pose estimate.")
            return
        print("method     dx (mm)    dz (mm)   norm (mm)")
        for name,row in rows.items():
            print(f"{name:8}",*(f"{x:10.4f}" for x in row))
    except (AssertionError,NotImplementedError,ValueError) as err:
        p.error(str(err))


if __name__=="__main__":
    main()
