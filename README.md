GROUP 3

# School Inspection Application for Edutopia

DHIS2 application for school inspectors to conduct inspections, plan visits, and analyze school performance data.



https://github.com/user-attachments/assets/80ec42ac-49ce-425e-9a21-7e1fcf9c80ec




## Summary

### Core Functionality

1. **Data Collection Interface**: Multi-step inspection form for registering school data (students, teachers, resources, textbooks by grade/course, action points).
   Step 1: Choose school
   Step 2: Add Inspection Data, Create action point suggestion, show previous action points
   Step 3: Discuss with headteacher, View analytics and create action Points
   Step 4: Summary and signing

### Additional Requirements

1. **School Visit Planner**: Dashboard for viewing schools with a criticality status, scheduling visits via calendar, and accessing previous inspection details.

-   Quick Link to inspection if it was planned for this day
-   Plan visits via calendar
-   Ordering based on school criticality for inspection
-   Show previous inspection details
-   Show analytics

2. **School Inspection Analytics**: Analytics dashboard with executive summary (radar charts), standards compliance (bar charts), historical trends (line charts), and cluster comparisons.

-   Used in school visit planner and data collection interface

### Implementation

-   **Architecture**:

    ```
    src/
    ├── App.jsx               # Main application entry (layout + routing)
    ├── Navigation.jsx        # Top-level navigation
    │
    ├── pages/                # Pages displayed through routing/navigation
    │   └── (PageName)/       # Each page uses shared + custom components
    │
    ├── components/           # Reusable UI components used across pages
    │
    ├── api/                  # API layer: DHIS2 queries, IDs, data mapping
    │
    └── utils/                # General-purpose helper functions
    ```

-   **Data Storage**:
    Tracker Program for Inspection.

1. Non repeatable Event for Inspection Data
2. Repeatable Event for Level/Subject Textbook Count

Tracker Program for Action Points
Tracked Entities: Description and Due Date

1. Repeatable Event for Follow Ups on the Action Points, which contain Status and Comment

### Missing Functionality

-   Map visualization not implemented (only table view; Design Choice)
