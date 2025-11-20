// === Analytics.jsx ===
import { useDataQuery } from '@dhis2/app-runtime'
import {
    Box,
    Button,
    ButtonStrip,
    Card,
    Divider,
    InputField,
    Modal,
    ModalActions,
    ModalContent,
    ModalTitle,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
} from '@dhis2/ui'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
    inspectionProgramMetadataQuery,
    plannerQuery,
    resolveProgramStageId,
    INSPECTION_PROGRAM_UID,
} from '../../api/tracker.js'
import ClusterComparison from '../../components/analytics/ClusterComparison.jsx'
import ExecutiveSummary from '../../components/analytics/ExecutiveSummary.jsx'
import HistoricalTrends from '../../components/analytics/HistoricalTrends.jsx'
import StandardsCompliance, {
    calculateStandardsMet,
} from '../../components/analytics/StandardsCompliance.jsx'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { ClusterTable } from '../../components/school/ClusterTable.jsx'
import { calculatePerformanceScore } from '../../utils/performance.js'
import './Analytics.css'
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

// === DHIS2 query for last completed event using Tracker API ===
const query = {
    latestInspection: {
        resource: 'tracker/events',
        params: ({ orgUnitId, inspectionStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: inspectionStageId,
            orgUnit: orgUnitId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            pageSize: 1,
        }),
    },
}

const normalizeEvents = (raw) => {
    if (!raw) {
        return []
    }

    const candidates = raw.events ?? raw.instances ?? raw.items ?? raw
    if (Array.isArray(candidates)) {
        return candidates
    }
    if (Array.isArray(candidates?.events)) {
        return candidates.events
    }
    if (Array.isArray(candidates?.instances)) {
        return candidates.instances
    }
    if (Array.isArray(candidates?.items)) {
        return candidates.items
    }
    return []
}

export function Analytics() {
    const {
        data: metadataData,
        loading: metadataLoading,
        error: metadataError,
    } = useDataQuery(inspectionProgramMetadataQuery)
    const programMetadata = metadataData?.program

    const { data, loading, error } = useDataQuery(plannerQuery)

    const {
        data: inspectionData,
        loading: inspectionLoading,
        refetch,
    } = useDataQuery(query, {
        lazy: true,
    })

    const [clusters, setClusters] = useState([])
    const [selectedCluster, setSelectedCluster] = useState('')
    const [selectedSchool, setSelectedSchool] = useState(null)
    const [searchQuery, setSearchQuery] = useState('')
    const [activeTab, setActiveTab] = useState('summary')
    const [parsedInspectionData, setParsedInspectionData] = useState(null)

    const inspectionStageId = useMemo(
        () => resolveProgramStageId(programMetadata, 'inspectionFindings'),
        [programMetadata]
    )

    const textbooksStageId = useMemo(
        () => resolveProgramStageId(programMetadata, 'textbooks'),
        [programMetadata]
    )

    const actionPointsStageId = useMemo(
        () => resolveProgramStageId(programMetadata, 'actionPoints'),
        [programMetadata]
    )

    const completedEvents = useMemo(
        () => normalizeEvents(data?.events),
        [data?.events]
    )

    const enrolledOrgUnits = useMemo(() => {
        return (
            data?.programOrgUnits?.organisationUnits?.map((ou) => ou.id) ?? []
        )
    }, [data?.programOrgUnits])

    useEffect(() => {
        if (!data?.region1) {
            return
        }

        const region = data.region1
        const clusterList = []

        region.children?.forEach((district) => {
            district.children
                ?.filter((child) =>
                    child.name.toLowerCase().includes('cluster')
                )
                .forEach((cluster) => {
                    clusterList.push({
                        id: cluster.id,
                        name: cluster.name,
                        parentDistrict: district.name,
                        parentRegion: region.name,
                        schools: cluster.children ?? [],
                    })
                })
        })

        setClusters(clusterList)
        if (!selectedCluster && clusterList.length > 0) {
            setSelectedCluster('all')
        }
    }, [data, selectedCluster])

    // Fetch inspection data when school is selected
    useEffect(() => {
        if (selectedSchool?.id && inspectionStageId) {
            refetch({ orgUnitId: selectedSchool.id, inspectionStageId })
        }
    }, [selectedSchool, inspectionStageId, refetch])

    // Parse the Tracker API result - convert event dataValues to Analytics format
    useEffect(() => {
        if (!inspectionData?.latestInspection) {
            setParsedInspectionData(null)
            return
        }

        const events = normalizeEvents(inspectionData.latestInspection)
        if (!events || events.length === 0) {
            setParsedInspectionData(null)
            return
        }

        // Get the latest event
        const latestEvent = events[0]

        // Convert dataValues array to object
        const dataValuesMap = {}
        if (latestEvent.dataValues) {
            latestEvent.dataValues.forEach((dv) => {
                if (dv.dataElement && dv.value !== undefined) {
                    dataValuesMap[dv.dataElement] = dv.value
                }
            })
        }

        // Create headers array from DATA_ELEMENTS (for compatibility with existing components)
        const headers = DATA_ELEMENTS
        const row = DATA_ELEMENTS.map((deId) => dataValuesMap[deId] || 0)
        const parsed = { ...dataValuesMap, occurredAt: latestEvent.occurredAt }

        setParsedInspectionData({ headers, row, parsed, event: latestEvent })
    }, [inspectionData])

    const getLatestEventForStage = useCallback(
        (stageId, schoolId, clusterId) => {
            if (!stageId) {
                return null
            }

            const relevantEvents = completedEvents.filter(
                (event) =>
                    event.programStage === stageId &&
                    (event.orgUnit === schoolId ||
                        (clusterId && event.orgUnit === clusterId))
            )

            if (!relevantEvents.length) {
                return null
            }

            return relevantEvents.reduce((latest, current) => {
                if (!latest) {
                    return current
                }
                const latestTime = latest.occurredAt
                    ? new Date(latest.occurredAt).getTime()
                    : 0
                const currentTime = current.occurredAt
                    ? new Date(current.occurredAt).getTime()
                    : 0
                return currentTime > latestTime ? current : latest
            }, null)
        },
        [completedEvents]
    )

    const getLastInspection = useCallback(
        (schoolId, clusterId) => {
            const inspectionEvent = getLatestEventForStage(
                inspectionStageId,
                schoolId,
                clusterId
            )
            if (!inspectionEvent) {
                return null
            }

            return {
                date: inspectionEvent.occurredAt,
                dataValues: inspectionEvent.dataValues ?? [],
                event: inspectionEvent,
            }
        },
        [getLatestEventForStage, inspectionStageId]
    )

    const filteredSchools = useMemo(() => {
        const list =
            selectedCluster === 'all'
                ? clusters.flatMap((cluster) =>
                      (cluster.schools ?? []).map((school) => ({
                          ...school,
                          clusterName: cluster.name,
                          clusterId: cluster.id,
                          parentDistrict: cluster.parentDistrict,
                          parentRegion: cluster.parentRegion,
                      }))
                  )
                : clusters.find((cluster) => cluster.id === selectedCluster)
                      ?.schools ?? []

        return list
            .filter((school) => enrolledOrgUnits.includes(school.id))
            .filter((school) =>
                school.name.toLowerCase().includes(searchQuery.toLowerCase())
            )
    }, [clusters, selectedCluster, enrolledOrgUnits, searchQuery])

    const schoolsWithVisits = useMemo(() => {
        return filteredSchools.map((school) => {
            const cluster =
                selectedCluster === 'all'
                    ? {
                          id: school.clusterId,
                          name: school.clusterName,
                          parentDistrict: school.parentDistrict,
                          parentRegion: school.parentRegion,
                      }
                    : clusters.find((item) => item.id === selectedCluster)

            const inspection = getLastInspection(school.id, cluster?.id)
            const textbooksEvent = getLatestEventForStage(
                textbooksStageId,
                school.id,
                cluster?.id
            )

            // Get all action points events for this school
            const actionPointsEvents = completedEvents.filter(
                (event) =>
                    event.programStage === actionPointsStageId &&
                    (event.orgUnit === school.id ||
                        (cluster?.id && event.orgUnit === cluster?.id))
            )

            const mergedValues = []
            const seenDataElements = new Set()
            const appendValues = (values) => {
                ;(values ?? []).forEach((value) => {
                    if (
                        !value?.dataElement ||
                        seenDataElements.has(value.dataElement)
                    ) {
                        return
                    }
                    seenDataElements.add(value.dataElement)
                    mergedValues.push(value)
                })
            }

            appendValues(inspection?.dataValues)
            appendValues(textbooksEvent?.dataValues)

            // Calculate standards met using the same function as StandardsCompliance
            const standardsMet = calculateStandardsMet(mergedValues)

            // Calculate last visit date
            const lastVisitDate = inspection?.date
                ? inspection.date.split('T')[0]
                : 'Never'

            // Calculate performance score based on last visit, standards met, and action points
            const calculatedPerformance = calculatePerformanceScore({
                lastVisit: lastVisitDate,
                standardsMet,
                actionPoints: actionPointsEvents,
            })

            return {
                id: school.id,
                name: school.name,
                district: cluster?.parentDistrict ?? '—',
                region: cluster?.parentRegion ?? '—',
                cluster: cluster?.name ?? '',
                lastVisit: lastVisitDate,
                performance: calculatedPerformance,
                createdDate: school.openingDate
                    ? school.openingDate.split('T')[0]
                    : 'N/A',
                lastEvent: mergedValues,
                actionPoints: actionPointsEvents,
                standardsMet,
            }
        })
    }, [
        filteredSchools,
        clusters,
        selectedCluster,
        getLastInspection,
        getLatestEventForStage,
        textbooksStageId,
        actionPointsStageId,
        completedEvents,
    ])

    const tabs = [
        { id: 'summary', label: 'Executive Summary' },
        { id: 'standards', label: 'Standards Compliance' },
        { id: 'trends', label: 'Historical Trends' },
        { id: 'comparison', label: 'Cluster Comparison' },
    ]

    const combinedLoading = loading || metadataLoading
    const combinedError = error || metadataError

    return (
        <LoadingErrorWrapper
            loading={combinedLoading}
            error={combinedError}
            loadingMessage="Loading analytics data..."
            errorTitle="Error loading analytics data"
        >
            <Box className="report-container" padding="1rem">
                <h2>School Management Report</h2>

                {/* === School Selection (similar to Planner) === */}
                <Box className="selector-container" marginBottom="1rem">
                    <div className="planner-toolbar">
                        <div className="search-field">
                            <InputField
                                label="Search Schools"
                                placeholder="Type school name to search..."
                                dense
                                value={searchQuery}
                                onChange={({ value }) => setSearchQuery(value)}
                                clearable
                            />
                        </div>
                        <div className="cluster-field">
                            <SingleSelectField
                                label="Select Cluster from Region 1"
                                dense
                                selected={selectedCluster}
                                onChange={({ selected }) => {
                                    setSelectedCluster(selected)
                                    setSelectedSchool(null)
                                }}
                            >
                                <SingleSelectOption
                                    key="all"
                                    value="all"
                                    label="All Clusters"
                                />
                                {clusters.map((cluster) => (
                                    <SingleSelectOption
                                        key={cluster.id}
                                        value={cluster.id}
                                        label={cluster.name}
                                    />
                                ))}
                            </SingleSelectField>
                        </div>
                    </div>
                </Box>

                <Divider className="divider-margin" />

                {!selectedCluster ? (
                    <NoticeBox>
                        Please select a cluster to view schools.
                    </NoticeBox>
                ) : (
                    <Box>
                        <ClusterTable
                            filteredSchools={schoolsWithVisits}
                            selectedSchool={selectedSchool}
                            setSelectedSchool={setSelectedSchool}
                        />
                    </Box>
                )}

                {/* === Analytics Modal === */}
                {selectedSchool && (
                    <Modal
                        large
                        onClose={() => {
                            setSelectedSchool(null)
                            setActiveTab('summary')
                        }}
                    >
                        <ModalTitle>
                            Analytics: {selectedSchool.name}
                        </ModalTitle>
                        <ModalContent>
                            {/* === Tabs === */}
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

                            {/* === Tab Content === */}
                            <Box className="tab-content">
                                {inspectionLoading && (
                                    <NoticeBox>
                                        Loading inspection data...
                                    </NoticeBox>
                                )}
                                {activeTab === 'summary' && (
                                    <ExecutiveSummary
                                        school={selectedSchool}
                                        inspectionData={parsedInspectionData}
                                    />
                                )}
                                {activeTab === 'standards' && (
                                    <Card style={{ padding: '1rem' }}>
                                        <StandardsCompliance
                                            school={selectedSchool}
                                            inspectionData={
                                                parsedInspectionData
                                            }
                                        />
                                    </Card>
                                )}
                                {activeTab === 'trends' && (
                                    <Card style={{ padding: '1rem' }}>
                                        <HistoricalTrends
                                            school={selectedSchool}
                                            inspectionData={
                                                parsedInspectionData
                                            }
                                        />
                                    </Card>
                                )}
                                {activeTab === 'comparison' && (
                                    <Card style={{ padding: '1rem' }}>
                                        <ClusterComparison
                                            school={selectedSchool}
                                            inspectionData={
                                                parsedInspectionData
                                            }
                                        />
                                    </Card>
                                )}
                            </Box>
                        </ModalContent>
                        <ModalActions>
                            <ButtonStrip end>
                                <Button
                                    onClick={() => {
                                        setSelectedSchool(null)
                                        setActiveTab('summary')
                                    }}
                                >
                                    Close
                                </Button>
                            </ButtonStrip>
                        </ModalActions>
                    </Modal>
                )}
            </Box>
        </LoadingErrorWrapper>
    )
}
