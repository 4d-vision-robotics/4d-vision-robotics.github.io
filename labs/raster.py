"""Depth at the edge | a tiny synthetic RGB-D sequence.

Python 3.9+, standard library. Run with --test, --frame 10, --grade
or --export sequence.zip. Write exports to a new path.
"""
from argparse import ArgumentParser
from math import cos, sin, floor, isfinite, dist, isclose
from typing import NamedTuple
import csv
import io
import struct
import zlib
import zipfile

W, H, F = 128, 88, 118.
CX, CY = (W-1)/2, (H-1)/2
HZ, N = 10, 21
PITCH = -.145


class Box(NamedTuple):
    name: str
    origin: tuple
    yaw: float
    half: tuple


class Scene(NamedTuple):
    eye: tuple
    yaw: float
    part: Box
    screen: Box


class Hit(NamedTuple):
    z: float
    surface: str
    rgb: tuple


class Query(NamedTuple):
    u: float
    v: float
    expected_mm: float
    corners: tuple


class Truth(NamedTuple):
    visible: bool
    surface: str
    actual_mm: float


def scene(k):
    """Meters. Both objects rest on the plane y = 0.22 m."""
    if not isinstance(k, int) or not 0 <= k < N:
        raise ValueError("frame must be an integer from 0 to 20")
    t = k/HZ - 1
    return Scene((.12*t, -.22, .035*cos(2*t)), -.16*t,
                 Box("part", (.49*t, .04, 1.66), .42*t, (.24,.18,.14)),
                 Box("screen", (.046-.32*t, -.01, 1.10), -.18+.2*t, (.115,.23,.07)))


def add(a,b):
    return tuple(x+y for x,y in zip(a,b))


def sub(a,b):
    return tuple(x-y for x,y in zip(a,b))


def yaw(a,p):
    x,y,z = p
    c,s = cos(a),sin(a)
    return (c*x+s*z, y, -s*x+c*z)


def pitch(a,p):
    x,y,z = p
    c,s = cos(a),sin(a)
    return (x, c*y-s*z, s*y+c*z)


def ray(s,u,v):
    """Use camera direction (x,y,1), so the ray parameter is optical Z."""
    return yaw(s.yaw, pitch(PITCH, ((u-CX)/F, (v-CY)/F, 1.)))


def project(s,p):
    x,y,z = pitch(-PITCH, yaw(-s.yaw, sub(p,s.eye)))
    if z <= 0:
        raise ValueError("point behind the camera")
    return CX+F*x/z, CY+F*y/z, z


def slab(origin,direction,half):
    """Return first entry distance and face axis for a ray from outside."""
    near,far,face = 0.,float("inf"),None
    for axis,(x,d,h) in enumerate(zip(origin,direction,half)):
        if abs(d) < 1e-12:
            if abs(x) > h:
                return None
            continue
        a,b = (-h-x)/d,(h-x)/d
        if a > b:
            a,b = b,a
        if a > near:
            near,face = a,axis
        far = min(far,b)
        if near > far:
            return None
    return None if near <= 0 else (near,face)


def paint(box,face,q):
    x,y,z = q
    if box.name == "part":
        if face == 2 and z < 0:
            # Mark the target's physical front face with registration rings.
            r2 = x*x+y*y
            if r2 < .019**2 or .052**2 < r2 < .066**2:
                return (255,247,207)
            if abs(y) < .006 or abs(x) < .006:
                return (165,57,16)
        return ((166,60,23),(255,184,96),(230,102,43))[face]
    if face == 2 and abs(y) < .172 and abs(x) < .088:
        return (81,180,209) if floor((x-y)*19)%2 else (44,138,173)
    return ((18,74,104),(127,207,224),(25,107,147))[face]


def trace(s,u,v):
    """Intersect a continuous viewing ray with the two boxes and room."""
    d = ray(s,u,v)
    ox,oy,oz = s.eye
    dx,dy,dz = d
    wall = (2.7-oz)/dz
    ground = (.22-oy)/dy if dy > 0 else float("inf")
    if ground < wall:
        x,z = ox+ground*dx,oz+ground*dz
        tile = (floor(5*x)+floor(5*z))%2
        hit = Hit(ground,"table",((209,216,211),(185,199,199))[tile])
    else:
        x,y = ox+wall*dx,oy+wall*dy
        edge = min(abs(5*x-round(5*x)),abs(5*y-round(5*y))) < .024
        hit = Hit(wall,"wall",(188,201,207) if edge else (230,237,238))
    for obj in (s.part,s.screen):
        p = yaw(-obj.yaw,sub(s.eye,obj.origin))
        v0 = yaw(-obj.yaw,d)
        result = slab(p,v0,obj.half)
        if result is None or result[0] >= hit.z:
            continue
        z,axis = result
        q = tuple(a+z*b for a,b in zip(p,v0))
        hit = Hit(z,obj.name,paint(obj,axis,q))
    return hit


def pixel(s,u,v):
    if not (0 <= u < W and 0 <= v < H):
        raise ValueError("pixel outside the image")
    h = trace(s,u,v)
    return h.rgb,floor(1000*h.z+.5)


def sample(k,offset=0):
    """Query a known point on the front face. Offset is in local millimeters."""
    if not isfinite(offset) or abs(offset) > 200:
        raise ValueError("offset must be within [-200, 200] mm")
    s = scene(k)
    p = add(s.part.origin,yaw(s.part.yaw,(offset/1000,0.,-s.part.half[2])))
    u,v,z = project(s,p)
    i,j = floor(u),floor(v)
    a,b = u-i,v-j
    corners = tuple((pixel(s,i+x,j+y)[1],wx*wy)
                    for y,wy in enumerate((1-b,b)) for x,wx in enumerate((1-a,a)))
    hit = trace(s,u,v)
    q = Query(u,v,z*1000,corners)
    label = Truth(abs(hit.z-z)<1e-8,hit.surface,hit.z*1000)
    return q,label


def interpolate(q):
    return sum(z*w for z,w in q.corners)


def nearest(q):
    i = int(q.u-floor(q.u) >= .5)
    j = int(q.v-floor(q.v) >= .5)
    return q.corners[2*j+i][0]


def classify(q,z,tolerance=12):
    if z is None:
        return "defer"
    return "accept" if abs(z-q.expected_mm) <= tolerance else "reject"


def score(records,method,tolerance=12):
    """Freeze depth estimates before comparing them with the visibility labels."""
    predictions = [classify(q,method(q),tolerance) for q,_ in records]
    return score_frozen(predictions,[t for _,t in records])


def score_frozen(predictions,labels):
    if len(predictions)!=len(labels):
        raise ValueError("prediction and evaluation sizes disagree")
    counts = dict(correct_visible=0,false_visible=0,miss=0,correct_hidden=0,defer=0)
    for decision,truth in zip(predictions,labels):
        if decision=="defer":
            key = "defer"
        elif decision=="accept":
            key = "correct_visible" if truth.visible else "false_visible"
        else:
            key = "miss" if truth.visible else "correct_hidden"
        counts[key]+=1
    return counts


def check():
    for k in (0,7,10,13,20):
        s = scene(k)
        for u,v in ((0,0),(86.25,39.75),(127,87)):
            out = project(s,add(s.eye,tuple(1.8*x for x in ray(s,u,v))))
            assert dist(out,(u,v,1.8)) < 1e-10
        q,label = sample(k)
        assert isclose(sum(w for _,w in q.corners),1.)
        assert all(z>0 for z,_ in q.corners)
        assert label.visible==(label.surface=="part")
    assert sample(0)[1].visible and not sample(10)[1].visible and sample(20)[1].visible
    print("PASS rays, optical depth, contribution weights and visibility")


def guarded_depth(corners,limit):
    """Return weighted depth in mm or None for an ambiguous neighborhood.

    Check finite, nonnegative limit. The four (depth_mm,weight) rows are
    supplied with nonnegative weights summing to one. Drop zero weights
    before testing for missing (None) or nonpositive depths. Abstain if
    such a depth contributes or the active span exceeds limit.
    """
    raise NotImplementedError("Implement guarded_depth(corners, limit) before using --grade or --guard.")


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
    same = [(1010,.25),(1010,.25),(1010,.25),(1010,.25)]
    expect(guarded_depth(same,0),1010,"A flat neighborhood is valid even at zero span.")
    area = [(1000,.1),(1010,.2),(1020,.3),(1030,.4)]
    expect(guarded_depth(area,30),1020,"Keep a span equal to the limit. Apply each supplied weight.")
    expect(guarded_depth(area,29.99),None,"Reject a span above the limit, even for one low-weight point.")
    for z in (None,0,-4):
        missing = [(z,.05),(1200,.25),(1200,.45),(1200,.25)]
        expect(guarded_depth(missing,2000),None,"A missing or invalid contributor requires abstention.")
        edge = [(1100,.75),(1108,.25),(z,0),(9999,0)]
        expect(guarded_depth(edge,8),1102,"Zero weights carry no information, even at an image edge.")
    for bad in (-1,float("inf"),float("nan")):
        expect_invalid(guarded_depth,(same,bad),"Check the limit before accepting a patch.")
    print("PASS weights, exact ties, empty samples, irrelevant corners and limit validation")


def png(width,height,depth,mode,rows):
    """PNG with unfiltered scanlines. Depth uses big-endian unsigned 16-bit mm."""
    def chunk(name,data):
        return struct.pack(">I",len(data))+name+data+struct.pack(">I",zlib.crc32(name+data))
    raw = b"".join(b"\0"+row for row in rows)
    header = struct.pack(">IIBBBBB",width,height,depth,mode,0,0,0)
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",header)+chunk(b"IDAT",zlib.compress(raw,9))
            +chunk(b"IEND",b""))


def render(k):
    s = scene(k)
    color,depth = [],[]
    for v in range(H):
        row = [pixel(s,u,v) for u in range(W)]
        color.append(bytes(c for rgb,_ in row for c in rgb))
        depth.append(struct.pack(">"+str(W)+"H",*(z for _,z in row)))
    return png(W,H,8,2,color),png(W,H,16,0,depth)


def export_sequence(path):
    """A deterministic archive. Refuse to replace a previously saved experiment."""
    def put(out,name,body):
        info = zipfile.ZipInfo(name,(2000,1,1,0,0,0))
        info.compress_type = zipfile.ZIP_DEFLATED
        out.writestr(info,body)
    def table(header,rows):
        stream = io.StringIO()
        writer = csv.writer(stream,lineterminator="\n")
        writer.writerow(header.split())
        writer.writerows(rows)
        return stream.getvalue()
    tracks,poses,labels = [],[],[]
    with zipfile.ZipFile(path,"x") as out:
        for k in range(N):
            rgb,depth = render(k)
            put(out,f"rgb/{k:02}.png",rgb)
            put(out,f"depth/{k:02}.png",depth)
            s = scene(k)
            poses.append((k,k/HZ,*s.eye,s.yaw,PITCH))
            for offset in range(-200,201,10):
                q,label = sample(k,offset)
                tracks.append((k,offset,q.u,q.v,q.expected_mm))
                labels.append((k,offset,int(label.visible),label.surface,label.actual_mm))
        put(out,"camera.csv",table("k time_s x_m y_m z_m yaw_rad pitch_rad",poses))
        put(out,"queries.csv",table("k offset_mm u_px v_px expected_mm",tracks))
        put(out,"evaluation/labels.csv",table("k offset_mm visible surface front_mm",labels))
        put(out,"README.txt",BUNDLE_INFO)


BUNDLE_INFO = """4D Vision for Robotics | Depth at the edge

Original synthetic sequence. 21 synchronized pairs at 10 Hz from a
global-shutter pinhole camera. No physical robot was used. Angles are radians.
RGB is 8 bits per channel. Depth is a single unsigned 16-bit PNG channel of
optical Z rounded to millimeters. Read original values without normalization.
Both images use integer pixel centers in a 128 x 88 array indexed [v,u].
fx = fy = 118 px. cx = 63.5 px. cy = 43.5 px. No distortion.
The camera axes are right, down, forward. The base frame agrees with the
zero-rotation camera. Camera-to-base rotation is Ry(yaw) Rx(pitch) using
right-hand rotations acting on column vectors. Add the camera center in meters.

Queries give hypothetical positions from a known rigid motion, even behind
the blue screen. The front face offset is a local x coordinate in mm.
No identity inference is required. Predict visibility from the depth image
and the query alone. The evaluation folder is for labels only. Read
evaluation/labels.csv after making predictions. Its front_mm field is the
unrounded depth on the continuous query ray. It is not a measured pixel.
Use k and offset_mm together when joining rows. Do not treat the 41 points
per frame as independent trials.
"""


def read_depth(data):
    """Read the exact PNG subset written above, not a general PNG decoder."""
    if len(data)<57 or data[:8]!=b"\x89PNG\r\n\x1a\n":
        raise ValueError("expected the course PNG format")
    i = 8
    for expected in (b"IHDR",b"IDAT",b"IEND"):
        if i+12>len(data):
            raise ValueError("truncated PNG")
        n,kind = struct.unpack_from(">I4s",data,i)
        if kind!=expected or i+n+12>len(data):
            raise ValueError("expected a single unfiltered depth image")
        body = data[i+8:i+8+n]
        if zlib.crc32(kind+body)!=struct.unpack_from(">I",data,i+8+n)[0]:
            raise ValueError("damaged PNG")
        if kind==b"IHDR" and body!=struct.pack(">IIBBBBB",W,H,16,0,0,0,0):
            raise ValueError("need the original 16-bit optical depth")
        if kind==b"IDAT":
            decoder = zlib.decompressobj()
            stride = 2*W+1
            raw = decoder.decompress(body,stride*H+1)
            if len(raw)!=stride*H or not decoder.eof or decoder.unused_data:
                raise ValueError("incorrect image length")
        i += 12+n
    if i!=len(data) or n!=0 or any(raw[j] for j in range(0,len(raw),stride)):
        raise ValueError("only the original unfiltered scanlines are supported")
    return [struct.unpack_from(">"+str(W)+"H",raw,j+1) for j in range(0,len(raw),stride)]


def small_entry(archive,name):
    info = archive.getinfo(name)
    if info.file_size > 200000:
        raise ValueError("unexpected file size for the teaching clip")
    return archive.read(info)


def read_inputs(path):
    """Use only the camera measurements and given query hypotheses."""
    records = {}
    with zipfile.ZipFile(path) as archive:
        depth = [read_depth(small_entry(archive,f"depth/{k:02}.png")) for k in range(N)]
        text = small_entry(archive,"queries.csv").decode("utf-8")
        for row in csv.DictReader(io.StringIO(text)):
            k,x = int(row["k"]),int(row["offset_mm"])
            u,v,z = (float(row[s]) for s in ("u_px","v_px","expected_mm"))
            if (not 0<=k<N or x not in range(-200,201,10) or (k,x) in records
                    or not 0<=u<W-1 or not 0<=v<H-1 or not isfinite(z) or z<=0):
                raise ValueError("invalid or duplicate query")
            i,j = floor(u),floor(v)
            corners = tuple((depth[k][r][c],(1-abs(c-u))*(1-abs(r-v)))
                            for r in (j,j+1) for c in (i,i+1))
            records[k,x] = Query(u,v,z,corners)
    if len(records)!=N*41:
        raise ValueError("incomplete query set")
    return records


def read_labels(path):
    with zipfile.ZipFile(path) as archive:
        text = small_entry(archive,"evaluation/labels.csv").decode("utf-8")
        return {(int(r["k"]),int(r["offset_mm"])):Truth(bool(int(r["visible"])),
                r["surface"],float(r["front_mm"])) for r in csv.DictReader(io.StringIO(text))}


def audit_images(path,methods,frame,offset,tolerance,grid):
    queries = read_inputs(path)
    keys = sorted(queries) if grid else [(k,offset) for k in range(N)]
    frozen = {}
    q = queries[frame,offset]
    print("u, v, expected mm",round(q.u,4),round(q.v,4),round(q.expected_mm,3))
    print("samples from 16-bit PNG",q.corners)
    for name,fn in methods.items():
        frozen[name] = [classify(queries[key],fn(queries[key]),tolerance) for key in keys]
        z = fn(q)
        print(name,None if z is None else round(z,2),classify(q,z,tolerance))
    labels = read_labels(path)
    for name,predictions in frozen.items():
        print(name,len(keys),"queries",score_frozen(predictions,[labels[key] for key in keys]))
    print("Evaluation only",labels[frame,offset])


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("--frame",type=int,default=11,choices=range(N),metavar="0..20")
    p.add_argument("--offset",type=int,default=-200,choices=range(-200,201,10),metavar="-200..200 by 10")
    p.add_argument("--limit",type=float,default=30)
    p.add_argument("--tolerance",type=float,default=12)
    p.add_argument("--grid",action="store_true")
    files = p.add_mutually_exclusive_group()
    files.add_argument("--export",metavar="NEW.zip")
    files.add_argument("--read",metavar="COURSE.zip")
    p.add_argument("--test",action="store_true")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--guard",action="store_true")
    a = p.parse_args()
    if not all(isfinite(x) and x>=0 for x in (a.limit,a.tolerance)):
        p.error("thresholds must be finite and nonnegative")
    if a.test:
        return check()
    if a.export:
        export_sequence(a.export)
        print("Wrote",a.export)
        return
    try:
        if a.grade:
            return grade()
        methods = {"nearest":nearest,"bilinear":interpolate}
        if a.guard:
            methods["guarded"] = lambda q:guarded_depth(q.corners,a.limit)
        if a.read:
            return audit_images(a.read,methods,a.frame,a.offset,a.tolerance,a.grid)
        records = [sample(k,a.offset) for k in range(N)]
        q,label = records[a.frame]
        print("u, v, expected mm",round(q.u,4),round(q.v,4),round(q.expected_mm,3))
        print("corner mm, weight",[(z,round(w,5)) for z,w in q.corners])
        for name,method in methods.items():
            z = method(q)
            print(name,"mm",None if z is None else round(z,2),classify(q,z,a.tolerance))
            print("21 frames",score(records,method,a.tolerance))
        if a.grid:
            grid = [sample(k,offset) for k in range(N) for offset in range(-200,201,10)]
            for name,method in methods.items():
                print(name,"all 861 queries",score(grid,method,a.tolerance))
        print("Evaluation only",label)
    except (NotImplementedError,AssertionError,ValueError,OSError,zipfile.BadZipFile,KeyError,zlib.error) as error:
        raise SystemExit(str(error)) from None


if __name__=="__main__":
    main()
