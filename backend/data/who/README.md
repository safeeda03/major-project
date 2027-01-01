# WHO child growth reference data

The three daily tab-separated files come from the [World Health Organization Anthro repository at b776d8a](https://github.com/WorldHealthOrganization/anthro/tree/b776d8a12b1c97369c748b561159fd2ec4f4db58/data-raw/growthstandards). The [upstream package metadata](https://github.com/WorldHealthOrganization/anthro/blob/b776d8a12b1c97369c748b561159fd2ec4f4db58/DESCRIPTION) declares [GPL-3](https://www.gnu.org/licenses/gpl-3.0.html). Retain attribution and review upstream terms before redistribution.

| File | Indicator |
|---|---|
| weianthro.txt | Weight for age (WAZ) |
| lenanthro.txt | Length or height for age (HAZ) |
| bmianthro.txt | BMI for age (BAZ) |

Each daily file contains a header and 3,654 data rows. The service checks order, count and coefficients at startup. Sex 1 and 2 each cover age in completed days 0 through 1826. No interpolation is used. The reference lookup uses the measurement date and birth date in UTC calendar days.

The [WHO Anthro reference](https://worldhealthorganization.github.io/anthro/reference/anthro_zscores.html) documents the 731-day position change, 0.7 cm correction and published weight examples used in the tests. Auto assumes the expected position. Enter the actual position if it differs. BMI-for-age uses the unrounded adjusted BMI. The LMS calculation extends the tails beyond three standard deviations using the interval from two to three standard deviations. Scores display to two decimals.

Weight for length and height use wflanthro.txt (45 to 110 cm) and wfhanthro.txt (65 to 120 cm) from the same WHO Anthro commit. The API uses whz for both and reports WLZ or WHZ in indicator. Missing coverage leaves this score null.

From day 1827 the [WHO AnthroPlus tables](https://github.com/WorldHealthOrganization/anthroplus/tree/7cfcdb39026e9a55de55732bc3cf14c82261bcf7/data-raw/growthstandards) supply hfawho2007.txt, bfawho2007.txt and wfawho2007.txt. The app interpolates L, M and S at age in days divided by 30.4375, through completed month 228 for height and BMI and month 120 for weight. Older children use BMI-for-age thinness and overweight thresholds.

PoshanAI screening points are local rules. Clinical deployment requires independent validation. The app does not assess oedema or implement WHO survey exclusion protocols.
