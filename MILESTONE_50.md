# PoshanAI | Evaluation 1 demo

The Phase II plan schedules the 50% review for 4-5 January 2027. Use synthetic records in a development database. The review covers the integrated core workflows through 3 January.

## Verify the backend

From the project root with Node.js and local MongoDB running, execute

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:core
```

The second command runs Express on a temporary loopback port, creates a randomly named test database on local MongoDB port 27017 and removes only that database on completion. It checks login, child registration, invalid dates, edits, growth scores, nutrition, vaccination retrieval, attendance, maternal history, risk results and cross-centre access. It does not seed the app database.

## Verify the mobile screens

Run `npm.cmd --prefix mobile test -- --runInBand BeneficiaryReview` to test the child and maternal screens with simulated API responses. These checks do not exercise native device behaviour.

## Demonstrate on Android

Use the Android emulator with the SDK installed. Start the backend, Metro and Android build in separate terminals from the project root.

```powershell
npm.cmd --prefix backend start
npm.cmd --prefix mobile start
npm.cmd --prefix mobile run android
```

The emulator uses 10.0.2.2 to reach port 5000 on the host. Sign in with a development worker account assigned to a centre.

1. Open **Beneficiaries** and choose **Add New**. Select **Child**, enter a test name, a date of birth about two years ago and gender. Save, edit the name and reopen the record. Verify the same BEN identifier.
2. Open **Measurements**. Enter 87 cm and 12 kg for a synthetic example. Save and review the weight-for-age (WAZ), height-for-age (HAZ) and BMI-for-age (BAZ) estimates.
3. Save a **Nutrition** entry with status normal and a sample meal. Add a **Vaccination** with a test dose name and next due date. Mark **Attendance** present. Check the refreshed overview and vaccination history after saving.
4. Register a **Pregnant woman** or **Lactating mother**. Open her record and save a synthetic checkup with weight, haemoglobin and both blood pressure readings. Reopen to show the stored visit and screening factors.
5. Explain how the screening rules combine available measurements and recorded events. Use the automated test to demonstrate that a worker from another centre cannot read the risk result.

## Evaluation limits

The current growth service interpolates between selected reference ages up to 60 months. Full reference-table equivalence and clinical accuracy remain unverified. The service switches to an adult BMI fallback outside its child reference range. Restrict the growth demonstration to children under five. Risk estimates use weighted rules. A trained and independently evaluated malnutrition prediction model remains outstanding. Use synthetic data only and keep results out of clinical decisions.

OCR, Malayalam voice interaction, GIS and reporting are later milestones in the plan.
