# Workbench audit | decision memo

**Author / run date**  
**Question** What is the least frequent marker update that meets the stated requirements?  
**Recommendation and scope** [Give the period in frames and seconds, or explain why the run is infeasible. State the reference and visibility assumptions.]

## 1. Method and contracts

- Define the positive direction, units, optical model and timestamp convention.
- Separate measurements available to the estimator from evaluation-only quantities.
- State your three estimators. Give the correction equation and describe cold start, marker updates during block loss and missing outputs.
- Explain how correspondence is supplied and which ambiguity would arise without it.

## 2. Evidence

Use the exact thresholds in lesson 05. Evaluate before rounding for display, accounting for floating-point ties. Report signed endpoint velocity and its absolute deviation from the target. Use blanks or “unavailable” for undefined metrics.

| Trial / method | Period (frames) | Survey (m) | Slip (m/s) | Gap (frames) | MAE (mm) | Peak (mm) | Reported / 101 | Velocity (mm/s) | Pass? |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Camera only | | | | | | | | | |
| Reported pose | | | | | | | | | |
| Anchor, dense | | | | | | | | | |
| Anchor, largest passing period | | | | | | | | | |
| Anchor, next period | | | | | | | | | |
| Anchor, survey bias | | | | | | | | | |
| Anchor, moving marker | | | | | | | | | |
| Anchor, gap removed | | | | | | | | | |

**Figure 1.** Insert a labeled position trace or signed-error plot. Identify the trial by its settings. Explain the discontinuities, what the reference line means and where the worst visible error occurs. Add a one-sentence text description.

**Independent marker audit.** Report observed and predicted horizontal flow between two table updates, in px. Give the corresponding signed position discrepancies in mm. Separate the absolute survey offset from the change in pose error.

## 3. Decision and failure analysis

- Justify the chosen interval with the entire search and the nearest failing case. State whether the maximum is evaluated before or after an update. Explain how an occlusion affects the measured maximum.
- Describe a failure that cannot be fixed by more frequent marker observations. State what evidence would cause you to change the recommendation.
- Compare two primary readings with this simulator. Cite a specific equation, figure or section from each. Distinguish learned predictions from supplied quantities.
- Name one regression test you added, the mistake it would catch and its observed outcome.

## Optional paired comparison

Name both files and both methods. Compare each mean on its own reported frames, then recompute both on their intersection. Explain any discrepancy and identify the first counterexample to a claim that one method always wins. State whether a nonnegative cost per omission could reverse the ranking. Report the cost only as a sensitivity analysis. Preserve the three required project thresholds.

## Optional timing check

If discussing the two-return mapping lab, separate the online log from the revised map. Identify which measurement arrived too late to support the original decision. Give the result of a test that changes future inputs while holding earlier inputs fixed. Keep this comparison outside the required workbench metrics table. Omit this section if unused.

## Optional independent reference

Give two physically different worlds that match the observed stream. State the mount, survey limit, readout tolerance and observation times for a witness. Report the full compatible speed set, the resulting dense-marker decision and one falsification test. Explain when the new mark adds independent information. Keep hypothetical controls separate from the primary data and omit this paragraph if unused.

## Reproduction record

List Python version, script or notebook name, exact commands or cell settings, fresh CSV filenames and the plotted trial. Include source code separately. Keep the memo to two pages, replace all prompts with findings and use original figures. This simulator cannot establish readiness to control a physical robot.
