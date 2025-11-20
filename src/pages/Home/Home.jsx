import { Box, CenteredContent } from '@dhis2/ui'
import React from 'react'
import { useNavigate } from 'react-router-dom'
import './Home.css'
import DashboardCard from '../../components/layout/DashboardCard.jsx'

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

                        <DashboardCard
                            title="Hello peepz"
                            description="Don't know if this one is needed"
                        />
                    </div>
                </Box>
            </CenteredContent>
        </Box>
    )
}
