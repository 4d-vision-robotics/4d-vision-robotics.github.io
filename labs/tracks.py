"""Lab 3 | Recover identity after a crossing.

python3 tracks.py --gap 2 --camera-speed 0.3
python3 tracks.py --test
python3 tracks.py --cues PPPPPP --flip .15
Complete posterior before --grade-cues.
Complete predict() and run python3 tracks.py --grade.
"""
from argparse import ArgumentParser
from math import isclose


def sequence(gap=0, camera_speed=.3, drift=0., bounce=False):
    """Return observations and separate evaluation labels. Time in seconds."""
    if not 0 <= gap <= 7:
        raise ValueError("gap must be between 0 and 7")
    rows, truth = [], []
    for k in range(11):
        t=k*.2
        a=-1+t
        if bounce:
            a=-abs(a)
        truth.append(a)
        center=camera_speed*t
        # The observations have no ID field. Sorting removes generation order.
        candidates=sorted([a-center,-a-center])
        if 4<=k<4+gap:
            candidates=[]
        world=[x+center+drift*t for x in candidates]
        rows.append((t,world))
    return rows,truth


def predict(history,t):
    """History contains (time, chosen world x) pairs for successful detections."""
    raise NotImplementedError("Extrapolate the two most recent valid observations")


def track(rows, model=lambda history,t: history[-1][1]):
    """Query the left bead at frame 0. Ties select the left candidate."""
    history, output=[],[]
    for t, candidates in rows:
        if not candidates:
            output.append(None)
            continue
        target=model(history,t) if history else min(candidates)
        value=min(candidates,key=lambda x:(round(abs(target-x),12),x))
        history.append((t,value))
        output.append(value)
    return output


def metrics(pred, truth):
    if len(pred)!=len(truth) or not truth:
        raise ValueError("matching nonempty time axes required")
    errors=[abs(x-y) for x,y in zip(pred,truth) if x is not None]
    return (sum(errors)/len(errors) if errors else None, len(errors)/len(truth))


# Study 03. An ambiguous crossing with an appearance tag that can be inverted
# for a whole clip. P and B denote pass and bounce. ? denotes a missing read.

def check_params(prior,accuracy,flip):
    if not (0<=prior<=1 and .5<=accuracy<1 and 0<=flip<=.5):
        raise ValueError("prior in [0,1], accuracy in [.5,1), shared flip in [0,.5]")


def cue_likelihoods(right,left,accuracy,flip):
    """Likelihood of ONE ordered read sequence, given pass and given bounce."""
    normal=accuracy**right*(1-accuracy)**left
    inverted=accuracy**left*(1-accuracy)**right
    return ((1-flip)*normal+flip*inverted,
            (1-flip)*inverted+flip*normal)


def evidence(reads,prior=.5,accuracy=.8,flip=.15,independent=False):
    """Short-sequence control, integrating out a shared or freshly sampled flip."""
    check_params(prior,accuracy,flip)
    reads=list(reads)
    if any(c not in ("P","B","?") for c in reads):
        raise ValueError("each read must be P, B or ?")
    h,j=reads.count("P"),reads.count("B")
    if h+j>12:
        raise ValueError("short-sequence control allows at most twelve observed cues")
    if independent:
        accuracy=(1-flip)*accuracy+flip*(1-accuracy)
        flip=0.
    p,b=cue_likelihoods(h,j,accuracy,flip)
    return prior*p/(prior*p+(1-prior)*b)


def decide(prob,cost):
    """A tie with the defer cost means abstain. Loss for an identity error is one."""
    if not (0<=prob<=1 and 0<=cost<=.5):
        raise ValueError("probability in [0,1] and deferral cost in [0,.5]")
    if min(prob,1-prob)>=cost-1e-12:
        return "defer"
    return "pass" if prob>.5 else "bounce"


def cue_audit(n,prior=.5,accuracy=.8,flip=.15,cost=.1,independent=False):
    """Evaluate both decision rules under the same true shared-flip distribution.

    Return answer coverage, error among answers, overall loss and Brier score.
    The latter averages squared probability error over every clip, including deferrals.
    """
    from math import comb
    check_params(prior,accuracy,flip)
    if type(n) is not int or not 0<=n<=12:
        raise ValueError("use 0 to 12 observed cues")
    answered=wrong=loss=brier=total=0.
    for h in range(n+1):
        p,b=cue_likelihoods(h,n-h,accuracy,flip)
        mass_p=prior*comb(n,h)*p
        mass_b=(1-prior)*comb(n,h)*b
        prob=evidence("P"*h+"B"*(n-h),prior,accuracy,flip,independent)
        action=decide(prob,cost)
        mass=mass_p+mass_b
        total+=mass
        brier+=mass_p*(1-prob)**2+mass_b*prob**2
        if action=="defer":
            loss+=cost*mass
        else:
            answered+=mass
            error=mass_b if action=="pass" else mass_p
            wrong+=error
            loss+=error
    assert isclose(total,1.,abs_tol=1e-12)
    return answered,wrong/answered if answered else None,loss,brier


def cue_report(reads,prior,accuracy,flip,cost):
    for mode in (False,True):
        prob=evidence(reads,prior,accuracy,flip,mode)
        print("Fresh flip" if mode else "Shared flip","P(pass)",round(prob,8),decide(prob,cost))
        summary=cue_audit(len(reads.replace("?","")),prior,accuracy,flip,cost,mode)
        print("coverage, conditional error, loss, Brier",
              [None if v is None else round(v,8) for v in summary])


def check_cues():
    assert evidence("??",.7)==.7
    assert isclose(evidence("P"),.71)
    assert isclose(evidence("B"),.29)
    assert isclose(evidence("PP?BB",.3),.3)
    assert isclose(evidence("PPP",.5,.8,.5),.5)
    assert isclose(evidence("PPPPPP"),(.85*4**6+.15)/(4**6+1))
    assert decide(.90,.10)=="defer" and decide(.91,.10)=="pass"
    assert decide(.09,.10)=="bounce"
    for n in range(13):
        a=cue_audit(n)
        b=cue_audit(n,independent=True)
        assert a[1] is None and isclose(a[2],.1)
        assert a[2]<=b[2]+1e-12 and a[3]<=b[3]+1e-12
    print("PASS: identical one-read marginals, symmetric evidence, risk and hidden failures")


def posterior(reads,prior,accuracy,flip):
    """Return the probability of pass under the shared-flip model.
    Maintain the four joint masses (pass/bounce crossed with normal/inverted).
    Accept a one-pass stream of P, B, ? and update after each observed read.
    Use check_params for the parameter ranges. Reject invalid reads with ValueError.
    """
    raise NotImplementedError("Update four log weights and marginalize the polarity")


def check():
    rows, truth=sequence()
    nearest=track(rows)
    assert isclose(nearest[-1],-1)
    assert isclose(metrics(nearest,truth)[0],6/11)
    assert metrics([None],[1])==(None,0)
    assert metrics([-1,None,1],[-1,.2,1])==(0,2/3)
    assert sequence(bounce=True)[0]==rows
    assert isclose(metrics(track(sequence(2)[0]),truth)[1],9/11)
    print("PASS: ID swap, identical detections, valid-only metrics")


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
    expect(predict([(0,-1)],.1),-1.,
           "Initialization · one sample gives a position but no velocity estimate.")
    expect(predict([(0,1),(.5,.75)],2),0.,
           "Time scale · distinguish the historical interval from the gap to the query.")
    expect(predict([(0,9),(.5,1.),(1.25,1.75)],2.5),3.,
           "History · use the latest two valid positions, including their timestamps.")
    expect(predict([(10.,-1.),(10.5,-.25)],10.5),-.25,
           "Coincident query · zero extrapolation time must return the latest position.")
    history=[(.2,.1),(.5,.4)]
    original=history.copy()
    expect(predict(history,1.1),1.,
           "Irregular samples · check the sign and elapsed time.")
    expect(history,original,"State · prediction should not edit the measurement history.")
    for gap in (0,2,4):
        rows, truth=sequence(gap)
        error,coverage=metrics(track(rows,predict),truth)
        expect(error,0.,f"Crossing with {gap} hidden frames · extrapolate across the full gap.")
        expect(coverage,(11-gap)/11,"Visibility · keep the original support of the detections.")
    rows,truth=sequence(bounce=True)
    expect(metrics(track(rows,predict),truth)[0],6/11,
           "Reversal · a constant-velocity rule should fail on the indistinguishable bounce.")
    print("PASS: unequal intervals, history, crossing, coverage and expected failure on reversal")


def grade_cues():
    for reads,p,r,q,answer,label in [
        ("??",.28,.8,.15,.28,"Missing · preserve the specified prior."),
        ("P",.5,.8,.15,.71,"Marginal · average over the two possible clip polarities."),
        ("PPPPPP",.5,.8,.15,(.85*4096+.15)/4097,"Shared state · keep the same flip across all reads."),
        ("B?P?B",.75,.8,.2,evidence("BBP",.75,.8,.2),"Sign · a bounce vote favors the opposite two states."),
        ("PB?PP",.1,.9,.5,.1,"Unknown polarity · at a 50% flip rate the pattern cannot identify the branch."),
        ("P"*1500,.5,.8,.15,.85,"Long runs · normalize every update to preserve evidence."),
        ("P"*1500+"B"*1500,.5,.8,.15,.5,"Balanced run · retain weak hypotheses in log space."),
        ("B"*1500,1.,.8,0.,1.,"Certain prior · impossible branches start with zero mass.")]:
        expect(posterior(iter(reads),p,r,q),answer,label)
    for args in [("X",.4,.75,.1),("?",1.1,.8,.2),("P",.1,1.,0.),("B",.4,.8,-.1)]:
        expect_invalid(posterior,args,"Domain · check all read symbols and probability ranges.")
    print("PASS: missing reads, polarity, streaming updates, long runs and invalid inputs")


# Fixed measurement protocol · generated from author/protocols
def protocol(blank):
    rows=[]
    for gap in (0,2,4):
        for name,bounce,drift in (("pass",False,0.),("bounce",True,0.),("drift",False,.03)):
            cells=[gap,name,drift]
            if blank:
                cells+=[""]*6
            else:
                inputs,truth=sequence(gap,.3,drift,bounce)
                nearest=track(inputs)
                forecast=track(inputs,predict)
                errors,coverage=metrics(nearest,truth)
                other,coverage2=metrics(forecast,truth)
                if coverage!=coverage2:
                    raise ValueError("The two trackers should use the same detections.")
                first=next((i for i,(x,y) in enumerate(zip(nearest,forecast))
                            if x is not None and y is not None and abs(x-y)>1e-9),None)
                cells+=[sum(x is not None for x in nearest),coverage,errors,other,
                        "none" if first is None else first,"none" if first is None else inputs[first][0]]
            rows.append((name+"-"+str(gap),cells))
    test=("Crossing and outage",
          "Eleven samples spaced 0.2 s apart, camera speed +0.3 m/s. A gap starts at index 4. "
          "Pass and bounce use the same sorted detections. Drift changes only the reported pose, in the pass world. "
          "The first disagreement compares chosen coordinates to a 1e−9 m tolerance.",
          ["Gap","World or change","Drift m/s","reported","coverage","hold MAE m","velocity MAE m","first index","first t s"],rows)
    checks=[]
    for index in range(11):
        values=[index,index/5]
        if blank:
            values+=[""]*6
        else:
            if index==0:
                data,straight=sequence(2)
                same,bounce=sequence(2,bounce=True)
                if same!=data:
                    raise ValueError("Only evaluation labels should change under reversal.")
                near=track(data)
                future=track(data,predict)
            choices=data[index][1]
            values+=[*(choices if choices else [None,None]),near[index],future[index],straight[index],bounce[index]]
        checks.append(("F"+str(index),values))
    frame=("Shared measurements, two scoring conventions",
           "Gap 2 with zero pose drift. Every position is in world meters. Empty candidate sets give undefined estimates. "
           "The pass and bounce columns are evaluation labels. Both histories must be frozen before scoring.",
           ["Index","t s","left","right","hold","velocity","pass truth","bounce truth"],checks)
    return ("03 · Track identity","predict",
            "Predict the first disagreement for gap 2. Which branch does the model prefer if a part turns around while hidden?",
            ["Recover the last two successful timestamps by hand. Check the first prediction after the gap.",
             "Compare the same frozen choices against both sets of labels. Report MAE together with coverage.",
             "Separate an error in the chosen candidate from the position offset in the drifting run.",
             "Design a new case with an irregular time interval and explain what a one-frame predictor would do."],
            [test,frame])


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
         "    python3 tracks.py --grade","    python3 tracks.py --log tracks-run.md",
         "    # Notebook equivalent", "    save_log('tracks-run.md')","",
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
        parser.error("Implement predict first, then run --grade.")
    except (AssertionError,ValueError,TypeError,ArithmeticError,OSError) as error:
        parser.error(f"Check predict or output filename. {error}")
    raise SystemExit(0)
# End fixed measurement protocol


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    p.add_argument("--gap",type=int,default=0)
    p.add_argument("--camera-speed",type=float,default=.3)
    p.add_argument("--drift",type=float,default=0)
    for flag in ("test","grade","bounce","velocity"):
        p.add_argument("--"+flag,action="store_true")
    p.add_argument("--cues",metavar="READS",help="ordered P/B/? symbols, up to 12 observed")
    p.add_argument("--grade-cues",action="store_true")
    for name,default in dict(prior=.5,accuracy=.8,flip=.15,cost=.10).items():
        p.add_argument("--"+name,type=float,default=default)
    p.add_argument("--log",metavar="NEW.md",help="record fixed lab trials after core checks. Use - for stdout")
    a=p.parse_args()
    _log_cli(p,a.log)
    if a.grade_cues:
        check_cues()
        try:
            grade_cues()
        except (AssertionError,NotImplementedError) as error:
            raise SystemExit(f"Check posterior · {error}") from None
    elif a.cues is not None:
        try:
            cue_report(a.cues,a.prior,a.accuracy,a.flip,a.cost)
        except ValueError as error:
            p.error(str(error))
    elif a.test or a.grade:
        check()
        check_cues()
        if a.grade:
            try:
                grade()
            except NotImplementedError as error:
                raise SystemExit(f"To implement · predict · {error}") from None
            except AssertionError as error:
                raise SystemExit(f"Check predict · {error}") from None
    else:
        rows,truth=sequence(a.gap,a.camera_speed,a.drift,a.bounce)
        pred=track(rows,predict) if a.velocity else track(rows)
        print("t, candidates, chosen x, true x (evaluation only)")
        for (t,c),x,y in zip(rows,pred,truth):
            print(round(t,2),[round(v,3) for v in c],None if x is None else round(x,3),round(y,3))
        print("MAE (m), coverage",metrics(pred,truth))
