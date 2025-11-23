import { useDataQuery } from '@dhis2/app-runtime'
import { Box, Button, Card, NoticeBox, IconArrowRight24, SegmentedControl } from '@dhis2/ui'
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    todayScheduledVisitsQuery,
    orgUnitsByIdsQuery,
    userQuery,
} from '../../api/tracker.js'
import { VisitCalendar } from '../../components/calendar/VisitCalendar.jsx'
import DashboardCard from '../../components/layout/DashboardCard.jsx'
import { SchoolDashboard } from '../SchoolDashboard/SchoolDashboard.jsx'
import './Home.css'

export function Home() {
    const navigate = useNavigate()

    const { data: userData } = useDataQuery(userQuery)

    // Lazy query to fetch today's scheduled visits for current user
    const { refetch: fetchTodayVisits } = useDataQuery(
        todayScheduledVisitsQuery,
        {
            lazy: true,
        }
    )

    // Lazy query to fetch org unit details
    const { refetch: fetchOrgUnits } = useDataQuery(orgUnitsByIdsQuery, {
        lazy: true,
    })

    const [todayScheduledVisits, setTodayScheduledVisits] = useState([])
    const [viewMode, setViewMode] = useState('calendar') // 'calendar' or 'dashboard'
    const [preSelectedDate, setPreSelectedDate] = useState(null) // Date pre-selected from calendar

    // Check for today's scheduled visits when user data is loaded
    useEffect(() => {
        const checkTodayScheduledVisits = async () => {
            if (userData?.me?.id) {
                try {
                    const result = await fetchTodayVisits({
                        userId: userData.me.id,
                    })
                    const events = result?.events?.events || []

                    // Filter to only include events scheduled for today (client-side filter as backup)
                    const today = new Date().toISOString().split('T')[0]
                    const todayEvents = events.filter((event) => {
                        const eventDate = event.scheduledAt?.split('T')[0]
                        return eventDate === today
                    })

                    if (todayEvents.length > 0) {
                        // Get all org unit IDs
                        const orgUnitIds = todayEvents.map((e) => e.orgUnit)

                        // Fetch all school names
                        const orgResult = await fetchOrgUnits({
                            ids: orgUnitIds,
                        })
                        const orgUnits =
                            orgResult?.orgs?.organisationUnits || []

                        // Create a map of orgUnit ID to name
                        const orgUnitMap = {}
                        orgUnits.forEach((org) => {
                            orgUnitMap[org.id] = org.name
                        })

                        // Map events with school names
                        const visitsWithNames = todayEvents.map((visit) => ({
                            ...visit,
                            schoolName:
                                orgUnitMap[visit.orgUnit] || visit.orgUnit,
                        }))

                        setTodayScheduledVisits(visitsWithNames)
                    } else {
                        setTodayScheduledVisits([])
                    }
                } catch (error) {
                    console.error(
                        "Error fetching today's scheduled visits:",
                        error
                    )
                }
            }
        }

        checkTodayScheduledVisits()
    }, [userData, fetchTodayVisits, fetchOrgUnits])

    const handleTodayVisitClick = (visit) => {
        // Navigate to inspection form with school pre-selected via state
        navigate('/inspection', {
            state: {
                selectedSchool: {
                    id: visit.orgUnit,
                    name: visit.schoolName,
                    trackedEntityInstance: visit.trackedEntityInstance || null,
                },
                scheduledEvent: visit,
            },
        })
    }

    const handleAddVisitFromCalendar = (date) => {
        // Switch to dashboard view and set the pre-selected date
        setPreSelectedDate(date)
        setViewMode('dashboard')
    }

    return (
        <Box className="home-outer-box">
            <Box className="home-inner-box">
                <div className="home-header">
                    <h1>Welcome, Inspector</h1>
                    <h2>
                        Manage school inspections and improve education quality
                        in Edutopia
                    </h2>
                </div>

                {/* Today's Scheduled Visits Section */}
                {todayScheduledVisits.length > 0 && (
                    <Card style={{ marginBottom: '2rem' }}>
                        <Box style={{ padding: '16px' }}>
                            <h3 className="scheduled-visits-header">
                                Hello{' '}
                                <span className="scheduled-visits-header-name">
                                    {userData?.me?.displayName || 'Inspector'}
                                </span>
                                , below you can find your scheduled{' '}
                                {todayScheduledVisits.length === 1
                                    ? 'visit'
                                    : 'visits'}{' '}
                                for today
                            </h3>

                            <div style={{ marginBottom: '16px' }}>
                                {todayScheduledVisits.map((visit) => (
                                    <NoticeBox
                                        key={visit.event}
                                        title={visit.schoolName}
                                        info
                                        className="scheduled-visit-notice"
                                    >
                                        <div className="scheduled-visit-content">
                                            <span className="scheduled-visit-school-name">
                                                Click the button to start the
                                                inspection for this scheduled
                                                visit.
                                            </span>
                                            <Button
                                                primary
                                                small
                                                icon={<IconArrowRight24 />}
                                                onClick={() =>
                                                    handleTodayVisitClick(visit)
                                                }
                                            >
                                                Start Inspection
                                            </Button>
                                        </div>
                                    </NoticeBox>
                                ))}
                            </div>
                        </Box>
                    </Card>
                )}

               
                <Box marginTop="2rem" className="home-calendar-container">
                    {viewMode === 'calendar' ? (
                        <Card>
                            <Box style={{ padding: '16px' }}>
                                <div style={{ 
                                    display: 'flex', 
                                    justifyContent: 'space-between', 
                                    alignItems: 'center',
                                    marginBottom: '16px'
                                }}>
                                    <h3 style={{ margin: 0 }}>
                                        Scheduled Visits Calendar
                                    </h3>
                                    <SegmentedControl
                                        options={[
                                            { label: 'Calendar', value: 'calendar' },
                                            { label: 'Dashboard', value: 'dashboard' }
                                        ]}
                                        selected={viewMode}
                                        onChange={({ value }) => setViewMode(value)}
                                    />
                                </div>
                                <VisitCalendar onAddVisit={handleAddVisitFromCalendar} />
                            </Box>
                        </Card>
                    ) : (
                        <Box>
                            <div style={{ 
                                display: 'flex', 
                                justifyContent: 'space-between', 
                                alignItems: 'center',
                                marginBottom: '16px',
                                padding: '0 16px'
                            }}>
                                <h3 style={{ margin: 0 }}>
                                    School Dashboard
                                </h3>
                                <SegmentedControl
                                    options={[
                                        { label: 'Calendar', value: 'calendar' },
                                        { label: 'Dashboard', value: 'dashboard' }
                                    ]}
                                    selected={viewMode}
                                    onChange={({ value }) => setViewMode(value)}
                                />
                            </div>
                            <SchoolDashboard preSelectedDate={preSelectedDate} onSchoolSelected={() => setPreSelectedDate(null)} />
                        </Box>
                    )}
                </Box>
            </Box>
        </Box>
    )
}
