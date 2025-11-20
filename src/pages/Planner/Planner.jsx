import { useDataEngine, useDataQuery } from '@dhis2/app-runtime'
import {
    Box,
    Card,
    Divider,
    InputField,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
    Tab,
    TabBar,
} from '@dhis2/ui'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
    PERFORMANCE_ELEMENT_UID,
    inspectionProgramMetadataQuery,
    plannerQuery,
    resolveDataElementId,
    resolveProgramStageId,
    userScheduledVisitsQuery,
    scheduleTrackerVisit,
} from '../../api/tracker.js'
import { calculateStandardsMet } from '../../components/analytics/StandardsCompliance.jsx'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { ClusterTable } from '../../components/school/ClusterTable.jsx'
import { SchoolDetails } from '../../components/school/SchoolDetails.jsx'
import { calculatePerformanceScore } from '../../utils/performance.js'
import './Planner.css'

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

export function Planner() {
    const dataEngine = useDataEngine()

    const {
        data: metadataData,
        loading: metadataLoading,
        error: metadataError,
    } = useDataQuery(inspectionProgramMetadataQuery)
    const programMetadata = metadataData?.program

    const { data, loading, error, refetch } = useDataQuery(plannerQuery)

    const { data: userVisitsData, refetch: refetchUserVisits } = useDataQuery(
        userScheduledVisitsQuery,
        { lazy: true }
    )

    const [clusters, setClusters] = useState([])
    const [selectedCluster, setSelectedCluster] = useState('')
    const [selectedSchool, setSelectedSchool] = useState(null)
    const [searchQuery, setSearchQuery] = useState('')

    const [activeTab, setActiveTab] = useState('table')

    const [scheduling, setScheduling] = useState(false)
    const [scheduleError, setScheduleError] = useState(null)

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

    const performanceElementId = useMemo(() => {
        const fromName = resolveDataElementId(
            programMetadata,
            'inspectionFindings',
            'Resource Condition'
        )
        if (fromName) {
            return fromName
        }
        return (
            resolveDataElementId(
                programMetadata,
                'inspectionFindings',
                PERFORMANCE_ELEMENT_UID
            ) || PERFORMANCE_ELEMENT_UID
        )
    }, [programMetadata])

    const completedEvents = useMemo(
        () => normalizeEvents(data?.events),
        [data?.events]
    )

    const userScheduledEvents = useMemo(
        () => normalizeEvents(userVisitsData?.events),
        [userVisitsData]
    )

    const scheduledEvents = userScheduledEvents

    const currentUserId = data?.me?.id ?? null
    const enrolledOrgUnits = useMemo(() => {
        return (
            data?.programOrgUnits?.organisationUnits?.map((ou) => ou.id) ?? []
        )
    }, [data?.programOrgUnits])

    useEffect(() => {
        if (!currentUserId) {
            return
        }
        refetchUserVisits({ userId: currentUserId }).catch((err) => {
            console.error('Error preloading user visits:', err)
        })
    }, [currentUserId, refetchUserVisits])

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

    const refreshScheduledData = useCallback(async () => {
        const promises = [refetch()]

        if (currentUserId) {
            promises.push(refetchUserVisits({ userId: currentUserId }))
        }

        try {
            await Promise.all(promises)
        } catch (err) {
            console.error('Error refreshing planner data:', err)
        }
    }, [currentUserId, refetch, refetchUserVisits])

    const scheduleVisit = useCallback(
        async ({
            schoolId,
            schoolName,
            districtName,
            schoolCode,
            date,
            assignedUserId,
        }) => {
            if (!inspectionStageId) {
                throw new Error('Program stage metadata is not available')
            }

            const schoolIdentifier = schoolCode || schoolId

            try {
                setScheduling(true)
                setScheduleError(null)

                const result = await scheduleTrackerVisit(dataEngine, {
                    orgUnit: schoolId,
                    schoolIdentifier,
                    schoolName,
                    districtName,
                    scheduledDate: date,
                    assignedUserId,
                    programStageId: inspectionStageId,
                })

                await refreshScheduledData()
                return result
            } catch (err) {
                setScheduleError(err)
                throw err
            } finally {
                setScheduling(false)
            }
        },
        [dataEngine, inspectionStageId, refreshScheduledData]
    )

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

            const perfValue =
                inspectionEvent.dataValues?.find(
                    (value) => value.dataElement === performanceElementId
                )?.value ?? 'No data'

            return {
                date: inspectionEvent.occurredAt,
                performance: perfValue,
                dataValues: inspectionEvent.dataValues ?? [],
                event: inspectionEvent,
            }
        },
        [getLatestEventForStage, inspectionStageId, performanceElementId]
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

    const combinedLoading = loading || metadataLoading
    const combinedError = error || metadataError

    const combinedLoadingMessage = metadataLoading
        ? 'Loading program metadata...'
        : 'Loading Region 1 data...'

    return (
        <LoadingErrorWrapper
            loading={combinedLoading}
            error={combinedError}
            loadingMessage={combinedLoadingMessage}
            errorTitle="Error loading planner data"
        >
            <Box className="content-panel">
                <Card>
                    <Box className="box-padding-16">
                        <h2 className="planner-page-title">
                            School Visit Planner
                        </h2>
                        <TabBar>
                            <Tab
                                selected={activeTab === 'table'}
                                onClick={() => setActiveTab('table')}
                            >
                                Schools
                            </Tab>
                        </TabBar>

                        {activeTab === 'table' && (
                            <div className="planner-toolbar">
                                <div className="search-field">
                                    <InputField
                                        label="Search Schools"
                                        placeholder="Type school name to search..."
                                        dense
                                        value={searchQuery}
                                        onChange={({ value }) =>
                                            setSearchQuery(value)
                                        }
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
                        )}

                        <Divider className="divider-margin" />

                        {activeTab === 'table' &&
                            (!selectedCluster ? (
                                <NoticeBox>
                                    Please select a cluster to view schools.
                                </NoticeBox>
                            ) : (
                                <Box className="planner-content">
                                    <ClusterTable
                                        filteredSchools={schoolsWithVisits}
                                        selectedSchool={selectedSchool}
                                        setSelectedSchool={setSelectedSchool}
                                    />

                                    {selectedSchool && (
                                        <SchoolDetails
                                            key={`${selectedSchool.id}-${scheduledEvents.length}`}
                                            selectedSchool={selectedSchool}
                                            setSelectedSchool={
                                                setSelectedSchool
                                            }
                                            scheduleVisit={scheduleVisit}
                                            scheduling={scheduling}
                                            scheduleError={scheduleError}
                                            refetch={refreshScheduledData}
                                            scheduledEvents={scheduledEvents}
                                            currentUserId={currentUserId}
                                        />
                                    )}
                                </Box>
                            ))}
                    </Box>
                </Card>
            </Box>
        </LoadingErrorWrapper>
    )
}
