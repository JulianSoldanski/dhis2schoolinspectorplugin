# School Inspection Application - Code Documentation

## Table of Contents

1. [Project Overview](#project-overview)
2. [Architecture](#architecture)
3. [File Structure](#file-structure)
4. [Core Components](#core-components)
5. [Pages](#pages)
6. [Utilities and Helpers](#utilities-and-helpers)
7. [API Integration](#api-integration)
8. [Data Flow](#data-flow)
9. [Key Features](#key-features)
10. [Design System Compliance](#design-system-compliance)

---

## Project Overview

The School Inspection Application is a DHIS2 application built with React that enables school inspectors to:

-   Conduct school inspections using a multi-step form
-   Plan and schedule school visits
-   Analyze school performance data
-   Track action points and follow-up items

### Technology Stack

-   **Framework**: React 18 with DHIS2 Application Platform
-   **API**: DHIS2 Tracker API v2
-   **Form Management**: React Final Form
-   **Data Visualization**: Recharts
-   **Routing**: React Router v7
-   **UI Components**: DHIS2 UI component library (`@dhis2/ui`)
-   **Design System**: Full compliance with DHIS2 Design System principles

---

## Architecture

### Application Structure

The application follows a component-based architecture with clear separation of concerns:

```
src/
├── api/              # API layer (DHIS2 Tracker API integration)
├── components/       # Reusable UI components
├── pages/            # Main application pages
├── constants/        # Configuration constants
├── utils/            # Utility functions
├── locales/          # Internationalization
├── App.jsx           # Root component with routing
└── Navigation.jsx    # Main navigation component
```

### Data Flow

1. **User Interaction** → React components trigger actions
2. **Data Queries** → `useDataQuery` hooks fetch data from DHIS2
3. **Data Processing** → Utilities normalize and transform data
4. **State Management** → React state and form state (React Final Form)
5. **API Mutations** → `useDataEngine` mutates data via Tracker API
6. **UI Updates** → Components re-render with new data

---

## File Structure

### Root Files

#### `src/App.jsx`

-   **Purpose**: Root component that sets up routing and application structure
-   **Key Features**:
    -   Wraps application with `BrowserRouter` for client-side routing
    -   Includes `CssVariables` component to expose DHIS2 spacing constants
    -   Defines routes: `/` (Home) and `/inspection` (Inspection Form)
    -   Provides layout structure with navigation sidebar

#### `src/Navigation.jsx`

-   **Purpose**: Main navigation sidebar component
-   **Features**:
    -   Displays menu items: "Plan Visits" and "Inspection Form"
    -   Uses DHIS2 `Menu` and `MenuItem` components
    -   Highlights active route based on current location
    -   Icons: `IconCalendar24`, `IconEdit24`, `IconHome24`

---

## Core Components

### Common Components

#### `src/components/common/LoadingErrorWrapper.jsx`

-   **Purpose**: Reusable wrapper for handling loading and error states
-   **Props**:
    -   `loading` (boolean): Whether data is loading
    -   `error` (object): Error object if error occurred
    -   `loadingMessage` (string): Custom loading message
    -   `errorTitle` (string): Custom error title
    -   `children` (ReactNode): Content to render when not loading and no error
-   **Usage**: Wraps components that fetch data to show loading spinners or error messages

#### `src/components/common/Stepper.jsx`

-   **Purpose**: Horizontal step progress indicator for multi-step forms
-   **Props**:
    -   `currentStep` (number): The current active step (1-indexed)
    -   `steps` (array): Array of step objects with `{ label: string, clickable: boolean }`
    -   `onStepClick` (function): Callback when a step is clicked
-   **Features**:
    -   Visual indicators for completed, active, and future steps
    -   Clickable steps for navigation (if enabled)
    -   CSS-based styling with active/completed states

### Calendar Components

#### `src/components/calendar/VisitCalendar.jsx`

-   **Purpose**: Calendar view for scheduling and viewing school visits
-   **Key Features**:
    -   Monthly calendar display with scheduled visits highlighted
    -   Click on dates to view scheduled visits for that day
    -   Schedule new visits by clicking on empty dates
    -   Reschedule existing visits
    -   Delete scheduled visits
    -   Color-coded by cluster
-   **State Management**:
    -   Fetches all scheduled visits using `allScheduledVisitsQuery`
    -   Groups visits by date for calendar display
    -   Manages modals for scheduling, rescheduling, and deletion
-   **Props**:
    -   `onAddVisit` (function): Callback when user wants to add a visit from calendar
    -   `isEmbedded` (boolean): Whether calendar is embedded in another view

### School Components

#### `src/components/school/SchoolSelector.jsx`

-   **Purpose**: Hierarchical school selection dropdown
-   **Features**:
    -   Displays organization unit hierarchy: Region → District → Cluster → School
    -   Expandable tree structure
    -   Search and filter capabilities
    -   Fetches organization units from DHIS2
-   **Props**:
    -   `selectedSchool` (object): Currently selected school
    -   `onSelectSchool` (function): Callback when school is selected

#### `src/components/school/SchoolDetails.jsx`

-   **Purpose**: Displays detailed information about a selected school
-   **Features**:
    -   Shows last inspection data
    -   Displays resource counts (classrooms, seats, toilets)
    -   Shows textbook breakdown by grade and course
    -   Lists action points from previous inspections
    -   Provides access to analytics
    -   Allows scheduling visits directly

#### `src/components/school/ClusterTable.jsx`

-   **Purpose**: Table view of schools in a cluster
-   **Features**:
    -   Displays schools with key metrics
    -   Shows last visit date
    -   Displays standards met (X/5)
    -   Shows performance score
    -   Clickable rows to view school details

### Inspection Components

#### `src/components/inspection/SchoolSelectionStep.jsx`

-   **Purpose**: First step of inspection form for school selection
-   **Features**:
    -   Tabbed interface: "Choose School" and "Scheduled Visits"
    -   Shows today's scheduled visits
    -   Allows manual school selection
    -   Pre-fills form when scheduled visit is selected
-   **Props**:
    -   `organisationUnit` (object): Selected organization unit
    -   `setOrganisationUnit` (function): Setter for organization unit
    -   `setSelectedScheduledEvent` (function): Setter for scheduled event
    -   `handleSchoolSelection` (function): Callback when school is selected
    -   `goNextFromStep1` (function): Function to proceed to next step
    -   `form` (object): React Final Form instance

#### `src/components/inspection/InspectionSummary.jsx`

-   **Purpose**: Summary view of inspection data before final submission
-   **Features**:
    -   Displays all entered inspection data
    -   Shows resource counts, student/teacher numbers
    -   Lists textbooks by grade and course
    -   Displays action points
    -   Read-only view for review

### Action Points Components

#### `src/components/actionPoints/ActionPointsEditor.jsx`

-   **Purpose**: Editor component for managing action points
-   **Features**:
    -   Add new action points
    -   Edit existing action points (description, comment, due date, status)
    -   Remove action points
    -   Mark action points as "confirmed with school"
-   **Props**:
    -   `actionPoints` (array): Array of action point objects
    -   `onAdd` (function): Callback to add new action point
    -   `onUpdate` (function): Callback to update action point (index, field, value)
    -   `onRemove` (function): Callback to remove action point (index)
    -   `statusOptions` (array): Available status options from option set

### Analytics Components

#### `src/components/analytics/ExecutiveSummary.jsx`

-   **Purpose**: Overview dashboard with key resource ratios
-   **Features**:
    -   Radar chart visualization of resource ratios
    -   Displays: Seats/Learner, Textbooks/Learner, Learners/Classroom, Learners/Teacher, Learners/Toilet
    -   Shows current inspection data or historical data
-   **Props**:
    -   `school` (object): School object with orgUnit ID
    -   `inspectionData` (object): Optional current inspection data

#### `src/components/analytics/StandardsCompliance.jsx`

-   **Purpose**: Bar chart comparing actual ratios against Edutopia minimum standards
-   **Features**:
    -   Visual indicators for standards met/not met
    -   All 5 minimum standard indicators:
        1. Seat-to-learner ratio (minimum 1:1)
        2. Textbook-to-learner ratio (minimum 1:1)
        3. Learner-to-classroom ratio (maximum 53:1)
        4. Learner-to-teacher ratio (maximum 45:1)
        5. Learner-to-toilet ratio (maximum 25:1)
    -   Gender Parity Index (GPI) for students and teachers
-   **Props**:
    -   `school` (object): School object
    -   `inspectionData` (object): Optional current inspection data

#### `src/components/analytics/HistoricalTrends.jsx`

-   **Purpose**: Line charts showing performance over time
-   **Features**:
    -   Multiple line charts for different metrics
    -   Shows trends for: Learner-Classroom Ratio, Learner-Teacher Ratio, Seat Coverage
    -   Compares current vs. previous inspections
    -   Time-series data visualization
-   **Props**:
    -   `school` (object): School object

#### `src/components/analytics/ClusterComparison.jsx`

-   **Purpose**: Comparison of school performance against other schools in the cluster
-   **Features**:
    -   Bar charts comparing schools in the same cluster
    -   Identifies schools with surplus or deficit resources
    -   Ranking of schools by performance
    -   Table view with detailed metrics
-   **Props**:
    -   `school` (object): School object

### Visits Components

#### `src/components/visits/ScheduledVisits.jsx`

-   **Purpose**: List view of scheduled visits
-   **Features**:
    -   Displays scheduled visits for a specific date or user
    -   Shows school name, date, and status
    -   Allows quick navigation to inspection form
-   **Props**:
    -   `visits` (array): Array of scheduled visit events
    -   `onVisitClick` (function): Callback when visit is clicked

### Layout Components

#### `src/components/layout/DashboardCard.jsx`

-   **Purpose**: Reusable card component for dashboard layouts
-   **Features**:
    -   Consistent card styling
    -   Header and content sections
    -   Used across dashboard views

---

## Pages

### Home Page (`src/pages/Home/Home.jsx`)

-   **Purpose**: Main landing page with overview of scheduled visits and calendar
-   **Features**:
    -   Displays today's scheduled visits with quick access to inspection form
    -   Toggle between Calendar view and Plan Visits (School Dashboard) view
    -   Calendar view for monthly visit planning
    -   Integrated with `VisitCalendar` and `SchoolDashboard` components
-   **State Management**:
    -   Fetches today's scheduled visits for current user
    -   Manages view mode (calendar vs. dashboard)
    -   Handles navigation to inspection form with pre-selected school

### Inspection Form (`src/pages/InspectionForm/InspectionForm.jsx`)

-   **Purpose**: Multi-step form for conducting school inspections
-   **Steps**:

    1. **School Selection**: Choose school or select from scheduled visits
    2. **Basic Information**: Inspector name, visit date, school details
    3. **Resources**: Classrooms, seats (chairs/tables), toilets
    4. **Students & Teachers**: Counts by gender
    5. **Textbooks**: Dynamic grade/course breakdown
    6. **Action Points**: Add/edit action points with status and due dates
    7. **Signatures**: Inspector and facility representative signatures
    8. **Review**: Summary of all entered data
    9. **Analytics**: View analytics for the school
    10. **Final Confirmation**: Submit inspection

-   **Key Features**:

    -   Form validation at each step
    -   Pre-filling from previous inspections
    -   Dynamic grade/subject management
    -   Action points management
    -   Integration with scheduled visits
    -   Analytics preview
    -   Data persistence via Tracker API

-   **State Management**:

    -   Uses React Final Form for form state
    -   Manages step navigation
    -   Handles pre-filling logic
    -   Manages textbooks by grade/course structure
    -   Tracks submission status

-   **Data Operations**:
    -   Creates/updates Tracker Events for inspection findings
    -   Creates separate events for textbooks (one per grade/course)
    -   Creates separate events for action points
    -   Deletes old textbook events before creating new ones
    -   Updates scheduled visits to completed status

### School Dashboard (`src/pages/SchoolDashboard/SchoolDashboard.jsx`)

-   **Purpose**: Dashboard for viewing schools and planning visits
-   **Features**:
    -   Displays all schools in inspector's cluster
    -   Search and filter by cluster
    -   Shows key metrics: last visit date, standards met, performance score
    -   Time-based filtering (time since last visit)
    -   Performance-based prioritization
    -   School details view with last inspection data
    -   Visit scheduling functionality
    -   Access to school-specific analytics
-   **State Management**:
    -   Fetches region hierarchy and completed events
    -   Calculates performance scores
    -   Manages selected school and cluster filters
    -   Handles visit scheduling

### Analytics Page (`src/pages/AnalyticsPage/Analytics.jsx`)

-   **Purpose**: Comprehensive analytics dashboard
-   **Features**:
    -   Tabbed interface for different analytics views
    -   Executive Summary
    -   Standards Compliance
    -   Historical Trends
    -   Cluster Comparison
-   **Note**: This page may be integrated into other views (School Dashboard, Inspection Form)

---

## Utilities and Helpers

### Validation Utilities (`src/utils/validation.js`)

#### Functions:

-   **`validateTextInput(input)`**: Validates that input is a non-empty string
-   **`validateNumberInput(input)`**: Validates that input is a valid non-negative number
-   **`validateDateInput(dateString)`**: Validates date format (YYYY-MM-DD) and ensures not in past
-   **`validatePerformanceScore(score)`**: Validates performance score is a positive number
-   **`validateOrgUnit(orgUnit)`**: Validates organization unit structure
-   **`validateArrayNotEmpty(arr)`**: Validates array exists and has elements
-   **`validateNoErrors(errors)`**: Validates form errors object is empty
-   **`validateEmail(email)`**: Validates email format
-   **`normalizeDateValue(value)`**: Normalizes date to YYYY-MM-DD format for HTML date inputs
-   **`normalizeEvents(raw)`**: Normalizes Tracker API event responses (handles various response formats)

### Action Points Utilities (`src/utils/actionPoints.js`)

#### Functions:

-   **`prepareConfirmedActionPoints(actionPoints, options)`**:
    -   Prepares action points for submission to DHIS2
    -   Filters to only confirmed action points
    -   Maps status values to option set indices (0=Pending, 1=In Progress, 2=Completed)
    -   Normalizes dates using `normalizeDateValue`
    -   Returns array of data value objects for Tracker API

### Performance Utilities (`src/utils/performance.js`)

#### Functions:

-   **`calculatePerformanceScore({ lastVisit, standardsMet, actionPoints })`**:
    -   Calculates performance score (0-10 points) based on:
        -   Last visit recency (0-3 points)
        -   Standards met (0-5 points)
        -   Action points status (0-2 points)
    -   Used in School Dashboard for prioritizing schools

---

## API Integration

### Tracker API Module (`src/api/tracker.js`)

This is the core API integration module that handles all DHIS2 Tracker API v2 operations.

#### Constants:

-   **Program and Stage UIDs**:

    -   `INSPECTION_PROGRAM_UID`: Main inspection program
    -   `TRACKED_ENTITY_TYPE_UID`: Tracked entity type for schools
    -   `INSPECTION_FINDINGS_STAGE_UID`: Program stage for inspection findings
    -   `TEXTBOOKS_STAGE_UID`: Program stage for textbooks
    -   `ACTION_POINTS_STAGE_UID`: Program stage for action points

-   **Tracker Attribute IDs**:
    -   `TRACKER_ATTRIBUTE_IDS.SCHOOL_ID`: School identifier attribute
    -   `TRACKER_ATTRIBUTE_IDS.SCHOOL_NAME`: School name attribute
    -   `TRACKER_ATTRIBUTE_IDS.DISTRICT`: District attribute

#### Core Functions:

##### Tracked Entity Management:

-   **`findTrackedEntityInstance(engine, { attributeId, value })`**:

    -   Finds existing Tracked Entity Instance by attribute value
    -   Used to find schools by school ID

-   **`createTrackedEntityInstance(dataEngine, payload, trackedEntityType)`**:

    -   Creates a new Tracked Entity Instance (TEI)
    -   Returns the created TEI ID

-   **`buildTrackedEntityAttributes({ schoolId, schoolName, district })`**:
    -   Builds array of tracked entity attributes for TEI creation

##### Enrollment Management:

-   **`createEnrollment(engine, { trackedEntity, orgUnit, enrollmentDate, incidentDate, program })`**:

    -   Creates a new enrollment for a TEI
    -   Returns the enrollment ID

-   **`ensureActiveEnrollment(engine, { trackedEntity })`**:

    -   Checks if active enrollment exists, returns enrollment ID if found

-   **`ensureTrackerContext(engine, { orgUnit, schoolIdentifier, schoolName, districtName, visitDate, existingTrackedEntityInstance })`**:
    -   Ensures TEI and enrollment exist for a school
    -   Completes any active enrollments before creating new one
    -   Always creates a new enrollment for each inspection
    -   Returns `{ trackedEntityInstanceId, enrollmentId }`

##### Event Management:

-   **`createEvent(engine, { enrollment, trackedEntity, orgUnit, programStage, eventDate, status, dataValues, program })`**:

    -   Creates a new Tracker event
    -   Handles validation errors from API response
    -   Returns the created event ID

-   **`updateEvent(engine, { event, program, programStage, orgUnit, enrollment, trackedEntity, eventDate, dataValues, status })`**:

    -   Updates an existing Tracker event
    -   Uses `importStrategy=UPDATE` parameter
    -   Returns the updated event ID

-   **`deleteTrackerEvent(engine, { eventId })`**:
    -   Deletes a Tracker event
    -   Uses `importStrategy=DELETE` parameter

##### Visit Scheduling:

-   **`scheduleTrackerVisit(engine, { orgUnit, schoolIdentifier, schoolName, districtName, scheduledDate, assignedUserId, programStageId })`**:

    -   Schedules a new visit (creates SCHEDULE status event)
    -   Pre-checks for existing events on the same date for the same school
    -   Prevents duplicate scheduling
    -   Returns the scheduled event ID

-   **`rescheduleTrackerVisit(engine, { eventId, orgUnit, enrollment, trackedEntityInstance, scheduledDate, assignedUserId, programStageId })`**:
    -   Reschedules an existing visit
    -   Updates the `scheduledAt` date
    -   Returns the updated event ID

##### Metadata Resolution:

-   **`buildProgramMetadataIndex(programMetadata)`**:

    -   Builds index of program stages and data elements for quick lookup
    -   Returns `{ stagesByName, dataElementsByStage }`

-   **`resolveProgramStageId(programMetadata, stageKeyOrName)`**:

    -   Resolves program stage ID from metadata using key, name, or UID
    -   Supports fallback UIDs from `PROGRAM_STAGE_CONFIG`

-   **`resolveDataElementId(programMetadata, stageKeyOrId, dataElementIdentifier)`**:

    -   Resolves data element ID from metadata
    -   Supports lookup by ID, code, displayName, or formName

-   **`resolveProgramStageDataElement(programMetadata, stageKeyOrId, dataElementIdentifier)`**:
    -   Returns full data element object (including option sets) from metadata

#### Query Definitions:

##### Program Metadata Queries:

-   **`inspectionProgramMetadataQuery`**: Fetches inspection program metadata including stages and data elements
-   **`actionPointProgramMetadataQuery`**: Fetches action point program metadata

##### User Queries:

-   **`userQuery`**: Fetches current user information (`/me`)

##### Organization Unit Queries:

-   **`orgUnitsQuery`**: Fetches organization unit hierarchy
-   **`orgUnitsByIdsQuery`**: Fetches organization units by IDs (for mapping IDs to names)
-   **`regionQuery`**: Fetches specific region with nested organization units

##### Tracker Event Queries:

-   **`scheduledEventsQuery`**: Fetches all scheduled visits (status: SCHEDULE)
-   **`userScheduledVisitsQuery`**: Fetches scheduled visits for specific user
-   **`todayScheduledVisitsQuery`**: Fetches scheduled visits for current day for specific user
-   **`completedEventsQuery`**: Fetches completed inspection events
-   **`lastInspectionQuery`**: Fetches last completed inspection for a specific school
-   **`actionPointsQuery`**: Fetches action points for a school by school name
-   **`plannerQuery`**: Fetches dashboard data (org units, enrollments, completed events)

---

## Data Flow

### Inspection Form Submission Flow:

1. **User fills form** → React Final Form manages form state
2. **User clicks "Save Inspection"** → Form validation runs
3. **If valid**:
    - `ensureTrackerContext()` ensures TEI and enrollment exist
    - `createEvent()` or `updateEvent()` creates/updates inspection findings event
    - For each grade/course combination:
        - Delete old textbook events (if updating)
        - `createEvent()` creates new textbook event
    - For each confirmed action point:
        - `createEvent()` creates action point event
    - If scheduled visit exists:
        - `updateEvent()` updates scheduled visit to COMPLETED status
4. **Success** → Show success alert, navigate or reset form

### Visit Scheduling Flow:

1. **User selects date and school** → Calendar or School Dashboard
2. **`scheduleTrackerVisit()` called**:
    - Pre-checks for existing events on same date for same school
    - If conflict exists, throws error with descriptive message
    - `ensureTrackerContext()` ensures TEI and enrollment exist
    - `createEvent()` with status='SCHEDULE' and `scheduledAt` date
3. **Success** → Visit appears in calendar and scheduled visits list

### Data Pre-filling Flow:

1. **User selects school** → `SchoolSelectionStep` or `SchoolSelector`
2. **`lastInspectionQuery` fetches last inspection** for the school's tracked entity
3. **Data extracted from event dataValues**:
    - Basic information (inspector, date, resources)
    - Students and teachers counts
    - Textbooks by grade/course (from separate textbook events)
    - Action points (from separate action point events)
4. **Form pre-filled** → User can review and modify before submission

### Analytics Data Flow:

1. **Analytics component mounts** → Receives school object
2. **Queries fetch events**:
    - `tracker/events` API for completed events
    - Filtered by school orgUnit ID
    - Ordered by `occurredAt` descending
3. **Data processing**:
    - Extract dataValues from events
    - Calculate ratios (seats/learners, etc.)
    - Compare against standards
    - Group by date for historical trends
    - Compare with cluster schools
4. **Visualization** → Recharts components render charts

---

## Key Features

### 1. Multi-Step Inspection Form

-   **10 steps** covering all aspects of school inspection
-   **Form validation** at each step before proceeding
-   **Pre-filling** from previous inspections
-   **Dynamic sections** for textbooks (grades/courses) and action points
-   **Review step** before final submission
-   **Analytics preview** integrated into form

### 2. Visit Planning

-   **Calendar view** for monthly visit planning
-   **School Dashboard** with filtering and search
-   **Scheduling** from calendar or dashboard
-   **Rescheduling** and deletion of scheduled visits
-   **Duplication prevention** (same school, same date)
-   **Today's visits** prominently displayed

### 3. Data Pre-filling

-   **Automatic loading** of last inspection data when school is selected
-   **Textbooks pre-filled** by grade and course
-   **Action points pre-filled** from previous inspections
-   **Continuity** between inspections for tracking progress

### 4. Analytics Dashboard

-   **Executive Summary**: Radar chart of key ratios
-   **Standards Compliance**: Bar charts vs. minimum standards
-   **Historical Trends**: Line charts over time
-   **Cluster Comparison**: Comparison with other schools
-   **Real-time calculations** from inspection data

### 5. Action Points Management

-   **Add/Edit/Remove** action points
-   **Status tracking**: Pending, In Progress, Completed
-   **Due dates** for follow-up
-   **Comments** for additional notes
-   **Confirmation** checkbox ("Confirmed with school")
-   **Pre-filling** from previous inspections

### 6. Dynamic Textbooks Management

-   **Add/Remove grades** dynamically
-   **Add/Remove courses** per grade
-   **Textbook counts** per grade/course combination
-   **Pre-filling** from previous inspections
-   **Persistence** to DHIS2 as separate events

### 7. Performance Scoring

-   **0-10 point scale** based on:
    -   Last visit recency (0-3 points)
    -   Standards met (0-5 points)
    -   Action points completion (0-2 points)
-   **Used for prioritization** in School Dashboard

---

## Design System Compliance

The application fully complies with DHIS2 Design System principles:

### Color

-   Uses DHIS2 color scale consistently
-   Proper color usage for status indicators
-   Accessible color contrasts

### Content & Communication

-   Clear, actionable error messages
-   Consistent terminology aligned with DHIS2 A-Z Glossary
-   Help text and guidance throughout forms
-   No technical jargon in user-facing text

### Design for Use

-   Clear purpose and workflow
-   Intuitive navigation
-   Progressive disclosure in multi-step form
-   Accessible interface with ARIA labels

### Forms

-   Clear labels and placeholders
-   Proper input types
-   Validation feedback
-   Help text where needed
-   Clear action labels ("Save Inspection" not "Submit")

### Icons

-   Icons from DHIS2 UI library
-   Icons always have text labels (no icon-only buttons)
-   Proper sizing and alignment
-   Accessible with ARIA labels

### Layout, Spacing, Stacking

-   Uses DHIS2 8-point grid via CSS variables (`var(--spacers-dpX)`)
-   Consistent spacing throughout
-   Proper z-index stacking (modals: 3000, navigation: 2000)
-   Grouped related content

### Typography

-   Follows DHIS2 type scale
-   Proper line-heights (1.2 for text blocks)
-   Consistent font sizes
-   Readable and accessible

### A-Z Glossary

-   Uses "Choose" instead of "Select" for actions
-   Uses "Remove" instead of "Delete" for removing items from context
-   Consistent terminology throughout

---

## Constants

### Data Elements (`src/constants/dataElements.js`)

-   **`INSPECTION_FINDINGS_DATA_ELEMENTS`**: Object with all inspection findings data element UIDs:

    -   `SEATS`: Chairs + tables combined
    -   `TEXTBOOKS_TOTAL`: Total number of textbooks
    -   `CLASSROOMS`: Number of classrooms
    -   `TOILETS_UNISEX`, `TOILETS_MALE`, `TOILETS_FEMALE`: Toilet counts
    -   `FEMALE_STUDENTS`, `MALE_STUDENTS`: Student counts
    -   `FEMALE_TEACHERS`, `MALE_TEACHERS`: Teacher counts

-   **`DATA_ELEMENTS`**: Array format for backward compatibility

### Action Points (`src/constants/actionPoints.js`)

-   **`ACTION_POINT_DATA_ELEMENT_CODES`**: Data element codes for action points
-   **`ACTION_POINT_PROGRAM_UID`**: Action point program UID
-   **`ACTION_POINT_PROGRAM_STAGE_UID`**: Action point program stage UID
-   **`ACTION_POINT_PROGRAM_DATA_ELEMENTS`**: Data element UIDs for action point program
-   **`ACTION_POINT_STATUS_DATA_ELEMENT`**: Status data element UID
-   **`ACTION_POINT_COMMENT_DATA_ELEMENT`**: Comment data element UID
-   **`FALLBACK_ACTION_POINT_STATUS_OPTIONS`**: Fallback status options if option set not available
-   **`ACTION_POINT_PRIORITY_OPTIONS`**: Priority options (Low, Medium, High, Critical)

---

## Internationalization

### Locales (`src/locales/`)

-   **`en/translations.json`**: English translations
-   **`index.js`**: Locale configuration
-   Currently supports English (en) and French (fr) based on i18n folder structure

---

## Error Handling

### API Errors

-   **Validation errors**: Extracted from Tracker API response and displayed to user
-   **Network errors**: Caught and displayed with actionable messages
-   **Missing data**: Graceful fallbacks (e.g., "No data" messages)

### User-Friendly Messages

-   All error messages are clear and actionable
-   Include guidance on what to do next
-   Avoid technical jargon
-   Example: "Unable to save the inspection. Please check that all required fields are filled and try again. If the problem continues, contact your administrator."

---

## Performance Considerations

### Data Fetching

-   **Lazy queries**: Used for optional data (e.g., today's visits)
-   **Memoization**: `useMemo` for expensive calculations
-   **Normalization**: `normalizeEvents` handles various API response formats
-   **Batch operations**: Multiple events created in single API call where possible

### Rendering

-   **Conditional rendering**: Components only render when data is available
-   **Loading states**: Prevent rendering with incomplete data
-   **Error boundaries**: `LoadingErrorWrapper` handles errors gracefully

---

## Testing

### Test Files

-   Test files may be located in `tests/` directory
-   Uses DHIS2 app-scripts test framework
-   Component tests for key functionality

---

## Deployment

### Build Process

```bash
yarn build  # Creates production bundle
```

### Deployment

```bash
yarn deploy "https://research.im.dhis2.org/in5320g03/" --username in5320
# Enter password when prompted
```

### Bundle Location

-   Production bundle: `build/bundle/school-inspection-app-1.0.0.zip`

---

## Development

### Running Locally

```bash
yarn start  # Start development server
```

### Code Style

```bash
yarn lint        # Check code style
yarn format      # Fix code style
yarn lint:staged # Check staged files
```

### Pre-commit Hooks

-   Husky runs `d2-style check --staged` before commits
-   Ensures code follows DHIS2 style guidelines

---

## Future Improvements

### Potential Enhancements

1. **Map Visualization**: Add map view for schools (mentioned in case description)
2. **Offline Support**: Cache data for offline inspection
3. **Bulk Operations**: Schedule multiple visits at once
4. **Export Functionality**: Export inspection reports
5. **Advanced Filtering**: More filter options in School Dashboard
6. **Notifications**: Alerts for upcoming visits or overdue action points
7. **Multi-language Support**: Full i18n implementation

---

## Troubleshooting

### Common Issues

1. **Form not pre-filling**: Check that school has previous inspection data
2. **Scheduling conflicts**: Ensure no duplicate visits for same school/date
3. **Analytics showing "No data"**: School may not have completed inspections
4. **Action points not loading**: Check action point program configuration
5. **Textbooks not saving**: Verify textbook program stage is repeatable

### Debug Tips

-   Check browser console for API errors
-   Verify program/stage UIDs in `src/api/tracker.js`
-   Check data element IDs in `src/constants/dataElements.js`
-   Use DHIS2 API tester to verify API responses
-   Check network tab for failed API requests

---

## Conclusion

This documentation provides a comprehensive overview of the School Inspection Application codebase. The application is built with modern React patterns, follows DHIS2 best practices, and provides a complete solution for school inspection data collection, visit planning, and analytics.

For specific implementation details, refer to the inline code comments and the DHIS2 documentation:

-   [DHIS2 Application Platform](https://platform.dhis2.nu/)
-   [DHIS2 Application Runtime](https://runtime.dhis2.nu/)
-   [DHIS2 Design System](https://developers.dhis2.org/design-system/)
