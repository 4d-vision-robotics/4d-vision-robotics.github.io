"""Memory study. Predict a stored scalar from a two-component descriptor.
Independent toy model for the LoGeR reading, using only the standard library.
"""
from argparse import ArgumentParser
from math import sqrt, isclose, isfinite
from typing import NamedTuple
import csv

A_VALUE = .6
B_VALUE = -.4


class Recall(NamedTuple):
    step: int
    read_a: float
    read_b: float
    cache_a: object
    combined_a: float


def dot(a,b):
    if not a or len(a)!=len(b):
        raise ValueError("expected nonempty vectors of identical length")
    return sum(x*y for x,y in zip(a,b))


def keys(rho):
    if not 0<=rho<=1:
        raise ValueError("use similarity in [0, 1]")
    return (1.,0.), (rho,sqrt(1-rho*rho))


def retrieve(records,query,capacity):
    """Search the last capacity records for the most recent identical descriptor."""
    if not isinstance(capacity,int) or capacity<0:
        raise ValueError("use a nonnegative integer capacity")
    if capacity:
        for key,x in reversed(records[-capacity:]):
            if key==query:
                return x
    return None


def predictions(rho=.6,rate=.5,repeats=3,capacity=3):
    """Closed-form control for this particular stream. Probe after each write."""
    a,b=keys(rho)
    if not 0<=rate<=1.5 or not isinstance(repeats,int) or repeats<0:
        raise ValueError("rate in [0, 1.5] and nonnegative integer repeats required")
    records=[(a,A_VALUE)]
    initial=rate*A_VALUE
    correction=B_VALUE-rho*initial
    for j in range(repeats+1):
        delta=correction*(1-(1-rate)**j)
        read_a=initial+rho*delta
        read_b=rho*initial+delta
        hit=retrieve(records,a,capacity)
        yield Recall(j,read_a,read_b,hit,read_a if hit is None else hit)
        records.append((b,B_VALUE))


def read_then_write(weights,key,target,rate):
    """Return (prediction BEFORE the write, updated tuple of weights).

    Model output is the dot product, loss is half the squared residual.
    Take one gradient step on the supplied vector without normalizing it.
    Do not mutate inputs. Accept all finite learning rates in [0, 1.5].
    Reject mismatched or empty vectors, nonfinite data and invalid rates
    with ValueError. A zero vector is valid and carries no information.
    """
    raise NotImplementedError("Apply one squared-loss update")


def replay(rho,rate,repeats):
    """Log pre-write predictions and post-write probes separately."""
    a,b=keys(rho)
    weights=(0.,0.)
    for j,(key,label) in enumerate([(a,A_VALUE)]+[(b,B_VALUE)]*repeats):
        before,weights=read_then_write(weights,key,label,rate)
        yield j,before,dot(weights,a),dot(weights,b)


def check():
    assert retrieve([((1.,),0.)],(1.,),1)==0.
    assert retrieve([((1.,),0.)],(1.,),0) is None
    for rho in (0,.2,.6,.95,1):
        a,b=keys(rho)
        assert isclose(dot(b,b),1.) and isclose(dot(a,b),rho)
        states=list(predictions(rho,1.,4,3))
        assert states[2].cache_a==(-.4 if rho==1 else .6)
        assert states[3].cache_a==(-.4 if rho==1 else None)
        assert isclose(states[-1].read_b,-.4)
    base=list(predictions())
    assert isclose(base[-1].read_a,-.0045)
    assert isclose(base[-1].read_b,-.3275)
    assert isclose(list(predictions(0,1,9))[-1].read_a,.6)
    assert all(s.read_a==s.read_b==0 for s in predictions(rate=0))
    print("PASS: normalized keys, collision, zero window and closed-form states")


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
    weights=[.2,-.1]
    key=[.6,.8]
    got=read_then_write(weights,key,.54,.5)
    expect(got[0],.04,"Read first · predict from the incoming weights before using the label.")
    expect(got[1],(.35,.10),"Gradient step · use the signed residual, key components and learning rate.")
    assert isinstance(got[1],tuple), "Return an immutable weight tuple"
    expect(weights,[.2,-.1],"Input mutation · preserve the previous state for comparison.")
    expect(key,[.6,.8],"Input mutation · treat the descriptor as read-only.")
    expect(read_then_write((1.,0.,0.),(0.,-2.,1.),.5,.2),(0.,(1.,-.2,.1)),
           "Raw features · use every supplied dimension without rescaling.")
    expect(read_then_write((1.,2.),(0.,0.),1.,1.),(0.,(1.,2.)),
           "Zero descriptor · no component can change.")
    for rho in (0.,.35,.8,1.):
        for rate in (0.,.35,1.,1.5):
            expected=list(predictions(rho,rate,10))
            result=list(replay(rho,rate,10))
            for j,before,a,b in result:
                prior=expected[j-1].read_b if j else 0.
                expect((before,a,b),(prior,expected[j].read_a,expected[j].read_b),
                       "Replay · keep the old state for the prediction and use the updated state for probes.")
    for args in [((),(),.5,1),((1.,),(1.,2.),.2,.3),((1.,),(1.,),0.,-.1),
                 ((0.,),(1.,),1.,1.6),((float("nan"),),(1.,),0.,1.),
                 ((0.,),(float("inf"),),1.,0.),((1.,),(1.,),float("inf"),1.)]:
        expect_invalid(read_then_write,args,"Domain · reject invalid lengths, learning rates and nonfinite inputs.")
    print("PASS: read order, gradient, replay, nonunit features and invalid inputs")


class Chunk(NamedTuple):
    first: int
    last: int
    ready: int
    start: int
    finish: int


class Delivery(NamedTuple):
    frame: int
    chunk: int
    captured: int
    lookahead: int
    fill_ms: int
    queue_ms: int
    compute_ms: int
    issued: int
    latency_ms: int
    on_time: bool
    full_change_mm: float
    prefix_change_mm: float


def checked_times(capture,width,shared,stall):
    """The last timestamp also signals end of input. The clip may be empty."""
    times=tuple(capture)
    if (any(type(x) is not int for x in (width,shared,stall)) or
        not 0<=shared<width or stall<0 or
        any(type(x) is not int or x<0 for x in times) or
        any(a>=b for a,b in zip(times,times[1:]))):
        raise ValueError("Use increasing nonnegative integer times, 0 <= shared < width and stall >= 0.")
    return times


def service(length,j,stall):
    """Illustrative milliseconds on one worker. Extra cost only on chunk 2."""
    return 12+8*length+length*length+(stall if j==2 else 0)


def timeline(capture,width,shared,stall):
    """Schedule all chunks and return a list of Chunk records, in processing order.

    Validate and consume capture once with checked_times. Reuse 'shared' frames
    in the next job, but never create a job without at least one fresh frame.
    Indices are inclusive, frames start at 0, and end-of-input is explicit.
    Start each job when its final input and the single worker are both ready.
    Use service(actual_length, zero_based_job_index, stall), including the tail.
    Implement the recurrence directly. Do not call reference_timeline.
    """
    raise NotImplementedError("Schedule chunks on one worker and flush the final partial chunk.")


def reference_timeline(capture,width,shared,stall):
    """Arrival-driven control. The buffer retains the most recent overlap."""
    times=checked_times(capture,width,shared,stall)
    buffer=[]
    out=[]
    free=0
    for k,t in enumerate(times):
        buffer.append(k)
        if len(buffer)==width or k+1==len(times):
            start=max(t,free)
            free=start+service(len(buffer),len(out),stall)
            out.append(Chunk(buffer[0],k,t,start,free))
            buffer=buffer[len(buffer)-shared:]
    return out


def deliveries(capture,jobs,deadline,pulse):
    """First release wins. Measure the effect of a +120 mm spike on a chunk mean."""
    if type(deadline) is not int or deadline<0 or type(pulse) is not int or not 0<=pulse<len(capture):
        raise ValueError("Need a nonnegative deadline and a pulse on a captured frame.")
    out=[]
    for j,(lo,hi,ready,start,finish) in enumerate(jobs):
        for k in range(len(out),hi+1):
            t=capture[k]
            delta=120/(hi-lo+1) if lo<=pulse<=hi else 0.
            prefix=120/(k-lo+1) if lo<=pulse<=k else 0.
            out.append(Delivery(k,j,t,hi-k,ready-t,start-ready,finish-start,finish,
                                finish-t,finish-t<=deadline,delta,prefix))
    return out


def stream(width=4,shared=1,period=40,stall=0,deadline=120,pulse=6,plan=reference_timeline):
    if type(period) is not int or period<=0:
        raise ValueError("Capture period must be a positive integer.")
    capture=[k*period for k in range(23)]
    jobs=plan(iter(capture),width,shared,stall)
    return jobs,deliveries(capture,jobs,deadline,pulse)


def summary_stats(rows):
    if not rows:
        raise ValueError("Need at least one release.")
    delays=sorted(r.latency_ms for r in rows)
    return (sum(r.on_time for r in rows),sum(delays)/len(rows),
            delays[(95*len(rows)+99)//100-1],max(delays))


def export_timing(path,jobs,rows):
    with open(path,"x",encoding="utf-8",newline="") as f:
        out=csv.writer(f)
        out.writerow(Delivery._fields+("chunk_first","chunk_last","ready","start"))
        for r in rows:
            out.writerow(tuple(r)+tuple(jobs[r.chunk][:4]))


def grade_timing():
    for times,width,shared,stall,expected in [
        ([],3,1,0,[]),([17],4,1,120,[(0,0,17,17,38)]),
        ([0,40,80,120],4,1,0,[(0,3,120,120,180)]),
        ([8,21,61,77,91],3,1,50,[(0,2,61,61,106),(2,4,91,106,151)]),
        ([0,2,8],1,0,12,[(0,0,0,0,21),(1,1,2,21,42),(2,2,8,42,75)])]:
        expect(timeline(iter(times),width,shared,stall),expected,
               "Check inclusive endpoints, actual tail size and the zero-based stall index.",0.)
    for length,width,shared,stall in [(23,4,1,0),(17,5,4,120),(22,9,0,30),(12,20,10,80),(15,3,2,17)]:
        times=[i*11+i*i for i in range(length)]
        jobs=timeline(iter(times),width,shared,stall)
        if not isinstance(jobs,list) or not all(isinstance(j,Chunk) and all(type(x) is int for x in j) for j in jobs):
            raise AssertionError("Return a list of Chunk records with integer timestamps.")
        expect(jobs,reference_timeline(times,width,shared,stall),
               "Do not assume uniform capture or emit an overlap-only job.",0.)
    for args in [([2,2],2,0,10),([9,3],2,1,0),([-1],2,0,0),([],0,0,0),
                 ([1],2,2,0),([3],4,-1,0),([0],4,0,-2),([1.5],2,0,1),
                 ([False],2,1,0),([0],True,0,0),([0],4,1,True)]:
        expect_invalid(timeline,args,"Reject invalid times and chunk parameters, including booleans.")
    print("PASS: increasing timestamps, overlap ownership, tail flush, queue and stall")


def show_stream(opt):
    jobs,rows=stream(opt.chunk,opt.overlap,opt.period_ms,opt.stall_ms,opt.budget_ms,opt.pulse,
                     timeline if opt.mine else reference_timeline)
    print("chunk | first last ready start finish (ms)")
    for j,job in enumerate(jobs):
        print(j,*job)
    if not 0<=opt.frame<len(rows):
        raise ValueError("Frame must be in [0,22].")
    print(rows[opt.frame])
    n,mean,p95,worst=summary_stats(rows)
    print("On time",n,"of",len(rows),"| mean, p95, max (ms)",round(mean,3),p95,worst)
    print("Earlier outputs changed by pulse",[r.frame for r in rows if r.frame<opt.pulse and r.full_change_mm])
    if opt.csv:
        export_timing(opt.csv,jobs,rows)


if __name__=="__main__":
    p=ArgumentParser(description=__doc__)
    for name,initial in dict(rho=.6,rate=.5,repeats=3,capacity=3).items():
        p.add_argument("--"+name,type=type(initial),default=initial)
    for name in ("test","grade","replay"):
        p.add_argument("--"+name,action="store_true")
    stream_args=p.add_argument_group("chunk latency and future observations")
    for name,default in [("chunk",4),("overlap",1),("period-ms",40),("stall-ms",0),
                         ("budget-ms",120),("pulse",6),("frame",5)]:
        stream_args.add_argument("--"+name,type=int,default=default)
    for arg in ("timing","mine","grade-timing"):
        stream_args.add_argument("--"+arg,action="store_true")
    stream_args.add_argument("--csv",help="Write first releases to a new CSV")
    opt=p.parse_args()
    target="timeline" if opt.grade_timing or opt.mine else "read_then_write"
    try:
        if opt.grade_timing:
            grade_timing()
            raise SystemExit(0)
        if opt.timing or opt.mine or opt.csv:
            show_stream(opt)
            raise SystemExit(0)
        if opt.repeats<0 or opt.repeats>10000:
            p.error("use 0 to 10000 B writes")
        rows=list(predictions(opt.rho,opt.rate,opt.repeats,opt.capacity))
        if opt.test or opt.grade:
            check()
            if opt.grade:
                grade()
        elif opt.replay:
            print("j | current pre-write | A after | B after (m)")
            for j,x,a,b in replay(opt.rho,opt.rate,opt.repeats):
                print(j,*[round(z,6) for z in (x,a,b)])
        else:
            print("B writes | A via weights | B via weights | A via cache | A combined (m)")
            for row in rows:
                print(row.step,*["missing" if z is None else round(z,6) for z in row[1:]])
    except NotImplementedError as e:
        raise SystemExit(f"To implement · {target} · {e}") from None
    except AssertionError as e:
        raise SystemExit(f"Check {target} · {e}") from None
    except (ValueError,OSError) as e:
        p.error(str(e))
