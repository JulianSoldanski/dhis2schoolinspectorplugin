// === SchoolManagementReport.jsx ===
import { useDataQuery } from '@dhis2/app-runtime'
import { Card, NoticeBox, CircularLoader, Box } from '@dhis2/ui'
import React, { useState, useEffect } from 'react'
import ClusterComparison from '../../components/analytics/ClusterComparison.jsx'
import ExecutiveSummary from '../../components/analytics/ExecutiveSummary.jsx'
import HistoricalTrends from '../../components/analytics/HistoricalTrends.jsx'
import StandardsCompliance from '../../components/analytics/StandardsCompliance.jsx'
import SchoolSelector from '../../components/school/SchoolSelector.jsx'
import './Analytics.css' // === DHIS2 config ===
const PROGRAM_UID = 'UxK2o06ScIe'
const DATA_ELEMENTS = [
    'CwCO0onUS3i',
    'USYxhF6H5FR',
    'ya5SyA5hej4',
    'I13NTyLrHBm',
    'QXcKg7GSr4e',
    'OGmIo4kFUYr',
    'I6aqhOJ2rDV',
    'cHMygNmoXlN',
    'GeTJ7TuFmKX',
    'L5oQRCt1xPF',
]

// === DHIS2 query for last completed event ===
const query = {
    latestInspection: {
        resource: `analytics/events/query/${PROGRAM_UID}`,
        params: ({ orgUnitId }) => ({
            startDate: '2020-01-01',
            endDate: '2025-12-31',
            eventStatus: 'COMPLETED',
            desc: 'eventdate',
            pageSize: 1,
            skipPaging: false,
            skipMeta: true,
            dimension: [`ou:${orgUnitId}`, ...DATA_ELEMENTS],
        }),
    },
}

export function Analytics() {
    const [selectedSchool, setSelectedSchool] = useState(null)
    const [activeTab, setActiveTab] = useState('summary')
    const [inspectionData, setInspectionData] = useState(null)

    const { data, loading, error, refetch } = useDataQuery(query, {
        lazy: true,
    })

    // Fetch the last event when a school is selected
    useEffect(() => {
        if (selectedSchool?.id) {
            refetch({ orgUnitId: selectedSchool.id })
        }
    }, [selectedSchool, refetch])

    // Parse the API result once
    useEffect(() => {
        if (!data?.latestInspection?.rows?.length) {
            return
        }
        const headers = data.latestInspection.headers.map((h) => h.name)
        const row = data.latestInspection.rows[0]
        const parsed = {}
        headers.forEach((key, i) => (parsed[key] = row[i]))
        setInspectionData({ headers, row, parsed })
    }, [data])

    const tabs = [
        { id: 'summary', label: 'Executive Summary' },
        { id: 'standards', label: 'Standards Compliance' },
        { id: 'trends', label: 'Historical Trends' },
        { id: 'comparison', label: 'Cluster Comparison' },
    ]

    return (
        <Box className="report-container" padding="1rem">
            <h2>School Management Report</h2>

            {/* === 1. School Selector === */}
            <Box className="selector-container" marginBottom="1rem">
                <SchoolSelector
                    selectedSchool={selectedSchool}
                    onSelectSchool={setSelectedSchool}
                />
            </Box>

            {/* === 2. Tabs === */}
            <Box
                className="tabs-container"
                display="flex"
                gap="0.5rem"
                marginBottom="1rem"
            >
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        className={`tab-btn ${
                            activeTab === tab.id ? 'active' : ''
                        }`}
                        onClick={() => setActiveTab(tab.id)}
                    >
                        {tab.label}
                    </button>
                ))}
            </Box>

            {/* === 3. Tab Content === */}
            <Box className="tab-content">
                {!selectedSchool && (
                    <NoticeBox>Select a school to view data.</NoticeBox>
                )}
                {loading && <CircularLoader small />}
                {error && <NoticeBox error>{error.message}</NoticeBox>}
                {selectedSchool && !loading && !error && (
                    <>
                        {activeTab === 'summary' && (
                            <ExecutiveSummary
                                school={selectedSchool}
                                inspectionData={inspectionData}
                            />
                        )}
                        {activeTab === 'standards' && (
                            <Card style={{ padding: '1rem' }}>
                                <StandardsCompliance
                                    school={selectedSchool}
                                    inspectionData={inspectionData}
                                />
                            </Card>
                        )}
                        {activeTab === 'trends' && (
                            <Card style={{ padding: '1rem' }}>
                                <HistoricalTrends
                                    school={selectedSchool}
                                    inspectionData={inspectionData}
                                />
                            </Card>
                        )}
                        {activeTab === 'comparison' && (
                            <Card style={{ padding: '1rem' }}>
                                <ClusterComparison
                                    school={selectedSchool}
                                    inspectionData={inspectionData}
                                />
                            </Card>
                        )}
                    </>
                )}
            </Box>
        </Box>
    )
}
