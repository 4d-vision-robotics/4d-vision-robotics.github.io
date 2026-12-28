"""Lab 4 | Bias, stochastic error and the cost of a local window.

python3 drift.py --period 14 --noise 1 --trials 100
python3 drift.py --test
python3 drift.py --fusion --gain .5 --survey 10 --repeats 500
Complete moments before --grade-fusion.
Complete comparisons() and run python3 drift.py --grade.
"""
import random
from argparse import ArgumentParser
from statistics import mean
from math import isclose


def route(period=20,bias=2.,offset=0.,noise=0.,seed=0,steps=100):
    """Millimeters. period=0 disables absolute fixes. Values before/after fixes."""
    if period<0 or steps<1 or noise<0:
        raise ValueError("invalid route parameters")
    rng=random.Random(seed)
    e=0.
    for k in range(1,steps+1):
        before=e+bias+rng.gauss(0,noise)
        e=offset if period and k%period==0 else before
        yield k,before,e


def summarize(rows):
    rows=list(rows)
    return (max(max(abs(a),abs(b)) for _,a,b in rows),rows[-1][-1])


def comparisons(n,w):
    """Count causal attention scores including self, at most w keys per query."""
    raise NotImplementedError("Return the sum of row lengths, rejecting n or w below 1")


# Study 04. Position errors in millimeters and variance in square millimeters.
# Simulated odometry and independent marker reads have zero mean.
# A single uncertain survey is shared by all visits on one route.
def validate_fusion(n,interval,gain,odom,read,survey):
    from math import isfinite
    if type(n) is not int or not 1<=n<=240 or type(interval) is not int or not 0<=interval<=240:
        raise ValueError("use 1..240 steps and 0..240 steps between fixes")
    if not 0<=gain<=1 or not all(isfinite(x) and 0<=x<=100 for x in (odom,read,survey)):
        raise ValueError("gain in [0,1], error SDs in [0,100] mm")


def basis_route(n=60,interval=6,gain=.5,odom=2.,read=3.,survey=10.):
    """Control using the coefficient of each independent unit-variance noise source.

    The first coefficient of the shared model is held for the reused survey.
    The fresh model creates another independent survey term for every fix.
    Return per-step (k, pre RMS, shared post RMS, fresh post RMS, survey loading).
    """
    from math import hypot
    validate_fusion(n,interval,gain,odom,read,survey)
    shared=[0.]
    fresh=[]
    loading=0.
    rows=[]
    for k in range(1,n+1):
        shared.append(odom)
        fresh.append(odom)
        before=hypot(*shared)
        if interval and k%interval==0:
            shared=[(1-gain)*v for v in shared]+[gain*read]
            shared[0]+=gain*survey
            fresh=[(1-gain)*v for v in fresh]+[gain*read,gain*survey]
            loading=(1-gain)*loading+gain
        rows.append((k,before,hypot(*shared),hypot(*fresh),loading))
    return rows


def fusion_summary(rows):
    """Final shared and fresh RMS, peak pre/post RMS, time-pooled post RMS and final loading."""
    rows=list(rows)
    if not rows:
        raise ValueError("empty route")
    return (rows[-1][2],rows[-1][3],max(max(r[1:3]) for r in rows),
            mean(r[2]**2 for r in rows)**.5,rows[-1][4])


def sample_route(n,interval,gain,odom,read,survey,seed):
    """One repeat, with the survey drawn only once. Reuse the seed across gains."""
    validate_fusion(n,interval,gain,odom,read,survey)
    rng=random.Random(seed)
    bias=rng.gauss(0,survey)
    e=0.
    for k in range(1,n+1):
        e+=rng.gauss(0,odom)
        if interval and k%interval==0:
            e=(1-gain)*e+gain*(bias+rng.gauss(0,read))
        yield e


def gain_search(n,interval,odom,read,survey,model=basis_route):
    """Minimize final RMS for each survey assumption on a 0.01 grid, ties to lower gain."""
    values=[]
    for j in range(101):
        gain=j/100
        rows=model(n,interval,gain,odom,read,survey)
        actual,naive,_,_,_=fusion_summary(rows)
        values.append((gain,actual,naive))
    return tuple(min(values,key=lambda x:(round(x[i],10),x[0])) for i in [1,2])


def fusion_report(n,interval,gain,odom,read,survey,repeats):
    if not 0<=repeats<=20000:
        raise ValueError("use 0..20000 Monte Carlo trials")
    args=n,interval,gain,odom,read,survey
    rows=basis_route(*args)
    print("step | pre RMS | shared post RMS | fresh post RMS (mm) | survey loading")
    for row in rows:
        if row[0] in (1,n) or (interval and row[0]%interval==0):
            print(*(round(v,6) for v in row))
    print("final shared, final fresh, peak across instants, pooled post (mm), loading")
    print(*(round(v,6) for v in fusion_summary(rows)))
    print("optimize for | gain | actual final RMS | fresh prediction (mm)")
    for name,opt in zip(("shared","fresh"),gain_search(n,interval,odom,read,survey)):
        print(name,*(round(v,6) for v in opt))
    if repeats:
        errors=[list(sample_route(*args,i))[-1] for i in range(repeats)]
        print("Monte Carlo endpoint RMS (mm)",round(mean(e*e for e in errors)**.5,6))


def check_fusion():
    a=basis_route(12,6,.5,2.,3.,10.)
    assert isclose(a[5][1]**2,24.)
    assert isclose(a[5][2]**2,33.25)
    assert isclose(a[5][2],a[5][3])
    assert isclose(a[11][4],.75)
    assert isclose(a[11][2]**2-a[11][3]**2,25.)
    assert all(isclose(r[2],r[3]) for r in basis_route(survey=0))
    assert all(isclose(r[2],r[3]) for r in basis_route(gain=1))
    assert isclose(basis_route(interval=0)[-1][2]**2,240.)
    assert basis_route(interval=0)==basis_route(gain=0.)
    print("PASS: first fix, repeated survey, hard reset, odometry only")


def moments(n,interval,gain,odom,read,survey):
    """Implement the constant-state recurrence using validate_fusion.
    Return the same five columns per step as basis_route without retaining
    individual noise coefficients. Input scales are SDs in millimeters.
    """
    raise NotImplementedError("Track independent variance, common loading and fresh variance")


def check():
    assert summarize(route(20))==(40,0)
    assert summarize(route(14))==(28,4)
    assert summarize(route(0,bias=-2))==(200,-200)
    assert summarize(route(20,offset=30))==(70,30)
    assert summarize(route(100,offset=-300))==(300,-300)
    assert list(route(noise=1,seed=11))==list(route(noise=1,seed=11))
    assert isclose(mean(summarize(route(0,bias=0,noise=1,seed=i))[1] for i in range(500)),0,abs_tol=2)
    print("PASS: signed error, fix boundaries and reproducible noise")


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
    for n,w,expected,hint in (
        (1,1,1,"One query · include the current key."),
        (5,2,9,"Warm-up rows · the first query cannot access two keys."),
        (5,20,15,"Window saturation · a window wider than the sequence still has a causal boundary."),
        (100,1,100,"Width one · only the diagonal survives."),
        (100,10,955,"Long sequence · count the short initial rows before the window fills."),
        (8,3,21,"Count pairs, not the dimensions of the full score matrix.")
    ):
        expect(comparisons(n,w),expected,hint+" Input (n, w) = "+str((n,w)),tolerance=0)
    for args in [(0,2),(3,0),(-1,2),(6,-3)]:
        expect_invalid(comparisons,args,
                       "Dimensions · reject a nonpositive sequence length or window width.")
    print("PASS: causal row counts, saturation and invalid dimensions")


def grade_fusion():
    cases=[
        ((4,0,.5,3.,1.,8.),"Odometry · propagate variance even if corrections are disabled."),
        ((3,2,1.,1.,3.,4.),"Reset · record the error before applying the measurement."),
        ((2,1,.5,0.,0.,10.),"Shared survey · add the common coefficient before squaring."),
        ((8,3,.33,1.2,2.1,0.),"Read noise · square the gain and hold the loading even at zero survey SD."),
        ((60,6,.5,2.,3.,10.),"Repeated visits · propagate both models and include every intermediate step."),
        ((37,9,.17,2.,0.,4.),"Trailing steps · retain measurements after the final correction.") ]
    for args,message in cases:
        rows=list(moments(*args))
        expected=basis_route(*args)
        expect(len(rows),args[0],"Keep exactly one record per step, starting at one.")
        for row,reference in zip(rows,expected):
            expect(row,reference,message+f" Check step {reference[0]}.")
    for args in [(0,3,.5,1.,0.,0.),(3,-1,.5,1.,1.,1.),(5,1,1.1,2.,2.,2.),(3,3,.1,1.,-1.,2.)]:
        expect_invalid(moments,args,"Domain · validate dimensions, gain and noise scales before returning.")
    print("PASS: boundary cases, common loading, measurement variance and end effects")


# Fixed measurement protocol · generated from author/protocols
def protocol(blank):
    masks=[]
    for n,w in ((5,2),(5,8),(32,16),(128,16),(512,16)):
        cells=[n,w]
        if blank:
            cells+=[""]*4
        else:
            local=comparisons(n,w)
            causal=comparisons(n,n)
            cells+=[local,causal,n*n,local/causal]
        masks.append((f"N{n}-W{w}",cells))
    window=("Count valid attention pairs",
            "One token per step. A causal window includes self. Full causal and bidirectional are separate controls. "
            "The last column divides the window count by the full causal count.",
            ["n","w","local","causal","bidirectional","fraction"],masks)
    routes=[]
    for period in (0,14,15,20):
        cells=[period]
        if blank:
            cells+=[""]*4
        else:
            history=list(route(period=period,steps=100))
            peak,final=summarize(history)
            cells+=[peak,max(abs(r[2]) for r in history),final,
                    next(k for k,pre,post in history if abs(pre)==peak)]
        routes.append((f"P{period}",cells))
    fixes=("Before and after a fix",
           "100 steps, +2 mm per step, zero correction offset and zero noise. "
           "Period zero disables corrections. The first peak index is one-based.",
           ["period","pre peak mm","post peak mm","signed end mm","first pre peak"],routes)
    noise=[]
    for bias in (0,2):
        for steps in (25,100,400):
            cells=[steps,bias]
            if blank:
                cells+=[""]*4
            else:
                ends=[summarize(route(period=0,bias=bias,noise=1.,seed=seed,steps=steps))[1]
                      for seed in range(500)]
                avg=mean(ends)
                rms=mean(x*x for x in ends)**.5
                cells+=[avg,rms,mean((x-avg)**2 for x in ends)**.5,ends[0]]
            noise.append((f"B{bias}-N{steps}",cells))
    repeated=("Route ensembles",
              "No corrections, independent Gaussian step noise with standard deviation 1 mm. "
              "Use seeds 0 through 499 at every length. This pairs the bias conditions and reuses prefixes across lengths. "
              "Centered RMS removes the empirical mean and uses denominator 500. The initial state is zero.",
              ["steps","bias mm/step","mean end mm","RMS mm","centered RMS mm","seed 0 end mm"],noise)
    return ("04 · Long sequences","comparisons",
            "Predict whether doubling sequence length doubles each score count. Predict endpoint RMS with and without a nonzero bias.",
            ["Draw the 5 by 5 masks. Explain how saturation changes the count when the window exceeds n.",
             "Check the peak just before a correction and the final result. Would a zero endpoint certify the entire route?",
             "Derive the uncentered RMS prediction. Compare predicted and measured values and explain the effect of centering.",
             "Pair two runs by seed and test how adding a constant bias changes the endpoint. Discuss dependence across lengths."],
            [window,fixes,repeated])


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
         "    python3 drift.py --grade","    python3 drift.py --log drift-run.md",
         "    # Notebook equivalent", "    save_log('drift-run.md')","",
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
        parser.error("Implement comparisons first, then run --grade.")
    except (AssertionError,ValueError,TypeError,ArithmeticError,OSError) as error:
        parser.error(f"Check comparisons or output filename. {error}")
    raise SystemExit(0)
# End fixed measurement protocol


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    for key,val in dict(period=20,bias=2.,offset=0.,noise=0.,trials=1,steps=100).items():
        p.add_argument("--"+key,type=type(val),default=val)
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--fusion",action="store_true")
    p.add_argument("--grade-fusion",action="store_true")
    for key,val in dict(length=60,interval=6,gain=.5,odom=2.,read=3.,survey=10.,repeats=0).items():
        p.add_argument("--"+key,type=type(val),default=val)
    p.add_argument("--log",metavar="NEW.md",help="record fixed lab trials after core checks. Use - for stdout")
    a=p.parse_args()
    _log_cli(p,a.log)
    if a.grade_fusion:
        check_fusion()
        try:
            grade_fusion()
        except (AssertionError,NotImplementedError) as error:
            raise SystemExit(f"Check moments · {error}") from None
    elif a.fusion:
        try:
            fusion_report(a.length,a.interval,a.gain,a.odom,a.read,a.survey,a.repeats)
        except ValueError as error:
            p.error(str(error))
    elif a.test or a.grade:
        check()
        check_fusion()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · comparisons · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check comparisons · {error}") from None
    else:
        if a.trials<1:
            p.error("trials must be positive")
        def trial(seed):
            return route(a.period,a.bias,a.offset,a.noise,seed,a.steps)
        print("k, pre-fix mm, post-fix mm (seed 0)")
        for k,b,e in trial(0):
            if k<=3 or k==a.steps or (a.period and k%a.period==0):
                print(k,round(b,3),round(e,3))
        peaks,final=zip(*(summarize(trial(i)) for i in range(a.trials)))
        print("mean peak |error| (mm)",round(mean(peaks),3))
        print("mean signed endpoint (mm)",round(mean(final),3))
        print("endpoint RMS (mm)",round(mean(x*x for x in final)**.5,3))
