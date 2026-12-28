"""Two planes and a moving wrist. A bridge between lessons 01 and 02.

Use Python 3.9+ without external packages. Run --test before editing solve_lens.
The measurements come from the accompanying synthetic RGB-D clip. Pose rows
give the camera center in meters, yaw and pitch in radians. Tracks are known
synthetic correspondences rounded to 1/16 pixel, with occlusions omitted.
"""
from argparse import ArgumentParser
from math import cos,sin,isfinite,sqrt,hypot,dist,radians
import csv

CX,CY = 63.5,43.5
NAMES = ["upper wall","table","lower wall","orange center","orange edge","blue screen"]
MODES = ("mixed","table","wall","row")

# Reference measurements begin
DATA = {'poses': [[-0.12, -0.22, -0.014565139279149986, 0.16, -0.145],
           [-0.108, -0.22, -0.007952073314258049, 0.14400000000000002, -0.145],
           [-0.096, -0.22, -0.0010219832805451086, 0.128, -0.145],
           [-0.08399999999999999, -0.22, 0.005948850001508437, 0.11199999999999999, -0.145],
           [-0.072, -0.22, 0.012682521406683578, 0.096, -0.145],
           [-0.06, -0.22, 0.018910580705384893, 0.08, -0.145],
           [-0.048, -0.22, 0.02438473482715079, 0.064, -0.145],
           [-0.036000000000000004, -0.22, 0.02888674652183874, 0.04800000000000001, -0.145],
           [-0.023999999999999994, -0.22, 0.03223713479010098, 0.031999999999999994, -0.145],
           [-0.011999999999999997, -0.22, 0.03430233022444346, 0.015999999999999997, -0.145],
           [0.0, -0.22, 0.035, -0.0, -0.145],
           [0.01200000000000001, -0.22, 0.03430233022444346, -0.016000000000000014, -0.145],
           [0.023999999999999994, -0.22, 0.03223713479010098, -0.031999999999999994, -0.145],
           [0.036000000000000004, -0.22, 0.02888674652183874, -0.04800000000000001, -0.145],
           [0.04799999999999999, -0.22, 0.024384734827150794, -0.06399999999999999, -0.145],
           [0.06, -0.22, 0.018910580705384893, -0.08, -0.145],
           [0.07200000000000001, -0.22, 0.012682521406683571, -0.09600000000000002, -0.145],
           [0.08399999999999999, -0.22, 0.005948850001508437, -0.11199999999999999, -0.145],
           [0.096, -0.22, -0.0010219832805451086, -0.128, -0.145],
           [0.10799999999999998, -0.22, -0.007952073314258042, -0.144, -0.145],
           [0.12, -0.22, -0.014565139279149986, -0.16, -0.145]],
 'tiles': [[0, 8, 6, 2474, 'wall'],
           [0, 24, 6, 2524, 'wall'],
           [0, 40, 6, 2576, 'wall'],
           [0, 56, 6, 2630, 'wall'],
           [0, 72, 6, 2686, 'wall'],
           [0, 88, 6, 2744, 'wall'],
           [0, 104, 6, 2806, 'wall'],
           [0, 120, 6, 2870, 'wall'],
           [0, 8, 20, 2513, 'wall'],
           [0, 24, 20, 2564, 'wall'],
           [0, 40, 20, 2618, 'wall'],
           [0, 56, 20, 2673, 'wall'],
           [0, 72, 20, 2732, 'wall'],
           [0, 88, 20, 2792, 'wall'],
           [0, 104, 20, 2856, 'wall'],
           [0, 120, 20, 2922, 'wall'],
           [0, 8, 76, 1055, 'table'],
           [0, 24, 76, 1055, 'table'],
           [0, 40, 76, 1055, 'table'],
           [0, 56, 76, 1055, 'table'],
           [0, 72, 76, 1055, 'table'],
           [0, 88, 76, 1055, 'table'],
           [0, 104, 76, 1055, 'table'],
           [0, 120, 76, 1055, 'table'],
           [0, 8, 84, 909, 'table'],
           [0, 24, 84, 909, 'table'],
           [0, 40, 84, 909, 'table'],
           [0, 56, 84, 909, 'table'],
           [0, 72, 84, 909, 'table'],
           [0, 88, 84, 909, 'table'],
           [0, 104, 84, 909, 'table'],
           [0, 120, 84, 909, 'table'],
           [20, 8, 6, 2866, 'wall'],
           [20, 24, 6, 2802, 'wall'],
           [20, 40, 6, 2741, 'wall'],
           [20, 56, 6, 2682, 'wall'],
           [20, 72, 6, 2626, 'wall'],
           [20, 88, 6, 2572, 'wall'],
           [20, 104, 6, 2521, 'wall'],
           [20, 120, 6, 2471, 'wall'],
           [20, 8, 20, 2918, 'wall'],
           [20, 24, 20, 2852, 'wall'],
           [20, 40, 20, 2788, 'wall'],
           [20, 56, 20, 2728, 'wall'],
           [20, 72, 20, 2670, 'wall'],
           [20, 88, 20, 2614, 'wall'],
           [20, 104, 20, 2561, 'wall'],
           [20, 120, 20, 2510, 'wall'],
           [20, 8, 76, 1055, 'table'],
           [20, 24, 76, 1055, 'table'],
           [20, 40, 76, 1055, 'table'],
           [20, 56, 76, 1055, 'table'],
           [20, 72, 76, 1055, 'table'],
           [20, 88, 76, 1055, 'table'],
           [20, 104, 76, 1055, 'table'],
           [20, 120, 76, 1055, 'table'],
           [20, 8, 84, 909, 'table'],
           [20, 24, 84, 909, 'table'],
           [20, 40, 84, 909, 'table'],
           [20, 56, 84, 909, 'table'],
           [20, 72, 84, 909, 'table'],
           [20, 88, 84, 909, 'table'],
           [20, 104, 84, 909, 'table'],
           [20, 120, 84, 909, 'table']],
 'tracks': [[63,
             10,
             2666,
             [[63.0, 10.0],
              [64.4375, 9.9375],
              [65.9375, 9.875],
              [67.375, 9.8125],
              [68.875, 9.75],
              [70.3125, 9.6875],
              [71.75, 9.6875],
              [73.1875, 9.625],
              [74.625, 9.5625],
              [76.0625, 9.5],
              [77.5, 9.5],
              [78.9375, 9.4375],
              [80.375, 9.4375],
              [81.75, 9.4375],
              [83.1875, 9.4375],
              [84.625, 9.375],
              [86.0625, 9.375],
              [87.4375, 9.375],
              [88.9375, 9.375],
              [90.375, 9.375],
              [91.8125, 9.375]]],
            [61,
             79,
             995,
             [[61.0, 79.0],
              [61.5, 79.4375],
              [61.9375, 79.875],
              [62.375, 80.3125],
              [62.75, 80.75],
              [63.125, 81.125],
              [63.5, 81.5],
              [63.8125, 81.8125],
              [64.125, 82.0625],
              [64.375, 82.1875],
              [64.625, 82.25],
              [64.9375, 82.1875],
              [65.1875, 82.0625],
              [65.5, 81.875],
              [65.8125, 81.5625],
              [66.125, 81.25],
              [66.5, 80.875],
              [66.875, 80.4375],
              [67.25, 80.0],
              [67.6875, 79.5625],
              [68.1875, 79.125]]],
            [56,
             27,
             2696,
             [[56.0, 27.0],
              [57.4375, 27.0],
              [58.8125, 27.0],
              [60.25, 27.0],
              [61.625, 27.0],
              [63.0625, 27.0],
              [64.4375, 27.0],
              None,
              None,
              None,
              None,
              None,
              None,
              [74.0625, 27.0],
              [75.4375, 27.0],
              [76.8125, 27.0],
              [78.25, 27.0],
              [79.625, 27.0],
              [81.0, 27.0],
              [82.4375, 27.0],
              [83.8125, 27.0]]],
            [20,
             47,
             1501,
             [[20.0, 47.0],
              [24.5625, 46.9375],
              [29.0, 46.875],
              [33.4375, 46.875],
              [37.8125, 46.875],
              [42.125, 46.875],
              [46.5, 46.875],
              [50.8125, 46.875],
              [55.125, 46.875],
              None,
              None,
              None,
              None,
              [76.625, 46.875],
              [80.9375, 46.875],
              [85.25, 46.875],
              [89.625, 46.875],
              [94.0, 46.9375],
              [98.375, 46.9375],
              [102.875, 47.0],
              [107.4375, 47.0625]]],
            [32,
             37,
             1570,
             [[32.0, 37.0],
              [36.5625, 37.0],
              [41.0, 37.0625],
              [45.5, 37.125],
              [49.9375, 37.1875],
              [54.3125, 37.25],
              [58.75, 37.3125],
              None,
              None,
              None,
              None,
              [80.8125, 37.625],
              [85.25, 37.75],
              [89.75, 37.8125],
              [94.1875, 37.875],
              [98.75, 37.9375],
              [103.25, 38.0],
              [107.875, 38.0625],
              [112.5, 38.1875],
              [117.25, 38.25],
              [122.0625, 38.375]]],
            [94,
             45,
             1099,
             [[94.0, 45.0],
              [91.5, 45.3125],
              [88.875, 45.5625],
              [86.125, 45.875],
              [83.1875, 46.125],
              [80.125, 46.3125],
              [76.875, 46.5625],
              [73.5625, 46.6875],
              [70.0625, 46.8125],
              [66.625, 46.875],
              [63.0625, 46.875],
              [59.5625, 46.8125],
              [56.125, 46.6875],
              [52.75, 46.5625],
              [49.5, 46.375],
              [46.375, 46.125],
              [43.4375, 45.875],
              [40.6875, 45.5625],
              [38.0625, 45.3125],
              [35.625, 45.0],
              [33.3125, 44.6875]]]]}
# Reference measurements end


def forward(d,pose):
    """Camera axes to base axes by Ry(yaw) Rx(pitch)."""
    x,y,z=d
    a,b=pose[3:]
    yp,zp=y*cos(b)-z*sin(b),y*sin(b)+z*cos(b)
    return x*cos(a)+zp*sin(a),yp,-x*sin(a)+zp*cos(a)


def inverse(d,pose):
    x,y,z=d
    a,b=pose[3:]
    xp,zp=x*cos(a)-z*sin(a),x*sin(a)+z*cos(a)
    return xp,y*cos(b)+zp*sin(b),-y*sin(b)+zp*cos(b)


def lift(u,v,z,pose,f):
    if not all(isfinite(x) and x>0 for x in (z,f)):
        raise ValueError("positive depth and focal length required")
    rotated=forward(((u-CX)*z/f,(v-CY)*z/f,z),pose)
    return tuple(a+b for a,b in zip(rotated,pose[:3]))


def project(point,pose,f):
    x,y,z=inverse(tuple(a-b for a,b in zip(point,pose[:3])),pose)
    if z<=0:
        raise ValueError("point behind camera")
    return CX+f*x/z,CY+f*y/z


def selected(k=0,mode="mixed"):
    if k not in (0,20) or mode not in MODES:
        raise ValueError("choose a survey frame and a valid plane set")
    return [r for r in DATA["tiles"] if r[0]==k and
            (mode=="mixed" or r[4]==mode or (mode=="row" and r[2]==84))]


def equations(tiles,gain=1.,survey=0.):
    """Return A, B, h satisfying A*s + B*g ≈ h, where g = 100*s/f.

    gain scales depth readings in both frames. survey is the signed table
    height error in mm used to build training constraints only.
    """
    if not isfinite(gain) or gain<=0 or not isfinite(survey):
        raise ValueError("invalid gain or survey shift")
    result=[]
    for k,u,v,mm,surface in tiles:
        pose=DATA["poses"][k]
        z=gain*mm/1000
        n,h=(1,.22+survey/1000) if surface=="table" else (2,2.7)
        a=z*forward((0,0,1),pose)[n]
        b=z*forward(((u-CX)/100,(v-CY)/100,0),pose)[n]
        result.append((a,b,h-pose[n]))
    return result


def rms(rows,lens):
    s,f=lens
    return 1000*sqrt(sum((a*s+b*100*s/f-h)**2 for a,b,h in rows)/len(rows))


def motion(track,k,lens=(1.,118.),gain=1.):
    """Only visible, matched target pixels have a residual."""
    scale,f=lens
    u,v,mm,obs=DATA["tracks"][track]
    point=lift(u,v,mm*gain*scale/1000,DATA["poses"][0],f)
    xy=project(point,DATA["poses"][k],f)
    if obs[k] is None:
        return xy,None,None
    residual=tuple(x-y for x,y in zip(obs[k],xy))
    return xy,residual,hypot(*residual)


def audit(lens,gain=1.,threshold=1.):
    """Freeze predictions, then score against three stationary and three moving tracks."""
    if not isfinite(threshold) or threshold<0:
        raise ValueError("threshold must be nonnegative")
    counts=dict(static_alarm=0,static_quiet=0,moving_hit=0,moving_miss=0,missing=0)
    for track in range(6):
        for k in range(1,21):
            _,_,norm=motion(track,k,lens,gain)
            if norm is None:
                key="missing"
            elif track<3:
                key="static_alarm" if norm>threshold else "static_quiet"
            else:
                key="moving_hit" if norm>threshold else "moving_miss"
            counts[key]+=1
    return counts


def check():
    assert len(selected())==32 and len(selected(20))==32 and len(selected(mode="row"))==8
    for k,pose in enumerate(DATA["poses"]):
        assert dist((.1,-.3,2.),inverse(forward((.1,-.3,2.),pose),pose))<1e-12
        uv=(20,47)
        assert dist(uv,project(lift(*uv,1.501,pose,118),pose,118))<1e-9
    assert motion(3,10)[1:] == (None,None)
    assert sum(audit((1,118)).values())==120
    print("PASS 32 training and 32 test depths, inverse poses, pixel round trips and occlusion")


def solve_lens(rows):
    """Fit (depth scale s, focal length f in pixels) from rows (A,B,h).

    The second coefficient is g=100*s/f. Use least squares, unweighted,
    without an intercept. Return None for insufficient rank or a nonpositive
    coefficient. Reject nonfinite rows with ValueError. See the lab page
    for the relative determinant test. Accept single-pass iterables.
    """
    raise NotImplementedError("Implement solve_lens(rows), then run --grade and --fit.")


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
    expect(solve_lens([]),None,"An empty survey has no information.")
    expect(solve_lens([(2,1,3),(4,2,6)]),None,"Proportional rays cannot separate two coefficients.")
    expect(solve_lens([(1,1,2),(1,1.000001,2.000001)]),None,"Use the relative determinant test.")
    expect(solve_lens(iter([(2,0,3),(0,4,2)])),(1.5,300.),"Return scale first. Recover f from 100*s/g.")
    expect(solve_lens([(1,0,1),(0,1,1),(1,1,2.3)]),(1.1,100.),"Use all rows including an inconsistent third reading.")
    expect(solve_lens([(1,0,1),(0,1,0)]),None,"Zero g cannot yield a physical focal length.")
    expect(solve_lens([(1,0,-1),(0,1,-2)]),None,"Positive focal length alone does not ensure positive scale.")
    expect_invalid(solve_lens,([(1,0,1),(0,1,float("nan"))],),"Reject nonfinite survey values.")
    expect(solve_lens(equations(selected(mode="row"))),None,"One table scanline is rank deficient.")
    print("PASS rank, scale, focal conversion, inconsistent readings and invalid inputs")


def save_table(filename,lens,gain):
    """Export 120 target observations to a new file. Preserve missing rows."""
    with open(filename,"x",newline="",encoding="utf-8") as f:
        w=csv.writer(f)
        w.writerow(["track","frame","source_u","source_v","static_u","static_v","observed_u",
                    "observed_v","dx_px","dy_px","norm_px","scale","f_px","gain"])
        for j,(u,v,mm,obs) in enumerate(DATA["tracks"]):
            for k in range(1,21):
                xy,d,n=motion(j,k,lens,gain)
                w.writerow([j,k,u,v,*xy,*(obs[k] or ("","")),*(d or ("","")),n,*lens,gain])


BOARD=((-200,-150),(200,-150),(200,150),(-200,150))
UNIT_F=500.


def board_pixels(tilt,spin,kick=0.):
    """Return pixel measurements. Only the generator sees the 1200 mm range."""
    if not all(isfinite(v) for v in (tilt,spin,kick)):
        raise ValueError("Finite board parameters required.")
    a,b=radians(tilt),radians(spin)
    result=[]
    for i,(u,v) in enumerate(BOARD):
        x=cos(b)*u-sin(b)*v
        y=sin(b)*u+cos(b)*v
        z=1200-sin(a)*x
        result.append((320+600*cos(a)*x/z+(kick if i==0 else 0),240+600*y/z))
    return tuple(result)


def homography(pixels,cx):
    """Four points determine a homography. Use h33 = 1, known cy = 240."""
    if len(pixels)!=4 or not isfinite(cx):
        raise ValueError("Four ordered board corners and a finite principal point required.")
    rows=[]
    for (x,y),(u,v) in zip(BOARD,pixels):
        a,b=u-cx,v-240
        if not isfinite(a) or not isfinite(b):
            raise ValueError("Nonfinite pixels.")
        rows.extend([[x,y,1,0,0,0,-a*x,-a*y,a],[0,0,0,x,y,1,-b*x,-b*y,b]])
    for k in range(8):
        j=max(range(k,8),key=lambda i:abs(rows[i][k]))
        rows[k],rows[j]=rows[j],rows[k]
        scale=rows[k][k]
        if abs(scale)<1e-12:
            raise ValueError("Degenerate board projection.")
        rows[k]=[u/scale for u in rows[k]]
        for i in range(8):
            if i!=k:
                rows[i]=[u-rows[i][k]*v for u,v in zip(rows[i],rows[k])]
    h=[row[-1] for row in rows]
    return (h[0],h[3],h[6]),(h[1],h[4],h[7]),(h[2],h[5],1.)


def validate_pair(pair):
    if len(pair)!=2 or any(len(t)!=3 for t in pair):
        raise ValueError("Supply two three-component homography columns.")
    if not all(isfinite(v) for t in pair for v in t):
        raise ValueError("Nonfinite homography.")
    (a,b,c),(d,e,g)=pair
    m=a*a+b*b+d*d+e*e+UNIT_F**2*(c*c+g*g)
    if m<=0 or not isfinite(m):
        raise ValueError("Invalid joint column magnitude.")
    return m


def focal_from_columns(pairs):
    """Estimate f from one pass over pairs of centered homography columns.

    Call validate_pair per view. Use the two normalized constraints from the
    worksheet with g = (f/UNIT_F)^2. Return None if no views, mean squared
    coefficient sum <= 1e-14 or nonpositive g. Reject invalid pairs with
    ValueError. Implement the fit directly, without calling control_focal.
    """
    raise NotImplementedError("Implement focal_from_columns · Recover a common focal length in pixels.")


def board_constraints(pair):
    m=validate_pair(pair)
    (x,y,z),(u,v,w)=pair
    return ((2*(x*u+y*v)/m,2*UNIT_F**2*z*w/m),
            ((x*x+y*y-u*u-v*v)/m,UNIT_F**2*(z*z-w*w)/m))


def board_loss(pairs,f):
    return sum((a+b*(f/UNIT_F)**2)**2 for p in pairs for a,b in board_constraints(p))


def control_focal(pairs):
    """Minimize a scalar quadratic after measuring its residuals at g = 0, 1."""
    rows=[row for p in pairs for row in board_constraints(p)]
    if not rows:
        return None
    left=[a for a,b in rows]
    right=[a+b for a,b in rows]
    delta=[v-u for u,v in zip(left,right)]
    denom=sum(t*t for t in delta)
    if denom<=1e-14*(len(rows)//2):
        return None
    g=-sum(a*t for a,t in zip(left,delta))/denom
    return UNIT_F*sqrt(g) if g>0 else None


def board_trial(tilt=30,spin=0,shift=0,kick=0,mirror=False,solver=control_focal):
    if not (0<=tilt<=65 and 0<=spin<=90 and -12<=shift<=12 and -2<=kick<=2):
        raise ValueError("Board limits: tilt 0..65, spin 0..90, shift +/-12 px, kick +/-2 px.")
    angles=[tilt,-tilt] if mirror else [tilt]
    packets=[board_pixels(t,spin,kick) for t in angles]
    pairs=[homography(p,320+shift)[:2] for p in packets]
    strength=sqrt(sum(b*b for p in pairs for a,b in board_constraints(p))/len(pairs))
    f=solver(iter(pairs))
    # Independent survey: (420, 0, 1400) mm gives u = 500 px in the real camera.
    held=None if f is None else 1400*(500-(320+shift))/f-420
    return packets,pairs,strength,f,held


def grade_board():
    for t,s,d,k,mirror in [(0,0,0,0,False),(0,45,8,0,True),(30,0,0,0,False),
                           (50,45,0,0,False),(10,20,6,0,False),(10,20,6,0,True),
                           (5,25,0,1,False),(45,90,-4,-1,True)]:
        _,pairs,_,truth,_=board_trial(t,s,d,k,mirror)
        expect(focal_from_columns(iter(pairs)),truth,
               "Use both constraints and the mean coefficient test. Check the scale of f.",1e-6)
    p=homography(board_pixels(25,13),326)[:2]
    q=homography(board_pixels(-40,5),326)[:2]
    scaled=[tuple(tuple(v*k for v in column) for column in pair)
            for pair,k in [(p,-7),(q,.03)]]
    expect(focal_from_columns(iter(scaled)),control_focal([p,q]),
           "Normalize independently per view before combining measurements.",1e-6)
    for f in [287,850,1315]:
        cs=cos(.45)
        pair=((f*cs,0,-sin(.45)),(0,f,0))
        expect(focal_from_columns([pair]),f,"No camera focal length is supplied to the solver.",1e-6)
    for bad in [[],[((2,0,.001),(0,1,0))],[((1,0,1e-9),(0,1,0))]]:
        expect(focal_from_columns(bad),None,"Reject unresolved and nonpositive squared focal lengths.")
    for pair in [((0,0,0),(0,0,0)),((1,2),(1,2,3)),((0,1,0),),
                 ((float("inf"),0,1),(0,1,1)),((0,1,1),(1,float("nan"),1))]:
        expect_invalid(focal_from_columns,([pair],),"Validate the two finite three-vectors per view.")
    print("PASS: two homography constraints, rescaling, unknown focal lengths and degeneracy")


def show_board(a):
    packets,pairs,strength,f,held=board_trial(a.tilt,a.spin,a.shift_px,a.kick_px,a.mirror,
                                            focal_from_columns if a.mine else control_focal)
    for i,(corners,pair) in enumerate(zip(packets,pairs)):
        print("view",i,"corner pixels",[(round(u,5),round(v,5)) for u,v in corners])
        print("constraints (a,b)",board_constraints(pair))
    print("coefficient strength",round(strength,9))
    if f is None:
        print("No positive resolved focal estimate")
    else:
        print("f px",round(f,6),"signed test error mm",round(held,6),"loss",round(board_loss(pairs,f),10))
    if a.export:
        with open(a.export,"x",encoding="utf-8",newline="") as file:
            writer=csv.writer(file)
            writer.writerow(("view","corner","board_x_mm","board_y_mm","u_px","v_px","assumed_cx_px","assumed_cy_px"))
            for j,packet in enumerate(packets):
                for i,uv in enumerate(packet):
                    writer.writerow((j,i,*BOARD[i],*uv,320+a.shift_px,240))


def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--fit",action="store_true",help="use your solver instead of the nominal lens")
    p.add_argument("--planes",choices=MODES,default="mixed")
    p.add_argument("--gain",type=float,default=1.)
    p.add_argument("--survey",type=float,default=0.,help="table survey shift, mm, during training")
    p.add_argument("--track",type=int,choices=range(6),default=0)
    p.add_argument("--frame",type=int,choices=range(1,21),default=20,metavar="1..20")
    p.add_argument("--threshold",type=float,default=1.)
    p.add_argument("--export",metavar="NEW.csv")
    b=p.add_argument_group("independent board calibration")
    for flag in ("board","mirror","grade-board","mine"):
        b.add_argument("--"+flag,action="store_true")
    for flag,default in (("tilt",30.),("spin",0.),("shift-px",0.),("kick-px",0.)):
        b.add_argument("--"+flag,type=float,default=default)
    a=p.parse_args()
    try:
        if a.grade_board:return grade_board()
        if a.board or a.mine:return show_board(a)
        if a.test:return check()
        if a.grade:return grade()
        if not (.8<=a.gain<=1.2 and -30<=a.survey<=30):
            raise ValueError("gain must be in [0.8,1.2] and survey in [-30,30] mm")
        train=equations(selected(mode=a.planes),a.gain,a.survey)
        test=equations(selected(20),a.gain)
        lens=solve_lens(train) if a.fit else (1.,118.)
        if lens is None:
            print("Underdetermined or nonphysical. Change the set of survey rays.")
            return
        print("Fitted" if a.fit else "Nominal","scale, focal px",lens)
        print("training, held-out RMS mm",rms(train,lens),rms(test,lens))
        print("target frame",a.frame,NAMES[a.track])
        print("observed",DATA["tracks"][a.track][3][a.frame])
        print("static, residual, norm px",motion(a.track,a.frame,lens,a.gain))
        print(audit(lens,a.gain,a.threshold))
        if a.export:
            save_table(a.export,lens,a.gain)
    except (ValueError,AssertionError,NotImplementedError,OSError) as error:
        raise SystemExit(str(error)) from None


if __name__=="__main__":
    main()
