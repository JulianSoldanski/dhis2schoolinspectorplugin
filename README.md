# School Inspection Application for Edutopia

This DHIS2 application supports school inspectors in conducting school inspections, planning visits, and analyzing school performance data in Edutopia.

## App Functionality

### Compulsory Requirement

**Data Collection Interface for School Inspection**

-   Multi-step inspection form for registering essential school inspection data
-   Data capture includes:
    -   Basic school information (inspector name, visit date, school selection)
    -   Student and teacher counts (by gender)
    -   Resource counts (classrooms, chairs, tables, toilets by type)
    -   Textbooks by school level (grade) and course/subject
    -   Action points with descriptions, status, and due dates
    -   Inspector and facility representative signatures
-   Form validation with feedback for incorrect or unexpected inputs
-   Pre-filling of form data from previous inspections
-   Support for updating scheduled visits and creating new inspection events
-   Integration with DHIS2 Tracker API v2 for data persistence

### Additional Requirements (2 implemented)

#### 1. School Visit Planner

The School Dashboard provides a comprehensive view of schools in the inspector's cluster and supports visit planning:

-   **School Overview**: Displays all schools in the inspector's cluster with key metrics
-   **Time-based Filtering**: Shows schools based on time since last visit
-   **Performance-based Prioritization**: Identifies schools needing follow-up based on previous inspection results
-   **School Details View**:
    -   Shows key data from the last inspection to help prepare for upcoming visits
    -   Displays last inspection details including resource counts, action points, and textbook breakdown
    -   Hierarchical display of textbooks by grade and course
-   **Visit Scheduling**:
    -   Calendar view for scheduling and viewing visits (On Home Page)
    -   Direct scheduling from calendar by clicking on dates (Home Page)
    -   Duplication check to prevent scheduling multiple visits for the same school on the same date
    -   Rescheduling and deletion of scheduled visits
-   **Search and Filter**: Search schools by name and filter by cluster
-   **Analytics Integration**: Access to school-specific analytics directly from the school dashboard

#### 2. School Inspection Analytics

Comprehensive analytics dashboard for reviewing inspection results:

-   **Executive Summary**:
    -   Radar chart visualization of key resource ratios
    -   Overview of school performance metrics
-   **Standards Compliance**:
    -   Bar chart comparing actual ratios against Edutopia minimum standards
    -   All 5 minimum standard indicators implemented:
        1. Seat-to-learner ratio (minimum 1:1)
        2. Textbook-to-learner ratio (minimum 1:1)
        3. Learner-to-classroom ratio (maximum 53:1)
        4. Learner-to-teacher ratio (maximum 45:1)
        5. Learner-to-toilet ratio (maximum 25:1)
    -   Gender Parity Index (GPI) for both students and teachers
    -   Visual indicators showing which standards are met
-   **Historical Trends**:
    -   Line charts showing performance over time
    -   Comparison of current vs. previous inspections
-   **Cluster Comparison**:
    -   Comparison of school performance against other schools in the cluster
    -   Identification of schools with surplus or deficit resources
-   **Analytics Access**: Available both during inspection review and from the School Dashboard

### Additional Features

-   **Home Dashboard**:
    -   Overview of today's scheduled visits
    -   Quick access to inspection form, visit planner, and analytics
    -   Calendar view for monthly visit planning
    -   Toggle between calendar and list view
-   **Data Pre-filling**:
    -   Automatically loads data from the last inspection when selecting a school
    -   Pre-fills textbooks by grade and course from previous inspections
    -   Pre-fills action points from previous inspections
    -   Ensures continuity between inspections
-   **Dynamic Form Sections**:
    -   Add/remove grades and courses dynamically
    -   Remove functionality for grades and courses with persistence to DHIS2
    -   Custom hook (`useTextbooks`) manages textbook state and logic
-   **Responsive Design**:
    -   Calendar scales appropriately on smaller screens
    -   Mobile-friendly interface for tablet use
    -   Navigation menu adapts to mobile with horizontal layout
-   **User Experience**:
    -   Clear, actionable error messages
    -   Help text and guidance throughout the form
    -   Consistent terminology aligned with DHIS2 design guidelines
    -   Accessible interface with proper ARIA labels

## Implementation Details

### Technology Stack

-   **Framework**: React with DHIS2 Application Platform
-   **API**: DHIS2 Tracker API v2 for all data operations
-   **Form Management**: React Final Form for form state and validation
-   **Data Visualization**: Recharts for analytics charts
-   **Routing**: React Router for navigation
-   **UI Components**: DHIS2 UI component library
-   **Design System**: Full compliance with DHIS2 Design System principles

### Architecture

**Data Flow**:

1. All data operations use the DHIS2 Tracker API v2
2. School inspection data is stored as Tracker Events in the inspection program
3. Textbooks and action points are stored as separate events linked to the main inspection event via enrollment
4. Analytics queries fetch completed events and process data client-side

**Key Components**:

-   `InspectionForm`: Multi-step form for data collection with validation
-   `SchoolSelectionStep`: Extracted component for school selection with scheduled visits
-   `SchoolDashboard`: Main dashboard for viewing schools and planning visits
-   `VisitCalendar`: Calendar component for scheduling and viewing visits
-   `SchoolDetails`: Component displaying school-specific information and analytics
-   Analytics components: `ExecutiveSummary`, `StandardsCompliance`, `HistoricalTrends`, `ClusterComparison`

**Custom Hooks**:

-   `useTextbooks`: Encapsulates textbook-related state and logic for dynamic grade/course management

**Utilities**:

-   `normalizeEvents`: Centralized function for normalizing Tracker API event responses
-   `prepareConfirmedActionPoints`: Utility for formatting action points for submission
-   `normalizeDateValue`: Date value normalization for form inputs

**Validation**:

-   Field-level validation using React Final Form validators
-   Required field validation for all essential data
-   Number validation ensuring non-negative values
-   Step-by-step validation before proceeding to next step
-   Form-level validation before submission

**Data Persistence**:

-   Inspection events created/updated via Tracker API
-   Textbook events created separately for each grade/course combination
-   Action point events created separately for each action point
-   Old textbook events deleted before creating new ones to ensure deletions are persisted

### Integration with DHIS2 Platform

-   Uses DHIS2 organization unit hierarchy for school selection
-   Leverages DHIS2 program metadata for dynamic form generation
-   Utilizes DHIS2 user management for inspector identification
-   Stores all data in DHIS2 Tracker program structure
-   Uses DHIS2 option sets for standardized data entry (grades, courses, action point statuses)
-   Implements DHIS2 Design System principles:
    -   Color consistency using DHIS2 color scale
    -   Typography following DHIS2 type scale with proper line-heights
    -   Spacing using DHIS2 spacers constants via CSS variables
    -   Layout and stacking following DHIS2 guidelines
    -   Icon usage with proper accessibility (no icon-only buttons)
    -   Terminology aligned with DHIS2 A-Z Glossary recommendations

## Things That Do Not Work as Intended

### 1. School Visit Planner - Map Visualization

-   **Issue**: The case description mentions visualizing schools "in a map or a landing page"
-   **Current State**: Only landing page (table) view is implemented
-   **Impact**: Schools are displayed in a table format rather than on a map, which may be less intuitive for geographic planning

### 2. Validation Feedback

-   **Issue**: Some validation errors may not be immediately visible to users
-   **Current State**: Validation occurs on field blur and form submission
-   **Impact**: Users may need to attempt submission to see all validation errors

### 3. Analytics Data Availability

-   **Issue**: Analytics components may show limited data for schools with few or no previous inspections
-   **Current State**: Analytics work correctly but may display "No data" messages for new schools
-   **Impact**: Less useful for schools without inspection history

### 4. Calendar Duplication Check

-   **Issue**: The duplication check prevents scheduling multiple visits for the same school on the same date
-   **Current State**: Improved error messages provide clear feedback about scheduling conflicts
-   **Impact**: Users receive clear information when scheduling conflicts occur

### 5. Textbooks Pre-filling

-   **Issue**: Textbooks are pre-filled from the last inspection, but if the grade/course structure has changed, some data may not map correctly
-   **Current State**: Pre-filling works but may not handle all edge cases
-   **Impact**: Users may need to manually adjust pre-filled textbook data

### 6. Action Points Pre-filling

-   **Status**: ✅ Implemented
-   **Current State**: Action points from previous inspections are automatically pre-filled when selecting a school
-   **Impact**: Improved continuity in tracking action point progress across inspections

## Technical Notes

### Code Organization

-   **Constants**: Centralized in `src/constants/` (dataElements.js, actionPoints.js)
-   **Utilities**: Shared utilities in `src/utils/` (validation.js, actionPoints.js, performance.js)
-   **Hooks**: Custom React hooks in `src/hooks/` (useTextbooks.js)
-   **Styles**: All styles in separate CSS files, no inline styles
-   **Design System**: CSS variables for DHIS2 spacers, consistent color usage, typography scale

### Running the Application

```bash
# Install dependencies
yarn install

# Start development server
yarn start

# Run tests
yarn test

# Build for production
yarn build

# Deploy to DHIS2 instance
yarn deploy "https://research.im.dhis2.org/in5320g03/" --username in5320
# (Enter password when prompted)
```

### DHIS2 Instance

The application is configured to work with:

-   **Target**: https://research.im.dhis2.org/in5320g03/
-   **Credentials**: User: in5320, Password: P1@tform

### Deployment

The application has been built and is ready for deployment. The deployment bundle is located at:

-   `build/bundle/school-inspection-app-1.0.0.zip`

To deploy, run:

```bash
yarn deploy "https://research.im.dhis2.org/in5320g03/" --username in5320
```

Enter the password (`P1@tform`) when prompted. The app will be uploaded and installed on the DHIS2 instance.

### Development Portal

To run the DHIS2 portal locally:

```bash
npx dhis-portal --target=https://research.im.dhis2.org/in5320g03/
```

## Learn More

-   [DHIS2 Application Platform Documentation](https://platform.dhis2.nu/)
-   [DHIS2 Application Runtime Documentation](https://runtime.dhis2.nu/)
-   [React Documentation](https://reactjs.org/)
