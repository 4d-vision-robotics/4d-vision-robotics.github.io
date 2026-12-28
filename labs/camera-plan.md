# 01 · Pixel geometry · Prediction sheet

Synthetic inputs. The tables use the fixed controls specified below.
Make predictions before running. Use a separate file for your observations.
The two versions use the same row IDs. Report undefined values explicitly.

Core function · `estimate_focal`

Run the core checks, then use the script or the notebook.

    python3 camera.py --grade
    python3 camera.py --log camera-run.md
    # Notebook equivalent
    save_log('camera-run.md')

Use a new filename each time. Save your code or notebook beside this record.
Values are rounded for display. Use full-precision arrays for decisions.

## Before the run

Which change in focal length can alter metric position without changing the round trip? Rank the three pixel perturbations by the absolute change in fitted focal length.

My predicted sign, ranking or bound and reason …

## Ray and frame check

Use pixel (370, 215), optical depth Z, and camera center (0.3, 0, 0) m. Yaw is the camera-to-world rotation. Reuse the same focal length for inverse and forward projection. Δu means reprojected minus original pixel. The CLI baseline separately uses (370, 240).

| ID | f px | Z m | yaw deg | Xc m | Yc m | Xw m | Zw m | Δu px |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| R1 | 500 | 2 | 0 |  |  |  |  |  |
| R2 | 500 | 4 | 0 |  |  |  |  |  |
| R3 | 250 | 2 | 0 |  |  |  |  |  |
| R4 | 250 | 4 | 0 |  |  |  |  |  |
| R5 | 500 | 2 | 20 |  |  |  |  |  |

## Independent calibration

Every row starts with the original five targets. Do not carry a perturbation into the next row. Keep principal point 320 px fixed. RMS uses all retained targets. The last column projects slope −0.4 even if its observation was removed.

| ID | Intervention | N | Σ slope² | fit px | RMS 250 px | RMS 500 px | RMS fit px | u at −0.4 px |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| B1 | original | 5 |  |  |  |  |  |  |
| B2 | drop −0.4 | 4 |  |  |  |  |  |  |
| B3 | +10 px at −0.4 | 5 |  |  |  |  |  |  |
| B4 | +10 px at 0 | 5 |  |  |  |  |  |  |
| B5 | +10 px at +0.3 | 5 |  |  |  |  |  |  |

## Interpret the evidence

1. Check R1 by hand, including the vertical sign. Explain why a round trip can conceal calibration error.

2. Compare B1 with B2 and distinguish training error from error on a removed target.

3. Compare B3–B5. How would allowing the principal point to vary affect the central target?

4. Try five new parameter settings. Include a degenerate board and a directional check.

## Your independent check

Settings and units …

Prediction recorded before running …

Observed value and discrepancy …

New regression assertion, tolerance and failure it catches …

Reading, exact locator and one difference from this simulator …

Follow the lesson assessment for required files and length. The log is optional supporting evidence.
