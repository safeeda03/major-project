# PoshanAI - Mobile Child Health & Nutrition Management App

## Overview
PoshanAI is a native Android app for Anganwadi centres, workers, supervisors, and parents. It provides phone-first tools for tracking child health, nutrition, vaccination, and attendance, with AI-powered insights and centre mapping. The `frontend/` folder is an optional browser dashboard; the primary user-facing product is in `mobile/`.

## Other Beneficiary dashboard

Register with a Centre ID and category. The centre worker reviews applications under **Worker Dashboard → Other Beneficiaries**. Once approved, sign in and save your name, phone, date of birth, address and category. The dashboard opens after saving and on later logins. Use **Edit profile** to update details. Emergency contacts, health details and support needs are optional and visible to the centre worker.

Workers can open **Profile details**, send a private notification with **Message person**, or use **Message category** for all approved people in that category at their centre. Group messages should never contain personal details. Delivery uses the membership at send time. In-app notifications refresh every 30 seconds while the dashboard is open. There is no background push service.

Use **Track health** to record a dated checkup, measurements, notes and the next visit. Both the worker and the beneficiary see the history, including notes. These records are separate from child records and maternal screening tools.

The beneficiary dashboard highlights the latest checkup's follow-up date, shows changes between the two most recent readings of each measurement, and lets users filter notifications. The centre contact is available when configured. Beneficiaries can send one pending support request at a time. Workers can refresh **Other Beneficiaries**, review the request and use **Message person** to respond. Reviewing a request does not schedule a visit. The dashboard displays the latest request status.

## Email password recovery

Web and Android users can select **Forgot password?** and enter their registered email. Accounts with only a phone number cannot use this flow. Codes expire after 10 minutes, allow five verification attempts and can be reissued after 60 seconds. A successful password change ends prior sessions.

Configure a verified sender and a sending API key in [Resend](https://resend.com/docs/api-reference/emails/send-email). Add the following to the private `backend/.env` file, replacing the examples, and restart the backend. Keep the key out of frontend and Android builds.

```dotenv
RESEND_API_KEY=replace_with_sending_key
RESET_EMAIL_FROM=PoshanAI <reset@your-verified-domain.example>
```

The service sends the registered address and verification message to Resend. Use a test account you control to check delivery. The app returns the same message for unknown and registered addresses. If no message arrives, check spam, the backend log and the provider's delivery dashboard.

## Technology Stack

### Mobile app (primary)
- **React Native** - Native Android/iOS UI
- **React Navigation** - Stack and mobile bottom-tab navigation
- **Native camera, maps and voice integrations**
- **Axios** - API client

### Browser dashboard (optional)
- **React.js + Vite** - Browser interface

### Backend
- **Node.js** - Runtime
- **Express.js** - Backend Framework
- **MongoDB** - Database
- **JWT** - Authentication
- **Bcrypt** - Password Hashing

### AI/ML Services
- **Python + Scikit-learn** - ML Models
- **KNN** - Growth Classification Algorithm
- **Tesseract OCR** - Document Processing
- **LLM API** - Chatbot
- **Speech-to-Text** - Voice Input

## Project Structure

```
poshanai/
├── mobile/                 # Primary React Native application
│   ├── src/
│   │   ├── screens/
│   │   ├── services/
│   │   └── App.js
│   └── android/
├── frontend/               # Optional browser dashboard
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   ├── Cards.jsx
│   │   │   └── Charts.jsx
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── WorkerDashboard.jsx
│   │   │   ├── SupervisorDashboard.jsx
│   │   │   ├── ParentDashboard.jsx
│   │   │   ├── Beneficiary.jsx
│   │   │   ├── Health.jsx
│   │   │   ├── Nutrition.jsx
│   │   │   ├── Vaccination.jsx
│   │   │   ├── Attendance.jsx
│   │   │   ├── Reports.jsx
│   │   │   ├── Chatbot.jsx
│   │   │   └── Map.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── backend/
    ├── controllers/
    │   ├── authController.js
    │   ├── beneficiaryController.js
    │   ├── healthController.js
    │   ├── nutritionController.js
    │   ├── vaccinationController.js
    │   ├── attendanceController.js
    │   └── reportController.js
    ├── routes/
    │   ├── authRoutes.js
    │   ├── beneficiaryRoutes.js
    │   ├── healthRoutes.js
    │   ├── nutritionRoutes.js
    │   ├── vaccinationRoutes.js
    │   ├── attendanceRoutes.js
    │   └── reportRoutes.js
    ├── models/
    │   ├── User.js
    │   ├── Beneficiary.js
    │   ├── HealthRecord.js
    │   ├── NutritionRecord.js
    │   ├── Vaccination.js
    │   ├── Attendance.js
    │   └── AnganwadiCentre.js
    ├── services/
    │   ├── aiService.js
    │   ├── ocrService.js
    │   └── reportService.js
    ├── server.js
    ├── package.json
    └── .env
```

## User Roles

### Anganwadi Worker
- Add/update beneficiaries, attendance, health, nutrition and vaccination data
- Access OCR for document processing
- Use AI chatbot for queries
- Generate reports

### Supervisor
- Monitor centres performance
- View statistics and reports
- Access GIS-based information
- Manage alerts and notifications

### Parent/Guardian
- View child health, nutrition, vaccination records
- Track attendance
- Receive recommendations
- Access child growth charts

## Installation

### Prerequisites
- Node.js (v14 or higher)
- MongoDB
- Python (for ML services)

### Backend Setup
```bash
cd backend
npm install
cp .env.example .env
# Configure .env with your MongoDB URI and other settings
npm run dev
```

### Mobile App Setup (primary)
```bash
cd mobile
npm install
npm run android
```

Before running on Android, set the API address in `mobile/src/config.js`: use `10.0.2.2` for an Android emulator, or your computer's LAN IP address for a physical phone. See [mobile/README.md](mobile/README.md) for the complete mobile setup.

### Optional Browser Dashboard
```bash
cd frontend
npm install
npm run dev
```

## Development Phases

### Phase 1: Project Setup ✅
- Project structure created
- Frontend and backend initialized
- Basic configuration files set up

### Phase 2: UI Development ✅
- React components created
- Page layouts implemented
- Navigation structure established
- Chart visualizations with Chart.js
- Map integration with Leaflet

### Phase 3: Backend Development ✅
- Express server set up
- Database models created
- API routes implemented
- Controllers and services configured
- Authentication with JWT

### Phase 4: Database Integration ✅
- MongoDB connection setup
- Seed data creation
- CRUD operations testing

### Phase 5: AI/ML Integration ✅
- Health/growth classification model
- Risk prediction algorithms
- Recommendation engine

### Phase 6: OCR Implementation ✅
- Document upload functionality
- Tesseract OCR integration
- Data verification workflow

### Phase 7: Chatbot Development ✅
- Knowledge-based chatbot
- Query processing
- Quick questions feature

### Phase 8: GIS Implementation ✅
- Centre coordinates mapping
- Risk level visualization
- Map visualization with Leaflet

### Phase 9: Integration & Testing ✅
- End-to-end testing
- User role testing
- API integration
- Error handling and loading states

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `POST /api/auth/register` - User registration

### Beneficiaries
- `GET /api/beneficiaries` - Get all beneficiaries
- `GET /api/beneficiaries/:id` - Get beneficiary by ID
- `POST /api/beneficiaries` - Create new beneficiary
- `PUT /api/beneficiaries/:id` - Update beneficiary
- `DELETE /api/beneficiaries/:id` - Delete beneficiary

### Health Records
- `GET /api/health` - Get all health records
- `GET /api/health/:id` - Get health record by ID
- `POST /api/health` - Create health record
- `PUT /api/health/:id` - Update health record
- `DELETE /api/health/:id` - Delete health record

### Nutrition Records
- `GET /api/nutrition` - Get all nutrition records
- `GET /api/nutrition/:id` - Get nutrition record by ID
- `POST /api/nutrition` - Create nutrition record
- `PUT /api/nutrition/:id` - Update nutrition record
- `DELETE /api/nutrition/:id` - Delete nutrition record

### Vaccination Records
- `GET /api/vaccination` - Get all vaccination records
- `GET /api/vaccination/:id` - Get vaccination record by ID
- `POST /api/vaccination` - Create vaccination record
- `PUT /api/vaccination/:id` - Update vaccination record
- `DELETE /api/vaccination/:id` - Delete vaccination record

### Attendance Records
- `GET /api/attendance` - Get all attendance records
- `GET /api/attendance/:id` - Get attendance record by ID
- `POST /api/attendance` - Create attendance record
- `PUT /api/attendance/:id` - Update attendance record
- `DELETE /api/attendance/:id` - Delete attendance record

### Reports
- `POST /api/reports/generate` - Generate report
- `GET /api/reports/alerts` - Get alerts

### OCR
- `POST /api/ocr/process` - Process document with OCR

### Chatbot
- `POST /api/chatbot/message` - Send message to chatbot

### GIS
- `GET /api/gis/centres` - Get all centres with coordinates
- `GET /api/gis/clustering` - Get clustering analysis

## Database Schema

### User Collection
```javascript
{
  user_id: String,
  name: String,
  phone: String,
  password: String,
  role: String // 'worker', 'supervisor', 'parent'
}
```

### Beneficiary Collection
```javascript
{
  beneficiary_id: String,
  name: String,
  dob: Date,
  gender: String,
  parent_id: String,
  anganwadi_id: String
}
```

### HealthRecord Collection
```javascript
{
  beneficiary_id: String,
  height: Number,
  weight: Number,
  bmi: Number,
  health_status: String,
  date: Date
}
```

### NutritionRecord Collection
```javascript
{
  beneficiary_id: String,
  nutrition_status: String,
  meals: String,
  recommendations: String,
  date: Date
}
```

### Vaccination Collection
```javascript
{
  beneficiary_id: String,
  vaccine: String,
  date: Date,
  next_due_date: Date
}
```

### Attendance Collection
```javascript
{
  beneficiary_id: String,
  date: Date,
  status: String // 'present', 'absent'
}
```

### AnganwadiCentre Collection
```javascript
{
  centre_id: String,
  name: String,
  latitude: Number,
  longitude: Number
}
```

## Features

### Core Features
- User authentication and role-based access
- Beneficiary management
- Health record tracking with BMI calculation
- Nutrition assessment and recommendations
- Vaccination scheduling and tracking
- Attendance monitoring

### Advanced Features
- AI-powered growth classification
- Health risk prediction
- OCR document processing
- AI chatbot with voice input
- GIS-based clustering and mapping
- Automated reports and alerts

## Contributing
This project is currently in development. Please follow the development phases outlined above when contributing.

## License
ISC
