"""Lab 2 | Rigid flow, visibility and threshold selection.

python3 motion.py --depth 2.5 --threshold 4
python3 motion.py --test
python3 motion.py --sweep --arc .04 --object-arc .02
Complete fit_motion before --grade-sweep.
Complete score() and run python3 motion.py --grade.
"""
from math import radians, sin, cos, isclose
from argparse import ArgumentParser


def shift(x, z, dx, travel, yaw=0.0):
    """Horizontal flow in px. Initial camera at origin, final yaw in degrees."""
    if z <= 0:
        raise ValueError("invalid initial depth")
    x1 = x + dx - travel
    c, s = cos(radians(yaw)), sin(radians(yaw))
    # Invert the camera pose to obtain the second camera coordinates.
    x2, z2 = c*x1 - s*z, s*x1 + c*z
    if z2 <= 0:
        return None
    u0, u1 = 320+500*x/z, 320+500*x2/z2
    if not (0 <= u0 < 640 and 0 <= u1 < 640):
        return None
    return u1-u0


def observations(depth, travel, block, yaw, bias=0.0):
    """Yield (dynamic truth, observed flow, predicted flow) for 2 x 9 sites."""
    if depth <= 0:
        raise ValueError("positive estimated depth required")
    for dx in (0., block):
        for k in range(-4,5):
            x = k*.2
            observed = shift(x,2,dx,travel,yaw)
            if k == -3:  # artificial occlusion at both rows
                observed = None
            if observed is not None:
                observed += bias*(k%3 - 1)
            # Hold the source pixel fixed while varying its assumed depth.
            predicted = shift(x*depth/2,depth,0,travel,yaw)
            yield dx != 0, observed, predicted


def classify(obs, pred, h):
    if h < 0:
        raise ValueError("threshold must be nonnegative")
    if obs is None or pred is None:
        return None
    return abs(obs-pred)>h+1e-9


def score(rows, threshold):
    """Return (TP, FP, TN, FN, ignored). Never treat an invalid match as static."""
    raise NotImplementedError("Use classify and count each row exactly once")


# Study 02. Horizontal motion over a one-second interval. t is in seconds.
# Only the fitting rows enter the estimator. The reverse pass is for testing.
FLOW_F = 500.
CAM_END = .10


def bend(t):
    """Dimensionless arc for a sweep of duration one second."""
    return 4*t*(1-t)


def flow_trial(depth=2.,speed=.06,arc=.04,object_arc=0.,jitter=0.):
    """Return four (t, measured camera X, pixel displacement) rows and a clean reverse endpoint."""
    if not (1<=depth<=5 and -.1<=speed<=.15 and abs(arc)<=.08 and
            abs(object_arc)<=.06 and 0<=jitter<=2):
        raise ValueError("depth 1..5 m, speed -.10.. .15 m/s, |arc| <= .08 m, |object_arc| <= .06 m, jitter 0..2 px")
    rows=[]
    for j,sign in enumerate((1,-1,-1,1),1):
        t=j/4
        camera=CAM_END*t+arc*bend(t)
        target=speed*t+object_arc*bend(t)
        du=FLOW_F*(target-camera)/depth+jitter*sign
        rows.append((t,camera,du))
    return rows,FLOW_F*(speed+CAM_END)/depth


def perpendicular(values,times):
    """Remove the component parallel to the sampled time vector."""
    s=sum(t*t for t in times)
    if not s:
        return [0.]*len(times)
    rate=sum(v*t for v,t in zip(values,times))/s
    return [v-rate*t for v,t in zip(values,times)]


def projected_fit(samples):
    """Supplied control. Returns (v/Z, 1/Z) or None for rank loss."""
    data=list(samples)
    if not data:
        return None
    times,centers,pixels=zip(*data)
    c=perpendicular(centers,times)
    residual=perpendicular(pixels,times)
    energy=sum(v*v for v in c)
    if energy<=1e-20:
        return None
    rho=-sum(x*y for x,y in zip(c,residual))/(FLOW_F*energy)
    rate=sum(t*(u/FLOW_F+rho*x) for t,x,u in data)/sum(t*t for t in times)
    return rate,rho


def flow_metrics(samples,reverse,model):
    """RMS of the fitted image track, inverse depth, depth, speed and signed test error."""
    rows=list(samples)
    if not rows:
        raise ValueError("empty trajectory")
    if model is None:
        error=perpendicular([u for _,_,u in rows],[t for t,_,_ in rows])
        rho=depth=speed=held=None
    else:
        rate,rho=model
        error=[FLOW_F*(t*rate-c*rho)-u for t,c,u in rows]
        if rho>1e-9:
            depth,speed=1/rho,rate/rho
            held=FLOW_F*(rate+CAM_END*rho)-reverse
        else:
            depth=speed=held=None
    rms=(sum(e*e for e in error)/len(rows))**.5
    return rms,rho,depth,speed,held


def arc_sensitivity(samples,sigma=1.):
    """SD of inverse depth for independent pixel errors. This is a separate noise model."""
    if sigma<0:
        raise ValueError("negative noise scale")
    data=list(samples)
    if not data:
        return None
    t,x,_=zip(*data)
    remaining=perpendicular(x,t)
    norm=sum(a*a for a in remaining)**.5
    return sigma/(FLOW_F*norm) if norm>1e-10 else None


def inspect_arc(depth,speed,arc,object_arc,jitter):
    rows,reverse=flow_trial(depth,speed,arc,object_arc,jitter)
    fit=projected_fit(rows)
    print("time s | camera m | measured displacement px")
    for row in rows:
        print(*(round(v,6) for v in row))
    print("measured reverse endpoint displacement px",round(reverse,6))
    print("fit RMS px, inverse m, depth m, speed m/s, reverse error px")
    print(tuple(None if v is None else round(v,6) for v in flow_metrics(rows,reverse,fit)))
    print("inverse depth SD for independent 1 px errors",arc_sensitivity(rows))
    if fit is None:
        print("Rank loss: motion and depth cannot be separated.")
    elif fit[1]<=1e-9:
        print("No acceptable finite positive depth. Check assumptions before extrapolating.")


def check_arc():
    moving,reverse=flow_trial(arc=0.)
    fixed,other=flow_trial(5.,0.,0.)
    assert all(isclose(r[2],s[2]) for r,s in zip(moving,fixed))
    assert isclose(reverse-other,30.)
    assert projected_fit(fixed) is None and arc_sensitivity(fixed) is None
    for depth,speed,arc in [(2,.06,.04),(3,-.05,-.08),(1,.13,.01)]:
        rows,endpoint=flow_trial(depth,speed,arc)
        model=projected_fit(rows)
        assert all(isclose(a,b,abs_tol=1e-9) for a,b in zip(model,(speed/depth,1/depth)))
        assert abs(flow_metrics(rows,endpoint,model)[-1])<1e-8
    rows,end=flow_trial(object_arc=.02)
    expected=(0.,.25,4.,.02,-25.)
    actual=flow_metrics(rows,end,projected_fit(rows))
    assert all(isclose(a,b,abs_tol=1e-9) for a,b in zip(actual,expected))
    print("PASS: ambiguous uniform sweep, curved paths and motion-model failure")


def fit_motion(samples):
    """Estimate (v/Z, 1/Z) using the two-column normal equations.
    Each (time in seconds, camera X in m, displacement in px) is measured
    from a known starting ray. Return None if the columns are dependent.
    Report signed inverse depth. Keep the reverse test outside the fit.
    """
    raise NotImplementedError("Solve for rate and signed inverse depth")


def check():
    assert isclose(shift(.4,2,0,.1),-25)
    assert isclose(shift(.4,2,.06,.1),-10)
    assert shift(.4,2,4,.1) is None
    assert isclose(shift(.4,2,0,0,10),shift(.8,4,0,0,10))
    assert classify(None,5,1) is None
    assert not classify(10,14,4)
    assert classify(-10,-25,4)
    assert sum(o is None for _,o,_ in observations(2,.1,.06,0))==2
    print("PASS: signs, visibility, pure rotation and threshold boundary")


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
    cases=[
        ([], (0,0,0,0,0), "Empty input · return five counts in the specified order."),
        ([(True,-2,3)], (1,0,0,0,0), "Negative residual · motion magnitude is unsigned."),
        ([(False,9,4)], (0,1,0,0,0), "False positive · the true class is static even though the test fires."),
        ([(False,4,4)], (0,0,1,0,0), "True negative · an accepted static match contributes to TN."),
        ([(True,4,0)], (0,0,0,1,0), "Threshold tie · the rule uses strictly greater than."),
        ([(True,None,0),(False,5,None),(False,None,None)], (0,0,0,0,3),
         "Visibility · unavailable measurements count once each and never vote for static."),
    ]
    for rows,counts,hint in cases:
        expect(score(iter(rows),4), counts, hint)
    expect(score(observations(2,.1,.06,0),4),(8,0,8,0,2),
           "Exact geometry · preserve both rows and both deliberately hidden sites.")
    expect(score(observations(2.5,.1,.06,0),4),(8,8,0,0,2),
           "Biased geometry · static sites may be false positives. Use the observed and predicted values.")
    expect(score([(True,2,0),(False,-3,0)],1),(1,1,0,0,0),
           "Variable threshold · use the supplied value rather than the default of four.")
    print("PASS: five categories, empty input, threshold boundary and biased geometry")


def grade_arc():
    for data in ([],[(1,.2,5)],[(.1,.02,3),(.5,.1,9)],[(0,.2,5),(0,.1,9)]):
        expect(fit_motion(iter(data)),None,
               "Rank · repeated ratios or missing time variation cannot separate the columns.")
    expect(fit_motion(iter([(.5,0,15.),(1,.1,5.)])),(.06,.5),
           "Units · divide displacement by 500 px and invert the sign on the camera column.")
    expect(fit_motion([(.5,.1,5.),(1,0,0.)]),(0.,-.1),
           "Signed fit · retain negative inverse depth as evidence of a failed assumption.")
    for depth,speed,arc,b,jitter in [(1,.05,.04,0,0),(3,-.08,-.02,0,1.5),
                                     (5,.12,.001,0,.25),(2,.06,.04,.04,0),(4,.04,-.04,-.06,.5)]:
        rows,_=flow_trial(depth,speed,arc,b,jitter)
        expect(fit_motion(iter(rows)),projected_fit(rows),
               "Projection · use every valid time and camera offset in the two-by-two system.")
        expect(fit_motion(iter(rows[::-1])),projected_fit(rows),
               "Order · keep the supplied timestamps when permuting the observations.")
    print("PASS: rank, signed estimates, one-pass inputs and five paired sweeps")


# Fixed measurement protocol · generated from author/protocols
def protocol(blank):
    rows=[]
    conditions=[("Z2",2.,.1,0.,2.),("Z25",2.5,.1,0.,2.),
                ("R2",2.,0.,8.,0.),("R25",2.5,0.,8.,0.)]
    for label,z,travel,yaw,noise in conditions:
        for h in ([0,2,4,8,12] if travel else [4]):
            cells=[z,travel,yaw,noise,h]
            if blank:
                cells+=[""]*7
            else:
                tp,fp,tn,fn,ignored=score(observations(z,travel,.06,yaw,noise),h)
                if tp+fp+tn+fn+ignored!=18:
                    raise ValueError("Account for every site once, including missing matches.")
                cells+=[tp,fp,tn,fn,ignored,tp/(tp+fp) if tp+fp else None,
                        tp/(tp+fn) if tp+fn else None]
            rows.append((label+"-"+str(h),cells))
    sweep=("Threshold sweep",
           "18 sites at true depth 2 m. The block moves +0.06 m. Classify absolute residuals. "
           "The translation runs add the offset 2 × ((k mod 3) − 1) px for k = −4 through 4 to observed flow. "
           "The rotation controls turn that offset off. Missing projections are outside the confusion matrix.",
           ["Z est m","travel m","yaw deg","noise px","h px","TP","FP","TN","FN","ignored","precision","recall"],rows)
    traces=[]
    for label,z,travel,yaw,noise in conditions:
        for index,kind in ((4,"table"),(13,"block"),(1,"table")):
            cells=[label,index,kind]
            if blank:
                cells+=[""]*4
            else:
                _,o,s=list(observations(z,travel,.06,yaw,noise))[index]
                guess=classify(o,s,4)
                cells+=[o,s,None if guess is None else o-s,
                        "ignored" if guess is None else "moving" if guess else "static"]
            traces.append((label+"-i"+str(index),cells))
    trace=("Trace one decision",
           "Use the same settings and h = 4 px. Indices start at zero. The first nine rows are table sites. "
           "Undefined flow on one side leaves the other side unchanged.",
           ["Setting","Index","Site","observed px","static px","residual px","call"],traces)
    return ("02 · Static-motion test","score",
            "Predict the residual signs at the central table and block sites. Which settings should make the table insensitive to estimated depth?",
            ["Check one residual against the raw pixels and account for all 18 sites.",
             "Justify a threshold using the 2 m estimate. Keep it fixed while evaluating the 2.5 m estimate.",
             "Compare the clean rotation controls only with one another. Why would comparing them directly with noisy translation confound two changes?",
             "Give a case with no positive predictions and state what happens to precision. Add a threshold-tie test."],
            [sweep,trace])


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
         "    python3 motion.py --grade","    python3 motion.py --log motion-run.md",
         "    # Notebook equivalent", "    save_log('motion-run.md')","",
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
        parser.error("Implement score first, then run --grade.")
    except (AssertionError,ValueError,TypeError,ArithmeticError,OSError) as error:
        parser.error(f"Check score or output filename. {error}")
    raise SystemExit(0)
# End fixed measurement protocol


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    for name, value in dict(depth=2, travel=.1, block=.06, yaw=0, noise=0, threshold=4).items():
        p.add_argument("--"+name,type=float,default=value)
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--sweep",action="store_true",help="study depth and motion observability")
    p.add_argument("--grade-sweep",action="store_true",help="check optional fit_motion")
    for name,value in dict(speed=.06,arc=.04,object_arc=0.,jitter=0.).items():
        p.add_argument("--"+name.replace("_","-"),type=float,default=value)
    p.add_argument("--log",metavar="NEW.md",help="record fixed lab trials after core checks. Use - for stdout")
    a=p.parse_args()
    _log_cli(p,a.log)
    if a.grade_sweep:
        check_arc()
        try:
            grade_arc()
        except (AssertionError,NotImplementedError) as error:
            raise SystemExit(f"Check fit_motion · {error}") from None
    elif a.sweep:
        try:
            inspect_arc(a.depth,a.speed,a.arc,a.object_arc,a.jitter)
        except ValueError as error:
            p.error(str(error))
    elif a.test or a.grade:
        check()
        check_arc()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · score · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check score · {error}") from None
    else:
        print("truth, observed px, static px, residual px, flagged")
        for dyn,o,s in observations(a.depth,a.travel,a.block,a.yaw,a.noise):
            label=classify(o,s,a.threshold)
            if label is None:
                print(dyn,"ignored")
            else:
                print(dyn,*[round(x,3) for x in (o,s,o-s)],label)
