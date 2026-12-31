# Can we predict a change in weight for age?

## Supervisor demonstration

Open **Supervisor Dashboard** and expand **Demo only** below the centre and alert tables. The two examples use fictional measurements. The model cannot change real records, nutrition recommendations or alerts.

Run `npm.cmd --prefix backend run train:growth` to reproduce the experiment. Restart the backend after retraining. The command checks a pinned SHA-256 digest of the [public MAL-ED extract](https://github.com/byuidatascience/data4childhealth/blob/master/data.md) before parsing it in memory. It writes only aggregate results and coefficients to `backend/data/growthForecast.json`. No app database is used.

The study looks for new low weight for age at a visit 75 to 105 days after baseline. We assign each child a starting day from 180 to 518 by hashing the study identifier, then take the first usable measurement on or after that day through day 548. Each child contributes at most one pair. We exclude existing underweight and missing follow-ups. The model uses age and WHO scores for weight, height and BMI for age.

The two-visit model requires a valid prior visit 45 to 75 days before baseline. We use the visit closest to 60 days earlier and scale the change in each age-adjusted weight and height score to 60 days. The follow-up supplies only the outcome. The public extract has no linked diet, food intake or illness history.

We retrained both models on the same 920 children from six countries, including 37 cases. We chose separate cutoffs by maximizing F1 on the same 233 validation children with only eight cases. The one-visit cutoff was 0.11 and the two-visit cutoff was 0.16. These are experimental decision thresholds, not calibrated probabilities.

| Model | Found | Missed | False alarms | Correct negatives |
| --- | ---: | ---: | ---: | ---: |
| One visit | 9 | 1 | 50 | 94 |
| Two visits | 3 | 7 | 11 | 133 |

Both used the same 154 Indian children for testing. The original one-visit experiment used a larger training group and a different cutoff, so its figures differ. The Indian data were also used for that earlier evaluation. This comparison is exploratory. The difference reflects both the features and the cutoffs. Neither model should guide care. Independent testing with more outcomes is needed.

## How reliable are the warnings?

We repeated the two-visit experiment seven times, each time holding out one country. Seven countries contributed eligible visit sequences. Each child's results count once in the comparison table. The remaining countries supplied the training and validation groups. The original India experiment remains the source of the fictional demo scores.

For comparison we tried the highest warning cutoff that detected at least 80% of the positive validation examples. This is an exploratory target, not a medical standard. We chose to try this after seeing the original results, so the study is not independent clinical validation. We did not fit either cutoff on the held-out records for its fold.

In India the extra warnings caught 10 of 10 cases with 76 false alarms. In Tanzania they caught 1 of 11 cases. With only a few cases in each country, results are uncertain. A separate prospective study with agreed performance targets and clinical oversight would still be needed before relying on predictions in care. No warning setting changes worker alerts or beneficiary records.

## Separate experiment with a local file

The live app checks current growth. This separate experiment asks whether a child who starts in or above the expected weight-for-age range will be underweight around 90 days later. It does not estimate other illnesses or all forms of malnutrition.

## Run the experiment

From the project root, run `npm.cmd --prefix backend run study:growth -- C:\path\study.json`. Use an approved, de-identified dataset stored outside the repository. Do not include names, contact details, birth dates or application IDs.

This example shows the file format. One child is insufficient to train or evaluate a model.

```json
[
  {
    "id": "study-001",
    "group": "train",
    "gender": "male",
    "visits": [
      {"ageDays": 730, "height": 87, "weight": 12, "position": "lying"},
      {"ageDays": 820, "height": 89, "weight": 13, "position": "standing"}
    ]
  }
]
```

Use age in days, height in centimetres and weight in kilograms. Use male or female for the WHO table. Keep each child in one group only. Choose the train and test groups before inspecting outcomes. Prefer a separate site or later cohort for testing. Both groups need both outcomes. That check alone cannot establish adequate sample size.

## What the program does

1. Use the first usable visit through day 1826. Exclude children who already have low weight for age. Use the follow-up closest to day 90 within 75 to 105 days, also through age 1826 days. Children without a suitable follow-up are excluded.
2. Train logistic regression on baseline age and WHO weight, height and BMI scores for age. Only the later weight-for-age classification supplies the outcome. The project applies the cutoff before rounding.
3. Compare results on separate test children against always choosing the most common training outcome. The experimental threshold is 0.5. Precision shows how often a flag was correct. Recall shows how many cases were found. F1 balances these two measures. Null means the measure could not be calculated.

The program prints group counts and aggregate results. It discards model weights. No child predictions are saved or sent to the app. Synthetic tests verify software behavior only. Before considering deployment, evaluate follow-up bias, subgroup results, calibration, missed cases and false alarms with independent data and clinical review.
