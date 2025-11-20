import { useDataEngine, useDataQuery } from '@dhis2/app-runtime'
import {
    Box,
    Button,
    ButtonStrip,
    Card,
    Divider,
    IconArrowLeft24,
    IconArrowRight24,
    InputField,
    Modal,
    ModalActions,
    ModalContent,
    ModalTitle,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
    Tab,
    TabBar,
} from '@dhis2/ui'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    INSPECTION_PROGRAM_UID,
    INSPECTION_STAGE_UID,
    PERFORMANCE_ELEMENT_UID,
    inspectionProgramMetadataQuery,
    orgUnitsByIdsQuery,
    plannerQuery,
    resolveDataElementId,
    resolveProgramStageId,
    userScheduledVisitsQuery,
} from '../../api/queries.js'
import {
    deleteTrackerEvent,
    rescheduleTrackerVisit,
    scheduleTrackerVisit,
} from '../../api/tracker.js'
import { calculateStandardsMet } from '../../components/analytics/StandardsCompliance.jsx'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { ClusterTable } from '../../components/school/ClusterTable.jsx'
import { SchoolDetails } from '../../components/school/SchoolDetails.jsx'
import { calculatePerformanceScore } from '../../utils/performance.js'
import './Planner.css'

const TRACKER_SCHEDULED_EVENT_FIELDS =
    'event,orgUnit,scheduledAt,status,enrollment,trackedEntity,assignedUser[uid,displayName]'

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

const allScheduledVisitsQuery = {
    events: {
        resource: 'tracker/events',
        params: {
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_STAGE_UID,
            status: 'SCHEDULE',
            order: 'scheduledAt:asc',
            fields: TRACKER_SCHEDULED_EVENT_FIELDS,
            skipPaging: true,
        },
    },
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

    const { data: allVisitsData, refetch: refetchAllVisits } = useDataQuery(
        allScheduledVisitsQuery,
        { lazy: true }
    )

    const [clusters, setClusters] = useState([])
    const [selectedCluster, setSelectedCluster] = useState('')
    const [selectedSchool, setSelectedSchool] = useState(null)
    const [searchQuery, setSearchQuery] = useState('')

    const [activeTab, setActiveTab] = useState('table')
    const [selectedDate, setSelectedDate] = useState(null)
    const [selectedDateVisits, setSelectedDateVisits] = useState([])

    const [dayVisitsModalOpen, setDayVisitsModalOpen] = useState(false)
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false)
    const [selectedVisitForAction, setSelectedVisitForAction] = useState(null)
    const [newScheduledDate, setNewScheduledDate] = useState(null)

    const [orgUnitNames, setOrgUnitNames] = useState({})
    const lastFetchedOrgIdsRef = useRef('')

    const [scheduling, setScheduling] = useState(false)
    const [scheduleError, setScheduleError] = useState(null)
    const [rescheduling, setRescheduling] = useState(false)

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

    const allScheduledEvents = useMemo(
        () => normalizeEvents(allVisitsData?.events),
        [allVisitsData]
    )

    const scheduledEvents =
        activeTab === 'calendar' ? allScheduledEvents : userScheduledEvents

    const orgUnitsQuery = useDataQuery(orgUnitsByIdsQuery, { lazy: true })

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
        if (activeTab !== 'calendar') {
            return
        }

        refetchAllVisits().catch((err) => {
            console.error('Error fetching all scheduled visits:', err)
        })
    }, [activeTab, refetchAllVisits])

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

    useEffect(() => {
        if (!scheduledEvents.length) {
            setSelectedDateVisits([])
            return
        }

        if (!selectedDate) {
            setSelectedDateVisits([])
            return
        }

        const filtered = scheduledEvents.filter((event) => {
            const eventDate = event.scheduledAt?.split('T')[0]
            return eventDate === selectedDate
        })

        setSelectedDateVisits(filtered)
    }, [selectedDate, scheduledEvents])

    useEffect(() => {
        const fetchOrgUnitNames = async () => {
            if (!scheduledEvents.length) {
                return
            }

            const uniqueOrgUnitIds = [
                ...new Set(
                    scheduledEvents
                        .map((event) => event.orgUnit)
                        .filter(Boolean)
                ),
            ]

            if (!uniqueOrgUnitIds.length) {
                return
            }

            const key = uniqueOrgUnitIds.slice().sort().join(',')
            if (key === lastFetchedOrgIdsRef.current) {
                return
            }
            lastFetchedOrgIdsRef.current = key

            try {
                const result = await orgUnitsQuery.refetch({
                    ids: uniqueOrgUnitIds,
                })
                const orgUnits =
                    result?.data?.orgs?.organisationUnits ??
                    result?.data?.orgs?.items ??
                    []
                const nameMap = {}
                orgUnits.forEach((org) => {
                    nameMap[org.id] = org.name
                })
                setOrgUnitNames((prev) => ({
                    ...prev,
                    ...nameMap,
                }))
            } catch (err) {
                console.error('Error fetching org unit names:', err)
            }
        }

        fetchOrgUnitNames()
    }, [orgUnitsQuery, scheduledEvents])

    const refreshScheduledData = useCallback(async () => {
        const promises = [refetch(), refetchAllVisits()]

        if (currentUserId) {
            promises.push(refetchUserVisits({ userId: currentUserId }))
        }

        try {
            await Promise.all(promises)
        } catch (err) {
            console.error('Error refreshing planner data:', err)
        }
    }, [currentUserId, refetch, refetchAllVisits, refetchUserVisits])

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

    const getLastVisitDateForSchool = useCallback(
        (schoolId, clusterId) => {
            const insp = getLatestEventForStage(
                inspectionStageId,
                schoolId,
                clusterId
            )
            return insp?.occurredAt ? insp.occurredAt.split('T')[0] : 'Never'
        },
        [getLatestEventForStage, inspectionStageId]
    )

    const schoolNameMap = useMemo(() => {
        const map = {}
        clusters.forEach((cluster) => {
            map[cluster.id] = cluster.name
            ;(cluster.schools ?? []).forEach((school) => {
                map[school.id] = school.name
            })
        })
        return map
    }, [clusters])

    const getOrgUnitDisplayName = useCallback(
        (id) => orgUnitNames[id] || schoolNameMap[id] || id,
        [orgUnitNames, schoolNameMap]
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

    const visitsByDate = useMemo(() => {
        const map = {}
        scheduledEvents.forEach((event) => {
            const date = event.scheduledAt?.split('T')[0]
            if (!date) {
                return
            }
            if (!map[date]) {
                map[date] = []
            }

            let clusterName = null
            for (const cluster of clusters) {
                const school = cluster.schools?.find(
                    (s) => s.id === event.orgUnit
                )
                if (school) {
                    clusterName = cluster.name
                    break
                }
            }

            map[date].push({
                ...event,
                schoolName: getOrgUnitDisplayName(event.orgUnit),
                clusterName,
            })
        })
        return map
    }, [scheduledEvents, clusters, getOrgUnitDisplayName])

    const getClusterColor = (clusterName) => {
        if (!clusterName) {
            return '#64748b'
        }

        const colors = [
            '#ef4444',
            '#f59e0b',
            '#10b981',
            '#3b82f6',
            '#8b5cf6',
            '#ec4899',
            '#14b8a6',
            '#f97316',
        ]

        let hash = 0
        for (let i = 0; i < clusterName.length; i += 1) {
            hash = clusterName.charCodeAt(i) + ((hash << 5) - hash)
        }

        return colors[Math.abs(hash) % colors.length]
    }

    const combinedLoading = loading || metadataLoading
    const combinedError = error || metadataError

    const handleDeleteVisit = useCallback(async () => {
        if (!selectedVisitForAction) {
            return
        }

        try {
            await deleteTrackerEvent(dataEngine, {
                eventId: selectedVisitForAction.event,
            })
            await refreshScheduledData()
            setDeleteModalOpen(false)
            setSelectedVisitForAction(null)
            setDayVisitsModalOpen(true)
        } catch (err) {
            console.error('Error deleting visit:', err)
            alert('Failed to delete visit. Please try again.')
        }
    }, [dataEngine, refreshScheduledData, selectedVisitForAction])

    const handleRescheduleVisit = useCallback(async () => {
        if (!selectedVisitForAction || !newScheduledDate) {
            return
        }

        if (!inspectionStageId) {
            alert('Program stage metadata is not available yet.')
            return
        }

        try {
            setRescheduling(true)
            await rescheduleTrackerVisit(dataEngine, {
                eventId: selectedVisitForAction.event,
                orgUnit: selectedVisitForAction.orgUnit,
                enrollment: selectedVisitForAction.enrollment,
                trackedEntityInstance:
                    selectedVisitForAction.trackedEntityInstance ??
                    selectedVisitForAction.trackedEntity,
                scheduledDate: newScheduledDate,
                assignedUserId:
                    selectedVisitForAction.assignedUser?.uid ??
                    selectedVisitForAction.assignedUser,
                programStageId: inspectionStageId,
            })
            await refreshScheduledData()
            setRescheduleModalOpen(false)
            setSelectedVisitForAction(null)
            setNewScheduledDate(null)
            setDayVisitsModalOpen(true)
        } catch (err) {
            console.error('Error rescheduling visit:', err)
            alert('Failed to reschedule visit. Please try again.')
        } finally {
            setRescheduling(false)
        }
    }, [
        dataEngine,
        inspectionStageId,
        newScheduledDate,
        refreshScheduledData,
        selectedVisitForAction,
    ])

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
                            <Tab
                                selected={activeTab === 'calendar'}
                                onClick={() => setActiveTab('calendar')}
                            >
                                Calendar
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

                        {activeTab === 'calendar' && (
                            <Box>
                                <div className="planner-calendar-controls">
                                    <strong className="pc-month-label">
                                        {(() => {
                                            const base = selectedDate
                                                ? new Date(selectedDate)
                                                : new Date()
                                            return base.toLocaleDateString(
                                                'en-US',
                                                {
                                                    month: 'long',
                                                    year: 'numeric',
                                                }
                                            )
                                        })()}
                                    </strong>
                                    <div className="pc-month-switcher">
                                        <Button
                                            small
                                            icon={<IconArrowLeft24 />}
                                            onClick={() => {
                                                const base = selectedDate
                                                    ? new Date(selectedDate)
                                                    : new Date()
                                                let year = base.getFullYear()
                                                let month = base.getMonth() - 1
                                                if (month < 0) {
                                                    month = 11
                                                    year -= 1
                                                }
                                                const prevStr = `${year}-${String(
                                                    month + 1
                                                ).padStart(2, '0')}-01`
                                                setSelectedDate(prevStr)
                                            }}
                                        />
                                        <Button
                                            small
                                            icon={<IconArrowRight24 />}
                                            onClick={() => {
                                                const base = selectedDate
                                                    ? new Date(selectedDate)
                                                    : new Date()
                                                let year = base.getFullYear()
                                                let month = base.getMonth() + 1
                                                if (month > 11) {
                                                    month = 0
                                                    year += 1
                                                }
                                                const nextStr = `${year}-${String(
                                                    month + 1
                                                ).padStart(2, '0')}-01`
                                                setSelectedDate(nextStr)
                                            }}
                                        />
                                    </div>
                                </div>

                                <div className="planner-calendar-grid">
                                    <div className="planner-weekday-row">
                                        {[
                                            'Mon',
                                            'Tue',
                                            'Wed',
                                            'Thu',
                                            'Fri',
                                            'Sat',
                                            'Sun',
                                        ].map((day) => (
                                            <div
                                                key={day}
                                                className="pc-weekday"
                                            >
                                                {day}
                                            </div>
                                        ))}
                                    </div>
                                    {(() => {
                                        const baseDate = selectedDate
                                            ? new Date(selectedDate)
                                            : new Date()
                                        const year = baseDate.getFullYear()
                                        const month = baseDate.getMonth()
                                        const firstOfMonth = new Date(
                                            year,
                                            month,
                                            1
                                        )
                                        const startWeekday =
                                            firstOfMonth.getDay()
                                        const offset =
                                            startWeekday === 0
                                                ? 6
                                                : startWeekday - 1
                                        const daysInMonth = new Date(
                                            year,
                                            month + 1,
                                            0
                                        ).getDate()
                                        const cells = []

                                        for (let i = 0; i < offset; i += 1) {
                                            cells.push(
                                                <div
                                                    key={`pad-${i}`}
                                                    className="pc-cell pc-empty"
                                                />
                                            )
                                        }

                                        const today = new Date()
                                        const todayStr = `${today.getFullYear()}-${String(
                                            today.getMonth() + 1
                                        ).padStart(2, '0')}-${String(
                                            today.getDate()
                                        ).padStart(2, '0')}`

                                        for (
                                            let day = 1;
                                            day <= daysInMonth;
                                            day += 1
                                        ) {
                                            const dateStr = `${year}-${String(
                                                month + 1
                                            ).padStart(2, '0')}-${String(
                                                day
                                            ).padStart(2, '0')}`
                                            const visitsForDay =
                                                visitsByDate[dateStr] ?? []
                                            const count = visitsForDay.length
                                            const isSelected =
                                                selectedDate === dateStr
                                            const isToday = dateStr === todayStr

                                            cells.push(
                                                <button
                                                    key={dateStr}
                                                    type="button"
                                                    className={`pc-cell pc-day${
                                                        count > 0
                                                            ? ' has-visits'
                                                            : ''
                                                    }${
                                                        isSelected
                                                            ? ' selected'
                                                            : ''
                                                    }${
                                                        isToday ? ' today' : ''
                                                    }`}
                                                    onClick={() => {
                                                        setSelectedDate(dateStr)
                                                        if (count > 0) {
                                                            setDayVisitsModalOpen(
                                                                true
                                                            )
                                                        }
                                                    }}
                                                >
                                                    <span className="pc-day-number">
                                                        {day}
                                                    </span>
                                                    {count > 0 && (
                                                        <div className="pc-visit-list">
                                                            {visitsForDay.map(
                                                                (
                                                                    visit,
                                                                    index
                                                                ) => (
                                                                    <div
                                                                        key={`${visit.event}-${index}`}
                                                                        className="pc-visit-item"
                                                                        style={{
                                                                            backgroundColor:
                                                                                getClusterColor(
                                                                                    visit.clusterName
                                                                                ),
                                                                        }}
                                                                        title={`${
                                                                            visit.schoolName
                                                                        } (${
                                                                            visit.clusterName ??
                                                                            'Unknown cluster'
                                                                        })`}
                                                                    >
                                                                        {
                                                                            visit.schoolName
                                                                        }
                                                                    </div>
                                                                )
                                                            )}
                                                        </div>
                                                    )}
                                                </button>
                                            )
                                        }

                                        while (cells.length < 42) {
                                            cells.push(
                                                <div
                                                    key={`post-${cells.length}`}
                                                    className="pc-cell pc-empty"
                                                />
                                            )
                                        }

                                        return cells
                                    })()}
                                </div>
                            </Box>
                        )}
                    </Box>
                </Card>
            </Box>

            {dayVisitsModalOpen && (
                <Modal large onClose={() => setDayVisitsModalOpen(false)}>
                    <ModalTitle>Scheduled Visits for {selectedDate}</ModalTitle>
                    <ModalContent>
                        {selectedDateVisits.length === 0 && (
                            <NoticeBox>
                                No scheduled visits for this date.
                            </NoticeBox>
                        )}
                        {selectedDateVisits.map((visit) => (
                            <Card key={visit.event} className="visit-card">
                                <strong>
                                    {getOrgUnitDisplayName(visit.orgUnit)}
                                </strong>
                                <br />
                                <span>
                                    Visit date:{' '}
                                    {visit.scheduledAt?.split('T')[0] ??
                                        'Unknown'}
                                </span>
                                <br />
                                <span>
                                    Last visit:{' '}
                                    {getLastVisitDateForSchool(visit.orgUnit)}
                                </span>
                                <div className="visit-card-actions">
                                    <Button
                                        destructive
                                        small
                                        onClick={() => {
                                            setSelectedVisitForAction(visit)
                                            setDayVisitsModalOpen(false)
                                            setDeleteModalOpen(true)
                                        }}
                                    >
                                        Delete
                                    </Button>
                                    <Button
                                        secondary
                                        small
                                        onClick={() => {
                                            setSelectedVisitForAction(visit)
                                            setDayVisitsModalOpen(false)
                                            setRescheduleModalOpen(true)
                                        }}
                                    >
                                        Reschedule
                                    </Button>
                                </div>
                            </Card>
                        ))}
                    </ModalContent>
                </Modal>
            )}

            {deleteModalOpen && (
                <Modal
                    onClose={() => {
                        setDeleteModalOpen(false)
                        setDayVisitsModalOpen(true)
                    }}
                >
                    <ModalTitle>Delete Scheduled Visit</ModalTitle>
                    <ModalContent>
                        <div className="delete-modal-content">
                            <p>
                                Are you sure you want to delete this scheduled
                                visit?
                            </p>
                            <strong>
                                {getOrgUnitDisplayName(
                                    selectedVisitForAction?.orgUnit
                                )}
                                <br />
                                Date:{' '}
                                {selectedVisitForAction?.scheduledAt?.split(
                                    'T'
                                )[0] ?? 'Unknown'}
                            </strong>
                        </div>
                    </ModalContent>
                    <ModalActions>
                        <ButtonStrip end>
                            <Button
                                onClick={() => {
                                    setDeleteModalOpen(false)
                                    setDayVisitsModalOpen(true)
                                }}
                            >
                                Cancel
                            </Button>
                            <Button destructive onClick={handleDeleteVisit}>
                                Delete
                            </Button>
                        </ButtonStrip>
                    </ModalActions>
                </Modal>
            )}

            {rescheduleModalOpen && (
                <Modal
                    onClose={() => {
                        setRescheduleModalOpen(false)
                        setDayVisitsModalOpen(true)
                    }}
                >
                    <ModalTitle>Reschedule Visit</ModalTitle>
                    <ModalContent>
                        <p>Select a new date for this visit:</p>
                        <InputField
                            label="New visit date"
                            type="date"
                            value={newScheduledDate ?? ''}
                            onChange={({ value }) =>
                                setNewScheduledDate(value || null)
                            }
                        />
                    </ModalContent>
                    <ModalActions>
                        <ButtonStrip end>
                            <Button
                                onClick={() => {
                                    setRescheduleModalOpen(false)
                                    setDayVisitsModalOpen(true)
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                primary
                                disabled={!newScheduledDate || rescheduling}
                                onClick={handleRescheduleVisit}
                            >
                                {rescheduling ? 'Saving…' : 'Save'}
                            </Button>
                        </ButtonStrip>
                    </ModalActions>
                </Modal>
            )}
        </LoadingErrorWrapper>
    )
}
