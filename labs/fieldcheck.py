"""Quick numerical feedback for Paired Investigations (paired.pdf).
Run python3 fieldcheck.py for the list. Run python3 fieldcheck.py 1 to enter
two numbers, or pass them after the lesson number. Include signs, omit units,
and retain at least two decimal places when rounding. Local, standard library.
"""
import argparse
from math import atan, degrees, isfinite, radians, sin, tan

PROMPTS={
 1:("A ray that hides two errors",
    ("Yaw in degrees","Use the true angle minus the modeled ray angle on the fitted observation."),
    ("Error at -120 px in mm","Convert the total angle back to a robot-frame X at Z = 1000 mm. Subtract the true X.")),
 2:("A patch that votes for the wrong pose",
    ("Final world X in mm","The image gives X relative to the camera. Add the final camera position."),
    ("Camera travel inferred from the square in mm","Set final world X to zero and keep the measured final depth.")),
 3:("Which location should a tracker report?",
    ("Loss at 20 mm","Count a failure only when the target is absent or the error reaches 30 mm."),
    ("Loss of deferring","Deferral incurs a cost only for a visible target. Weight by the probability of presence.")),
 4:("A survey that arrives after the turn",
    ("Original finish time in ms","Each job must wait for both its release and the previous job to finish."),
    ("Turn-only peak error in mm","Compute a chord of radius 1500 mm. Use half the angular error inside the sine.")),
 5:("A fixture hidden before a turn",
    ("Lower clearance in mm","Four steps can reduce the smallest starting distance. Use a signed gap."),
    ("Upper clearance in mm","Use the largest feasible locked distance. Minimize over tip time before comparing worlds."))
}

def values(unit):
    if unit==1:
        yaw=atan(120/600)-atan(120/480)
        return degrees(yaw),1000*tan(atan(-120/480)+yaw)+200
    if unit==2:
        z=500*400/125
        return 100-20*z/500,20*z/500
    if unit==3:
        outcomes=[(0,.55),(40,.30),(None,.15)]
        return (sum(p for x,p in outcomes if x is None or abs(20-x)>=30),
                sum(.25*p for x,p in outcomes if x is not None))
    if unit==4:
        finish=0
        for ready,duration in [(0,50),(40,60),(50,120),(145,45)]:
            finish=max(finish,ready)+duration
        q=(101-85+101-85)/4
        return finish,3000*sin(radians(q)/2)
    if unit==5:
        return tuple(rho-240-24 for rho in (280-4*5,284+4*5))
    raise ValueError("choose a lesson from 1 to 5")

def feedback(unit,answers):
    first,second=answers
    if not all(isfinite(x) for x in (first,second)):
        raise ValueError("enter two finite numbers")
    messages=[]
    for (name,hint),x,y in zip(PROMPTS[unit][1:],(first,second),values(unit)):
        messages.append((name,"Matched" if abs(x-y)<=.005000001 else "Revisit. "+hint))
    return messages

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lesson",nargs="?",type=int,choices=range(1,6))
    parser.add_argument("numbers",nargs="*",type=float)
    args=parser.parse_args()
    i=args.lesson
    if i is None:
        print("Paired investigations · Choose one comparison")
        for key,(title,*_) in PROMPTS.items():
            print(f"{key}  pp. {6*key+1:02}–{6*key+2:02}  {title}")
        print("Example command for lesson 1: python3 fieldcheck.py 1")
        print("No file or account is required. No responses are stored.")
        return 0
    print(PROMPTS[i][0])
    try:
        if not args.numbers:
            print("Enter signed numbers without units. Keep at least two decimal places.")
            args.numbers=[float(input(label+" > ")) for label,_ in PROMPTS[i][1:]]
        if len(args.numbers)!=2:raise ValueError("expected two numbers")
        results=feedback(i,args.numbers)
    except (ValueError,EOFError):
        parser.error("enter two finite numbers without units")
    for name,msg in results:print(name,"·",msg)
    if all(msg=="Matched" for name,msg in results):
        print("Both numbers match. Continue to the decision on the reverse side.")
        return 0
    return 1

if __name__=="__main__":
    raise SystemExit(main())
