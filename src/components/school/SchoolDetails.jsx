import { useAlert, useDataQuery } from '@dhis2/app-runtime'
import {
    Card,
    Box,
    Button,
    ButtonStrip,
    Divider,
    IconCross24,
    InputField,
    IconCalendar24,
    Modal,
    ModalActions,
    ModalContent,
    ModalTitle,
    NoticeBox,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useState, useMemo, useEffect } from 'react'
import {
    DATA_ELEMENTS,
    INSPECTION_PROGRAM_UID,
    TEXTBOOKS_STAGE_UID,
} from '../../api/constants/dataElements.js'
import {
    inspectionProgramMetadataQuery,
    actionPointProgramMetadataQuery,
    actionPointsQuery,
    resolveProgramStageDataElement,
    resolveProgramStageId,
} from '../../api/tracker.js'
import { validateDateInput, normalizeEvents } from '../../utils/validation.js'
import ClusterComparison from '../analytics/ClusterComparison.jsx'
import ExecutiveSummary from '../analytics/ExecutiveSummary.jsx'
import HistoricalTrends from '../analytics/HistoricalTrends.jsx'
import StandardsCompliance from '../analytics/StandardsCompliance.jsx'
import InspectionSummary from '../inspection/InspectionSummary.jsx'
import './SchoolDetails.css'

// === DHIS2 query for last completed event using Tracker API ===
const analyticsQuery = {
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

// === Query for textbooks events ===
const textbooksQuery = {
    textbooks: {
        resource: 'tracker/events',
        params: ({ orgUnitId, textbooksStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: textbooksStageId,
            orgUnit: orgUnitId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,trackedEntity,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            pageSize: 1000,
        }),
    },
}

// === Action Point Program UID ===
const ACTION_POINT_PROGRAM_UID = 'GrG8mVORNbt'

// === Action Point Program Attributes (from tracker program) ===
const ACTION_POINT_PROGRAM_DATA_ELEMENTS = {
    linkage: 'Hi3IjyMXzeW',
    description: 'pD1qgZajMVR',
    dueDate: 'FhfpzhP2D3d',
    status: 'DYMvOjT9kkt', // Legacy - no longer used as attribute
    schoolName: 'l4F6FQVSDYA',
}
// Status is now a data value in events, not an attribute
const ACTION_POINT_STATUS_DATA_ELEMENT = 'z5LD1HeHqyW'
const ACTION_POINT_COMMENT_DATA_ELEMENT = 'NOmjp5wWf38' // Follow up comment data element

// === Legacy Action Point Data Element Codes (for backward compatibility) ===
const ACTION_POINT_DATA_ELEMENT_CODES = {
    description: 'NOmjp5wWf38',
    status: 'z5LD1HeHqyW',
    dueDate: 'tCiyc157hqE',
}

// === Fallback Status Options ===
const FALLBACK_ACTION_POINT_STATUS_OPTIONS = [
    { value: 'PENDING', label: 'Pending' },
    { value: 'IN_PROGRESS', label: 'In progress' },
    { value: 'COMPLETED', label: 'Completed' },
]

export function SchoolDetails({
    selectedSchool,
    setSelectedSchool,
    scheduleVisit,
    scheduling,
    refetch,
    scheduledEvents,
    currentUserId,
    preSelectedDate,
}) {
    // Fetch program metadata to get action point status options
    const { data: programMetadataData } = useDataQuery(
        inspectionProgramMetadataQuery
    )
    const programMetadata = programMetadataData?.program

    // Fetch action point program metadata
    const { data: actionPointProgramMetadataData } = useDataQuery(
        actionPointProgramMetadataQuery
    )
    const actionPointProgramMetadata = actionPointProgramMetadataData?.program

    // Fetch action points for the selected school
    const schoolName = selectedSchool?.name || selectedSchool?.displayName || ''
    const { data: actionPointsData } = useDataQuery(actionPointsQuery, {
        variables: {
            schoolName: schoolName,
            program: ACTION_POINT_PROGRAM_UID,
        },
        lazy: !schoolName, // Only fetch if school name is available
    })

    // Get inspection stage ID for analytics query
    const inspectionStageId = useMemo(
        () => resolveProgramStageId(programMetadata, 'inspectionFindings'),
        [programMetadata]
    )

    // Get textbooks stage ID
    const textbooksStageId = useMemo(
        () =>
            resolveProgramStageId(programMetadata, 'textbooks') ||
            TEXTBOOKS_STAGE_UID,
        [programMetadata]
    )

    // Get grade and course data elements for textbooks
    const textbooksGradeDataElement = useMemo(
        () =>
            resolveProgramStageDataElement(
                programMetadata,
                'textbooks',
                'Grade'
            ),
        [programMetadata]
    )

    const textbooksCourseDataElement = useMemo(
        () =>
            resolveProgramStageDataElement(
                programMetadata,
                'textbooks',
                'Courses'
            ),
        [programMetadata]
    )

    const gradeOptions = useMemo(
        () => textbooksGradeDataElement?.optionSet?.options || [],
        [textbooksGradeDataElement]
    )

    const courseOptions = useMemo(
        () => textbooksCourseDataElement?.optionSet?.options || [],
        [textbooksCourseDataElement]
    )

    // Get action point status data element and build status labels map
    const actionPointStatusDataElement = useMemo(
        () =>
            resolveProgramStageDataElement(
                programMetadata,
                'actionPoints',
                ACTION_POINT_DATA_ELEMENT_CODES.status
            ),
        [programMetadata]
    )

    // Extract status options from action point program metadata
    const actionPointStatusOptions = useMemo(() => {
        // 1. Try to get from action point program STAGE data element
        if (actionPointProgramMetadata?.programStages) {
            const stage = actionPointProgramMetadata.programStages.find((s) =>
                s.programStageDataElements?.some(
                    (pde) =>
                        pde.dataElement?.id === ACTION_POINT_STATUS_DATA_ELEMENT
                )
            )
            const pde = stage?.programStageDataElements?.find(
                (pde) =>
                    pde.dataElement?.id === ACTION_POINT_STATUS_DATA_ELEMENT
            )
            const options = pde?.dataElement?.optionSet?.options

            if (options && options.length > 0) {
                return options.map((opt) => ({
                    value: opt.code || opt.id,
                    label: opt.displayName || opt.name || opt.code || opt.id,
                    id: opt.id,
                    code: opt.code,
                }))
            }
        }

        // 2. Fallback to program tracked entity attributes (Legacy)
        if (actionPointProgramMetadata?.programTrackedEntityAttributes) {
            const statusAttribute =
                actionPointProgramMetadata.programTrackedEntityAttributes.find(
                    (ptea) =>
                        ptea.trackedEntityAttribute?.id ===
                        ACTION_POINT_PROGRAM_DATA_ELEMENTS.status
                )
            const options =
                statusAttribute?.trackedEntityAttribute?.optionSet?.options ||
                []
            if (options.length > 0) {
                return options.map((opt) => ({
                    value: opt.code || opt.id,
                    label: opt.displayName || opt.name || opt.code || opt.id,
                    id: opt.id,
                    code: opt.code,
                }))
            }
        }

        // Fallback to inspection program metadata
        const options =
            actionPointStatusDataElement?.optionSet?.options ||
            actionPointStatusDataElement?.optionSetOptions ||
            []
        if (options.length > 0) {
            return options.map((opt) => ({
                value: opt.code || opt.id,
                label: opt.displayName || opt.name || opt.code || opt.id,
                id: opt.id,
                code: opt.code,
            }))
        }
        return FALLBACK_ACTION_POINT_STATUS_OPTIONS
    }, [actionPointStatusDataElement, actionPointProgramMetadata])

    const actionPointStatusLabels = useMemo(() => {
        const map = {}
        actionPointStatusOptions.forEach((opt) => {
            // Map both code and id to label for flexibility
            if (opt.code) {
                map[opt.code] = opt.label
            }
            if (opt.id) {
                map[opt.id] = opt.label
            }
            if (opt.value) {
                map[opt.value] = opt.label
            }
        })
        return map
    }, [actionPointStatusOptions])

    // Map tracked entities to action points format
    const actionPoints = useMemo(() => {
        const trackedEntities =
            actionPointsData?.trackedEntities?.trackedEntities ||
            actionPointsData?.trackedEntities?.instances ||
            actionPointsData?.trackedEntities ||
            []

        return trackedEntities
            .map((tei) => {
                const attributes = tei.attributes || []
                const getAttributeValue = (attributeId) => {
                    const attr = attributes.find(
                        (a) => a.attribute === attributeId
                    )
                    return attr?.value || ''
                }

                const description = getAttributeValue(
                    ACTION_POINT_PROGRAM_DATA_ELEMENTS.description
                )
                const dueDate = getAttributeValue(
                    ACTION_POINT_PROGRAM_DATA_ELEMENTS.dueDate
                )

                // Get status and comment from events (data values) instead of attributes
                let statusCode = ''
                let comment = ''
                const enrollments = tei.enrollments || []
                if (enrollments.length > 0) {
                    // Sort enrollments by enrollmentDate descending
                    const sortedEnrollments = enrollments.sort(
                        (a, b) =>
                            new Date(b.enrollmentDate) -
                            new Date(a.enrollmentDate)
                    )
                    const enrollment = sortedEnrollments[0]
                    const events = enrollment.events || []
                    if (events.length > 0) {
                        // Sort events by occurredAt/eventDate descending
                        const sortedEvents = events.sort((a, b) => {
                            const dateA = a.occurredAt || a.eventDate
                            const dateB = b.occurredAt || b.eventDate
                            return new Date(dateB) - new Date(dateA)
                        })
                        // Get the most recent event
                        const latestEvent = sortedEvents[0]
                        const dataValues = latestEvent.dataValues || []
                        const statusDataValue = dataValues.find(
                            (dv) =>
                                dv.dataElement ===
                                ACTION_POINT_STATUS_DATA_ELEMENT
                        )
                        statusCode = statusDataValue?.value || ''

                        const commentDataValue = dataValues.find(
                            (dv) =>
                                dv.dataElement ===
                                ACTION_POINT_COMMENT_DATA_ELEMENT
                        )
                        comment = commentDataValue?.value || ''
                    }
                }

                return {
                    id: tei.trackedEntity,
                    description,
                    dueDate: dueDate
                        ? dueDate.includes('T')
                            ? dueDate.split('T')[0]
                            : dueDate
                        : null,
                    status: statusCode,
                    comment: comment,
                }
            })
            .filter((ap) => ap.description) // Only include action points with descriptions
    }, [actionPointsData])

    // Fetch textbooks events for the selected school
    // Use TEXTBOOKS_STAGE_UID as fallback if textbooksStageId is not yet resolved
    const effectiveTextbooksStageId = textbooksStageId || TEXTBOOKS_STAGE_UID
    const { data: textbooksData } = useDataQuery(textbooksQuery, {
        variables: {
            orgUnitId: selectedSchool?.id,
            textbooksStageId: effectiveTextbooksStageId,
        },
        lazy: !selectedSchool?.id || !effectiveTextbooksStageId,
    })

    // Build grades structure from textbooks events
    const grades = useMemo(() => {
        const textbooksEvents = normalizeEvents(textbooksData?.textbooks) || []
        if (textbooksEvents.length === 0) {
            return []
        }

        // Filter to only include events from the last inspection date if available
        const lastInspectionDate =
            selectedSchool?.lastVisit && selectedSchool.lastVisit !== 'Never'
                ? selectedSchool.lastVisit
                : null

        const filteredEvents = lastInspectionDate
            ? textbooksEvents.filter((event) => {
                  const eventDate = event.occurredAt?.split('T')[0]
                  return eventDate === lastInspectionDate
              })
            : textbooksEvents

        if (filteredEvents.length === 0) {
            return []
        }

        const gradesMap = new Map()

        filteredEvents.forEach((event) => {
            const dataValues = event.dataValues || []
            const gradeValue = dataValues.find(
                (dv) => dv.dataElement === textbooksGradeDataElement?.id
            )?.value
            const courseValue = dataValues.find(
                (dv) => dv.dataElement === textbooksCourseDataElement?.id
            )?.value
            const countValue = dataValues.find(
                (dv) => dv.dataElement === 'USYxhF6H5FR' // Number of Textbooks
            )?.value

            // Skip if we don't have grade, course, or count
            if (!gradeValue || !courseValue || !countValue) {
                return
            }

            const gradeKey = String(gradeValue)
            const courseKey = String(courseValue)
            const count = parseInt(countValue || '0', 10)

            if (!gradesMap.has(gradeKey)) {
                gradesMap.set(gradeKey, {
                    grade: gradeKey,
                    subjects: new Map(),
                })
            }

            const gradeData = gradesMap.get(gradeKey)
            if (!gradeData.subjects.has(courseKey)) {
                gradeData.subjects.set(courseKey, {
                    course: courseKey,
                    count: 0,
                })
            }

            const subjectData = gradeData.subjects.get(courseKey)
            subjectData.count += count
        })

        // Convert Map structure to grades array format matching InspectionForm
        return Array.from(gradesMap.values()).map((gradeData) => {
            // Find grade option
            const gradeOption = gradeOptions.find((opt) => {
                const normalized = (val) => (val || '').toString().toLowerCase()
                const candidate = normalized(gradeData.grade)
                return (
                    normalized(opt.id) === candidate ||
                    normalized(opt.code) === candidate ||
                    normalized(opt.displayName) === candidate ||
                    normalized(opt.name) === candidate
                )
            })

            // Convert subjects Map to array
            const subjects = Array.from(gradeData.subjects.values()).map(
                (subjectData) => {
                    // Find course option
                    const courseOption = courseOptions.find((opt) => {
                        const normalized = (val) =>
                            (val || '').toString().toLowerCase()
                        const candidate = normalized(subjectData.course)
                        return (
                            normalized(opt.id) === candidate ||
                            normalized(opt.code) === candidate ||
                            normalized(opt.displayName) === candidate ||
                            normalized(opt.name) === candidate
                        )
                    })

                    return {
                        id: Date.now() + Math.random(),
                        courseOptionId:
                            courseOption?.id || subjectData.course || '',
                        courseOptionCode:
                            courseOption?.code ||
                            courseOption?.id ||
                            subjectData.course ||
                            '',
                        courseLabel:
                            courseOption?.displayName ||
                            subjectData.course ||
                            '',
                        textbooks: String(subjectData.count || ''),
                    }
                }
            )

            return {
                id: Date.now() + Math.random(),
                levelOptionId: gradeOption?.id || gradeData.grade || '',
                levelOptionCode:
                    gradeOption?.code ||
                    gradeOption?.id ||
                    gradeData.grade ||
                    '',
                levelLabel: gradeOption?.displayName || gradeData.grade || '',
                subjects,
            }
        })
    }, [
        textbooksData,
        textbooksGradeDataElement,
        textbooksCourseDataElement,
        selectedSchool,
        gradeOptions,
        courseOptions,
    ])

    // Extract data from lastEvent for InspectionSummary
    const lastInspectionData = useMemo(() => {
        if (
            !selectedSchool?.lastEvent ||
            !Array.isArray(selectedSchool.lastEvent)
        ) {
            return null
        }

        const dataValuesMap = {}
        selectedSchool.lastEvent.forEach((dv) => {
            if (dv.dataElement && dv.value !== undefined) {
                dataValuesMap[dv.dataElement] = dv.value
            }
        })

        return {
            schoolName:
                selectedSchool?.name || selectedSchool?.displayName || '',
            inspectorName: '', // Not available in lastEvent
            visitDate:
                selectedSchool?.lastVisit &&
                selectedSchool.lastVisit !== 'Never'
                    ? selectedSchool.lastVisit
                    : '',
            numberOfClassrooms: dataValuesMap['ya5SyA5hej4'] || 0,
            numberOfMaleStudents: dataValuesMap['cHMygNmoXlN'] || 0,
            numberOfFemaleStudents: dataValuesMap['I6aqhOJ2rDV'] || 0,
            numberOfMaleTeachers: dataValuesMap['L5oQRCt1xPF'] || 0,
            numberOfFemaleTeachers: dataValuesMap['GeTJ7TuFmKX'] || 0,
        }
    }, [selectedSchool])

    // Setup alerts
    const successAlert = useAlert('Visit successfully scheduled!', {
        success: true,
    })
    const validationAlert = useAlert('Please select a valid future date.', {
        warning: true,
    })
    const errorAlert = useAlert('Failed to schedule visit. Please try again.', {
        critical: true,
    })
    const conflictAlert = useAlert(
        'A visit is already scheduled for this school on this date.',
        { warning: true }
    )

    const [nextVisitDate, setNextVisitDate] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false)
    const [activeTab, setActiveTab] = useState('summary')
    const [parsedInspectionData, setParsedInspectionData] = useState(null)

    // Set pre-selected date when available and school is selected
    useEffect(() => {
        if (preSelectedDate && selectedSchool && !nextVisitDate) {
            setNextVisitDate(preSelectedDate)
        }
    }, [preSelectedDate, selectedSchool, nextVisitDate])

    // Fetch analytics data when modal opens
    const {
        data: inspectionData,
        loading: inspectionLoading,
        refetch: refetchAnalytics,
    } = useDataQuery(analyticsQuery, {
        lazy: true,
    })

    // Fetch textbooks events for analytics (lazy query)
    const { data: analyticsTextbooksData, refetch: refetchAnalyticsTextbooks } =
        useDataQuery(textbooksQuery, {
            lazy: true,
        })

    // Parse the Tracker API result - convert event dataValues to Analytics format
    useEffect(() => {
        const events = normalizeEvents(inspectionData?.latestInspection)
        if (!events || events.length === 0) {
            setParsedInspectionData(null)
            return
        }

        // Get the latest event
        const latestEvent = events[0]
        const inspectionDate = latestEvent.occurredAt?.split('T')[0]

        // Convert dataValues array to object
        const dataValuesMap = {}
        if (latestEvent.dataValues) {
            latestEvent.dataValues.forEach((dv) => {
                if (dv.dataElement && dv.value !== undefined) {
                    dataValuesMap[dv.dataElement] = dv.value
                }
            })
        }

        // Calculate total textbooks from textbooks events
        // Textbooks are stored in separate events, so we need to sum them up
        const textbooksEvents =
            normalizeEvents(analyticsTextbooksData?.textbooks) || []
        let totalTextbooks = 0

        if (textbooksEvents.length > 0 && inspectionDate) {
            // Filter textbooks events to match the inspection date
            const matchingTextbooksEvents = textbooksEvents.filter((event) => {
                const eventDate = event.occurredAt?.split('T')[0]
                return eventDate === inspectionDate
            })

            // Sum up all textbook counts from matching events
            matchingTextbooksEvents.forEach((event) => {
                if (event.dataValues) {
                    const countValue = event.dataValues.find(
                        (dv) => dv.dataElement === 'USYxhF6H5FR' // Number of Textbooks
                    )?.value
                    if (countValue) {
                        totalTextbooks += parseInt(countValue || '0', 10)
                    }
                }
            })
        }

        // Add total textbooks to dataValuesMap (using the same data element ID)
        if (totalTextbooks > 0) {
            dataValuesMap['USYxhF6H5FR'] = totalTextbooks
        }

        // Create headers array from DATA_ELEMENTS (for compatibility with existing components)
        const headers = DATA_ELEMENTS
        const row = DATA_ELEMENTS.map((deId) => dataValuesMap[deId] || 0)
        const parsed = { ...dataValuesMap, occurredAt: latestEvent.occurredAt }

        setParsedInspectionData({ headers, row, parsed, event: latestEvent })
    }, [inspectionData, analyticsTextbooksData])

    // Fetch analytics data when modal opens
    useEffect(() => {
        if (analyticsModalOpen && selectedSchool?.id && inspectionStageId) {
            refetchAnalytics({
                orgUnitId: selectedSchool.id,
                inspectionStageId,
            })

            // Also fetch textbooks events for analytics
            const effectiveTextbooksStageId =
                textbooksStageId || TEXTBOOKS_STAGE_UID
            if (effectiveTextbooksStageId) {
                refetchAnalyticsTextbooks({
                    orgUnitId: selectedSchool.id,
                    textbooksStageId: effectiveTextbooksStageId,
                })
            }
        }
    }, [
        analyticsModalOpen,
        selectedSchool,
        inspectionStageId,
        textbooksStageId,
        refetchAnalytics,
        refetchAnalyticsTextbooks,
    ])

    const tabs = [
        { id: 'summary', label: 'Executive Summary' },
        { id: 'standards', label: 'Standards Compliance' },
        { id: 'trends', label: 'Historical Trends' },
        { id: 'comparison', label: 'Cluster Comparison' },
    ]

    if (!selectedSchool) {
        return null
    }

    // === Handler for scheduling a visit ===
    const handleSchedule = async () => {
        if (isSubmitting) {
            return
        }

        if (!validateDateInput(nextVisitDate)) {
            validationAlert.show()
            return
        }

        const scheduledDate = nextVisitDate

        // Check if there's already a scheduled visit for this school on this date
        const hasConflict = scheduledEvents.some((event) => {
            if (event.orgUnit !== selectedSchool.id) {
                return false
            }

            // Extract date from scheduledAt (format: YYYY-MM-DDTHH:mm:ss)
            const eventDate = event.scheduledAt?.split('T')[0]
            return eventDate === scheduledDate
        })

        if (hasConflict) {
            conflictAlert.show()
            return
        }

        setIsSubmitting(true) // Disable button during submission

        try {
            await scheduleVisit({
                schoolId: selectedSchool.id,
                schoolName: selectedSchool.name,
                districtName: selectedSchool.district,
                schoolCode: selectedSchool.code,
                date: scheduledDate,
                assignedUserId: currentUserId, // Assign the current inspector to this visit
            })

            // Small delay to ensure server has processed the event
            await new Promise((resolve) => setTimeout(resolve, 500))

            // Refresh data to show new visit and update scheduledEvents
            if (refetch) {
                await refetch()
            }

            // ✅ Show success alert after refetch completes
            successAlert.show()
            setNextVisitDate('')

            // Close the details panel to force re-render with fresh data
            setTimeout(() => {
                setSelectedSchool(null)
            }, 1500) // Give user time to see success message
        } catch (e) {
            console.error('Scheduling error:', e)

            // Check if it's a 409 Conflict (duplicate)
            if (
                e.message?.includes('409') ||
                e.details?.httpStatusCode === 409
            ) {
                conflictAlert.show()
            } else {
                errorAlert.show()
            }
        } finally {
            setIsSubmitting(false) // Re-enable button
        }
    }

    return (
        <Card className="details-panel">
            <Box className="box-padding-12">
                {/* === Header === */}
                <Box className="box-position-relative-mb-8">
                    <h3>{selectedSchool.name}</h3>

                    <Button
                        small
                        secondary
                        icon={<IconCross24 />}
                        onClick={() => setSelectedSchool(null)}
                        className="close-btn"
                    />
                </Box>

                <p className="muted">
                    {selectedSchool.district}, {selectedSchool.region}
                </p>

                <Divider margin="12px 0" />

                {/* === Plan new visit === */}
                <h4>Plan a Visit</h4>

                <Box className="box-flex-column">
                    <InputField
                        label="Next Visit"
                        type="date"
                        value={nextVisitDate}
                        onChange={({ value }) => setNextVisitDate(value)}
                    />
                </Box>

                <Box className="box-flex-end">
                    <ButtonStrip>
                        <Button
                            secondary
                            onClick={() => {
                                setAnalyticsModalOpen(true)
                                setActiveTab('summary')
                            }}
                        >
                            View Analytics
                        </Button>
                        <Button
                            primary
                            icon={<IconCalendar24 />}
                            disabled={scheduling || isSubmitting}
                            onClick={handleSchedule}
                        >
                            {isSubmitting || scheduling
                                ? 'Scheduling…'
                                : 'Schedule Visit'}
                        </Button>
                    </ButtonStrip>
                </Box>

                {/* === Action Points === */}
                {actionPoints && actionPoints.length > 0 ? (
                    <>
                        <Divider margin="12px 0" />
                        <h4>Action Points</h4>
                        <Box className="action-points-grid">
                            {actionPoints.map((ap, i) => {
                                const statusCode = ap.status || ''
                                const statusLabel =
                                    actionPointStatusLabels[statusCode] ||
                                    actionPointStatusLabels[
                                        String(statusCode)
                                    ] ||
                                    statusCode ||
                                    '—'

                                // Determine status badge class
                                const statusValue = String(
                                    statusCode || ''
                                ).toLowerCase()
                                let statusBadgeClass = 'status-default'
                                if (
                                    statusValue.includes('pending') ||
                                    statusValue === 'pending'
                                ) {
                                    statusBadgeClass = 'status-pending'
                                } else if (
                                    statusValue.includes('progress') ||
                                    statusValue === 'in_progress' ||
                                    statusValue === 'in progress'
                                ) {
                                    statusBadgeClass = 'status-in-progress'
                                } else if (
                                    statusValue.includes('completed') ||
                                    statusValue === 'completed'
                                ) {
                                    statusBadgeClass = 'status-completed'
                                }

                                return (
                                    <Card
                                        key={ap.id || i}
                                        className="action-point-tile"
                                    >
                                        <Box className="action-point-tile-content">
                                            <Box className="action-point-tile-header">
                                                <span
                                                    className={`status-badge ${statusBadgeClass}`}
                                                >
                                                    {statusLabel}
                                                </span>
                                            </Box>
                                            <Box className="action-point-tile-description">
                                                {ap.description}
                                            </Box>
                                            {ap.comment && (
                                                <Box className="action-point-comment-box">
                                                    <strong>Comment:</strong>{' '}
                                                    {ap.comment}
                                                </Box>
                                            )}
                                            {ap.dueDate && (
                                                <Box className="action-point-tile-footer">
                                                    <span className="action-point-due-date-label">
                                                        Due Date:
                                                    </span>
                                                    <span className="action-point-due-date-value">
                                                        {ap.dueDate}
                                                    </span>
                                                </Box>
                                            )}
                                        </Box>
                                    </Card>
                                )
                            })}
                        </Box>
                    </>
                ) : null}

                {/* === Last inspection details === */}
                <Divider margin="12px 0" />
                <h4>Last Inspection Details</h4>

                {!lastInspectionData ? (
                    <p>No inspection data available.</p>
                ) : (
                    <InspectionSummary
                        schoolName={lastInspectionData.schoolName}
                        inspectorName={lastInspectionData.inspectorName}
                        visitDate={lastInspectionData.visitDate}
                        numberOfClassrooms={
                            lastInspectionData.numberOfClassrooms
                        }
                        numberOfMaleStudents={
                            lastInspectionData.numberOfMaleStudents
                        }
                        numberOfFemaleStudents={
                            lastInspectionData.numberOfFemaleStudents
                        }
                        numberOfMaleTeachers={
                            lastInspectionData.numberOfMaleTeachers
                        }
                        numberOfFemaleTeachers={
                            lastInspectionData.numberOfFemaleTeachers
                        }
                        grades={grades}
                        gradeOptions={gradeOptions}
                        courseOptions={courseOptions}
                    />
                )}
            </Box>

            {/* === Analytics Modal === */}
            {analyticsModalOpen && (
                <Modal
                    large
                    onClose={() => {
                        setAnalyticsModalOpen(false)
                        setActiveTab('summary')
                    }}
                >
                    <ModalTitle>Analytics: {selectedSchool.name}</ModalTitle>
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
                                <Card className="analytics-card">
                                    <StandardsCompliance
                                        school={selectedSchool}
                                        inspectionData={parsedInspectionData}
                                    />
                                </Card>
                            )}
                            {activeTab === 'trends' && (
                                <Card className="analytics-card">
                                    <HistoricalTrends
                                        school={selectedSchool}
                                        inspectionData={parsedInspectionData}
                                    />
                                </Card>
                            )}
                            {activeTab === 'comparison' && (
                                <Card className="analytics-card">
                                    <ClusterComparison
                                        school={selectedSchool}
                                        inspectionData={parsedInspectionData}
                                    />
                                </Card>
                            )}
                        </Box>
                    </ModalContent>
                    <ModalActions>
                        <ButtonStrip end>
                            <Button
                                onClick={() => {
                                    setAnalyticsModalOpen(false)
                                    setActiveTab('summary')
                                }}
                            >
                                Close
                            </Button>
                        </ButtonStrip>
                    </ModalActions>
                </Modal>
            )}
        </Card>
    )
}

SchoolDetails.defaultProps = {
    scheduledEvents: [],
}

SchoolDetails.propTypes = {
    scheduleVisit: PropTypes.func.isRequired,
    setSelectedSchool: PropTypes.func.isRequired,
    currentUserId: PropTypes.string,
    preSelectedDate: PropTypes.string,
    refetch: PropTypes.func,
    scheduledEvents: PropTypes.arrayOf(
        PropTypes.shape({
            event: PropTypes.string,
            orgUnit: PropTypes.string,
            scheduledAt: PropTypes.string,
        })
    ),
    scheduling: PropTypes.bool,
    selectedSchool: PropTypes.shape({
        actionPoints: PropTypes.arrayOf(
            PropTypes.shape({
                dataValues: PropTypes.arrayOf(
                    PropTypes.shape({
                        dataElement: PropTypes.string,
                        value: PropTypes.string,
                    })
                ),
            })
        ),
        cluster: PropTypes.string,
        code: PropTypes.string,
        createdDate: PropTypes.string,
        displayName: PropTypes.string,
        district: PropTypes.string,
        enrollment: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        id: PropTypes.string,
        infrastructure: PropTypes.object,
        lastEvent: PropTypes.array,
        lastVisit: PropTypes.string,
        name: PropTypes.string,
        performance: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        region: PropTypes.string,
    }),
}
