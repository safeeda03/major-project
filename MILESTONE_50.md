# PoshanAI | Evaluation 1 | 4–5 January 2027

## Start the isolated demonstration

Use Node.js and npm with a local MongoDB service on 127.0.0.1 port 27017. Run PowerShell from the project root. Dependencies were already installed for verification. On a fresh checkout use

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
npm.cmd --prefix mobile ci --legacy-peer-deps
```

For the web demo use two terminals. Skip these commands while the demo servers are already running.

**Terminal 1**

```powershell
$env:PORT = '5086'
npm.cmd --prefix backend run demo
```

**Terminal 2**

```powershell
$env:POSHAN_API_TARGET = 'http://127.0.0.1:5086'
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5186 --strictPort
```

Open [PoshanAI](http://127.0.0.1:5186/login). Use password `DemoOnly!2027` for the following local synthetic accounts.

| Role | Login | Scope |
|---|---|---|
| Worker | worker@example.test | TEST01 |
| Parent | parent@example.test | BEN001 |
| Supervisor | supervisor@example.test | All demo centres |

The demo binds the API to loopback, generates a new signing secret at each start and uses only the local database `poshanai_evaluation1`. Sign in again after restarting. It creates synthetic fixtures once, including two children, one pregnant beneficiary, attendance, measurements, a checkup and dated follow-ups. Changes persist. Dates are relative to the initial setup day. Do not use the old `npm run seed` command for this demo because it clears collections. The ordinary backend start command uses the configured app database. Keep real data out of the demonstration.

## Walkthrough

1. Sign in as worker. Show the dashboard, attendance and vaccine follow-ups. Click Beneficiaries. Search for BEN001 and open the profile. Add a synthetic child using a birth date about two years ago. Try an invalid date, correct it, save, edit the name and check the saved profile. Note the assigned BEN identifier.
2. Open Health and select this new child. Enter synthetic measurements such as 87 cm and 12 kg with the correct measurement position. Select Check growth and save. Explain WAZ, HAZ and BAZ using the [reference notes](backend/data/who/README.md). The app reads each old measurement using its own date. One measurement per beneficiary and day is retained by the health workflow.
3. Open Nutrition. Enter the BEN identifier, selected nutrition status and a synthetic meal. Verify the saved entry in beneficiary details. The manual nutrition record and calculated growth indicators are separate.
4. Open Maternal Health. Select BEN003. Save a dated checkup, review the rule-based factors, edit the record and verify the next visit. Use synthetic examples only. No clinical accuracy has been established.
5. Open Vaccination. Inspect upcoming and overdue entries, mark a follow-up complete and reopen it. Select a child to see reference dates derived from the birth date using India's 2023 National Immunization Schedule. Only confirmed follow-up dates entered by workers feed dashboard alerts. Verify delayed doses against the child's vaccination card and current local guidance.
6. Open Attendance. Select the date, mark present or absent and save. Reload and confirm the status. Unmarked children are excluded from the write.
7. Open AI Assistant. Ask “Which vaccinations are overdue?”, “Explain WAZ HAZ and BAZ”, “How many children are present today?” or “Show high risk profiles”. The final query returns a count. Local TF-IDF retrieval selects a supported intent and the database supplies scoped counts. Existing action handling and offline fallback cover other requests. No paid service or model download is needed. This is a limited retrieval assistant. The normal app retains optional Ollama integration.
8. Return to the dashboard. Review risk factors and recorded values. The separate model demonstration studies new underweight only. The combined risk score is a heuristic priority ranking. It has no validated probability or accuracy percentage. The growth check and the profile share the same growth rules. The profile also considers changes between visits, attendance, vaccination and independent nutrition records. Open Who needs follow-up? to see children who still need a growth check. The [research tool](backend/GROWTH_STUDY.md) is separate from the live screening results.
9. Sign out and enter as parent, then supervisor. Check the linked child's data and the centre totals. Return as worker to delete only your newly created synthetic profile. Deletion removes dependent records and unlinks any parent.
10. On the supervisor dashboard, open **Demo only** to compare two fictional growth examples. Review missed cases and false alarms. The [MAL-ED study](backend/GROWTH_STUDY.md) is separate from live screening.
11. Stop demo terminals with Ctrl+C when finished.

## Initial audit and completion checklist

| Area | Initial finding | Evaluation state |
|---|---|---|
| Integration | Existing Express, React, React Native and MongoDB apps with partial links | Verified browser and API flows, separate demo DB |
| Beneficiaries | Web CRUD present, mobile lacked deletion and ID search | Added validation, search, deletion and link cleanup |
| Growth and nutrition | Interpolated age anchors, adult fallback and missing legacy scores | Official daily tables, age and position handling, historical recalculation on read, nutrition entries |
| Maternal | Save and view existed, web editing missing | Added visit validation and editing. Verified create, read, update and delete |
| Vaccinations | Worker form lacked a schedule | Added upcoming, due today, overdue, complete and reopen controls |
| Attendance | Unmarked profiles defaulted to present, mobile buttons inactive | Explicit marking, repeat-save test and live mobile controls |
| Assistant | Ollama optional, no local installation found | Added local retrieval and scoped summary questions |
| Screening | Existing weighted rules with AI labels | Rule-based labels, no adult fallback for out-of-range profiles, no generated follow-up dates |
| Dashboards | Mobile roles displayed fixed data | Role-scoped results and real mobile histories |
| Verification | Partial tests | API integration, Edge walkthroughs, production build and mobile tests |

The original local database audit found 7 profiles without an explicit category, 6 health records, 6 nutrition records, 4 vaccinations, 8 attendance entries, 0 maternal entries, 3 centres and 4 accounts. Legacy child queries now accept missing categories. Confirm historical categories before using those records. The original parent USR003 had five conflicting child references. No profile was assigned by guesswork. Confirm the correct link with the record owner before migration. This release retains one linked child per parent. The demo parent is correctly linked.

## Verification commands and results

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:core
npm.cmd --prefix frontend run build
npm.cmd --prefix mobile test -- --runInBand
git diff --check
```

- 20 backend tests passed, including WHO published weight examples, daily medians, position corrections and age boundaries. The suite includes existing OCR regression tests. No OCR functionality was added.
- One integration scenario passed against a randomly named local MongoDB database. Its cleanup removes only the test database. It exercises worker login, validation, edits, dose dates and completion, attendance idempotency, maternal history, assistant responses, parent and cross-centre access, and dependent record removal.
- Two Edge walkthroughs passed using temporary Playwright scripts. They covered three role logins, profile search and CRUD, growth preview and save, nutrition, vaccination, attendance, maternal CRUD and an offline assistant question. They do not cover every possible button or input combination.
- Vite production build passed with a chunk-size warning. Six mobile component tests passed with mocked API responses. Metro bundled the Android JavaScript and six assets. Native installation and device interaction remain unverified.

## Android

The default emulator URL is `http://10.0.2.2:5000/api`. For the demo above change the port in `mobile/src/config.js` to 5086 before starting Metro, or run the demo API on port 5000 and match the Vite target. With Android SDK, JDK and an emulator available, use separate terminals.

```powershell
npm.cmd --prefix mobile start
npm.cmd --prefix mobile run android
```

To verify the bundle without a device, run from the project root.

```powershell
Set-Location mobile
node_modules\.bin\react-native.cmd bundle --platform android --dev false --entry-file index.js --max-workers 2 --bundle-output "$env:TEMP\poshan-demo.android.bundle" --assets-dest "$env:TEMP\poshan-assets"
```

## Outstanding checks

Test the native build, gestures and navigation on an emulator or phone. Validate medical interpretation and thresholds independently before clinical use. The Android workflow supports recording checkups and viewing history. Use the web app for maternal edits and vaccine completion. The web demo is the fully exercised evaluation path. Later OCR, GIS, voice and automated reporting work remains outside this milestone.

## Modified files


- MILESTONE_50.md
- backend/controllers/aiController.js
- backend/controllers/attendanceController.js
- backend/controllers/authController.js
- backend/controllers/beneficiaryController.js
- backend/controllers/healthController.js
- backend/controllers/maternalController.js
- backend/controllers/nutritionController.js
- backend/controllers/vaccinationController.js
- backend/models/HealthRecord.js
- backend/package.json
- backend/routes/aiRoutes.js
- backend/server.js
- backend/services/aiService.js
- backend/services/chatbotService.js
- backend/services/whoGrowthService.js
- backend/tests/core.integration.js
- backend/tests/milestone50.test.js
- frontend/src/pages/Attendance.jsx
- frontend/src/pages/Beneficiary.jsx
- frontend/src/pages/BeneficiaryDetails.jsx
- frontend/src/pages/Chatbot.jsx
- frontend/src/pages/ChildProfile.jsx
- frontend/src/pages/Health.jsx
- frontend/src/pages/MaternalHealth.jsx
- frontend/src/pages/ParentDashboard.jsx
- frontend/src/pages/SupervisorDashboard.jsx
- frontend/src/pages/Vaccination.jsx
- frontend/src/pages/WorkerDashboard.jsx
- frontend/vite.config.js
- mobile/src/App.js
- mobile/src/screens/AttendanceScreen.js
- mobile/src/screens/BeneficiaryReview.js
- mobile/src/screens/BeneficiaryReview.test.js
- mobile/src/screens/BeneficiaryScreen.js
- mobile/src/screens/HealthScreen.js
- mobile/src/screens/MoreScreen.js
- mobile/src/screens/NutritionScreen.js
- mobile/src/screens/ParentDashboard.js
- mobile/src/screens/SupervisorDashboard.js
- mobile/src/screens/VaccinationScreen.js
- mobile/src/screens/WorkerDashboard.js
- mobile/src/services/api.js
- backend/data/who/README.md
- backend/data/who/bmianthro.txt
- backend/data/who/lenanthro.txt
- backend/data/who/weianthro.txt
- backend/scripts/evaluation.js
- backend/services/dashboardService.js
- backend/services/localAssistant.js
- backend/services/recordValidation.js
- mobile/src/screens/Dashboards.test.js
- mobile/src/screens/useDashboard.js
- mobile/src/screens/useRecords.js
