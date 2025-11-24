# School Inspection Application for Edutopia

DHIS2 application for school inspectors to conduct inspections, plan visits, and analyze school performance data.

## Summary

### App Functionality

1. **Data Collection Interface**: Multi-step inspection form for registering school data (students, teachers, resources, textbooks by grade/course, action points, signatures).

2. **School Visit Planner**: Dashboard for viewing schools, scheduling visits via calendar, and accessing previous inspection details.

3. **School Inspection Analytics**: Analytics dashboard with executive summary (radar charts), standards compliance (bar charts), historical trends (line charts), and cluster comparisons.

### Implementation

-   **Tech Stack**: React, DHIS2 Application Platform, DHIS2 Tracker API v2, React Final Form, Recharts
-   **Architecture**: Modular structure with queries in `api/queries/trackerQueries.js`, utilities in `utils/`, step components in `components/inspection/`
-   **Data Storage**: Tracker Events linked via enrollments; separate events for textbooks and action points

### Missing Functionality / Known Issues

-   Map visualization not implemented (only table view)
-   Limited analytics for schools without inspection history
-   Textbook pre-filling may not map correctly if grade/course structure changed

## Running the Application

```bash
# Install dependencies
yarn install

# Start development server
yarn start

# Build for production
yarn build

# Deploy to DHIS2 instance
yarn deploy "https://research.im.dhis2.org/in5320g03/" --username in5320
```

**DHIS2 Instance**: https://research.im.dhis2.org/in5320g03/  
**Credentials**: User: in5320, Password: P1@tform

## Learn More

-   [DHIS2 Application Platform Documentation](https://platform.dhis2.nu/)
-   [DHIS2 Application Runtime Documentation](https://runtime.dhis2.nu/)
