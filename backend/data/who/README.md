# WHO child growth reference data

The three tab-separated files come from the [World Health Organization Anthro repository at b776d8a](https://github.com/WorldHealthOrganization/anthro/tree/b776d8a12b1c97369c748b561159fd2ec4f4db58/data-raw/growthstandards). The [upstream package metadata](https://github.com/WorldHealthOrganization/anthro/blob/b776d8a12b1c97369c748b561159fd2ec4f4db58/DESCRIPTION) declares [GPL-3](https://www.gnu.org/licenses/gpl-3.0.html). Retain attribution and review upstream terms before redistribution.

| File | Indicator |
|---|---|
| weianthro.txt | Weight for age (WAZ) |
| lenanthro.txt | Length or height for age (HAZ) |
| bmianthro.txt | BMI for age (BAZ) |

Each file contains a header and 3,654 data rows. The service checks order, count and coefficients at startup. Sex 1 and 2 each cover age in completed days 0 through 1826. No interpolation is used. The reference lookup uses the measurement date and birth date in UTC calendar days.

The [WHO Anthro reference](https://worldhealthorganization.github.io/anthro/reference/anthro_zscores.html) documents the 731-day position change, 0.7 cm correction and published weight examples used in the tests. Auto assumes the expected position. Enter the actual position if it differs. BMI-for-age uses the unrounded adjusted BMI. The LMS calculation extends the tails beyond three standard deviations using the interval from two to three standard deviations. Scores display to two decimals.

Only these three indices are implemented. This is not the full WHO Anthro survey package. There is no oedema adjustment, weight-for-height index, survey exclusion protocol or validation for clinical deployment. The app's combined screening points and review priorities are local rules, separate from WHO reference data.
