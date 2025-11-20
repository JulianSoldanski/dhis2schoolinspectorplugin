import { Box, CenteredContent } from '@dhis2/ui'
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { VisitCalendar } from '../../components/calendar/VisitCalendar.jsx'
import DashboardCard from '../../components/layout/DashboardCard.jsx'
import './Home.css'

export function Home() {
    const navigate = useNavigate()

    return (
        <Box className="home-outer-box">
            <CenteredContent>
                <Box className="home-inner-box">
                    <div className="home-header">
                        <h1>Welcome, Inspector</h1>
                        <h2>
                            Manage school inspections and improve education
                            quality in Edutopia
                        </h2>
                    </div>

                    <div className="home-grid">
                        <DashboardCard
                            title="Inspection Form"
                            description="Register school inspection data with DHIS2 event program"
                            buttonLabel="Start Collection"
                            onButtonClick={() => navigate('/inspection')}
                        />

                        <DashboardCard
                            title="Plan School Visits"
                            description="View schools needing inspection and plan your visits"
                            buttonLabel="Plan Visits"
                            onButtonClick={() => navigate('/planner')}
                        />

                        <DashboardCard
                            title="Reviewing Analytics"
                            description="View school analytics and performance metrics in the Visit Planner"
                            buttonLabel="Open Planner"
                            onButtonClick={() => navigate('/planner')}
                        />
                    </div>

                    <Box
                        marginTop="2rem"
                        style={{ width: '100%', boxSizing: 'border-box' }}
                    >
                        <VisitCalendar />
                    </Box>
                </Box>
            </CenteredContent>
        </Box>
    )
}
