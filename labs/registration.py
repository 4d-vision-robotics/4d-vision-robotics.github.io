"""How many matches make a pose? A planar registration exercise.

Python 3.9+. No external packages. Positions and residuals in millimeters,
yaw in radians. The assignment is to implement fit_yaw for a single-pass
iterable of ((x0,z0),(x1,z1)) correspondences.
"""
from argparse import ArgumentParser
from math import sin,cos,atan2,pi,hypot,sqrt,dist,isfinite,degrees
from itertools import combinations
from typing import NamedTuple

IDS="ABCDEFGHI"
FAULTS=("clean","swap","reverse")
# BEGIN SAMPLES
SAMPLES = (((3, 47, 1393), (7, 47, 1417), (11, 47, 1442), (15, 47, 1467), (19, 47, 1494), (23, 47, 1521), (27, 47, 1550), (31, 47, 1579), (35, 47, 1610)),
 ((7, 47, 1403), (11, 47, 1425), (15, 47, 1448), (19, 47, 1471), (23, 47, 1495), (27, 47, 1521), (31, 47, 1546), (35, 47, 1573), (39, 47, 1601)),
 ((13, 47, 1422), (17, 47, 1443), (21, 47, 1464), (25, 47, 1486), (29, 47, 1508), (31, 47, 1519), (35, 47, 1542), (39, 47, 1567), (43, 47, 1591)),
 ((17, 47, 1431), (21, 47, 1449), (25, 47, 1468), (29, 47, 1487), (33, 47, 1507), (37, 47, 1528), (41, 47, 1548), (45, 47, 1570), (49, 47, 1592)),
 ((21, 47, 1440), (25, 47, 1456), (29, 47, 1473), (33, 47, 1489), (37, 47, 1507), (41, 47, 1524), (45, 47, 1542), (49, 47, 1560), (53, 47, 1579)),
 ((27, 47, 1456), (29, 47, 1463), (33, 47, 1477), (37, 47, 1491), (41, 47, 1506), (45, 47, 1520), (49, 47, 1536), (53, 47, 1551), (57, 47, 1567)),
 ((31, 47, 1465), (35, 47, 1476), (39, 47, 1488), (41, 47, 1493), (45, 47, 1505), (49, 47, 1517), (53, 47, 1529), (57, 47, 1541), (61, 47, 1554)),
 ((35, 45, 1471), (39, 47, 1483), (43, 47, 1492), (47, 47, 1500), (49, 47, 1505), (53, 47, 1514), (57, 47, 1523), (61, 47, 1532), None),
 ((39, 45, 1481), (43, 47, 1490), (47, 47, 1496), (51, 47, 1502), (55, 47, 1508), (59, 47, 1514), None, None, None),
 ((45, 45, 1493), (47, 45, 1495), (51, 47, 1501), (55, 47, 1504), None, None, None, None, None),
 ((49, 45, 1504), (51, 45, 1504), None, None, None, None, None, None, None),
 (None, None, None, None, None, None, None, None, (83, 49, 1500)),
 (None, None, None, None, None, None, (79, 47, 1498), (83, 49, 1495), (87, 49, 1489)),
 (None, None, None, None, (75, 47, 1511), (79, 47, 1503), (83, 47, 1494), (87, 49, 1489), (93, 49, 1476)),
 (None, None, (73, 45, 1528), (77, 47, 1520), (79, 47, 1514), (83, 47, 1502), (87, 47, 1490), (93, 49, 1477), (97, 49, 1466)),
 ((71, 45, 1559), (73, 45, 1551), (77, 45, 1536), (81, 47, 1524), (85, 47, 1509), (89, 47, 1495), (93, 47, 1481), (97, 49, 1470), (101, 49, 1456)),
 ((75, 45, 1571), (79, 45, 1552), (81, 45, 1543), (85, 47, 1529), (89, 47, 1511), (93, 47, 1494), (97, 47, 1477), (101, 49, 1463), (105, 49, 1447)),
 ((79, 45, 1583), (83, 45, 1561), (85, 45, 1550), (89, 47, 1533), (93, 47, 1512), (97, 47, 1492), (101, 49, 1476), (105, 49, 1457), (111, 49, 1430)),
 ((83, 45, 1594), (87, 45, 1569), (91, 45, 1545), (93, 47, 1537), (97, 47, 1513), (101, 47, 1491), (105, 49, 1472), (111, 49, 1441), (115, 49, 1420)),
 ((89, 45, 1591), (91, 45, 1577), (95, 45, 1550), (99, 47, 1527), (101, 47, 1514), (105, 47, 1489), (111, 49, 1456), (115, 49, 1433), (119, 49, 1411)),
 ((93, 45, 1599), (95, 45, 1584), (99, 45, 1554), (103, 47, 1528), (107, 47, 1501), (111, 47, 1474), (115, 49, 1451), (119, 49, 1426), (125, 51, 1393)))
# END SAMPLES


class Match(NamedTuple):
    key: str
    src: tuple
    dst: tuple


def lift(k,sample):
    """True camera extrinsics. Reduce to the horizontal x,z plane."""
    u,v,z=sample
    t=k/10-1
    x,y=(u-63.5)*z/118,(v-43.5)*z/118
    return apply((x,y*sin(-.145)+z*cos(-.145)),(-.16*t,120*t,35*cos(2*t)))


def apply(p,transform):
    angle,dx,dz=transform
    a,b=cos(angle),sin(angle)
    return a*p[0]+b*p[1]+dx,-b*p[0]+a*p[1]+dz


def packet(k=20,fault="swap",offset=0,drop="-"):
    if not 1<=k<=20 or fault not in FAULTS or drop not in [*IDS,"-"] or not -80<=offset<=80:
        raise ValueError("Check frame 1..20, fault, offset (−80..80) and omitted ID.")
    indices=[i for i,item in enumerate(SAMPLES[k]) if item]
    order=indices[:]
    if fault=="swap":
        order[0],order[-1]=order[-1],order[0]
    if fault=="reverse":
        order.reverse()
    out=[]
    for i,j in zip(indices,order):
        if drop==IDS[i]:
            continue
        x,z=lift(k,SAMPLES[k][j])
        out.append(Match(IDS[i],lift(0,SAMPLES[0][i]),(x+offset,z)))
    return out


def pair_pose(a,b):
    """Fit two pairs by aligning their bearing and midpoint."""
    x,z=b.src[0]-a.src[0],b.src[1]-a.src[1]
    u,v=b.dst[0]-a.dst[0],b.dst[1]-a.dst[1]
    if min(hypot(x,z),hypot(u,v))<=1e-9:
        return None
    angle=atan2(z,x)-atan2(v,u)
    angle=atan2(sin(angle),cos(angle))
    mid=((a.src[0]+b.src[0])/2,(a.src[1]+b.src[1])/2)
    rx,rz=apply(mid,(angle,0.,0.))
    return angle,(a.dst[0]+b.dst[0])/2-rx,(a.dst[1]+b.dst[1])/2-rz


def residuals(rows,transform):
    return [dist(apply(r.src,transform),r.dst) for r in rows]


def consensus(rows,radius):
    """All two-match hypotheses. Count first, clipped loss second, IDs last."""
    if not 1<=radius<=60:
        raise ValueError("Use a radius from 1 to 60 mm.")
    trials=[]
    for a,b in combinations(rows,2):
        model=pair_pose(a,b)
        if model is None:
            continue
        errors=residuals(rows,model)
        support="".join(r.key for r,e in zip(rows,errors) if e<=radius+1e-9)
        if len(support)<2:
            continue
        loss=sum(min(e*e,radius*radius) for e in errors)
        trials.append((-len(support),int(loss*1e6+.5),a.key+b.key,model,support))
    if not trials:
        return None
    _,_,seed,model,support=min(trials)
    return seed,model,support


def fit_yaw(pairs):
    """Minimize the sum of squared x,z residuals without reflection or scale.

    Consume finite ((x,z),(u,v)) pairs once. Return (theta,tx,tz) in radians
    and mm. Return None if fewer than two pairs or the length of the
    (A,B) coefficient vector is <= 1e-9 mm². Reject nonfinite coordinates
    or malformed shapes with ValueError. See the derivation on the page.
    """
    raise NotImplementedError("Implement fit_yaw(pairs).")


def solve(rows,radius,mode):
    """Only correspondences enter the estimator. Return model, seed and IDs that fit the final model."""
    if mode=="all":
        return fit_yaw((r.src,r.dst) for r in rows),"all","".join(r.key for r in rows)
    trial=consensus(rows,radius)
    if not trial:
        return None,"-",""
    seed,model,support=trial
    if mode=="refit":
        model=fit_yaw((r.src,r.dst) for r in rows if r.key in support)
    elif mode!="pair":
        raise ValueError("Unknown fit method.")
    return model,seed,(seed if mode=='pair' else support)


def audit(k,rows,radius,solution):
    """Evaluation only. Held-out corner positions do not enter solve()."""
    model,seed,support=solution
    if model is None:
        return None
    a=.042*k
    signed=degrees(atan2(sin(model[0]-a),cos(model[0]-a)))
    errs=residuals(rows,model)
    post="".join(r.key for r,e in zip(rows,errs) if e<=radius+1e-9)
    def corner(frame,x,z):
        t=frame/10-1
        return apply((x,z),(.42*t,490*t,1660))
    distances=[dist(apply(corner(0,x,z),model),corner(k,x,z)) for x in (-240,240) for z in (-140,140)]
    return dict(seed=seed,used=support,within=post,yaw_deg=degrees(model[0]),angle_error_deg=signed,
                tx_mm=model[1],tz_mm=model[2],rms_mm=sqrt(sum(e*e for e in errs)/len(errs)),
                corner_max_mm=max(distances))


def check():
    assert [len(packet(k)) for k in (8,9,10,11,12)]==[6,4,2,1,3]
    assert len(packet(11,drop="I"))==0
    assert consensus(packet(11),20) is None
    for k in (1,5,7,16,20):
        rows=packet(k,"clean")
        # A uniform destination translation cannot change pairwise lengths.
        shifted=packet(k,"clean",50)
        for i in range(1,len(rows)):
            a=pair_pose(rows[0],rows[i])
            b=pair_pose(shifted[0],shifted[i])
            assert dist((a[0],a[1]+50,a[2]),b)<1e-7
    print("PASS visibility, missing support and camera-offset controls")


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
    for rows in ([],[((0,0),(1,1))],[((2,3),(1,4)),((2,3),(4,1))],
                 [((1,0),(0,1)),((-1,0),(0,1))],
                 [((1,0),(1,0)),((-1,0),(-1,0)),((0,1),(0,-1)),((0,-1),(0,1))]):
        expect(fit_yaw(iter(rows)),None,"No direction · look at the two centered coefficients.")
    for rows in [None,[()],[(1,2)],[(None,(1,4))],[((1,2),(2,float("inf")))],
                 [((float("nan"),1),(2,3))],[((1,2,3),(4,5))]]:
        expect_invalid(fit_yaw,(rows,),"Reject malformed or nonfinite coordinates before checking the count.")
    points=[(-5,9),(20,4),(0,1),(-11,19)]
    for theta in [pi/2,-.45,0.,2.5]:
        data=[(p,apply(p,(theta,45,-30))) for p in points]
        expect(fit_yaw(iter(data)),(theta,45,-30),"Yaw and center · use the camera sign and rotate the centroid.")
    # Source centroid zero. Translation equals destination centroid.
    data=[((-2,0),(6,3)),((0,0),(9,1)),((2,0),(10,0))]
    expect(fit_yaw(iter(data)),(atan2(3,4),25/3,4/3),"Noisy fit · use every centered cross term. Keep scale one.")
    print("PASS fit_yaw, rank, sign, translation, noise and streaming checks")


def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("--frame",type=int,choices=range(1,21),default=20)
    p.add_argument("--fault",choices=FAULTS,default="swap")
    p.add_argument("--offset",type=int,default=0)
    p.add_argument("--drop",choices=[*IDS,"-"],default="-")
    p.add_argument("--radius",type=int,default=20)
    p.add_argument("--method",choices=("pair","all","refit"),default="pair")
    p.add_argument("--grade",action="store_true")
    p.add_argument("--test",action="store_true")
    a=p.parse_args()
    try:
        if a.test:
            return check()
        if a.grade:
            return grade()
        if not 1<=a.radius<=60:
            p.error("Use 1..60 mm for the radius.")
        rows=packet(a.frame,a.fault,a.offset,a.drop)
        print("Visible after intervention","".join(r.key for r in rows) or "none")
        solution=solve(rows,a.radius,a.method)
        result=audit(a.frame,rows,a.radius,solution)
        if result is None:
            print("No supported estimate. Preserve the missing result.")
            return
        for label,value in result.items():
            print(label,round(value,6) if isinstance(value,float) else value or "none")
        print("Matched ID, source and destination (x,z) in mm, error in mm")
        for row,e in zip(rows,residuals(rows,solution[0])):
            print(row.key,*[round(x,3) for x in (*row.src,*row.dst,e)])
    except (ValueError,AssertionError,NotImplementedError) as err:
        p.error(str(err))


if __name__=="__main__":
    main()
