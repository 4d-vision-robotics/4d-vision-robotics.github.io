"""Lab 1 | Camera geometry. Python 3.9+, no dependencies.

python3 camera.py
python3 camera.py --focal 250 --yaw 20 --depth 4
python3 camera.py --test
python3 camera.py --design --mid .25 --half .05
Implement fit_intrinsics before running --grade-design.
Implement estimate_focal before running --grade.
"""
import argparse
from math import cos, sin, radians, sqrt, isclose, isfinite

CENTER = (320.0, 240.0)


def lift(uv, z, f):
    """Inverse projection using optical depth and square pixels."""
    if not (isfinite(z) and z > 0 and isfinite(f) and f > 0):
        raise ValueError("positive finite depth and focal length required")
    return ((uv[0]-CENTER[0])*z/f, (uv[1]-CENTER[1])*z/f, z)


def project(point, f):
    x, y, z = point
    if not (z > 0 and f > 0 and isfinite(z) and isfinite(f)):
        raise ValueError("invalid projection")
    return (CENTER[0] + f*x/z, CENTER[1] + f*y/z)


def rotate_y(p, angle):
    """Right-handed active rotation, angle in degrees."""
    x, y, z = p
    c, s = cos(radians(angle)), sin(radians(angle))
    return (c*x+s*z, y, -s*x+c*z)


def world(point, center, yaw):
    return tuple(a+b for a, b in zip(rotate_y(point, yaw), center))


def camera(point, center, yaw):
    return rotate_y(tuple(a-b for a, b in zip(point, center)), -yaw)


def targets():
    # Measured slopes X/Z and corresponding horizontal pixels.
    # The calibration board has independent metric measurements.
    return [(-.4,119.), (-.2,221.), (0.,321.), (.1,370.), (.3,469.)]


def estimate_focal(samples):
    """Fit u - cx = f * slope with fixed cx. Reject unobservable samples."""
    raise NotImplementedError("Implement the one-parameter least squares fit")


# Study 01. These five independent marks use a new synthetic board.
# The noisy fit and the noiseless validation observations are kept separate.
PATTERN = (-1, 1, -1, -1, 1)
PROBES = (-.50, 0., .50)


def sensor_u(s, shift=6., radial=0.):
    """Horizontal slice through the optical axis, f=500 px."""
    return 320. + shift + 500.*s*(1.+radial*s*s)


def design_board(mid=.25, half=.05, shift=6., sigma=1., radial=0., signs=PATTERN):
    if not (abs(mid)<=.25 and 0<=half<=.30 and abs(shift)<=8
            and 0<=sigma<=2 and abs(radial)<=.12):
        raise ValueError("use |mid| <= .25, half 0..0.30, |shift| <= 8, sigma 0..2, |radial| <= .12")
    if 0<half<.001:
        raise ValueError("use zero or a half-span of at least .001 for this numerical experiment")
    signs=tuple(signs)
    if len(signs)!=5 or any(v not in (-1,1) for v in signs):
        raise ValueError("need five signed perturbations")
    slopes=[mid+half*j/2 for j in range(-2,3)]
    return [(s,sensor_u(s,shift,radial)+sigma*b) for s,b in zip(slopes,signs)]


def normal_fit(samples, free):
    """Control for this bounded exercise. Real least squares often uses QR or SVD."""
    rows=list(samples)
    if not rows:
        return None
    n=len(rows)
    su=sum(s*u for s,u in rows)
    ss=sum(s*s for s,u in rows)
    s1=sum(s for s,u in rows)
    u1=sum(u for s,u in rows)
    if not free:
        return None if ss==0 else ((su-320*s1)/ss,320.)
    if min(s for s,_ in rows)==max(s for s,_ in rows):
        return None
    det=n*ss-s1*s1
    return ((n*su-s1*u1)/det,(ss*u1-s1*su)/det)


def evaluate_design(model,board,shift,radial):
    """RMS in px on training marks and clean probes, then signed X error at Z=2 m."""
    if model is None:
        return None
    f,c=model
    def rms(data):
        return sqrt(sum((f*s+c-u)**2 for s,u in data)/len(data))
    clean=[(s,sensor_u(s,shift,radial)) for s in PROBES]
    x_error=None if f<=1e-8 else 2000*((clean[0][1]-c)/f-PROBES[0])
    return (f,c,rms(board),rms(clean),x_error)


def design_trial(mid=.25, half=.05, shift=6., sigma=1., radial=0.):
    board=design_board(mid,half,shift,sigma,radial)
    return tuple(evaluate_design(normal_fit(board,free),board,shift,radial)
                 for free in (False,True))


def repeated_design(mid=.25, half=.05, shift=6., sigma=1., radial=0., solver=None):
    """Exact population moments across all 2^5 equiprobable sign patterns."""
    from itertools import product
    from statistics import mean, pstdev
    def solve(rows):
        return normal_fit(rows,True) if solver is None else solver(rows)
    estimates=[solve(design_board(mid,half,shift,sigma,radial,pattern))
               for pattern in product((-1,1),repeat=5)]
    if any(model is None for model in estimates):
        return None
    fs,cs=zip(*estimates)
    left=[f*PROBES[0]+c for f,c in estimates]
    return (mean(fs),pstdev(fs),mean(cs),pstdev(cs),pstdev(left))


def print_design(mid,half,shift,sigma,radial):
    def show(values):
        return "unidentifiable" if values is None else tuple(
            round(v,6) if v is not None else "invalid focal" for v in values)
    print("f, c, board RMS, probe RMS (px), signed left X error (mm)")
    for label,values in zip(("fixed","joint"),design_trial(mid,half,shift,sigma,radial)):
        print(label,show(values))
    print("32 patterns | mean f, SD f, mean c, SD c, SD predicted left u (px)")
    print(show(repeated_design(mid,half,shift,sigma,radial)))


def check_design():
    for mid,half in ((.25,.05),(-.25,.20),(0.,.3)):
        f,c,train,test,err=design_trial(mid,half,6.,0.)[1]
        assert isclose(f,500.) and isclose(c,326.) and max(train,test,abs(err))<1e-8
        mf,sf,mc,sc,sp=repeated_design(mid,half)
        spread=2.5*half**2
        for actual,expected in zip((mf,sf,mc,sc,sp),
            (500.,1/sqrt(spread),326.,sqrt(.2+mid**2/spread),
             sqrt(.2+(-.5-mid)**2/spread))):
            assert isclose(actual,expected,abs_tol=1e-8)
    assert design_trial(0,0)==(None,None)
    assert design_trial(.25,0)[1] is None
    assert repeated_design(0,0) is None
    assert isclose(design_trial(0,.2,6.,0.)[0][0],500.)
    print("PASS: rank, joint fit, clean probes and exact 32-pattern moments")


def fit_intrinsics(samples):
    """Return (f, c) fitting u = f*s + c, or None if the slopes do not vary.
    Accept one-pass iterables. Supplied observations are finite. An output
    slope can be nonpositive for inconsistent inputs. Do not clip the fit.
    """
    raise NotImplementedError("Fit the slope and intercept using centered data")


def check():
    for f in (250., 500., 710.):
        for yaw in (-30, 0, 50):
            for uv in ((320,240), (370,215), (158,389)):
                p = lift(uv, 2, f)
                c = (.3,-.2,.7)
                back = project(camera(world(p,c,yaw),c,yaw), f)
                assert all(isclose(a,b,abs_tol=1e-10) for a,b in zip(back,uv))
    assert isclose(rotate_y((0,0,1),90)[0],1)
    assert lift((370,215),2,500)==(.2,-.1,2)
    for z in (0,-1,float("nan")):
        try:
            lift((320,240),z,500)
        except ValueError:
            continue
        raise AssertionError("invalid depth accepted")
    print("PASS: 27 round trips, direction, metric target, invalid depths")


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
    expect(estimate_focal([(.2,410),(-.1,275)]),450.,
           "Exact rays · subtract the principal point before fitting the slope.")
    expect(estimate_focal([(.5,570),(.25,450)]),504.,
           "Unequal slopes · equal weight per pixel differs from averaging individual focal estimates.")
    expect(estimate_focal(iter(targets())),499+2/3,
           "Board data · the samples may be a one-pass iterator. Check the units of your numerator.")
    expect(estimate_focal([(0.,700),(-.2,180)]),700.,
           "Central ray · a zero slope has no leverage, even when its measured pixel is wrong.")
    for board in ([],[(0,320)],[(0,280),(0,400)]):
        expect_invalid(estimate_focal,(board,),
                       "No baseline · reject boards with no usable noncentral rays.")
    print("PASS: exact, noisy and streaming data, central ray and degenerate boards")


def grade_design():
    for rows in [[],[(0.,320.)],[(.1,300.),(.1,305.),(.1,307.)]]:
        expect(fit_intrinsics(iter(rows)),None,
               "Rank · one distinct direction cannot identify a slope and intercept.")
    expect(fit_intrinsics(iter([(.1,358.),(.4,508.)])),(500.,308.),
           "Intercept · infer c from these data, without fixing it to 320 px.")
    expect(fit_intrinsics([(-.25,174.),(0.,330.),(.25,474.)]),(600.,326.),
           "Noise · the intercept depends on the sample mean, including the middle mark.")
    expect(fit_intrinsics([(0.,331.),(.25,320.)]),(-44.,331.),
           "Physical check · return the algebraic optimum before judging plausibility.")
    for mid,half,shift,sigma,k in [(.25,.05,6.,1.,0.),(-.2,.25,-3.,1.5,-.08),(0.,.30,0.,2.,.12)]:
        args=(mid,half,shift,sigma,k)
        board=design_board(*args)
        expect(fit_intrinsics(iter(board)),normal_fit(board,True),
               "Board · center both coordinates, preserve signs and consume the iterator once.")
        expect(repeated_design(*args,solver=fit_intrinsics),repeated_design(*args),
               "Ensemble · inspect all sign patterns, not one repeated draw.")
    print("PASS: joint fit, degeneracy, streaming observations and 96 perturbed boards")


def run(f, yaw, z):
    uv = (370,240)
    c = (.3,0,0)
    p = lift(uv,z,f)
    w = world(p,c,yaw)
    print("camera XYZ (m)",tuple(round(x,4) for x in p))
    print("world XYZ (m)",tuple(round(x,4) for x in w))
    print("range (m)",round(sqrt(sum(x*x for x in p)),4))
    print("round trip pixel",tuple(round(x,4) for x in project(camera(w,c,yaw), f)))
    print("independent board | slope, observed u, residual (prediction - observation)")
    for slope, u in targets():
        print(slope, u, round(320+f*slope-u,3))


# Fixed measurement protocol · generated from author/protocols
def protocol(blank):
    settings=targets()
    rows=[]
    for i,(f,z,yaw) in enumerate(((500,2,0),(500,4,0),(250,2,0),(250,4,0),(500,2,20)),1):
        cells=[f,z,yaw]
        if blank:
            cells+=[""]*5
        else:
            point=lift((370.,215.),z,f)
            center=(.3,0.,0.)
            pose=world(point,center,yaw)
            u,v=project(camera(pose,center,yaw),f)
            cells+=[point[0],point[1],pose[0],pose[2],u-370]
        rows.append((f"R{i}",cells))
    rays=("Ray and frame check",
          "Use pixel (370, 215), optical depth Z, and camera center (0.3, 0, 0) m. "
          "Yaw is the camera-to-world rotation. Reuse the same focal length for inverse and forward projection. "
          "Δu means reprojected minus original pixel. The CLI baseline separately uses (370, 240).",
          ["f px","Z m","yaw deg","Xc m","Yc m","Xw m","Zw m","Δu px"],rows)
    boards=[]
    for tag,name,remove,jump in (("B1","original",None,None),("B2","drop −0.4",0,None),
                                 ("B3","+10 px at −0.4",None,0),("B4","+10 px at 0",None,2),
                                 ("B5","+10 px at +0.3",None,4)):
        data=[(s,u+(10 if j==jump else 0)) for j,(s,u) in enumerate(settings) if j!=remove]
        cells=[name,len(data)]
        if blank:
            cells+=[""]*6
        else:
            fit=estimate_focal(iter(data))
            def rms(f):
                return sqrt(sum((320+f*s-u)**2 for s,u in data)/len(data))
            cells+=[sum(s*s for s,u in data),fit,rms(250.),rms(500.),rms(fit),320-.4*fit]
        boards.append((tag,cells))
    board=("Independent calibration",
           "Every row starts with the original five targets. Do not carry a perturbation into the next row. "
           "Keep principal point 320 px fixed. RMS uses all retained targets. "
           "The last column projects slope −0.4 even if its observation was removed.",
           ["Intervention","N","Σ slope²","fit px","RMS 250 px","RMS 500 px","RMS fit px","u at −0.4 px"],boards)
    return ("01 · Pixel geometry","estimate_focal",
            "Which change in focal length can alter metric position without changing the round trip? "
            "Rank the three pixel perturbations by the absolute change in fitted focal length.",
            ["Check R1 by hand, including the vertical sign. Explain why a round trip can conceal calibration error.",
             "Compare B1 with B2 and distinguish training error from error on a removed target.",
             "Compare B3–B5. How would allowing the principal point to vary affect the central target?",
             "Try five new parameter settings. Include a degenerate board and a directional check."],
            [rays,board])


def _field(value):
    """Keep undefined quantities distinct from an actual zero."""
    if value is None:
        return "undefined"
    if isinstance(value,float):
        from math import isfinite
        if not isfinite(value):
            raise ValueError("Reject nonfinite measurements. Use None for an undefined ratio.")
        return f"{value:.6f}" if abs(value)>=0.0000005 else "0.000000"
    return str(value)


def lab_log(blank=False):
    """Make a Markdown worksheet from the same protocol in both entry points.

    The blank version calls no learner functions. The filled version records
    observations only. It never supplies a prediction, test or interpretation.
    """
    if not blank:
        from contextlib import redirect_stdout
        from io import StringIO
        with redirect_stdout(StringIO()):
            grade()
    title,task,question,checks,sections=protocol(blank)
    state="Prediction sheet" if blank else "Recorded measurements"
    out=[f"# {title} · {state}","",
         "Synthetic inputs. The tables use the fixed controls specified below.",
         "Make predictions before running. Use a separate file for your observations.",
         "The two versions use the same row IDs. Report undefined values explicitly.",
         "",f"Core function · `{task}`","",
         "Run the core checks, then use the script or the notebook.","",
         "    python3 camera.py --grade","    python3 camera.py --log camera-run.md",
         "    # Notebook equivalent", "    save_log('camera-run.md')","",
         "Use a new filename each time. Save your code or notebook beside this record.",
         "Values are rounded for display. Use full-precision arrays for decisions.","",
         "## Before the run","",question,"","My predicted sign, ranking or bound and reason …",""]
    for heading,explain,labels,rows in sections:
        out.extend(["## "+heading,"",explain,"",
                    "| ID | "+" | ".join(labels)+" |",
                    "|---|"+"---:|"*len(labels)])
        for key,cells in rows:
            if len(cells)!=len(labels):
                raise ValueError(f"Check the number of outputs at {key}.")
            out.append("| "+key+" | "+" | ".join(map(_field,cells))+" |")
        out.append("")
    out.extend(["## Interpret the evidence",""])
    for i,s in enumerate(checks,1):
        out.extend([f"{i}. "+s,""])
    out.extend(["## Your independent check","",
                "Settings and units …","",
                "Prediction recorded before running …","",
                "Observed value and discrepancy …","",
                "New regression assertion, tolerance and failure it catches …","",
                "Reading, exact locator and one difference from this simulator …","",
                "Follow the lesson assessment for required files and length. The log is optional supporting evidence.",
                ""])
    return "\n".join(out)


def save_log(path):
    """Write a new UTF-8 Markdown file only after the checks and trials finish."""
    from pathlib import Path
    dest=Path(path)
    if dest.suffix.lower()!=".md":
        raise ValueError("Choose a fresh Markdown filename ending in .md.")
    text=lab_log()
    with dest.open("x",encoding="utf-8",newline="\n") as stream:
        stream.write(text)
    return dest


def _log_cli(parser,path):
    import sys
    if path is None:
        return
    argv=sys.argv[1:]
    if not (len(argv)==2 and argv[0]=="--log" or len(argv)==1 and argv[0].startswith("--log=")):
        parser.error("Use --log by itself. All settings are fixed in this protocol.")
    try:
        if path=="-":
            print(lab_log(),end="")
        else:
            dest=save_log(path)
            print("Saved",dest)
    except NotImplementedError:
        parser.error("Implement estimate_focal first, then run --grade.")
    except (AssertionError,ValueError,TypeError,ArithmeticError,OSError) as error:
        parser.error(f"Check estimate_focal or output filename. {error}")
    raise SystemExit(0)
# End fixed measurement protocol


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--focal",type=float,default=500)
    parser.add_argument("--depth",type=float,default=2)
    parser.add_argument("--yaw",type=float,default=0)
    parser.add_argument("--test",action="store_true")
    parser.add_argument("--grade",action="store_true")
    parser.add_argument("--design",action="store_true",help="second board, noise and validation")
    parser.add_argument("--grade-design",action="store_true",help="check optional centered fit")
    for key,value in dict(mid=.25,half=.05,shift=6.,sigma=1.,radial=0.).items():
        parser.add_argument("--"+key,type=float,default=value)
    parser.add_argument("--log",metavar="NEW.md",help="record fixed lab trials after core checks. Use - for stdout")
    args = parser.parse_args()
    _log_cli(parser,args.log)
    if args.grade_design:
        check_design()
        try:
            grade_design()
        except (AssertionError,NotImplementedError) as error:
            raise SystemExit(f"Check fit_intrinsics · {error}") from None
    elif args.design:
        try:
            print_design(args.mid,args.half,args.shift,args.sigma,args.radial)
        except ValueError as error:
            parser.error(str(error))
    elif args.test or args.grade:
        check()
        check_design()
        if args.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · estimate_focal · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check estimate_focal · {error}") from None
    else:
        run(args.focal,args.yaw,args.depth)
