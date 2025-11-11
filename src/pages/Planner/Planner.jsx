import { useDataQuery, useDataMutation, useCallback } from '@dhis2/app-runtime'
import {
  Box,
  Card,
  NoticeBox,
  SingleSelectField,
  SingleSelectOption,
  Divider,
  InputField,
  TabBar,
  Tab,
  Button,
  Modal,
  ModalTitle,
  ModalContent,
  ModalActions,
  ButtonStrip,
  CalendarInput,
  SegmentedControl,
  IconArrowLeft24,
  IconArrowRight24,
} from "@dhis2/ui"
import { useDataQuery, useDataEngine } from "@dhis2/app-runtime"
import { ClusterTable } from "../../components/school/ClusterTable"
import { SchoolDetails } from "../../components/school/SchoolDetails"
import { LoadingErrorWrapper } from "../../components/common/LoadingErrorWrapper"
import {
  plannerQuery,
  orgUnitsByIdsQuery,
  userScheduledVisitsQuery,
  INSPECTION_PROGRAM_UID,
  INSPECTION_STAGE_UID,
  inspectionProgramMetadataQuery,
  resolveProgramStageId,
  resolveDataElementId,
  REGION1_UID,
} from "../../api/queries"
import {
  scheduleTrackerVisit,
  rescheduleTrackerVisit,
  deleteTrackerEvent,
} from "../../api/tracker"
import "./Planner.css"
    Box,
    Card,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
    Divider,
    InputField,
    TabBar,
    Tab,
    Button,
    Modal,
    ModalTitle,
    ModalContent,
    ModalActions,
    ButtonStrip,
    CalendarInput,
    IconArrowLeft24,
    IconArrowRight24,
} from '@dhis2/ui'
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
    plannerQuery,
    scheduleVisitMutation,
    deleteEventMutation,
    updateEventMutation,
    orgUnitsByIdsQuery,
    userScheduledVisitsQuery,
    INSPECTION_PROGRAM_UID,
    INSPECTION_STAGE_UID,
    PERFORMANCE_ELEMENT_UID,
} from '../../api/queries.js'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { ClusterTable } from '../../components/school/ClusterTable.jsx'
import { SchoolDetails } from '../../components/school/SchoolDetails.jsx'
import './Planner.css'

export function Planner() {
  const dataEngine = useDataEngine()
  const { loading, error, data, refetch } = useDataQuery(plannerQuery)
  const {
    data: metadataData,
    loading: metadataLoading,
    error: metadataError,
  } = useDataQuery(inspectionProgramMetadataQuery)
  const programMetadata = metadataData?.program
  const inspectionStageId = useMemo(
    () => resolveProgramStageId(programMetadata, "inspectionFindings"),
    [programMetadata]
  )
  const performanceElementId = useMemo(() => {
    const fromName = resolveDataElementId(
      programMetadata,
      "inspectionFindings",
      "Resource Condition"
    )
    if (fromName) return fromName
    return (
      resolveDataElementId(programMetadata, "inspectionFindings", "uH2ofT86Sbd") ||
      "uH2ofT86Sbd"
    )
  }, [programMetadata])
  
  // Fetch user's scheduled visits separately
  const { data: userVisitsData, refetch: refetchUserVisits } = useDataQuery(userScheduledVisitsQuery, {
    lazy: true,
  })
  // Fetch all scheduled visits (no assignedUser filter)
  const { data: allVisitsData, refetch: refetchAllVisits } = useDataQuery(
    { events: { resource: 'tracker/events', params: {
      program: INSPECTION_PROGRAM_UID,
      programStage: INSPECTION_STAGE_UID,
      status: 'SCHEDULE',
      order: 'scheduledAt:asc',
      fields: 'event,orgUnit,scheduledAt,status',
      skipPaging: true,
    } } },
    { lazy: true }
  )
 
  // === Extract events and scheduled events EARLY (used by effects below) ===
  const events = Array.isArray(data?.events?.events)
    ? data.events.events
    : Array.isArray(data?.events?.instances)
    ? data.events.instances
    : Array.isArray(data?.events)
    ? data.events
    : []
    const { loading, error, data, refetch } = useDataQuery(plannerQuery)

    // Fetch user's scheduled visits separately
    const { data: userVisitsData, refetch: refetchUserVisits } = useDataQuery(
        userScheduledVisitsQuery,
        {
            lazy: true,
        }
    )

    // === Extract events and scheduled events EARLY (used by effects below) ===
    const events = useMemo(() => {
        return Array.isArray(data?.events?.events)
            ? data.events.events
            : Array.isArray(data?.events?.instances)
            ? data.events.instances
            : Array.isArray(data?.events)
            ? data.events
            : []
    }, [data?.events])

    // Always show user's own visits
    const scheduledEvents = useMemo(() => {
        return Array.isArray(userVisitsData?.events?.events)
            ? userVisitsData.events.events
            : Array.isArray(userVisitsData?.events?.instances)
            ? userVisitsData.events.instances
            : Array.isArray(userVisitsData?.events)
            ? userVisitsData.events
            : []
    }, [userVisitsData])

    // === Mutation hook for scheduling visits ===
    const [scheduleVisit, { loading: scheduling, error: scheduleError }] =
        useDataMutation(scheduleVisitMutation)
    // === Mutation hooks for calendar operations ===
    const [deleteEvent] = useDataMutation(deleteEventMutation)
    const [updateEvent] = useDataMutation(updateEventMutation)
    const orgUnitsQuery = useDataQuery(orgUnitsByIdsQuery, { lazy: true })

    const [clusters, setClusters] = useState([])
    const [selectedCluster, setSelectedCluster] = useState('')
    const [selectedSchool, setSelectedSchool] = useState(null)
    const [searchQuery, setSearchQuery] = useState('')

    // === Calendar view state ===
    const [activeTab, setActiveTab] = useState('table') // 'table' or 'calendar'
    const [selectedDate, setSelectedDate] = useState(null)
    const [selectedDateVisits, setSelectedDateVisits] = useState([])
    const [dayVisitsModalOpen, setDayVisitsModalOpen] = useState(false)
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false)
    const [selectedVisitForAction, setSelectedVisitForAction] = useState(null)
    const [newScheduledDate, setNewScheduledDate] = useState(null)
    const [orgUnitNames, setOrgUnitNames] = useState({})

    // === Fetch scheduled visits based on scope when userId is available ===
    useEffect(() => {
        const fetchVisits = async () => {
            if (!data?.me?.id) {
                return
            }
            try {
                await refetchUserVisits({ userId: data.me.id })
            } catch (error) {
                console.error('Error fetching scheduled visits:', error)
            }
        }
        fetchVisits()
    }, [data?.me?.id, refetchUserVisits])

    // === Build cluster list (level 3) ===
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
                        schools: cluster.children || [],
                    })
                })
        })

        setClusters(clusterList)
        if (!selectedCluster && clusterList.length > 0) {
            setSelectedCluster('all') // Default to showing all clusters
        }
    }, [data, selectedCluster])

  // === Get list of org units enrolled in the program ===
  const enrolledOrgUnits = data?.programOrgUnits?.organisationUnits?.map(ou => ou.id) || []
  
  // === Fetch org unit names for scheduled visits ===
  const lastFetchedOrgIdsRef = useRef("")

  const scheduleVisit = useCallback(
    async ({ schoolId, schoolName, districtName, schoolCode, date, assignedUserId }) => {
      if (!inspectionStageId) {
        throw new Error("Program stage metadata is not available")
      }

      try {
        setScheduling(true)
        setScheduleError(null)

        const schoolIdentifier = schoolCode || schoolId

        return await scheduleTrackerVisit(dataEngine, {
          orgUnit: schoolId,
          schoolIdentifier,
          schoolName,
          districtName,
          scheduledDate: date,
          assignedUserId,
          programStageId: inspectionStageId,
        })
      } catch (error) {
        setScheduleError(error)
        throw error
      } finally {
        setScheduling(false)
      }
    },
    [dataEngine, inspectionStageId]
  )
    // === Get list of org units enrolled in the program ===
    const enrolledOrgUnits = useMemo(() => {
        return (
            data?.programOrgUnits?.organisationUnits?.map((ou) => ou.id) || []
        )
    }, [data?.programOrgUnits])

    // === Fetch org unit names for scheduled visits ===
    const lastFetchedOrgIdsRef = useRef('')

    useEffect(() => {
        const fetchOrgUnitNames = async () => {
            if (!scheduledEvents || scheduledEvents.length === 0) {
                return
            }

            const uniqueOrgUnitIds = [
                ...new Set(scheduledEvents.map((e) => e.orgUnit)),
            ]
            if (uniqueOrgUnitIds.length === 0) {
                return
            }

            // Prevent duplicate refetches for the same set of orgUnit IDs
            const key = uniqueOrgUnitIds.slice().sort().join(',')
            if (key === lastFetchedOrgIdsRef.current) {
                return
            }
            lastFetchedOrgIdsRef.current = key

            try {
                const result = await orgUnitsQuery.refetch({
                    ids: uniqueOrgUnitIds,
                })
                const orgUnits = result?.data?.orgs?.organisationUnits || []

                const nameMap = {}
                orgUnits.forEach((org) => {
                    nameMap[org.id] = org.name
                })
                setOrgUnitNames(nameMap)
            } catch (error) {
                console.error('Error fetching org unit names:', error)
            }
        }

        fetchOrgUnitNames()
    }, [scheduledEvents, orgUnitsQuery])

    // === Filter visits by selected date ===
    useEffect(() => {
        if (!selectedDate || !scheduledEvents) {
            setSelectedDateVisits([])
            return
        }

        const filtered = scheduledEvents.filter((event) => {
            const eventDate = event.scheduledAt?.split('T')[0]
            return eventDate === selectedDate
        })

        setSelectedDateVisits(filtered)
    }, [selectedDate, scheduledEvents])

    // === Get current user ID for assigning to scheduled visits ===
    const currentUserId = data?.me?.id

    // === Helper: get last inspection for a school ===
    const getLastInspection = useCallback(
        (schoolId, clusterId) => {
            const schoolEvents = events.filter(
                (e) => e.orgUnit === schoolId || e.orgUnit === clusterId
            )
            if (!schoolEvents.length) {
                return null
            }

            const latest = [...schoolEvents].sort(
                (a, b) => new Date(b.occurredAt) - new Date(a.occurredAt)
            )[0]

            const perfValue =
                latest.dataValues?.find(
                    (v) => v.dataElement === PERFORMANCE_ELEMENT_UID
                )?.value || 'No data'

            return {
                date: latest.occurredAt,
                performance: perfValue,
                dataValues: latest.dataValues || [], // ✅ include all data elements
            }
        },
        [events]
    )

    // === Helper: last visit date (YYYY-MM-DD) for a school ===
    const getLastVisitDateForSchool = (schoolId) => {
        const insp = getLastInspection(schoolId)
        return insp?.date ? insp.date.split('T')[0] : 'Never'
    }

    // === Filter schools based on selected cluster (memoized) ===
    const filteredSchools = useMemo(() => {
        const list =
            selectedCluster === 'all'
                ? clusters.flatMap((c) =>
                      c.schools.map((s) => ({
                          ...s,
                          clusterName: c.name,
                          clusterId: c.id,
                          parentDistrict: c.parentDistrict,
                          parentRegion: c.parentRegion,
                      }))
                  )
                : clusters.find((c) => c.id === selectedCluster)?.schools || []

        return list
            .filter((s) => enrolledOrgUnits.includes(s.id))
            .filter((s) =>
                s.name.toLowerCase().includes(searchQuery.toLowerCase())
            )
    }, [clusters, selectedCluster, enrolledOrgUnits, searchQuery])

    const schoolsWithVisits = useMemo(() => {
        return filteredSchools.map((s) => {
            const clusterObj =
                selectedCluster === 'all'
                    ? {
                          id: s.clusterId,
                          name: s.clusterName,
                          parentDistrict: s.parentDistrict,
                          parentRegion: s.parentRegion,
                      }
                    : clusters.find((c) => c.id === selectedCluster)
            const inspection = getLastInspection(s.id, clusterObj?.id)

            return {
                id: s.id,
                name: s.name,
                district: clusterObj?.parentDistrict || '—',
                region: clusterObj?.parentRegion || '—',
                cluster: clusterObj?.name || '',
                lastVisit: inspection?.date
                    ? inspection.date.split('T')[0]
                    : 'Never',
                performance: inspection?.performance || 'N/A',
                createdDate: s.openingDate
                    ? s.openingDate.split('T')[0]
                    : 'N/A',
                lastEvent: inspection?.dataValues || [], // ✅ pass to details
            }
        })
    }, [filteredSchools, clusters, selectedCluster, getLastInspection])

    // === Build a map of known orgUnit IDs to names (fallback if query not yet fetched) ===
    const schoolNameMap = useMemo(() => {
        const map = {}
        clusters.forEach((c) => {
            map[c.id] = c.name
            ;(c.schools || []).forEach((s) => {
                map[s.id] = s.name
            })
        })
        return map
    }, [clusters])

    const getOrgUnitDisplayName = useCallback(
        (id) => {
            return orgUnitNames[id] || schoolNameMap[id] || id
        },
        [orgUnitNames, schoolNameMap]
    )

    // === Group scheduled visits by date (YYYY-MM-DD) with school details ===
    const visitsByDate = useMemo(() => {
        const map = {}
        for (const ev of scheduledEvents) {
            const date = ev.scheduledAt?.split('T')[0]
            if (!date) {
                continue
            }
            if (!map[date]) {
                map[date] = []
            }

            // Find which cluster this school belongs to
            let clusterName = null

            for (const cluster of clusters) {
                const school = cluster.schools?.find((s) => s.id === ev.orgUnit)
                if (school) {
                    clusterName = cluster.name
                    break
                }
            }

            map[date].push({
                ...ev,
                schoolName: getOrgUnitDisplayName(ev.orgUnit),
                clusterName: clusterName,
            })
        }
        return map
    }, [scheduledEvents, clusters, getOrgUnitDisplayName])

    // Define cluster colors
    const getClusterColor = (clusterName) => {
        if (!clusterName) {
            return '#64748b'
        } // gray for unknown

        // Create a consistent color based on cluster name
        const colors = [
            '#ef4444', // red
            '#f59e0b', // orange
            '#10b981', // green
            '#3b82f6', // blue
            '#8b5cf6', // purple
            '#ec4899', // pink
            '#14b8a6', // teal
            '#f97316', // orange
        ]

        let hash = 0
        for (let i = 0; i < clusterName.length; i++) {
            hash = clusterName.charCodeAt(i) + ((hash << 5) - hash)
        }

        return colors[Math.abs(hash) % colors.length]
    }

    // === Handler: Delete scheduled visit ===
    const handleDeleteVisit = async () => {
        if (!selectedVisitForAction) {
            return
        }

    try {
      await deleteTrackerEvent(dataEngine, { eventId: selectedVisitForAction.event })
      await refetch()
      if (visitScope === 'mine' && data?.me?.id) {
        await refetchUserVisits({ userId: data.me.id })
      } else if (visitScope === 'all') {
        await refetchAllVisits()
      }
      setDeleteModalOpen(false)
      setSelectedVisitForAction(null)
      // Reopen day visits modal if there are still visits on that date
      setDayVisitsModalOpen(true)
    } catch (error) {
      console.error('Error deleting visit:', error)
      alert('Failed to delete visit. Please try again.')
    }
  }
        try {
            await deleteEvent({ eventId: selectedVisitForAction.event })
            await refetch()
            if (data?.me?.id) {
                await refetchUserVisits({ userId: data.me.id })
            }
            setDeleteModalOpen(false)
            setSelectedVisitForAction(null)
            // Reopen day visits modal if there are still visits on that date
            setDayVisitsModalOpen(true)
        } catch (error) {
            console.error('Error deleting visit:', error)
            alert('Failed to delete visit. Please try again.')
        }
    }

    // === Handler: Reschedule visit ===
    const handleRescheduleVisit = async () => {
        if (!selectedVisitForAction || !newScheduledDate) {
            return
        }

    try {
      if (!inspectionStageId) {
        throw new Error('Program stage metadata is not available')
      }

      setRescheduling(true)

      await rescheduleTrackerVisit(dataEngine, {
        eventId: selectedVisitForAction.event,
        orgUnit: selectedVisitForAction.orgUnit,
        enrollment: selectedVisitForAction.enrollment,
        trackedEntityInstance:
          selectedVisitForAction.trackedEntityInstance || selectedVisitForAction.trackedEntity,
        scheduledDate: newScheduledDate,
        assignedUserId:
          selectedVisitForAction.assignedUser?.uid || selectedVisitForAction.assignedUser,
        programStageId: inspectionStageId,
      })
      await refetch()
      if (visitScope === 'mine' && data?.me?.id) {
        await refetchUserVisits({ userId: data.me.id })
      } else if (visitScope === 'all') {
        await refetchAllVisits()
      }
      setRescheduleModalOpen(false)
      setSelectedVisitForAction(null)
      setNewScheduledDate(null)
      // Reopen day visits modal
      setDayVisitsModalOpen(true)
    } catch (error) {
      console.error('Error rescheduling visit:', error)
      alert('Failed to reschedule visit. Please try again.')
    } finally {
      setRescheduling(false)
    }
  }

  // === Handler: Calendar date selection ===
  const handleDateSelect = (obj) => {
    if (obj?.dateCalendarString) {
      setSelectedDate(obj.dateCalendarString)
    }
  }
        try {
            const payload = {
                events: [
                    {
                        event: selectedVisitForAction.event,
                        program: INSPECTION_PROGRAM_UID,
                        programStage: INSPECTION_STAGE_UID,
                        orgUnit: selectedVisitForAction.orgUnit,
                        status: 'SCHEDULE',
                        scheduledAt: `${newScheduledDate}T00:00:00.000`,
                    },
                ],
            }

            await updateEvent({ payload })
            await refetch()
            if (data?.me?.id) {
                await refetchUserVisits({ userId: data.me.id })
            }
            setRescheduleModalOpen(false)
            setSelectedVisitForAction(null)
            setNewScheduledDate(null)
            // Reopen day visits modal
            setDayVisitsModalOpen(true)
        } catch (error) {
            console.error('Error rescheduling visit:', error)
            alert('Failed to reschedule visit. Please try again.')
        }
    }

    return (
        <LoadingErrorWrapper
            loading={loading}
            error={error}
            loadingMessage="Loading Region 1 data..."
            errorTitle="Error loading data"
        >
            <Box className="content-panel">
                <Card>
                    <Box className="box-padding-16">
                        <h2 className="planner-page-title">
                            School Visit Planner
                        </h2>
                        {/* Tabs for table vs calendar */}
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

                        {/* Toolbar: Search (left) + Cluster dropdown (right) */}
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
                                        {clusters.map((c) => (
                                            <SingleSelectOption
                                                key={c.id}
                                                value={c.id}
                                                label={c.name}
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
                                            selectedSchool={selectedSchool}
                                            setSelectedSchool={
                                                setSelectedSchool
                                            }
                                            scheduleVisit={scheduleVisit}
                                            scheduling={scheduling}
                                            scheduleError={scheduleError}
                                            refetch={refetch}
                                            scheduledEvents={scheduledEvents}
                                            currentUserId={currentUserId}
                                            key={`${selectedSchool.id}-${scheduledEvents.length}`}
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
                                                let y = base.getFullYear()
                                                let m = base.getMonth() - 1
                                                if (m < 0) {
                                                    m = 11
                                                    y -= 1
                                                }
                                                const prevStr = `${y}-${String(
                                                    m + 1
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
                                                let y = base.getFullYear()
                                                let m = base.getMonth() + 1
                                                if (m > 11) {
                                                    m = 0
                                                    y += 1
                                                }
                                                const nextStr = `${y}-${String(
                                                    m + 1
                                                ).padStart(2, '0')}-01`
                                                setSelectedDate(nextStr)
                                            }}
                                        />
                                    </div>
                                </div>
                                {/* TODO: Add a small toggle here to switch between 'My visits' and 'All visits'.
                  Default is 'My visits' (current behavior via userScheduledVisitsQuery).
                  For 'All visits', reuse plannerQuery scheduled events without assignedUser filter. */}
                                <div className="planner-calendar-grid">
                                    {/* Weekday labels (Monday-first) */}
                                    <div className="planner-weekday-row">
                                        {[
                                            'Mon',
                                            'Tue',
                                            'Wed',
                                            'Thu',
                                            'Fri',
                                            'Sat',
                                            'Sun',
                                        ].map((d) => (
                                            <div key={d} className="pc-weekday">
                                                {d}
                                            </div>
                                        ))}
                                    </div>
                                    {(() => {
                                        // Build a large month grid similar to native calendars
                                        const baseDate = selectedDate
                                            ? new Date(selectedDate)
                                            : new Date()
                                        const year = baseDate.getFullYear()
                                        const month = baseDate.getMonth() // 0-index
                                        // First day of month
                                        const firstOfMonth = new Date(
                                            year,
                                            month,
                                            1
                                        )
                                        const startWeekday =
                                            firstOfMonth.getDay() // 0=Sunday
                                        // Adjust to Monday-first grid (Apple style)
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
                                        // Previous month trailing days (empty placeholders)
                                        for (let i = 0; i < offset; i++) {
                                            cells.push(
                                                <div
                                                    key={'pad-' + i}
                                                    className="pc-cell pc-empty"
                                                />
                                            )
                                        }
                                        for (let d = 1; d <= daysInMonth; d++) {
                                            // Build YYYY-MM-DD in local time to avoid UTC shift issues
                                            const dateStr = `${year}-${String(
                                                month + 1
                                            ).padStart(2, '0')}-${String(
                                                d
                                            ).padStart(2, '0')}`
                                            const visitsForDay =
                                                visitsByDate[dateStr] || []
                                            const count = visitsForDay.length
                                            const isSelected =
                                                selectedDate === dateStr
                                            const todayStr = (() => {
                                                const t = new Date()
                                                return `${t.getFullYear()}-${String(
                                                    t.getMonth() + 1
                                                ).padStart(2, '0')}-${String(
                                                    t.getDate()
                                                ).padStart(2, '0')}`
                                            })()
                                            const isToday = dateStr === todayStr
                                            cells.push(
                                                <button
                                                    key={dateStr}
                                                    type="button"
                                                    className={
                                                        'pc-cell pc-day' +
                                                        (count > 0
                                                            ? ' has-visits'
                                                            : '') +
                                                        (isSelected
                                                            ? ' selected'
                                                            : '') +
                                                        (isToday
                                                            ? ' today'
                                                            : '')
                                                    }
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
                                                        {d}
                                                    </span>
                                                    {count > 0 && (
                                                        <div className="pc-visit-list">
                                                            {visitsForDay.map(
                                                                (
                                                                    visit,
                                                                    idx
                                                                ) => (
                                                                    <div
                                                                        key={
                                                                            idx
                                                                        }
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
                                                                            visit.clusterName ||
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
                                        // Ensure full 6-row grid (42 cells)
                                        while (cells.length < 42) {
                                            cells.push(
                                                <div
                                                    key={'post-' + cells.length}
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

            {/* Day Visits Modal */}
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
                                    {visit.scheduledAt.split('T')[0]}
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

            {/* Delete Modal */}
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
                                {
                                    selectedVisitForAction?.scheduledAt?.split(
                                        'T'
                                    )[0]
                                }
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

            {/* Reschedule Modal */}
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
                        <CalendarInput
                            calendar="iso8601"
                            locale="en"
                            timeZone="Europe/London"
                            date={newScheduledDate}
                            onDateSelect={(obj) =>
                                setNewScheduledDate(
                                    obj?.dateCalendarString || null
                                )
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
                                disabled={!newScheduledDate}
                                onClick={handleRescheduleVisit}
                            >
                                Save
                            </Button>
                        </ButtonStrip>
                    </ModalActions>
                </Modal>
            )}
        </LoadingErrorWrapper>
    )
}
// === Handler: Delete scheduled visit ===
