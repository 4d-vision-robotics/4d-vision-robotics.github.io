"""Position uncertainty on a closing axis. Python 3.9+, standard library only.
Inputs use pixels, millimeters and degrees. All distances below are errors.
Run --test, try --angle 45, then implement axis_sigma and run --grade.
"""
from argparse import ArgumentParser
from math import sqrt,cos,sin,radians,isfinite,isclose,hypot,log
from random import Random
from typing import NamedTuple

F=500.
DEPTH=2000.
Q=1.959963984540054
R=sqrt(-2*log(.05))


class Sensor(NamedTuple):
    offset: float=200.
    pixel: float=1.
    depth: float=20.
    rho: float=0.


def check_sensor(s):
    if not all(map(isfinite,s)) or not -1<s.rho<1:
        raise ValueError("finite inputs with absolute correlation below one required")
    if not (-300<=s.offset<=300 and .25<=s.pixel<=10 and 1<=s.depth<=200):
        raise ValueError("use offsets within ±300 px, pixel sigma .25..10 px and depth sigma 1..200 mm")


def axes(angle):
    if not isfinite(angle):
        raise ValueError("angle must be finite")
    a=radians(angle%360)
    return cos(a),sin(a)


def covariance(s=Sensor()):
    """Packed XX, XZ, ZZ covariance in mm², using independent latent errors."""
    check_sensor(s)
    ux,uz=s.pixel, s.depth*s.rho
    vz=s.depth*sqrt(1-s.rho**2)
    a,b=DEPTH/F,s.offset/F
    x=a*ux+b*uz
    y=b*vz
    return x*x+y*y,x*uz+y*vz,uz*uz+vz*vz


def exact_moments(s=Sensor()):
    """Mean X error, then XX, XZ, ZZ for the full Gaussian product model."""
    xx,xz,zz=covariance(s)
    product=s.pixel*s.depth/F
    return s.rho*product,xx+(1+s.rho**2)*product**2,xz,zz


def control(s,angle):
    """Propagate the scalar measurement directly through the sensor coordinates."""
    check_sensor(s)
    nx,nz=axes(angle)
    p=nx*DEPTH*s.pixel/F
    q=(nx*s.offset/F+nz)*s.depth
    return hypot(p+s.rho*q,q*sqrt(1-s.rho**2))


def draws(s,count,seed):
    """Yield du, dz, linear X error, full X error. No clipping or censoring."""
    check_sensor(s)
    if type(count) is not int or not 1<=count<=1000000:
        raise ValueError("use 1 to 1000000 samples")
    rng=Random(seed)
    nominal=DEPTH*s.offset/F
    for _ in range(count):
        u,v=rng.gauss(0.,1.),rng.gauss(0.,1.)
        du=s.pixel*u
        dz=s.depth*(s.rho*u+sqrt(1-s.rho**2)*v)
        dx=DEPTH/F*du+s.offset/F*dz
        full=(DEPTH+dz)*(s.offset+du)/F-nominal
        yield du,dz,dx,full


def simulate(s,angle,count=20000,seed=7):
    """Compare 95% regions and full-model signed bias on the same draws."""
    nx,nz=axes(angle)
    width=Q*control(s,angle)
    xx,xz,zz=covariance(s)
    det=xx*zz-xz*xz
    counts=[0]*5
    bias=sum2=0.
    for du,z,x,t in draws(s,count,seed):
        def radius2(d):
            return (zz*d*d-2*xz*d*z+xx*z*z)/det
        tests=(abs(nx*x+nz*z)<=width,abs(nx*t+nz*z)<=width,
               radius2(x)<=R*R,radius2(t)<=R*R,radius2(x)<=Q*Q)
        for i,ok in enumerate(tests):
            counts[i]+=int(ok)
        bias+=t
        sum2+=t*t
    mean=bias/count
    return tuple(c/count for c in counts),mean,sqrt(max(0,sum2/count-mean*mean))


def axis_sigma(cov,normal):
    """Return standard deviation in mm along an arbitrary nonzero 2D vector.

    cov is a finite positive semidefinite (xx, xz, zz) in mm², including
    rank-one and zero matrices. normal is a finite nonzero (nx, nz).
    Reject invalid covariance or normal with ValueError. Inputs for this
    exercise have ordinary magnitudes, with absolute values at most 10^6.
    Clamp only the final squared projection if negative by roundoff.
    """
    raise NotImplementedError("Implement axis_sigma(cov, normal)")


def check():
    s=Sensor()
    assert covariance(s)==(80.,160.,400.)
    assert isclose(control(s,45),20.)
    assert isclose(control(s,-45),sqrt(80))
    assert isclose(exact_moments(s)[1],80.0016)
    for s in (Sensor(),Sensor(-100,2,15,.7),Sensor(100,1,10,-.9)):
        for du,dz,dx,t in draws(s,12,27):
            assert isclose(t-dx,du*dz/F,abs_tol=1e-11)
        assert list(draws(s,6,7))==list(draws(s,6,7))
    print("PASS linear covariance, signed projection, product remainder and repeatability")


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
    cov=(80.,160.,400.)
    expect(axis_sigma(cov,(3,0)),sqrt(80.),"Normalize the direction and return a standard deviation in mm.")
    expect(axis_sigma(cov,(1,-1)),sqrt(80.),"The cross term changes sign with the relative direction.")
    expect(axis_sigma(cov,(1,1)),20.,"Include two equal cross terms for a symmetric matrix.")
    expect(axis_sigma((9.,-6.,4.),(2.,3.)),0.,"A rank-one covariance can have an exact null direction.",1e-7)
    expect(axis_sigma((0.,0.,0.),(.3,.2)),0.,"Allow zero covariance with a valid direction.")
    for c,n in [((1.,2.,1.),(1,0)),((-1,0,-1),(0,1)),((0,1,1),(1,2)),
                (cov,(0,0)),(cov,(float("nan"),1)),((1,0,float("inf")),(1,1))]:
        expect_invalid(axis_sigma,(c,n),"Reject invalid covariance and direction before projection.")
    for s in (Sensor(),Sensor(-220,3,42,.4),Sensor(50,2,60,-.8)):
        for a in range(-90,91,15):
            expect(axis_sigma(covariance(s),axes(a)),control(s,a),"Check tilted projections of correlated input errors.")
    print("PASS normalization, signed covariance, singular limits and 39 rotated comparisons")


def main():
    p=ArgumentParser(description=__doc__)
    for k,d in dict(offset=200.,pixel=1.,depth=20.,rho=0.,angle=-45.,limit=25.).items():
        p.add_argument("--"+k,type=float,default=d)
    p.add_argument("--samples",type=int,default=20000)
    p.add_argument("--seed",type=int,default=7)
    for k in ("test","grade","student"):
        p.add_argument("--"+k,action="store_true")
    opt=p.parse_args()
    if opt.test:
        return check()
    if opt.grade:
        return grade()
    if not isfinite(opt.limit) or opt.limit<0:
        raise ValueError("limit must be finite and nonnegative")
    s=Sensor(opt.offset,opt.pixel,opt.depth,opt.rho)
    cov=covariance(s)
    nx,nz=axes(opt.angle)
    sigma=axis_sigma(cov,(nx,nz)) if opt.student else control(s,opt.angle)
    diagonal=hypot(nx*sqrt(cov[0]),nz*sqrt(cov[2]))
    print("Linear XX XZ ZZ (mm²)",*(round(x,6) for x in cov))
    print("Axis sigma, 95% half-width (mm)",round(sigma,6),round(Q*sigma,6))
    print("Diagonal-only 95% half-width (mm)",round(Q*diagonal,6))
    print("Within limit" if Q*sigma<=opt.limit else "Over limit")
    mean,xx,_,_=exact_moments(s)
    print("Exact product mean X and sigma X (mm)",round(mean,6),round(sqrt(xx),6))
    covs,m,sd=simulate(s,opt.angle,opt.samples,opt.seed)
    print("Linear and full axis coverage",*covs[:2])
    print("Linear and full ellipse coverage",*covs[2:4])
    print("Linear ellipse at 1.96 (rounded label)",covs[4])
    print("Sample mean X and sigma X (mm)",round(m,6),round(sd,6))


if __name__=="__main__":
    try:main()
    except (ValueError,AssertionError,NotImplementedError) as exc:
        raise SystemExit(str(exc)) from None
