import { useDataQuery } from '@dhis2/app-runtime'
import {
    Button,
    Box,
    NoticeBox,
    IconArrowRight24,
    TabBar,
    Tab,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useState, useEffect } from 'react'
import {
    userQuery,
    todayScheduledVisitsQuery,
    orgUnitsByIdsQuery,
} from '../../api/tracker.js'
import SchoolSelector from '../school/SchoolSelector.jsx'
import ScheduledVisits from '../visits/ScheduledVisits.jsx'
import './SchoolSelectionStep.css'

export const SchoolSelectionStep = ({
    organisationUnit,
    setOrganisationUnit,
    setSelectedScheduledEvent,
    handleSchoolSelection,
    goNextFromStep1,
    form,
}) => {
    const [activeTab, setActiveTab] = useState('school')
    const [todayScheduledVisits, setTodayScheduledVisits] = useState([])

    const { data: userData } = useDataQuery(userQuery)
    const { refetch: fetchTodayVisits } = useDataQuery(
        todayScheduledVisitsQuery,
        { lazy: true }
    )
    const { refetch: fetchOrgUnits } = useDataQuery(orgUnitsByIdsQuery, {
        lazy: true,
    })

    useEffect(() => {
        const checkTodayScheduledVisits = async () => {
            if (userData?.me?.id) {
                try {
                    const result = await fetchTodayVisits({
                        userId: userData.me.id,
                    })
                    const events = result?.events?.events || []

                    const today = new Date().toISOString().split('T')[0]
                    const todayEvents = events.filter((event) => {
                        const eventDate = event.scheduledAt?.split('T')[0]
                        return eventDate === today
                    })

                    if (todayEvents.length > 0) {
                        const orgUnitIds = todayEvents.map((e) => e.orgUnit)
                        const orgResult = await fetchOrgUnits({
                            ids: orgUnitIds,
                        })
                        const orgUnits =
                            orgResult?.orgs?.organisationUnits || []

                        const orgUnitMap = {}
                        orgUnits.forEach((org) => {
                            orgUnitMap[org.id] = org.name
                        })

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

    const handleTodayVisitClick = async (visit) => {
        if (!visit) {
            return
        }
        const school = {
            id: visit.orgUnit,
            name: visit.schoolName,
            trackedEntityInstance: visit.trackedEntityInstance || null,
        }
        setOrganisationUnit(school)
        form.change('orgUnit', school.id)
        form.change('schoolName', school.name)
        setSelectedScheduledEvent(visit)
        handleSchoolSelection(school, form)
        goNextFromStep1() // Automatically proceed to the next step
    }

    return (
        <div className="school-selection-step-container">
            {todayScheduledVisits.length > 0 && (
                <h3 className="scheduled-visits-header">
                    Hello{' '}
                    <span className="scheduled-visits-header-name">
                        {userData?.me?.displayName || 'Inspector'}
                    </span>
                    , below you can find your scheduled{' '}
                    {todayScheduledVisits.length === 1 ? 'visit' : 'visits'} for
                    today
                </h3>
            )}

            {todayScheduledVisits.length > 0 && (
                <div className="scheduled-visits-list">
                    {todayScheduledVisits.map((visit) => (
                        <NoticeBox
                            key={visit.event}
                            title={visit.schoolName}
                            info
                            className="scheduled-visit-notice"
                        >
                            <div className="scheduled-visit-content">
                                <span className="scheduled-visit-school-name">
                                    Click the button to start the inspection for
                                    this scheduled visit.
                                </span>
                                <Button
                                    primary
                                    small
                                    icon={<IconArrowRight24 />}
                                    onClick={() => handleTodayVisitClick(visit)}
                                >
                                    Start Inspection
                                </Button>
                            </div>
                        </NoticeBox>
                    ))}
                    <p className="scheduled-visits-note">
                        <strong>Note:</strong> You can also select a different
                        school using the tabs below if you prefer to start an
                        inspection for another school.
                    </p>
                </div>
            )}

            <TabBar>
                <Tab
                    selected={activeTab === 'school'}
                    onClick={() => setActiveTab('school')}
                >
                    Select School
                </Tab>
                <Tab
                    selected={activeTab === 'scheduled'}
                    onClick={() => setActiveTab('scheduled')}
                >
                    Scheduled Visits
                </Tab>
            </TabBar>

            {activeTab === 'school' && (
                <div className="tab-content">
                    <SchoolSelector
                        selectedSchool={organisationUnit}
                        onSelectSchool={(school) => {
                            form.change('orgUnit', school.id)
                            form.change('schoolName', school.name)
                            handleSchoolSelection(school, form)
                        }}
                    />
                </div>
            )}

            {activeTab === 'scheduled' && (
                <div className="tab-content">
                    <ScheduledVisits
                        onSelectScheduled={async (event) => {
                            const schoolName =
                                event.orgUnitName || event.orgUnit
                            const school = {
                                id: event.orgUnit,
                                name: schoolName,
                            }
                            setOrganisationUnit(school)
                            form.change('orgUnit', event.orgUnit)
                            form.change('schoolName', schoolName)
                            form.change(
                                'visitDate',
                                event.scheduledAt?.split('T')[0] || ''
                            )
                            setSelectedScheduledEvent(event)
                            await handleSchoolSelection(school, form)
                        }}
                    />
                </div>
            )}

            {organisationUnit && (
                <Box className="selected-school-container">
                    <Box className="selected-school-info">
                        <p>Selected School: {organisationUnit.name}</p>
                    </Box>
                    <Button
                        primary
                        icon={<IconArrowRight24 />}
                        onClick={goNextFromStep1}
                    >
                        Continue to Inspection
                    </Button>
                </Box>
            )}
        </div>
    )
}

SchoolSelectionStep.propTypes = {
    form: PropTypes.object.isRequired,
    goNextFromStep1: PropTypes.func.isRequired,
    handleSchoolSelection: PropTypes.func.isRequired,
    setOrganisationUnit: PropTypes.func.isRequired,
    setSelectedScheduledEvent: PropTypes.func.isRequired,
    organisationUnit: PropTypes.object,
}
