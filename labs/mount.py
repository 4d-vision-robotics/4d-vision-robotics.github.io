"""Eye-in-hand calibration with known mount rotation and an unknown fixed target.
Internal lengths in metres. All observations are synthetic.
A second experiment uses relative poses and an unknown camera rotation.
    python3 mount.py --axes --separation 10 --tilt 1
    python3 mount.py --grade-axes   # after implementing align_axes
"""
from argparse import ArgumentParser
from math import cos, sin, radians, sqrt, dist, isclose, degrees, atan2
from typing import NamedTuple

MOUNT=(.06,-.025,.085)
TARGET=(.15,.05,1.5)


def add(a,b):
    return tuple(x+y for x,y in zip(a,b))


def sub(a,b):
    return tuple(x-y for x,y in zip(a,b))


def dot(a,b):
    return sum(x*y for x,y in zip(a,b))


def mean(rows):
    rows=list(rows)
    return tuple(sum(col)/len(rows) for col in zip(*rows))


def apply(matrix,p):
    return tuple(dot(row,p) for row in matrix)


def transpose(matrix):
    return tuple(zip(*matrix))


def rotation(axis,angle):
    theta=radians(angle)
    c,s=cos(theta),sin(theta)
    if axis=="x":
        return ((1,0,0),(0,c,-s),(0,s,c))
    if axis=="y":
        return ((c,0,s),(0,1,0),(-s,0,c))
    raise ValueError("unknown rotation axis")


Q=rotation("y",5)


class Observation(NamedTuple):
    R: tuple
    t: tuple
    point: tuple


def observations(alpha=20,beta=20,noise=.001):
    """Choose symmetric wrist poses. The exact 3D sensor has no field-of-view filter."""
    for j,(axis,theta) in enumerate((("x",0),("x",alpha),("x",-alpha),("y",beta),("y",-beta))):
        R=rotation(axis,theta)
        t=(.07*cos(j),.06*sin(j),.02*j)
        wrist=sub(apply(transpose(R),sub(TARGET,t)),MOUNT)
        point=apply(transpose(Q),wrist)
        epsilon=tuple(noise*sin((j+1)*(i+2)*1.37) for i in range(3))
        yield Observation(R,t,add(point,epsilon))


def offset_free(obs):
    return add(obs.t,apply(obs.R,apply(Q,obs.point)))


def centered_system(samples):
    """Construct the stacked design rows and right-hand side after eliminating target."""
    samples=list(samples)
    if len(samples)<2:
        raise ValueError("use at least two samples")
    avg_R=tuple(mean(obs.R[i] for obs in samples) for i in range(3))
    avg_y=mean(offset_free(obs) for obs in samples)
    rows=[]
    for obs in samples:
        rhs=sub(avg_y,offset_free(obs))
        for i in range(3):
            rows.append((sub(obs.R[i],avg_R[i]),rhs[i]))
    return rows


def normal_equations(samples):
    rows=centered_system(samples)
    columns=transpose([row for row,_ in rows])
    y=[value for _,value in rows]
    H=tuple(tuple(dot(c,d) for d in columns) for c in columns)
    g=tuple(dot(c,y) for c in columns)
    return H,g


def solve(H,g):
    """Small, pivoted Gauss-Jordan solver for this educational example."""
    matrix=[list(row)+[value] for row,value in zip(H,g)]
    for col in range(3):
        pivot=max(range(col,3),key=lambda j:abs(matrix[j][col]))
        if abs(matrix[pivot][col])<1e-11:
            raise ValueError("unobservable translation component")
        matrix[col],matrix[pivot]=matrix[pivot],matrix[col]
        scale=matrix[col][col]
        matrix[col]=[v/scale for v in matrix[col]]
        for j in range(3):
            if j!=col:
                matrix[j]=sub(matrix[j],tuple(matrix[j][col]*v for v in matrix[col]))
    return tuple(row[-1] for row in matrix)


def scatter(samples,mount):
    """Return inferred target centroid and 3D RMS scatter about that centroid."""
    points=[add(offset_free(o),apply(o.R,mount)) for o in samples]
    center=mean(points)
    return center,sqrt(sum(dist(p,center)**2 for p in points)/len(points))


def sensitivity(samples,axis):
    """Squared residual increase per squared displacement at the fitted minimum.

    Compute the mean squared response of the centered design to the selected
    wrist unit vector. axis is 0 for x, 1 for y, 2 for z. Use one normalization
    per 3D observation rather than one per scalar row.
    """
    raise NotImplementedError("Read one diagonal entry of the normalized Gram matrix")


def check():
    for a,b in [(20,20),(1,35),(35,1)]:
        samples=list(observations(a,b,0))
        H,g=normal_equations(samples)
        assert all(abs(H[i][j])<1e-10 for i in range(3) for j in range(3) if i!=j)
        d=solve(H,g)
        point,rms=scatter(samples,d)
        assert dist(d,MOUNT)<1e-9 and dist(point,TARGET)<1e-9 and rms<1e-10
    for a,b,delta in [(20,0,(.1,0,0)),(0,20,(0,.1,0)),(0,0,(.1,.2,.3))]:
        samples=list(observations(a,b,0))
        assert scatter(samples,add(MOUNT,delta))[1]<1e-10
        try:
            solve(*normal_equations(samples))
        except ValueError:
            continue
        raise AssertionError("rank deficient setup accepted")
    print("PASS: full recovery, axis ambiguity, no-rotation degeneracy")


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
    for a,b in [(20,0),(0,20),(1,35),(20,20),(0,0)]:
        samples=list(observations(a,b,0))
        for axis in range(3):
            delta=tuple(.02 if j==axis else 0 for j in range(3))
            _,rms=scatter(samples,add(MOUNT,delta))
            expected=(rms/.02)**2
            hint=(f"Pose sweep ({a}, {b}), axis {axis} · " +
                  ("a rotation about its own axis cannot reveal translation along it." if expected<1e-10
                   else "sum over all three residual coordinates, then normalize by pose count."))
            expect(sensitivity(iter(samples),axis),expected,hint,tolerance=1e-10)
            expect(sensitivity(iter(samples+samples),axis),expected,
                   "Repeated design · duplicating all poses should leave sensitivity unchanged.")
    print("PASS: directional sensitivity, degenerate poses and sample-count normalization")


def scale3(k,p):
    return tuple(k*x for x in p)


def matmul(R,S):
    return tuple(tuple(dot(row,col) for col in transpose(S)) for row in R)


def cross3(a,b):
    return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])


def unit3(p):
    length=sqrt(dot(p,p))
    if length<1e-10:
        raise ValueError("zero vector")
    return scale3(1/length,p)


def turn(axis,degrees_):
    """Right-handed axis rotation, using Rodrigues on three unit columns."""
    v=unit3(axis)
    a=radians(degrees_)
    def rotate(x):
        return add(add(scale3(cos(a),x),scale3(sin(a),cross3(v,x))),
                   scale3((1-cos(a))*dot(v,x),v))
    return transpose([rotate(x) for x in ((1,0,0),(0,1,0),(0,0,1))])


def spin(R):
    """Oriented unit axis for a nonzero rotation strictly below 180 degrees."""
    return unit3((R[2][1]-R[1][2],R[0][2]-R[2][0],R[1][0]-R[0][1]))


def motion_pairs(separation,tilt):
    """Two relative pose pairs (R_A,t_A,R_B,t_B), in metres.
    Only the reported camera rotation in the second pair is perturbed.
    """
    if not 0<=separation<=90 or not -5<=tilt<=5:
        raise ValueError("separation must be 0..90 and tilt -5..5 degrees")
    phi,e=radians(separation),radians(tilt)
    z=(0,0,1)
    v=(sin(phi),0,cos(phi))
    tilted=(sin(phi)*cos(e),sin(e),cos(phi)*cos(e))
    pairs=[]
    for a,b,angle in [(z,z,55),(v,tilted,35)]:
        A=turn(a,angle)
        B=turn(apply(transpose(Q),b),angle)
        t=apply(transpose(Q),sub(apply(A,MOUNT),MOUNT))
        pairs.append((A,(0.,0.,0.),B,t))
    return pairs


def shift_fit(pairs,R):
    """Conditional least squares over the two vector equations."""
    rows=[]
    y=[]
    for A,t,B,u in pairs:
        for i,row in enumerate(A):
            rows.append(tuple(x-int(i==j) for j,x in enumerate(row)))
        y.extend(sub(apply(R,u),t))
    columns=transpose(rows)
    H=tuple(tuple(dot(a,b) for b in columns) for a in columns)
    d=solve(H,tuple(dot(col,y) for col in columns))
    squared=sum((dot(row,d)-r)**2 for row,r in zip(rows,y))
    return d,sqrt(squared/len(pairs))


def axis_trial(separation=10,tilt=1,fit=None):
    """Default is the analytic simulator prediction, which uses known truth.
    Pass a solver to replace the prediction with an actual two-axis estimate.
    """
    pairs=motion_pairs(separation,tilt)
    phi,e=radians(separation),radians(tilt)
    if fit is None:
        if separation==0:
            return None
        yaw=-degrees(atan2(sin(e),cos(e)*sin(phi)))
        R=matmul(turn((0,0,1),yaw),Q)
    else:
        R=fit(spin(pairs[0][0]),spin(pairs[1][0]),
              spin(pairs[0][2]),spin(pairs[1][2]))
        if R is None:
            return None
    d,rms=shift_fit(pairs,R)
    # Test on a surveyed point deliberately outside the pose fit.
    point=apply(transpose(Q),(.3,0.,1.))
    actual=add(apply(Q,point),MOUNT)
    estimate=add(apply(R,point),d)
    b=spin(pairs[1][2])
    a=spin(pairs[1][0])
    yaw_vector=apply(R,apply(transpose(Q),(1,0,0)))
    yaw=degrees(atan2(yaw_vector[1],yaw_vector[0]))
    c=cross3(a,apply(R,b))
    mismatch=degrees(atan2(sqrt(dot(c,c)),dot(a,apply(R,b))))
    return (yaw,mismatch,1000*rms,1000*dist(d,MOUNT),1000*dist(estimate,actual))


def align_axes(a1,a2,b1,b2):
    """Return a proper 3x3 camera-to-wrist rotation from two unit-axis pairs.
    Match b1 to a1 exactly and the perpendicular projections of b2 and a2
    in direction. Return None if either pair is collinear to within 1e-10.
    Assume finite unit vectors. Use only the four arguments.
    """
    raise NotImplementedError("Implement align_axes · Build a right-handed frame for each pair")


def grade_axes():
    z=(0.,0.,1.)
    y=(0.,1.,0.)
    I=rotation("x",0)
    expect(align_axes(z,z,z,y),None,"Collinear wrist axes leave twist free")
    expect(align_axes(z,y,z,scale3(-1,z)),None,"Opposite camera axes also span a line")
    expect(align_axes(z,y,z,y),I,"Do not reflect the third axis")
    for rot in [turn((2,1,-1),62),turn((1,-3,4),-120),turn((0,1,0),91)]:
        for v,w in [((2,1,1),(1,0,1)),((1,0,0),(0,1,0))]:
            b1,b2=unit3(v),unit3(w)
            a1,a2=apply(rot,b1),apply(rot,b2)
            a2=unit3(add(a2,scale3(.3,a1)))
            expect(align_axes(a1,a2,b1,b2),rot,
                   "Preserve the first direction and map camera to wrist")
    for params in [(0,1),(1,0),(3,-1),(12,2),(90,-3)]:
        expect(axis_trial(*params,fit=align_axes),axis_trial(*params),
               f"Check the signed twist and metre units at {params}",1e-6)
    print("PASS aligned axes, handedness, parallel inputs, tilted readings and metric transfer")


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    p.add_argument("--alpha",type=float,default=20,help="wrist rotation about x, degrees")
    p.add_argument("--beta",type=float,default=20,help="wrist rotation about y, degrees")
    p.add_argument("--noise-mm",type=float,default=1)
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--axes",action="store_true",help="show the analytic two-axis prediction")
    p.add_argument("--separation",type=int,default=10,help="commanded axis separation, 0..90 degrees")
    p.add_argument("--tilt",type=float,default=1.,help="camera axis error, -5..5 degrees")
    p.add_argument("--grade-axes",action="store_true",help="check align_axes and evaluate it on this trial")
    a=p.parse_args()
    if a.axes or a.grade_axes:
        try:
            if a.grade_axes:
                grade_axes()
            row=axis_trial(a.separation,a.tilt,align_axes if a.grade_axes else None)
        except (ValueError,NotImplementedError,AssertionError) as exc:
            p.error(str(exc))
        print("Your fit" if a.grade_axes else "Analytic simulator prediction",a.separation,a.tilt)
        if row is None:
            print("Non-unique. Add a nonparallel wrist motion.")
        else:
            for label,value in zip(("Signed twist (deg)", "Axis mismatch (deg)",
                                    "Translation RMS (mm)","Center error (mm)","Probe error (mm)"),row):
                print(label,f"{value:.6f}")
        raise SystemExit(0)
    if a.test or a.grade:
        check()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · sensitivity · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check sensitivity · {error}") from None
    else:
        samples=list(observations(a.alpha,a.beta,a.noise_mm/1000))
        H,g=normal_equations(samples)
        print("Normalized diagonal",*[round(H[j][j]/len(samples),8) for j in range(3)])
        try:
            d=solve(H,g)
        except ValueError as e:
            print("No unique fit:",e)
        else:
            centroid,rms=scatter(samples,d)
            print("Camera center in wrist (mm)",*[round(1000*x,3) for x in d])
            print("Target scatter (mm)",round(rms*1000,3))
            print("Mount error (mm)",round(1000*dist(d,MOUNT),3))
