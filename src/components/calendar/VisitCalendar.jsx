import { useDataEngine, useDataQuery, useAlert } from '@dhis2/app-runtime'
import {
    Box,
    Button,
    ButtonStrip,
    Card,
    IconArrowLeft24,
    IconArrowRight24,
    InputField,
    Modal,
    ModalActions,
    ModalContent,
    ModalTitle,
    NoticeBox,
} from '@dhis2/ui'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    INSPECTION_PROGRAM_UID,
    INSPECTION_STAGE_UID,
    inspectionProgramMetadataQuery,
    orgUnitsByIdsQuery,
    plannerQuery,
    resolveProgramStageId,
    deleteTrackerEvent,
    rescheduleTrackerVisit,
    scheduleTrackerVisit,
    userQuery,
} from '../../api/tracker.js'
import SchoolSelector from '../school/SchoolSelector.jsx'
import './VisitCalendar.css'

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

export function VisitCalendar({ onAddVisit, isEmbedded }) {
    const dataEngine = useDataEngine()

    // Setup alerts (all auto-dismiss after 5 seconds)
    const deleteErrorAlert = useAlert(
        'Failed to delete visit. Please try again.',
        { critical: true, duration: 5000 }
    )
    const metadataWarningAlert = useAlert(
        'Program stage metadata is not available yet.',
        { warning: true, duration: 5000 }
    )
    const rescheduleErrorAlert = useAlert(
        'Failed to reschedule visit. Please try again.',
        { critical: true, duration: 5000 }
    )
    const scheduleSuccessAlert = useAlert('Visit scheduled successfully!', {
        success: true,
        duration: 5000,
    })
    const scheduleErrorAlert = useAlert(
        'Failed to schedule visit. Please try again.',
        { critical: true, duration: 5000 }
    )
    const scheduleConflictAlert = useAlert(
        'A visit is already scheduled for this school on this date.',
        { warning: true, duration: 5000 }
    )

    const {
        data: metadataData,
        loading: metadataLoading,
        error: metadataError,
    } = useDataQuery(inspectionProgramMetadataQuery)
    const programMetadata = metadataData?.program

    const { data: plannerData } = useDataQuery(plannerQuery)

    const { data: userData } = useDataQuery(userQuery)
    const currentUserId = userData?.me?.id ?? null

    const { data: allVisitsData, refetch: refetchAllVisits } = useDataQuery(
        allScheduledVisitsQuery
    )

    const [selectedDate, setSelectedDate] = useState(null)
    const [selectedDateVisits, setSelectedDateVisits] = useState([])
    const [dayVisitsModalOpen, setDayVisitsModalOpen] = useState(false)
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false)
    const [scheduleModalOpen, setScheduleModalOpen] = useState(false)
    const [selectedVisitForAction, setSelectedVisitForAction] = useState(null)
    const [newScheduledDate, setNewScheduledDate] = useState(null)
    const [selectedSchoolForSchedule, setSelectedSchoolForSchedule] =
        useState(null)
    const [orgUnitNames, setOrgUnitNames] = useState({})
    const lastFetchedOrgIdsRef = useRef('')
    const [rescheduling, setRescheduling] = useState(false)
    const [scheduling, setScheduling] = useState(false)

    const inspectionStageId = useMemo(
        () => resolveProgramStageId(programMetadata, 'inspectionFindings'),
        [programMetadata]
    )

    const allScheduledEvents = useMemo(
        () => normalizeEvents(allVisitsData?.events),
        [allVisitsData]
    )

    const orgUnitsQuery = useDataQuery(orgUnitsByIdsQuery, { lazy: true })

    const clusters = useMemo(() => {
        if (!plannerData?.region1) {
            return []
        }

        const region = plannerData.region1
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

        return clusterList
    }, [plannerData])

    useEffect(() => {
        if (!allScheduledEvents.length) {
            setSelectedDateVisits([])
            return
        }

        if (!selectedDate) {
            setSelectedDateVisits([])
            return
        }

        const filtered = allScheduledEvents.filter((event) => {
            const eventDate = event.scheduledAt?.split('T')[0]
            return eventDate === selectedDate
        })

        setSelectedDateVisits(filtered)
    }, [selectedDate, allScheduledEvents])

    useEffect(() => {
        const fetchOrgUnitNames = async () => {
            if (!allScheduledEvents.length) {
                return
            }

            const uniqueOrgUnitIds = [
                ...new Set(
                    allScheduledEvents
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
    }, [orgUnitsQuery, allScheduledEvents])

    const refreshScheduledData = useCallback(async () => {
        try {
            await refetchAllVisits()
        } catch (err) {
            console.error('Error refreshing calendar data:', err)
        }
    }, [refetchAllVisits])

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

    const getClusterColor = useCallback((clusterName) => {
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
    }, [])

    const visitsByDate = useMemo(() => {
        const map = {}
        allScheduledEvents.forEach((event) => {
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
    }, [allScheduledEvents, clusters, getOrgUnitDisplayName])

    const getLastVisitDateForSchool = useCallback(() => {
        // This would need completed events, but for now return 'Never'
        return 'Never'
    }, [])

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
            deleteErrorAlert.show()
        }
    }, [
        dataEngine,
        refreshScheduledData,
        selectedVisitForAction,
        deleteErrorAlert,
    ])

    const handleRescheduleVisit = useCallback(async () => {
        if (!selectedVisitForAction || !newScheduledDate) {
            return
        }

        if (!inspectionStageId) {
            metadataWarningAlert.show()
            return
        }

        try {
            setRescheduling(true)
            await rescheduleTrackerVisit(dataEngine, {
                eventId: selectedVisitForAction.event,
                orgUnit: selectedVisitForAction.orgUnit,
                enrollment: selectedVisitForAction.enrollment,
                trackedEntity:
                    selectedVisitForAction.trackedEntity ??
                    selectedVisitForAction.trackedEntityInstance,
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
            rescheduleErrorAlert.show()
        } finally {
            setRescheduling(false)
        }
    }, [
        dataEngine,
        inspectionStageId,
        newScheduledDate,
        refreshScheduledData,
        selectedVisitForAction,
        rescheduleErrorAlert,
        metadataWarningAlert,
    ])

    const handleScheduleVisit = useCallback(async () => {
        if (!selectedSchoolForSchedule || !selectedDate) {
            return
        }

        if (!inspectionStageId) {
            metadataWarningAlert.show()
            return
        }

        try {
            setScheduling(true)
            await scheduleTrackerVisit(dataEngine, {
                orgUnit: selectedSchoolForSchedule.id,
                schoolIdentifier: selectedSchoolForSchedule.id,
                schoolName: selectedSchoolForSchedule.name,
                districtName: '', // Could extract from path if needed
                scheduledDate: selectedDate,
                assignedUserId: currentUserId,
                programStageId: inspectionStageId,
            })
            await refreshScheduledData()
            setScheduleModalOpen(false)
            setSelectedSchoolForSchedule(null)
            setDayVisitsModalOpen(true)
            scheduleSuccessAlert.show()
        } catch (err) {
            console.error('Error scheduling visit:', err)

            // Check if it's a 409 Conflict (duplicate) - check multiple indicators
            const errorMessage = String(err?.message || '')
            const statusCode =
                err?.httpStatusCode ||
                err?.status ||
                err?.response?.status ||
                err?.response?.statusCode ||
                err?.statusCode ||
                err?.details?.response?.status ||
                err?.details?.httpStatusCode ||
                null

            // Check error details for validation errors (DHIS2 returns errors in details.validationReport)
            const errorReports =
                err?.details?.validationReport?.errorReports ||
                err?.details?.errorReports ||
                []
            const hasConflictError = errorReports.some(
                (er) =>
                    er?.errorCode === 'E1039' || // ProgramStage is not repeatable and an Event already exists
                    er?.message?.includes('not repeatable') ||
                    er?.message?.includes('already exists') ||
                    er?.message?.includes('Event already exists') ||
                    er?.message?.includes('already scheduled')
            )

            // 409 Conflict takes priority - check this first
            // Also check for the specific pre-check error message
            const isConflict =
                statusCode === 409 ||
                statusCode === '409' ||
                hasConflictError ||
                errorMessage.includes('Conflict') ||
                errorMessage.includes('409') ||
                errorMessage.toLowerCase().includes('already exists') ||
                errorMessage.toLowerCase().includes('already scheduled') ||
                errorMessage.toLowerCase().includes('duplicate') ||
                errorMessage.toLowerCase().includes('not repeatable') ||
                errorMessage.includes(
                    'A visit is already scheduled for this school on this date'
                )

            if (isConflict) {
                // Show specific conflict alert
                scheduleConflictAlert.show()
            } else {
                scheduleErrorAlert.show()
            }
        } finally {
            setScheduling(false)
        }
    }, [
        dataEngine,
        inspectionStageId,
        selectedDate,
        selectedSchoolForSchedule,
        currentUserId,
        refreshScheduledData,
        scheduleSuccessAlert,
        scheduleErrorAlert,
        scheduleConflictAlert,
        metadataWarningAlert,
    ])

    if (metadataLoading) {
        return <Box>Loading calendar...</Box>
    }

    if (metadataError) {
        return <NoticeBox error>Error loading calendar data</NoticeBox>
    }

    const content = (
        <>
            <Box
                style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: isEmbedded ? 0 : 'clamp(0.25rem, 1vw, 1rem)',
                }}
            >
            {!isEmbedded && (
                <h2
                    style={{
                        fontSize: 'clamp(1rem, 2.5vw, 1.5rem)',
                        marginBottom: 'clamp(8px, 1.5vw, 16px)',
                    }}
                >
                    Scheduled Visits Calendar
                </h2>
            )}

            <div className="calendar-wrapper">
                    <div className="planner-calendar-controls">
                        <strong className="pc-month-label">
                            {(() => {
                                const base = selectedDate
                                    ? new Date(selectedDate)
                                    : new Date()
                                return base.toLocaleDateString('en-US', {
                                    month: 'long',
                                    year: 'numeric',
                                })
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
                                <div key={day} className="pc-weekday">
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
                            const firstOfMonth = new Date(year, month, 1)
                            const startWeekday = firstOfMonth.getDay()
                            const offset =
                                startWeekday === 0 ? 6 : startWeekday - 1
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

                            for (let day = 1; day <= daysInMonth; day += 1) {
                                const dateStr = `${year}-${String(
                                    month + 1
                                ).padStart(2, '0')}-${String(day).padStart(
                                    2,
                                    '0'
                                )}`
                                const visitsForDay = visitsByDate[dateStr] ?? []
                                const count = visitsForDay.length
                                const isSelected = selectedDate === dateStr
                                const isToday = dateStr === todayStr

                                cells.push(
                                    <button
                                        key={dateStr}
                                        type="button"
                                        className={`pc-cell pc-day${
                                            count > 0 ? ' has-visits' : ''
                                        }${isSelected ? ' selected' : ''}${
                                            isToday ? ' today' : ''
                                        }`}
                                        onClick={() => {
                                            setSelectedDate(dateStr)
                                            setDayVisitsModalOpen(true)
                                        }}
                                    >
                                        <span className="pc-day-number">
                                            {day}
                                        </span>
                                        {count > 0 && (
                                            <div className="pc-visit-list">
                                                {visitsForDay.map(
                                                    (visit, index) => (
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
                                                            {visit.schoolName}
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
                </div>
            </Box>

            {dayVisitsModalOpen && (
                <Modal large onClose={() => setDayVisitsModalOpen(false)}>
                    <ModalTitle>Scheduled Visits for {selectedDate}</ModalTitle>
                    <ModalContent>
                        <Box marginBottom="16px">
                            <Button
                                primary
                                onClick={() => {
                                    setDayVisitsModalOpen(false)
                                    if (onAddVisit && selectedDate) {
                                        onAddVisit(selectedDate)
                                    } else {
                                        setScheduleModalOpen(true)
                                    }
                                }}
                            >
                                Add Visit
                            </Button>
                        </Box>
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

            {scheduleModalOpen && (
                <Modal
                    onClose={() => {
                        setScheduleModalOpen(false)
                        setDayVisitsModalOpen(true)
                    }}
                >
                    <ModalTitle>Schedule Visit for {selectedDate}</ModalTitle>
                    <ModalContent>
                        <Box marginBottom="16px">
                            <SchoolSelector
                                selectedSchool={selectedSchoolForSchedule}
                                onSelectSchool={(school) => {
                                    setSelectedSchoolForSchedule(school)
                                }}
                            />
                        </Box>
                    </ModalContent>
                    <ModalActions>
                        <ButtonStrip end>
                            <Button
                                onClick={() => {
                                    setScheduleModalOpen(false)
                                    setDayVisitsModalOpen(true)
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                primary
                                disabled={
                                    !selectedSchoolForSchedule || scheduling
                                }
                                onClick={handleScheduleVisit}
                            >
                                {scheduling ? 'Saving…' : 'Schedule'}
                            </Button>
                        </ButtonStrip>
                    </ModalActions>
                </Modal>
            )}
        </>
    )

    if (isEmbedded) {
        return content
    }

    return (
        <Card
            style={{
                width: '100%',
                maxWidth: '100%',
                boxSizing: 'border-box',
                overflow: 'visible',
                margin: 0,
                padding: 'clamp(1rem, 2vw, 2rem)',
                borderRadius: '12px',
                background: '#ffffff',
            }}
        >
            {content}
        </Card>
    )
}
