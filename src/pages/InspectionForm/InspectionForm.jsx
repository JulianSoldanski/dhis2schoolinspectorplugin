import { useDataQuery, useAlert, useDataEngine } from '@dhis2/app-runtime'
import {
    ReactFinalForm,
    InputFieldFF,
    TextAreaFieldFF,
    hasValue,
    number,
    composeValidators,
    TabBar,
    Tab,
    Button,
    ButtonStrip,
    InputField,
    Checkbox,
    SingleSelectField,
    SingleSelectOption,
    Card,
    Chip,
    Box,
    DataTable,
    DataTableHead,
    DataTableBody,
    DataTableRow,
    DataTableCell,
    DataTableColumnHeader,
    NoticeBox,
    IconAdd24,
    IconArrowRight24,
    IconArrowLeft24,
    IconCheckmark24,
    IconSync24,
    IconDelete24,
} from '@dhis2/ui'
import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import './InspectionForm.css'
import {
    userQuery,
    lastInspectionQuery,
    todayScheduledVisitsQuery,
    orgUnitsByIdsQuery,
    inspectionProgramMetadataQuery,
    resolveProgramStageId,
    resolveProgramStageDataElement,
    resolveDataElementId,
    TRACKER_ATTRIBUTE_IDS,
    INSPECTION_PROGRAM_UID,
    TEXTBOOKS_STAGE_UID,
    findTrackedEntityInstance,
    ensureTrackerContext,
    createEvent as createTrackerEvent,
    updateEvent as updateTrackerEvent,
    deleteTrackerEvent,
} from '../../api/tracker.js'
import ClusterComparison from '../../components/analytics/ClusterComparison.jsx'
import ExecutiveSummary from '../../components/analytics/ExecutiveSummary.jsx'
import HistoricalTrends from '../../components/analytics/HistoricalTrends.jsx'
import StandardsCompliance from '../../components/analytics/StandardsCompliance.jsx'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { Stepper } from '../../components/common/Stepper.jsx'
import SchoolSelector from '../../components/school/SchoolSelector.jsx'
import ScheduledVisits from '../../components/visits/ScheduledVisits.jsx'

const ACTION_POINT_DATA_ELEMENT_CODES = {
    description: 'NOmjp5wWf38',
    status: 'aQjcRk6rtKD',
    dueDate: 'tCiyc157hqE',
}

const FALLBACK_ACTION_POINT_STATUS_OPTIONS = [
    { value: 'PENDING', label: 'Pending' },
    { value: 'IN_PROGRESS', label: 'In progress' },
    { value: 'COMPLETED', label: 'Completed' },
]

// eslint-disable-next-line no-unused-vars
const ACTION_POINT_PRIORITY_OPTIONS = [
    { value: 'LOW', label: 'Low' },
    { value: 'MEDIUM', label: 'Medium' },
    { value: 'HIGH', label: 'High' },
    { value: 'CRITICAL', label: 'Critical' },
]

// Query to fetch users for assigned person dropdown
const usersQuery = {
    users: {
        resource: 'users',
        params: {
            fields: 'id,displayName,userCredentials[username]',
            paging: false,
        },
    },
}

const normalizeDateValue = (value) => {
    if (!value) {
        return ''
    }
    if (value instanceof Date) {
        return value.toISOString().split('T')[0]
    }
    if (typeof value === 'string') {
        return value.includes('T') ? value.split('T')[0] : value
    }
    return String(value)
}

export const prepareConfirmedActionPoints = (
    actionPoints = [],
    {
        descriptionDataElement = ACTION_POINT_DATA_ELEMENT_CODES.description,
        statusDataElement = ACTION_POINT_DATA_ELEMENT_CODES.status,
        dueDateDataElement = ACTION_POINT_DATA_ELEMENT_CODES.dueDate,
    } = {}
) => {
    if (!Array.isArray(actionPoints) || actionPoints.length === 0) {
        return []
    }

    // Map status values to indices: 0 = Pending, 1 = In Progress, 2 = Completed
    const statusToIndex = (status) => {
        const statusUpper = String(status || '').toUpperCase()
        if (statusUpper === 'PENDING' || statusUpper === '0') {
            return '0'
        }
        if (
            statusUpper === 'IN_PROGRESS' ||
            statusUpper === 'IN PROGRESS' ||
            statusUpper === '1'
        ) {
            return '1'
        }
        if (statusUpper === 'COMPLETED' || statusUpper === '2') {
            return '2'
        }
        // Default to Pending (0) if status is not recognized
        return '0'
    }

    const pushIfPresent = ({ target, dataElement, rawValue, normalizer }) => {
        if (!dataElement) {
            return
        }
        const value =
            typeof normalizer === 'function' ? normalizer(rawValue) : rawValue
        if (value === undefined || value === null || value === '') {
            return
        }
        target.push({
            dataElement,
            value,
        })
    }

    return actionPoints
        .filter((ap) => ap && ap.confirmed)
        .map((ap) => {
            const dataValues = []
            const description =
                typeof ap.description === 'string'
                    ? ap.description.trim()
                    : ap.description !== undefined && ap.description !== null
                    ? String(ap.description)
                    : ''
            pushIfPresent({
                target: dataValues,
                dataElement: descriptionDataElement,
                rawValue: description,
            })
            pushIfPresent({
                target: dataValues,
                dataElement: statusDataElement,
                rawValue: statusToIndex(ap.status || 'PENDING'),
            })
            pushIfPresent({
                target: dataValues,
                dataElement: dueDateDataElement,
                rawValue: ap.dueDate,
                normalizer: normalizeDateValue,
            })

            return dataValues.length > 0 ? { dataValues } : null
        })
        .filter(Boolean)
}

export function InspectionForm() {
    // Setup alerts
    const successAlert = useAlert('Inspection submitted successfully!', {
        success: true,
    })
    const updateAlert = useAlert(
        'Scheduled visit updated and marked as completed!',
        { success: true }
    )
    const warningAlert = useAlert(
        'Please fill in all required fields before continuing.',
        { warning: true }
    )
    const errorAlert = useAlert('Error loading previous inspection data', {
        warning: true,
    })
    const submissionErrorAlert = useAlert(
        'Submission failed. Please try again.',
        { critical: true }
    )
    const preFillAlert = useAlert('Form pre-filled with last inspection data')
    const noDataAlert = useAlert('No previous inspection data found')

    const location = useLocation()
    const formApiRef = useRef(null)
    const preFillAlertShownRef = useRef(false)
    const [step, setStep] = useState(1)
    const [activeTab, setActiveTab] = useState('school')
    const [submitted, setSubmitted] = useState(false)

    const [organisationUnit, setOrganisationUnit] = useState(null)
    const [selectedScheduledEvent, setSelectedScheduledEvent] = useState(null)
    const [preFillStatus, setPreFillStatus] = useState(null) // 'found', 'not-found', or null
    const [analyticsTab, setAnalyticsTab] = useState('summary')
    // === Step control ===
    // use `step` state (declared above) to control the wizard; remove redundant currentStep

    // === Textbooks by Grade: grades -> subjects -> textbooks ===
    const [grades, setGrades] = useState([])

    // Helpers for textbooks breakdown
    const parseIntOrZero = (value) => Number.parseInt(value ?? '', 10) || 0

    // Custom number validator that handles empty strings and edge cases
    // eslint-disable-next-line no-unused-vars
    const validateNumberField = (value) => {
        if (value === '' || value === null || value === undefined) {
            return 'This field is required'
        }
        const num = Number(value)
        if (isNaN(num) || !isFinite(num)) {
            return 'Please enter a valid number'
        }
        if (num < 0) {
            return 'Please enter a number greater than or equal to 0'
        }
        return undefined
    }

    // Convert form values to inspectionData format for analytics
    const convertFormValuesToInspectionData = (formValues, totalTextbooks) => {
        // Data element IDs in the order expected by ExecutiveSummary
        const dataElementIds = [
            'CwCO0onUS3i', // Seats (chairs + tables)
            'USYxhF6H5FR', // Textbooks
            'ya5SyA5hej4', // Classrooms
            'I13NTyLrHBm', // Toilets (unisex)
            'QXcKg7GSr4e', // Toilets (male)
            'OGmIo4kFUYr', // Toilets (female)
            'I6aqhOJ2rDV', // Female students
            'cHMygNmoXlN', // Male students
            'GeTJ7TuFmKX', // Female teachers
            'L5oQRCt1xPF', // Male teachers
        ]

        const totalSeats =
            parseIntOrZero(formValues.numberOfChairs) +
            parseIntOrZero(formValues.numberOfTables)

        // Format date as "YYYY-MM-DD HH:mm:ss" for compatibility with analytics
        const visitDate =
            formValues.visitDate || new Date().toISOString().split('T')[0]
        const formattedDate = `${visitDate} 00:00:00`

        // Create headers array - ExecutiveSummary looks for data element IDs in headers
        // The structure should match what the analytics API returns
        const headers = ['ou', 'eventdate', ...dataElementIds]

        // Create row array with values matching header order
        // ExecutiveSummary expects row[2] to be the date (based on its code)
        // But it also maps by header name, so we'll include both
        const row = [
            formValues.orgUnit || '', // ou (index 0)
            '', // placeholder (index 1) - ExecutiveSummary uses row[2] for date
            formattedDate, // eventdate (index 2) - this is what ExecutiveSummary reads
            totalSeats, // CwCO0onUS3i (index 3)
            totalTextbooks, // USYxhF6H5FR (index 4)
            parseIntOrZero(formValues.numberOfClassrooms), // ya5SyA5hej4 (index 5)
            parseIntOrZero(formValues.toiletsUnisex), // I13NTyLrHBm (index 6)
            parseIntOrZero(formValues.toiletsMale), // QXcKg7GSr4e (index 7)
            parseIntOrZero(formValues.toiletsFemale), // OGmIo4kFUYr (index 8)
            parseIntOrZero(formValues.numberOfFemaleStudents), // I6aqhOJ2rDV (index 9)
            parseIntOrZero(formValues.numberOfMaleStudents), // cHMygNmoXlN (index 10)
            parseIntOrZero(formValues.numberOfFemaleTeachers), // GeTJ7TuFmKX (index 11)
            parseIntOrZero(formValues.numberOfMaleTeachers), // L5oQRCt1xPF (index 12)
        ]

        return {
            headers,
            row,
            parsed: {},
        }
    }
    const gradeTotal = (grade) =>
        (grade?.subjects || []).reduce(
            (sum, subject) => sum + parseIntOrZero(subject.textbooks),
            0
        )
    const totalTextbooksAllGrades = grades.reduce(
        (sum, g) => sum + gradeTotal(g),
        0
    )

    const addGrade = () =>
        setGrades((prev) => [
            ...prev,
            {
                id: Date.now() + Math.random(),
                levelOptionId: '',
                levelOptionCode: '',
                levelLabel: '',
                subjects: [],
            },
        ])

    const setGradeOption = (gradeIndex, optionId, optionMeta) =>
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          levelOptionId: optionId || '',
                          levelOptionCode: optionMeta?.code || optionId || '',
                          levelLabel:
                              optionMeta?.displayName ||
                              optionMeta?.name ||
                              optionMeta?.code ||
                              optionId ||
                              '',
                      }
                    : g
            )
        )

    const addSubject = (gradeIndex) =>
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          subjects: [
                              ...g.subjects,
                              {
                                  id: Date.now() + Math.random(),
                                  courseOptionId: '',
                                  courseOptionCode: '',
                                  courseLabel: '',
                                  textbooks: '',
                              },
                          ],
                      }
                    : g
            )
        )

    const setSubjectCourseOption = ({
        gradeIndex,
        subjectIndex,
        optionId,
        optionMeta,
    }) =>
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          subjects: g.subjects.map((s, j) =>
                              j === subjectIndex
                                  ? {
                                        ...s,
                                        courseOptionId: optionId || '',
                                        courseOptionCode:
                                            optionMeta?.code || optionId || '',
                                        courseLabel:
                                            optionMeta?.displayName ||
                                            optionMeta?.name ||
                                            optionMeta?.code ||
                                            optionId ||
                                            '',
                                    }
                                  : s
                          ),
                      }
                    : g
            )
        )

    const updateSubject = ({ gradeIndex, subjectIndex, field, value }) =>
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          subjects: g.subjects.map((s, j) =>
                              j === subjectIndex ? { ...s, [field]: value } : s
                          ),
                      }
                    : g
            )
        )

    const removeSubject = (gradeIndex, subjectIndex) =>
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          subjects: g.subjects.filter(
                              (_, j) => j !== subjectIndex
                          ),
                      }
                    : g
            )
        )

    const removeGrade = (gradeIndex) =>
        setGrades((prev) => prev.filter((_, i) => i !== gradeIndex))

    // Totals for learners/teachers/toilets - computed from form values
    const computeTotals = (values) => ({
        totalLearners:
            parseIntOrZero(values.numberOfMaleStudents) +
            parseIntOrZero(values.numberOfFemaleStudents),
        totalTeachers:
            parseIntOrZero(values.numberOfMaleTeachers) +
            parseIntOrZero(values.numberOfFemaleTeachers),
        totalToilets:
            parseIntOrZero(values.toiletsMale) +
            parseIntOrZero(values.toiletsFemale) +
            parseIntOrZero(values.toiletsUnisex),
        totalSeatsDesks:
            parseIntOrZero(values.numberOfChairs) +
            parseIntOrZero(values.numberOfTables),
    })

    const dataEngine = useDataEngine()
    const {
        data: userData,
        loading: userLoading,
        error: userError,
    } = useDataQuery(userQuery)
    // eslint-disable-next-line no-unused-vars
    const { data: usersData, loading: usersLoading } = useDataQuery(usersQuery)
    const {
        data: programMetadataData,
        loading: programMetadataLoading,
        error: programMetadataError,
    } = useDataQuery(inspectionProgramMetadataQuery)
    const programMetadata = programMetadataData?.program
    const [submitting, setSubmitting] = useState(false)
    // eslint-disable-next-line no-unused-vars
    const [showNewActionPointForm, setShowNewActionPointForm] = useState(false)
    // eslint-disable-next-line no-unused-vars
    const [newActionPoint, setNewActionPoint] = useState({
        title: '',
        description: '',
        dueDate: '',
        priority: '',
        assignedPerson: '',
    })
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
    const actionPointStatusDataElement = useMemo(
        () =>
            resolveProgramStageDataElement(
                programMetadata,
                'actionPoints',
                ACTION_POINT_DATA_ELEMENT_CODES.status
            ),
        [programMetadata]
    )
    const actionPointStatusOptions = useMemo(() => {
        const options =
            actionPointStatusDataElement?.optionSet?.options ||
            actionPointStatusDataElement?.optionSetOptions ||
            []

        if (options.length > 0) {
            const mappedOptions = options.map((opt) => ({
                value: opt.code || opt.id,
                label: opt.displayName || opt.name || opt.code || opt.id,
                id: opt.id,
                code: opt.code,
            }))

            return mappedOptions
        }
        return FALLBACK_ACTION_POINT_STATUS_OPTIONS
    }, [actionPointStatusDataElement])
    // eslint-disable-next-line no-unused-vars
    const actionPointStatusLabels = useMemo(() => {
        const map = {}
        actionPointStatusOptions.forEach((opt) => {
            map[opt.value] = opt.label
        })
        return map
    }, [actionPointStatusOptions])
    const actionPointDescriptionElementId = useMemo(
        () =>
            resolveDataElementId(
                programMetadata,
                'actionPoints',
                ACTION_POINT_DATA_ELEMENT_CODES.description
            ) || ACTION_POINT_DATA_ELEMENT_CODES.description,
        [programMetadata]
    )
    const actionPointStatusElementId = useMemo(
        () =>
            resolveDataElementId(
                programMetadata,
                'actionPoints',
                ACTION_POINT_DATA_ELEMENT_CODES.status
            ) || ACTION_POINT_DATA_ELEMENT_CODES.status,
        [programMetadata]
    )
    const actionPointDueDateElementId = useMemo(
        () =>
            resolveDataElementId(
                programMetadata,
                'actionPoints',
                ACTION_POINT_DATA_ELEMENT_CODES.dueDate
            ) || ACTION_POINT_DATA_ELEMENT_CODES.dueDate,
        [programMetadata]
    )
    const textbooksGradeElementId = useMemo(
        () => resolveDataElementId(programMetadata, 'textbooks', 'Grade'),
        [programMetadata]
    )
    const textbooksCourseElementId = useMemo(
        () => resolveDataElementId(programMetadata, 'textbooks', 'Courses'),
        [programMetadata]
    )
    const textbooksCountElementId = useMemo(
        () =>
            resolveDataElementId(
                programMetadata,
                'textbooks',
                'CHK Number of textbooks'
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

    // Lazy query to fetch last inspection when school is selected
    const { refetch: fetchLastInspection } = useDataQuery(lastInspectionQuery, {
        lazy: true,
    })

    // Lazy query to fetch textbook events for pre-filling
    const textbooksEventsQuery = {
        events: {
            resource: 'tracker/events',
            params: ({ enrollment, occurredAt }) => ({
                program: INSPECTION_PROGRAM_UID,
                programStage: TEXTBOOKS_STAGE_UID,
                enrollment,
                occurredAt,
                status: 'COMPLETED',
                fields: 'event,enrollment,occurredAt,dataValues[dataElement,value]',
                skipPaging: true,
            }),
        },
    }
    const { refetch: fetchTextbooksEvents } = useDataQuery(
        textbooksEventsQuery,
        {
            lazy: true,
        }
    )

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

    const [todayScheduledVisits, setTodayScheduledVisits] = useState([]) // Changed to array

    useEffect(() => {
        if (userData?.me?.displayName && formApiRef.current) {
            formApiRef.current.change('inspectorName', userData.me.displayName)
        }
    }, [userData])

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

    // Parse inspection event data into form values
    const parseInspectionData = (event) => {
        if (!event) {
            return null
        }

        const dataValues = event.dataValues || []
        const getValue = (dataElement) => {
            const dv = dataValues.find((d) => d.dataElement === dataElement)
            return dv?.value || ''
        }

        // Parse textbook breakdown from comments
        const comments = getValue('jp4yPOLBL9V')
        let parsedGrades = []
        if (comments) {
            const match = comments.match(/\[TextbookBreakdown\]\s*(\[.*\])/)
            if (match) {
                try {
                    parsedGrades = JSON.parse(match[1])
                } catch (e) {
                    console.warn('Could not parse textbook breakdown:', e)
                }
            }
        }

        // CwCO0onUS3i contains total seats/desks, split evenly
        const totalSeatsDesks = getValue('CwCO0onUS3i')
        const seatsDesks = totalSeatsDesks ? Number(totalSeatsDesks) : 0

        return {
            numberOfClassrooms: getValue('ya5SyA5hej4'),
            numberOfChairs: seatsDesks
                ? String(Math.floor(seatsDesks / 2))
                : '',
            numberOfTables: seatsDesks ? String(Math.ceil(seatsDesks / 2)) : '',
            toiletsMale: getValue('QXcKg7GSr4e'),
            toiletsFemale: getValue('OGmIo4kFUYr'),
            toiletsUnisex: getValue('I13NTyLrHBm'),
            numberOfFemaleStudents: getValue('I6aqhOJ2rDV'),
            numberOfMaleStudents: getValue('cHMygNmoXlN'),
            numberOfFemaleTeachers: getValue('GeTJ7TuFmKX'),
            numberOfMaleTeachers: getValue('L5oQRCt1xPF'),
            grades: parsedGrades,
        }
    }

    // Pre-fill form when school is selected
    const handleSchoolSelection = async (school, formApi) => {
        setOrganisationUnit(school)
        setPreFillStatus(null) // Reset status
        setGrades([])
        preFillAlertShownRef.current = false // Reset alert flag when new school is selected

        if (school?.id) {
            try {
                const schoolIdentifier = school.code || school.id
                let trackedEntityInstanceId = null

                if (schoolIdentifier) {
                    const existingTei = await findTrackedEntityInstance(
                        dataEngine,
                        {
                            attributeId: TRACKER_ATTRIBUTE_IDS.SCHOOL_ID,
                            value: schoolIdentifier,
                        }
                    )
                    trackedEntityInstanceId =
                        existingTei?.trackedEntity ||
                        existingTei?.trackedEntityInstance ||
                        null
                    if (trackedEntityInstanceId) {
                        setOrganisationUnit((prev) =>
                            prev && prev.id === school.id
                                ? {
                                      ...prev,
                                      trackedEntity: trackedEntityInstanceId,
                                      trackedEntityInstance:
                                          trackedEntityInstanceId, // Keep for backward compatibility
                                  }
                                : prev
                        )
                    }
                }

                if (!trackedEntityInstanceId) {
                    setPreFillStatus('not-found')
                    return
                }

                const result = await fetchLastInspection({
                    trackedEntity: trackedEntityInstanceId,
                })
                const events =
                    result?.events?.instances ||
                    result?.events?.events ||
                    result?.events ||
                    []

                if (events.length > 0) {
                    const lastEvent = events[0]
                    const parsedData = parseInspectionData(lastEvent)

                    if (parsedData && formApi) {
                        // Immediately pre-fill the specified fields from last inspection
                        // Student Enrollment
                        if (parsedData.numberOfMaleStudents !== undefined) {
                            formApi.change(
                                'numberOfMaleStudents',
                                parsedData.numberOfMaleStudents || ''
                            )
                        }
                        if (parsedData.numberOfFemaleStudents !== undefined) {
                            formApi.change(
                                'numberOfFemaleStudents',
                                parsedData.numberOfFemaleStudents || ''
                            )
                        }

                        // Teaching Staff
                        if (parsedData.numberOfMaleTeachers !== undefined) {
                            formApi.change(
                                'numberOfMaleTeachers',
                                parsedData.numberOfMaleTeachers || ''
                            )
                        }
                        if (parsedData.numberOfFemaleTeachers !== undefined) {
                            formApi.change(
                                'numberOfFemaleTeachers',
                                parsedData.numberOfFemaleTeachers || ''
                            )
                        }

                        // School Resources
                        if (parsedData.numberOfClassrooms !== undefined) {
                            formApi.change(
                                'numberOfClassrooms',
                                parsedData.numberOfClassrooms || ''
                            )
                        }
                        if (parsedData.numberOfChairs !== undefined) {
                            formApi.change(
                                'numberOfChairs',
                                parsedData.numberOfChairs || ''
                            )
                        }
                        if (parsedData.numberOfTables !== undefined) {
                            formApi.change(
                                'numberOfTables',
                                parsedData.numberOfTables || ''
                            )
                        }
                        if (parsedData.toiletsMale !== undefined) {
                            formApi.change(
                                'toiletsMale',
                                parsedData.toiletsMale || ''
                            )
                        }
                        if (parsedData.toiletsFemale !== undefined) {
                            formApi.change(
                                'toiletsFemale',
                                parsedData.toiletsFemale || ''
                            )
                        }
                        if (parsedData.toiletsUnisex !== undefined) {
                            formApi.change(
                                'toiletsUnisex',
                                parsedData.toiletsUnisex || ''
                            )
                        }

                        // Pre-fill other fields (non-specified fields)
                        Object.keys(parsedData).forEach((key) => {
                            if (
                                key !== 'grades' &&
                                key !== 'numberOfMaleStudents' &&
                                key !== 'numberOfFemaleStudents' &&
                                key !== 'numberOfMaleTeachers' &&
                                key !== 'numberOfFemaleTeachers' &&
                                key !== 'numberOfClassrooms' &&
                                key !== 'numberOfChairs' &&
                                key !== 'numberOfTables' &&
                                key !== 'toiletsMale' &&
                                key !== 'toiletsFemale' &&
                                key !== 'toiletsUnisex' &&
                                parsedData[key]
                            ) {
                                formApi.change(key, parsedData[key])
                            }
                        })

                        // Fetch and pre-fill textbooks from separate textbook events
                        // Get enrollment and date from last inspection event
                        const enrollmentId = lastEvent.enrollment
                        const lastInspectionDate =
                            lastEvent.occurredAt?.split('T')[0]

                        if (
                            enrollmentId &&
                            lastInspectionDate &&
                            textbooksGradeElementId &&
                            textbooksCourseElementId &&
                            textbooksCountElementId
                        ) {
                            try {
                                const textbooksResult =
                                    await fetchTextbooksEvents({
                                        enrollment: enrollmentId,
                                        occurredAt: lastInspectionDate,
                                    })
                                const textbooksEvents =
                                    textbooksResult?.events?.events ||
                                    textbooksResult?.events?.instances ||
                                    textbooksResult?.events ||
                                    []

                                // Filter events to only include those from the last inspection date
                                const filteredTextbooksEvents =
                                    textbooksEvents.filter((event) => {
                                        const eventDate =
                                            event.occurredAt?.split('T')[0]
                                        return eventDate === lastInspectionDate
                                    })

                                if (filteredTextbooksEvents.length > 0) {
                                    // Group events by grade and course
                                    const gradeMap = new Map()

                                    filteredTextbooksEvents.forEach((event) => {
                                        const dataValues =
                                            event.dataValues || []
                                        const getValue = (dataElementId) => {
                                            const dv = dataValues.find(
                                                (d) =>
                                                    d.dataElement ===
                                                    dataElementId
                                            )
                                            return dv?.value || ''
                                        }

                                        const gradeValue = getValue(
                                            textbooksGradeElementId
                                        )
                                        const courseValue = getValue(
                                            textbooksCourseElementId
                                        )
                                        const countValue = getValue(
                                            textbooksCountElementId
                                        )

                                        if (gradeValue && courseValue) {
                                            const gradeKey = gradeValue
                                            if (!gradeMap.has(gradeKey)) {
                                                gradeMap.set(gradeKey, {
                                                    grade: gradeValue,
                                                    subjects: new Map(),
                                                })
                                            }

                                            const gradeData =
                                                gradeMap.get(gradeKey)
                                            const courseKey = courseValue
                                            if (
                                                !gradeData.subjects.has(
                                                    courseKey
                                                )
                                            ) {
                                                gradeData.subjects.set(
                                                    courseKey,
                                                    {
                                                        course: courseValue,
                                                        count: 0,
                                                    }
                                                )
                                            }

                                            const subjectData =
                                                gradeData.subjects.get(
                                                    courseKey
                                                )
                                            subjectData.count +=
                                                parseIntOrZero(countValue)
                                        }
                                    })

                                    // Convert Map structure to grades array format
                                    const parsedGrades = Array.from(
                                        gradeMap.values()
                                    ).map((gradeData) => {
                                        // Find grade option
                                        const gradeOption = gradeOptions.find(
                                            (opt) => {
                                                const normalized = (val) =>
                                                    (val || '')
                                                        .toString()
                                                        .toLowerCase()
                                                const candidate = normalized(
                                                    gradeData.grade
                                                )
                                                return (
                                                    normalized(opt.id) ===
                                                        candidate ||
                                                    normalized(opt.code) ===
                                                        candidate ||
                                                    normalized(
                                                        opt.displayName
                                                    ) === candidate ||
                                                    normalized(opt.name) ===
                                                        candidate
                                                )
                                            }
                                        )

                                        // Convert subjects Map to array
                                        const subjects = Array.from(
                                            gradeData.subjects.values()
                                        ).map((subjectData) => {
                                            // Find course option
                                            const courseOption =
                                                courseOptions.find((opt) => {
                                                    const normalized = (val) =>
                                                        (val || '')
                                                            .toString()
                                                            .toLowerCase()
                                                    const candidate =
                                                        normalized(
                                                            subjectData.course
                                                        )
                                                    return (
                                                        normalized(opt.id) ===
                                                            candidate ||
                                                        normalized(opt.code) ===
                                                            candidate ||
                                                        normalized(
                                                            opt.displayName
                                                        ) === candidate ||
                                                        normalized(opt.name) ===
                                                            candidate
                                                    )
                                                })

                                            return {
                                                id: Date.now() + Math.random(),
                                                courseOptionId:
                                                    courseOption?.id ||
                                                    subjectData.course ||
                                                    '',
                                                courseOptionCode:
                                                    courseOption?.code ||
                                                    courseOption?.id ||
                                                    subjectData.course ||
                                                    '',
                                                courseLabel:
                                                    courseOption?.displayName ||
                                                    subjectData.course ||
                                                    '',
                                                textbooks: String(
                                                    subjectData.count || ''
                                                ),
                                            }
                                        })

                                        return {
                                            id: Date.now() + Math.random(),
                                            levelOptionId:
                                                gradeOption?.id ||
                                                gradeData.grade ||
                                                '',
                                            levelOptionCode:
                                                gradeOption?.code ||
                                                gradeOption?.id ||
                                                gradeData.grade ||
                                                '',
                                            levelLabel:
                                                gradeOption?.displayName ||
                                                gradeData.grade ||
                                                '',
                                            subjects,
                                        }
                                    })

                                    if (parsedGrades.length > 0) {
                                        setGrades(parsedGrades)
                                    }
                                }
                            } catch (textbooksErr) {
                                console.warn(
                                    'Could not fetch textbook events for pre-filling:',
                                    textbooksErr
                                )
                                // Fall back to parsing from comments if textbook events fetch fails
                                if (parsedData.grades?.length > 0) {
                                    setGrades(
                                        parsedData.grades.map((g) => {
                                            const gradeValue =
                                                g.levelOptionCode ||
                                                g.levelOptionId ||
                                                g.levelLabel ||
                                                g.grade ||
                                                g.name ||
                                                ''
                                            const gradeOption =
                                                gradeOptions.find((opt) => {
                                                    const normalized = (val) =>
                                                        (val || '')
                                                            .toString()
                                                            .toLowerCase()
                                                    const candidate =
                                                        normalized(gradeValue)
                                                    return (
                                                        normalized(opt.id) ===
                                                            candidate ||
                                                        normalized(opt.code) ===
                                                            candidate ||
                                                        normalized(
                                                            opt.displayName
                                                        ) === candidate ||
                                                        normalized(opt.name) ===
                                                            candidate
                                                    )
                                                })

                                            return {
                                                id: Date.now() + Math.random(),
                                                levelOptionId:
                                                    gradeOption?.id ||
                                                    g.levelOptionId ||
                                                    '',
                                                levelOptionCode:
                                                    gradeOption?.code ||
                                                    g.levelOptionCode ||
                                                    gradeOption?.id ||
                                                    '',
                                                levelLabel:
                                                    gradeOption?.displayName ||
                                                    g.levelLabel ||
                                                    g.levelName ||
                                                    g.grade ||
                                                    g.name ||
                                                    '',
                                                subjects: (
                                                    g.subjects || []
                                                ).map((s) => {
                                                    const courseValue =
                                                        s.courseOptionCode ||
                                                        s.courseOptionId ||
                                                        s.courseLabel ||
                                                        s.name ||
                                                        ''
                                                    const courseOption =
                                                        courseOptions.find(
                                                            (opt) => {
                                                                const normalized =
                                                                    (val) =>
                                                                        (
                                                                            val ||
                                                                            ''
                                                                        )
                                                                            .toString()
                                                                            .toLowerCase()
                                                                const candidate =
                                                                    normalized(
                                                                        courseValue
                                                                    )
                                                                return (
                                                                    normalized(
                                                                        opt.id
                                                                    ) ===
                                                                        candidate ||
                                                                    normalized(
                                                                        opt.code
                                                                    ) ===
                                                                        candidate ||
                                                                    normalized(
                                                                        opt.displayName
                                                                    ) ===
                                                                        candidate ||
                                                                    normalized(
                                                                        opt.name
                                                                    ) ===
                                                                        candidate
                                                                )
                                                            }
                                                        )
                                                    return {
                                                        id:
                                                            Date.now() +
                                                            Math.random(),
                                                        courseOptionId:
                                                            courseOption?.id ||
                                                            s.courseOptionId ||
                                                            '',
                                                        courseOptionCode:
                                                            courseOption?.code ||
                                                            s.courseOptionCode ||
                                                            courseOption?.id ||
                                                            '',
                                                        courseLabel:
                                                            courseOption?.displayName ||
                                                            s.courseLabel ||
                                                            s.name ||
                                                            courseOption?.code ||
                                                            '',
                                                        textbooks: String(
                                                            s.textbooks || ''
                                                        ),
                                                    }
                                                }),
                                            }
                                        })
                                    )
                                }
                            }
                        } else if (parsedData.grades?.length > 0) {
                            // Fallback: use grades from comments if textbook events not available
                            setGrades(
                                parsedData.grades.map((g) => {
                                    const gradeValue =
                                        g.levelOptionCode ||
                                        g.levelOptionId ||
                                        g.levelLabel ||
                                        g.grade ||
                                        g.name ||
                                        ''
                                    const gradeOption = gradeOptions.find(
                                        (opt) => {
                                            const normalized = (val) =>
                                                (val || '')
                                                    .toString()
                                                    .toLowerCase()
                                            const candidate =
                                                normalized(gradeValue)
                                            return (
                                                normalized(opt.id) ===
                                                    candidate ||
                                                normalized(opt.code) ===
                                                    candidate ||
                                                normalized(opt.displayName) ===
                                                    candidate ||
                                                normalized(opt.name) ===
                                                    candidate
                                            )
                                        }
                                    )

                                    return {
                                        id: Date.now() + Math.random(),
                                        levelOptionId:
                                            gradeOption?.id ||
                                            g.levelOptionId ||
                                            '',
                                        levelOptionCode:
                                            gradeOption?.code ||
                                            g.levelOptionCode ||
                                            gradeOption?.id ||
                                            '',
                                        levelLabel:
                                            gradeOption?.displayName ||
                                            g.levelLabel ||
                                            g.levelName ||
                                            g.grade ||
                                            g.name ||
                                            '',
                                        subjects: (g.subjects || []).map(
                                            (s) => {
                                                const courseValue =
                                                    s.courseOptionCode ||
                                                    s.courseOptionId ||
                                                    s.courseLabel ||
                                                    s.name ||
                                                    ''
                                                const courseOption =
                                                    courseOptions.find(
                                                        (opt) => {
                                                            const normalized = (
                                                                val
                                                            ) =>
                                                                (val || '')
                                                                    .toString()
                                                                    .toLowerCase()
                                                            const candidate =
                                                                normalized(
                                                                    courseValue
                                                                )
                                                            return (
                                                                normalized(
                                                                    opt.id
                                                                ) ===
                                                                    candidate ||
                                                                normalized(
                                                                    opt.code
                                                                ) ===
                                                                    candidate ||
                                                                normalized(
                                                                    opt.displayName
                                                                ) ===
                                                                    candidate ||
                                                                normalized(
                                                                    opt.name
                                                                ) === candidate
                                                            )
                                                        }
                                                    )
                                                return {
                                                    id:
                                                        Date.now() +
                                                        Math.random(),
                                                    courseOptionId:
                                                        courseOption?.id ||
                                                        s.courseOptionId ||
                                                        '',
                                                    courseOptionCode:
                                                        courseOption?.code ||
                                                        s.courseOptionCode ||
                                                        courseOption?.id ||
                                                        '',
                                                    courseLabel:
                                                        courseOption?.displayName ||
                                                        s.courseLabel ||
                                                        s.name ||
                                                        courseOption?.code ||
                                                        '',
                                                    textbooks: String(
                                                        s.textbooks || ''
                                                    ),
                                                }
                                            }
                                        ),
                                    }
                                })
                            )
                        }

                        setPreFillStatus('found')
                    }
                } else {
                    setPreFillStatus('not-found')
                }
            } catch (e) {
                console.error('Error fetching last inspection:', e)
                errorAlert.show()
            }
        }
    }

    // Form-level validation (RFF will handle field-level validation)
    const validateWholeForm = () => {
        const errors = {}
        // Add any cross-field validation here if needed
        return errors
    }

    // Build data values array with proper category disaggregation
    const buildDataValues = (data, totalSeatsDesks) => {
        // Base data values (non-disaggregated)
        // Filter out undefined, null, or empty string values
        const baseValues = [
            {
                dataElement: 'CwCO0onUS3i',
                value: String(totalSeatsDesks || '0'),
            },
            {
                dataElement: 'ya5SyA5hej4',
                value: data.numberOfClassrooms || '0',
            },
            { dataElement: 'QXcKg7GSr4e', value: data.toiletsMale || '0' },
            { dataElement: 'OGmIo4kFUYr', value: data.toiletsFemale || '0' },
            { dataElement: 'I13NTyLrHBm', value: data.toiletsUnisex || '0' },
            {
                dataElement: 'I6aqhOJ2rDV',
                value: data.numberOfFemaleStudents || '0',
            },
            {
                dataElement: 'cHMygNmoXlN',
                value: data.numberOfMaleStudents || '0',
            },
            {
                dataElement: 'GeTJ7TuFmKX',
                value: data.numberOfFemaleTeachers || '0',
            },
            {
                dataElement: 'L5oQRCt1xPF',
                value: data.numberOfMaleTeachers || '0',
            },
        ].filter(
            (dv) =>
                dv.value !== undefined && dv.value !== null && dv.value !== ''
        )

        // Add comments if present (TODO: User needs to provide comments data element UID)
        /* if (data.comments && data.comments.trim()) {
      baseValues.push({
        dataElement: 'COMMENTS_DATA_ELEMENT_UID', // TODO: Replace with actual UID
        value: data.comments
      })
    }*/

        return { baseValues }
    }

    const buildTextbookEntries = () => {
        const entries = []

        grades.forEach((grade) => {
            const gradeOption =
                gradeOptions.find((opt) => opt.id === grade.levelOptionId) ||
                null
            const gradeCode =
                grade.levelOptionCode ||
                gradeOption?.code ||
                grade.levelOptionId ||
                ''
            if (!gradeCode) {
                return
            }

            const gradeLabel =
                grade.levelLabel ||
                gradeOption?.displayName ||
                gradeOption?.name ||
                gradeOption?.code ||
                gradeCode

            ;(grade.subjects || []).forEach((subject) => {
                const courseOption =
                    courseOptions.find(
                        (opt) => opt.id === subject.courseOptionId
                    ) || null
                const courseCode =
                    subject.courseOptionCode ||
                    courseOption?.code ||
                    subject.courseOptionId ||
                    ''
                const textbooks = subject?.textbooks?.toString().trim()

                if (!courseCode || !textbooks) {
                    return
                }

                const courseLabel =
                    subject.courseLabel ||
                    courseOption?.displayName ||
                    courseOption?.name ||
                    courseOption?.code ||
                    courseCode

                entries.push({
                    id: subject.id,
                    gradeCode,
                    gradeLabel,
                    courseCode,
                    courseLabel,
                    textbooks,
                })
            })
        })

        return entries
    }

    // ---- Step handlers ----
    const goNextFromStep1 = () => {
        if (!organisationUnit) {
            return
        }
        setStep(2)
    }

    // Handler for clicking the today's scheduled visit notice
    const handleTodayVisitClick = async (visit) => {
        if (!visit || !formApiRef.current) {
            return
        }
        // Set the organization unit
        const school = {
            id: visit.orgUnit,
            name: visit.schoolName,
            trackedEntityInstance: visit.trackedEntityInstance || null,
        }
        setOrganisationUnit(school)
        // Set form values
        formApiRef.current.change('orgUnit', school.id)
        formApiRef.current.change('schoolName', school.name)
        // Remember the scheduled event for later update
        setSelectedScheduledEvent(visit)
        // Go directly to step 2 immediately
        setStep(2)
        // Pre-fill form from last inspection (runs in background)
        handleSchoolSelection(school, formApiRef.current)
    }

    // Handle navigation state from Home page (jump to step 2 with pre-selected school)
    useEffect(() => {
        if (location.state?.selectedSchool && formApiRef.current) {
            const { selectedSchool, scheduledEvent } = location.state

            // Set the organization unit
            setOrganisationUnit(selectedSchool)

            // Set form values
            formApiRef.current.change('orgUnit', selectedSchool.id)
            formApiRef.current.change('schoolName', selectedSchool.name)

            // Remember the scheduled event for later update
            if (scheduledEvent) {
                setSelectedScheduledEvent(scheduledEvent)
            }

            // Go directly to step 2
            setStep(2)

            // Pre-fill form from last inspection (runs in background)
            handleSchoolSelection(selectedSchool, formApiRef.current)

            // Clear the navigation state to prevent re-triggering
            window.history.replaceState({}, document.title)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.state])

    // Show previous visit alert when entering step 2 (only once)
    useEffect(() => {
        if (step === 2 && !preFillAlertShownRef.current) {
            if (preFillStatus === 'found') {
                preFillAlert.show()
                preFillAlertShownRef.current = true
            } else if (preFillStatus === 'not-found') {
                noDataAlert.show()
                preFillAlertShownRef.current = true
            }
        }
    }, [step, preFillStatus, preFillAlert, noDataAlert])

    const handleReview = async () => {
        // RFF validation will handle field validation
        // Check if form is valid before proceeding
        if (formApiRef.current) {
            // Fields that should be validated on step 2
            const step2Fields = [
                'inspectorName',
                'visitDate',
                'numberOfMaleStudents',
                'numberOfFemaleStudents',
                'numberOfMaleTeachers',
                'numberOfFemaleTeachers',
                'numberOfClassrooms',
                'numberOfChairs',
                'numberOfTables',
                'toiletsMale',
                'toiletsFemale',
                'toiletsUnisex',
            ]

            // Trigger validation by blurring all step 2 fields
            step2Fields.forEach((fieldName) => {
                formApiRef.current.blur(fieldName)
            })

            // Get form state after triggering validation
            const state = formApiRef.current.getState()
            const errors = state.errors || {}

            // Only check errors for fields on step 2
            const step2Errors = Object.keys(errors).filter((key) =>
                step2Fields.includes(key)
            )

            if (step2Errors.length > 0) {
                warningAlert.show()
                return
            }
        }
        setStep(3)
    }

    const handleContinueToActionPoints = async () => {
        // Validate before proceeding to action points step
        if (formApiRef.current) {
            // Fields that should be validated before step 4
            const step3Fields = [
                'inspectorName',
                'visitDate',
                'numberOfMaleStudents',
                'numberOfFemaleStudents',
                'numberOfMaleTeachers',
                'numberOfFemaleTeachers',
                'numberOfClassrooms',
                'numberOfChairs',
                'numberOfTables',
                'toiletsMale',
                'toiletsFemale',
                'toiletsUnisex',
            ]

            // Trigger validation by blurring all step 3 fields
            step3Fields.forEach((fieldName) => {
                formApiRef.current.blur(fieldName)
            })

            // Get form state after triggering validation
            const state = formApiRef.current.getState()
            const errors = state.errors || {}

            // Only check errors for fields on step 3
            const step3Errors = Object.keys(errors).filter((key) =>
                step3Fields.includes(key)
            )

            if (step3Errors.length > 0) {
                warningAlert.show()
                return
            }
        }
        setStep(4)
    }

    const handleFormSubmit = async (values) => {
        if (submitting) {
            return
        }

        try {
            setSubmitting(true)

            const { totalSeatsDesks } = computeTotals(values)
            const { baseValues } = buildDataValues(values, totalSeatsDesks)
            const textbookEntries = buildTextbookEntries()
            const confirmedActionPointEvents = prepareConfirmedActionPoints(
                Array.isArray(values?.actionPoints) ? values.actionPoints : [],
                {
                    descriptionDataElement: actionPointDescriptionElementId,
                    statusDataElement: actionPointStatusElementId,
                    dueDateDataElement: actionPointDueDateElementId,
                }
            )
            const occurredAt = new Date(values.visitDate).toISOString()

            // Validate that we have data to save
            if (baseValues.length === 0) {
                throw new Error('No data values to save for inspection event')
            }

            if (!values.orgUnit) {
                throw new Error('Organisation unit is required for submission')
            }

            if (!programMetadata) {
                throw new Error('Program metadata is unavailable')
            }

            if (!inspectionStageId) {
                throw new Error('Inspection stage metadata is unavailable')
            }

            const orgUnitResult = await fetchOrgUnits({ ids: [values.orgUnit] })
            const orgUnitDetails =
                orgUnitResult?.orgs?.organisationUnits?.find(
                    (ou) => ou.id === values.orgUnit
                ) || {}

            const schoolName =
                orgUnitDetails?.name ||
                organisationUnit?.name ||
                values.schoolName ||
                ''

            const districtName =
                orgUnitDetails?.parent?.name ||
                (orgUnitDetails?.ancestors || [])
                    .slice()
                    .reverse()
                    .find((ancestor) => ancestor?.name)?.name ||
                organisationUnit?.districtName ||
                ''

            const schoolIdentifier =
                orgUnitDetails?.code ||
                organisationUnit?.code ||
                values.schoolId ||
                values.orgUnit

            const { trackedEntityInstanceId, enrollmentId } =
                await ensureTrackerContext(dataEngine, {
                    orgUnit: values.orgUnit,
                    schoolIdentifier,
                    schoolName,
                    districtName,
                    visitDate: values.visitDate,
                    existingTrackedEntityInstance:
                        selectedScheduledEvent?.trackedEntity ||
                        selectedScheduledEvent?.trackedEntityInstance ||
                        organisationUnit?.trackedEntity ||
                        organisationUnit?.trackedEntityInstance,
                })

            setOrganisationUnit((prev) =>
                prev && prev.id === values.orgUnit
                    ? {
                          ...prev,
                          trackedEntity: trackedEntityInstanceId,
                          trackedEntityInstance: trackedEntityInstanceId, // Keep for backward compatibility
                      }
                    : prev
            )

            // Determine which enrollment to use
            // If updating a scheduled event, use its existing enrollment
            // Otherwise, use the new enrollment created by ensureTrackerContext
            const enrollmentToUse =
                selectedScheduledEvent?.enrollment || enrollmentId

            if (selectedScheduledEvent?.event) {
                // When updating an existing event, use its existing enrollment
                // The enrollment cannot be changed, so we must use the one from the scheduled event
                const existingEnrollment = selectedScheduledEvent.enrollment
                if (!existingEnrollment) {
                    throw new Error(
                        'Cannot update event: enrollment is missing from scheduled event'
                    )
                }

                try {
                    await updateTrackerEvent(dataEngine, {
                        event: selectedScheduledEvent.event,
                        program: INSPECTION_PROGRAM_UID,
                        enrollment: existingEnrollment,
                        trackedEntity: trackedEntityInstanceId,
                        orgUnit: values.orgUnit,
                        programStage: inspectionStageId,
                        eventDate: occurredAt,
                        status: 'COMPLETED',
                        dataValues: baseValues,
                    })

                    updateAlert.show()
                } catch (err) {
                    console.error('Error updating inspection event:', err)
                    throw new Error(
                        `Failed to update inspection event: ${err.message}`
                    )
                }
            } else {
                try {
                    const createResult = await createTrackerEvent(dataEngine, {
                        enrollment: enrollmentId,
                        trackedEntity: trackedEntityInstanceId,
                        orgUnit: values.orgUnit,
                        programStage: inspectionStageId,
                        eventDate: occurredAt,
                        status: 'COMPLETED',
                        dataValues: baseValues,
                    })

                    console.log('Inspection event create result:', createResult)
                    successAlert.show()
                } catch (err) {
                    console.error('Error creating inspection event:', err)
                    throw new Error(
                        `Failed to create inspection event: ${err.message}`
                    )
                }
            }

            // Delete old textbook events for this enrollment and inspection date before creating new ones
            // This ensures that if grades/subjects are removed, they are also removed from DHIS2
            if (enrollmentToUse && textbooksStageId) {
                try {
                    const oldTextbooksQuery = {
                        events: {
                            resource: 'tracker/events',
                            params: {
                                program: INSPECTION_PROGRAM_UID,
                                programStage: textbooksStageId,
                                enrollment: enrollmentToUse,
                                occurredAt: occurredAt.split('T')[0],
                                status: 'COMPLETED',
                                fields: 'event,occurredAt',
                                skipPaging: true,
                            },
                        },
                    }
                    const oldTextbooksData = await dataEngine.query(
                        oldTextbooksQuery
                    )
                    const oldTextbooksEvents =
                        oldTextbooksData?.events?.events ||
                        oldTextbooksData?.events?.instances ||
                        oldTextbooksData?.events ||
                        []

                    // Filter events to only include those from the inspection date
                    const inspectionDate = occurredAt.split('T')[0]
                    const eventsToDelete = oldTextbooksEvents.filter(
                        (event) => {
                            const eventDate = event.occurredAt?.split('T')[0]
                            return eventDate === inspectionDate
                        }
                    )

                    // Delete old textbook events
                    if (eventsToDelete.length > 0) {
                        for (const oldEvent of eventsToDelete) {
                            try {
                                await deleteTrackerEvent(dataEngine, {
                                    eventId: oldEvent.event,
                                })
                            } catch (deleteErr) {
                                console.warn(
                                    'Error deleting old textbook event:',
                                    deleteErr,
                                    oldEvent
                                )
                                // Continue with deletion of other events even if one fails
                            }
                        }
                    }
                } catch (deleteQueryErr) {
                    console.warn(
                        'Could not query old textbook events for deletion:',
                        deleteQueryErr
                    )
                    // Continue with creating new events even if deletion query fails
                }
            }

            if (textbookEntries.length > 0 && textbooksStageId) {
                for (const entry of textbookEntries) {
                    const dataValues = []
                    if (textbooksGradeElementId) {
                        dataValues.push({
                            dataElement: textbooksGradeElementId,
                            value: entry.gradeCode,
                        })
                    }
                    if (textbooksCourseElementId) {
                        dataValues.push({
                            dataElement: textbooksCourseElementId,
                            value: entry.courseCode,
                        })
                    }
                    if (textbooksCountElementId) {
                        dataValues.push({
                            dataElement: textbooksCountElementId,
                            value: entry.textbooks,
                        })
                    }

                    if (dataValues.length === 0) {
                        console.warn(
                            'Skipping textbook entry with no data values:',
                            entry
                        )
                        continue
                    }

                    try {
                        await createTrackerEvent(dataEngine, {
                            enrollment: enrollmentToUse,
                            trackedEntity: trackedEntityInstanceId,
                            orgUnit: values.orgUnit,
                            programStage: textbooksStageId,
                            eventDate: occurredAt,
                            status: 'COMPLETED',
                            dataValues,
                        })
                    } catch (err) {
                        console.error(
                            'Error creating textbook event:',
                            err,
                            entry
                        )
                        throw err // Re-throw to stop submission
                    }
                }
            }

            if (confirmedActionPointEvents.length > 0 && actionPointsStageId) {
                for (const actionEvent of confirmedActionPointEvents) {
                    try {
                        await createTrackerEvent(dataEngine, {
                            enrollment: enrollmentToUse,
                            trackedEntity: trackedEntityInstanceId,
                            orgUnit: values.orgUnit,
                            programStage: actionPointsStageId,
                            eventDate: occurredAt,
                            status: 'ACTIVE',
                            dataValues: actionEvent.dataValues,
                        })
                    } catch (err) {
                        console.error(
                            'Error creating action point event:',
                            err,
                            actionEvent
                        )
                        throw err // Re-throw to stop submission
                    }
                }
            }

            setSubmitted(true)
            setSelectedScheduledEvent(null)
        } catch (err) {
            console.error('Form submission error:', err)
            console.error('Error details:', {
                message: err.message,
                stack: err.stack,
                response: err.response,
                body: err.body,
            })
            submissionErrorAlert.show()
        } finally {
            setSubmitting(false)
        }
    }

    const resetAll = () => {
        setOrganisationUnit(null)
        setStep(1)
        setSubmitted(false)
        setGrades([])
        setSelectedScheduledEvent(null)
        if (formApiRef.current) {
            formApiRef.current.reset()
        }
    }

    // Define stepper configuration
    const stepperSteps = [
        { label: 'Select School', clickable: true },
        { label: 'Inspection Details', clickable: !!organisationUnit },
        { label: 'Review & Action Points', clickable: step >= 3 },
        { label: 'Signatures', clickable: step >= 4 },
    ]

    const initialValues = useMemo(
        () => ({
            orgUnit: '',
            schoolName: '',
            inspectorName: userData?.me?.displayName || '',
            visitDate: new Date().toISOString().split('T')[0],
            numberOfChairs: '',
            numberOfTables: '',
            numberOfClassrooms: '',
            toiletsMale: '',
            toiletsFemale: '',
            toiletsUnisex: '',
            numberOfFemaleStudents: '',
            numberOfMaleStudents: '',
            numberOfFemaleTeachers: '',
            numberOfMaleTeachers: '',
            comments: '',
            actionPoints: [],
            inspectorSignature: '',
            facilityRepresentativeSignature: '',
        }),
        [userData?.me?.displayName]
    )

    return (
        <LoadingErrorWrapper
            loading={userLoading || programMetadataLoading}
            error={userError || programMetadataError}
            errorTitle="Error loading required metadata"
        >
            <ReactFinalForm.Form
                onSubmit={handleFormSubmit}
                initialValues={initialValues}
                validate={validateWholeForm}
                keepDirtyOnReinitialize
                subscription={{ submitting: true, values: true }}
            >
                {({ form, values }) => {
                    // Store form API reference
                    if (formApiRef.current !== form) {
                        formApiRef.current = form
                    }

                    // Compute totals from current form values
                    // eslint-disable-next-line no-unused-vars
                    const { totalLearners, totalTeachers, totalSeatsDesks } =
                        computeTotals(values)
                    const actionPoints = Array.isArray(values.actionPoints)
                        ? values.actionPoints
                        : []

                    const updateActionPointField = (index, field, newValue) => {
                        const updated = actionPoints.map((ap, i) =>
                            i === index ? { ...ap, [field]: newValue } : ap
                        )
                        form.change('actionPoints', updated)
                    }

                    // eslint-disable-next-line no-unused-vars
                    const toggleActionPointConfirmed = (index, checked) => {
                        updateActionPointField(index, 'confirmed', checked)
                    }

                    // eslint-disable-next-line no-unused-vars
                    const toggleActionPointAccepted = (index, checked) => {
                        updateActionPointField(index, 'accepted', checked)
                    }

                    return (
                        <div className="form-container">
                            <h2>School Inspection</h2>

                            <Stepper
                                currentStep={step}
                                steps={stepperSteps}
                                onStepClick={setStep}
                            />

                            {/* ========== STEP 1: Select school ========== */}
                            {/* <div className={`step-container ${step === 1 ? 'active' : ''}`}>
        <div className="section-card">
          <SchoolSelector
            selectedSchool={organisationUnit}
            onSelectSchool={(school) => {
              setOrganisationUnit(school)
              setFormData(prev => ({ ...prev, orgUnit: school.id, schoolName: school.name }))
              setStep(2)
            }}
          />
        </div>
      </div> */}
                            {/* === Step 1: School Selection === */}
                            {step === 1 && (
                                <div className="step-container active">
                                    <Card className="section-card">
                                        {todayScheduledVisits.length > 0 && (
                                            <h3 className="scheduled-visits-header">
                                                Hello{' '}
                                                <span className="scheduled-visits-header-name">
                                                    {userData?.me
                                                        ?.displayName ||
                                                        'Inspector'}
                                                </span>
                                                , below you can find your
                                                scheduled{' '}
                                                {todayScheduledVisits.length ===
                                                1
                                                    ? 'visit'
                                                    : 'visits'}{' '}
                                                for today
                                            </h3>
                                        )}

                                        {/* Today's Scheduled Visits Notices */}
                                        {todayScheduledVisits.length > 0 && (
                                            <div
                                                style={{ marginBottom: '16px' }}
                                            >
                                                {todayScheduledVisits.map(
                                                    (visit) => (
                                                        <NoticeBox
                                                            key={visit.event}
                                                            title={
                                                                visit.schoolName
                                                            }
                                                            info
                                                            className="scheduled-visit-notice"
                                                        >
                                                            <div className="scheduled-visit-content">
                                                                <span className="scheduled-visit-school-name">
                                                                    Click the
                                                                    button to
                                                                    start the
                                                                    inspection
                                                                    for this
                                                                    scheduled
                                                                    visit.
                                                                </span>
                                                                <Button
                                                                    primary
                                                                    small
                                                                    icon={
                                                                        <IconArrowRight24 />
                                                                    }
                                                                    onClick={() =>
                                                                        handleTodayVisitClick(
                                                                            visit
                                                                        )
                                                                    }
                                                                >
                                                                    Start
                                                                    Inspection
                                                                </Button>
                                                            </div>
                                                        </NoticeBox>
                                                    )
                                                )}
                                                <p className="scheduled-visits-note">
                                                    <strong>Note:</strong> You
                                                    can also select a different
                                                    school using the tabs below
                                                    if you prefer to start an
                                                    inspection for another
                                                    school.
                                                </p>
                                            </div>
                                        )}

                                        {/* Tabs for switching between school selection and scheduled visits */}
                                        <TabBar>
                                            <Tab
                                                selected={
                                                    activeTab === 'school'
                                                }
                                                onClick={() =>
                                                    setActiveTab('school')
                                                }
                                            >
                                                Select School
                                            </Tab>
                                            <Tab
                                                selected={
                                                    activeTab === 'scheduled'
                                                }
                                                onClick={() =>
                                                    setActiveTab('scheduled')
                                                }
                                            >
                                                Scheduled Visits
                                            </Tab>
                                        </TabBar>

                                        {/* --- TAB 1: School Selector --- */}
                                        {activeTab === 'school' && (
                                            <div className="tab-content">
                                                <SchoolSelector
                                                    selectedSchool={
                                                        organisationUnit
                                                    }
                                                    onSelectSchool={(
                                                        school
                                                    ) => {
                                                        form.change(
                                                            'orgUnit',
                                                            school.id
                                                        )
                                                        form.change(
                                                            'schoolName',
                                                            school.name
                                                        )
                                                        handleSchoolSelection(
                                                            school,
                                                            form
                                                        )
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* --- TAB 2: Scheduled Visits --- */}
                                        {activeTab === 'scheduled' && (
                                            <div className="tab-content">
                                                <ScheduledVisits
                                                    onSelectScheduled={async (
                                                        event
                                                    ) => {
                                                        // prefer name from mapping or fall back to ID
                                                        const schoolName =
                                                            event.orgUnitName ||
                                                            event.orgUnit

                                                        const school = {
                                                            id: event.orgUnit,
                                                            name: schoolName,
                                                        }

                                                        setOrganisationUnit(
                                                            school
                                                        )

                                                        form.change(
                                                            'orgUnit',
                                                            event.orgUnit
                                                        )
                                                        form.change(
                                                            'schoolName',
                                                            schoolName
                                                        )
                                                        form.change(
                                                            'visitDate',
                                                            event.scheduledAt?.split(
                                                                'T'
                                                            )[0] || ''
                                                        )
                                                        // Remember which event was selected
                                                        setSelectedScheduledEvent(
                                                            event
                                                        )

                                                        // Pre-fill form from last inspection (this will set preFillStatus)
                                                        await handleSchoolSelection(
                                                            school,
                                                            form
                                                        )
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* --- Selected School and Continue Button --- */}
                                        {organisationUnit && (
                                            <Box className="selected-school-container">
                                                <Box className="selected-school-info">
                                                    <p>
                                                        Selected School:{' '}
                                                        {organisationUnit.name}
                                                    </p>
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
                                    </Card>
                                </div>
                            )}

                            {/* ========== STEP 2: Inspection details ========== */}
                            <div
                                className={`step-container ${
                                    step === 2 ? 'active' : ''
                                }`}
                            >
                                <Card className="section-card">
                                    <Box className="box-padding-16">
                                        <Box className="box-flex-row">
                                            <Chip>
                                                {values.schoolName ||
                                                    'No school selected'}
                                            </Chip>
                                        </Box>

                                        {/* Top meta */}
                                        <ReactFinalForm.Field
                                            name="inspectorName"
                                            label="Inspector Name"
                                            component={InputFieldFF}
                                            disabled
                                            validate={hasValue}
                                        />
                                        <ReactFinalForm.Field
                                            name="visitDate"
                                            label="Visit Date"
                                            component={InputFieldFF}
                                            type="date"
                                            validate={hasValue}
                                        />

                                        {/* Student Enrollment */}
                                        <h4 className="sub-header">
                                            Student Enrollment
                                        </h4>
                                        <p className="muted-help">
                                            Current number of learners at the
                                            school
                                        </p>
                                        <div className="grid-2">
                                            <ReactFinalForm.Field
                                                name="numberOfMaleStudents"
                                                label="Male Students"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                            <ReactFinalForm.Field
                                                name="numberOfFemaleStudents"
                                                label="Female Students"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                        </div>
                                        <div className="total-banner banner-row">
                                            <span>
                                                Total Number of Learners:
                                            </span>
                                            <span className="banner-count-right">
                                                {totalLearners}
                                            </span>
                                        </div>

                                        {/* Teaching Staff */}
                                        <h4 className="sub-header">
                                            Teaching Staff
                                        </h4>
                                        <p className="muted-help">
                                            Number of active teachers at the
                                            school
                                        </p>
                                        <div className="grid-2">
                                            <ReactFinalForm.Field
                                                name="numberOfMaleTeachers"
                                                label="Male Teachers"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                            <ReactFinalForm.Field
                                                name="numberOfFemaleTeachers"
                                                label="Female Teachers"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                        </div>
                                        <div className="total-banner banner-row">
                                            <span>
                                                Total Number of Teachers:
                                            </span>
                                            <span className="banner-count-right">
                                                {totalTeachers}
                                            </span>
                                        </div>

                                        {/* School Resources */}
                                        <h4 className="sub-header">
                                            School Resources
                                        </h4>
                                        <p className="muted-help">
                                            Current physical resources available
                                        </p>
                                        <div className="grid-2">
                                            <ReactFinalForm.Field
                                                name="numberOfClassrooms"
                                                label="Number of Classrooms"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                            <ReactFinalForm.Field
                                                name="numberOfChairs"
                                                label="Number of Chairs"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                        </div>
                                        <div className="grid-2">
                                            <ReactFinalForm.Field
                                                name="numberOfTables"
                                                label="Number of Tables"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                        </div>
                                        <div className="grid-3">
                                            <ReactFinalForm.Field
                                                name="toiletsMale"
                                                label="Toilets (Male)"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                            <ReactFinalForm.Field
                                                name="toiletsFemale"
                                                label="Toilets (Female)"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                            <ReactFinalForm.Field
                                                name="toiletsUnisex"
                                                label="Toilets (Unisex)"
                                                component={InputFieldFF}
                                                type="number"
                                                min="0"
                                                validate={composeValidators(
                                                    hasValue,
                                                    number
                                                )}
                                            />
                                        </div>

                                        {/* === Textbooks by School Level & Course === */}
                                        <h4 className="sub-header">
                                            Textbooks by School Level & Course
                                        </h4>
                                        <p className="muted-help">
                                            Select a school level and course
                                            from the defined option sets, then
                                            enter the number of textbooks
                                        </p>

                                        <div className="textbooks-box">
                                            {grades.map((g, gi) => {
                                                return (
                                                    <div
                                                        key={g.id}
                                                        className="grade-card"
                                                    >
                                                        {/* School Level select */}
                                                        <SingleSelectField
                                                            label="School Level"
                                                            selected={
                                                                g.levelOptionId
                                                            }
                                                            onChange={({
                                                                selected,
                                                            }) => {
                                                                const meta =
                                                                    gradeOptions.find(
                                                                        (opt) =>
                                                                            opt.id ===
                                                                            selected
                                                                    )
                                                                setGradeOption(
                                                                    gi,
                                                                    selected,
                                                                    meta
                                                                )
                                                            }}
                                                            placeholder={
                                                                gradeOptions.length >
                                                                0
                                                                    ? 'Select school level...'
                                                                    : 'No options available'
                                                            }
                                                            disabled={
                                                                gradeOptions.length ===
                                                                0
                                                            }
                                                        >
                                                            {gradeOptions.map(
                                                                (opt) => (
                                                                    <SingleSelectOption
                                                                        key={
                                                                            opt.id
                                                                        }
                                                                        value={
                                                                            opt.id
                                                                        }
                                                                        label={
                                                                            opt.displayName ||
                                                                            opt.name ||
                                                                            opt.code ||
                                                                            opt.id
                                                                        }
                                                                    />
                                                                )
                                                            )}
                                                        </SingleSelectField>

                                                        {/* Courses Table */}
                                                        <div className="subjects-box">
                                                            <DataTable>
                                                                <DataTableHead>
                                                                    <DataTableRow>
                                                                        <DataTableCell>
                                                                            Course
                                                                        </DataTableCell>
                                                                        <DataTableCell>
                                                                            Textbooks
                                                                        </DataTableCell>
                                                                        <DataTableCell>
                                                                            Actions
                                                                        </DataTableCell>
                                                                    </DataTableRow>
                                                                </DataTableHead>
                                                                <DataTableBody>
                                                                    {(
                                                                        g.subjects ||
                                                                        []
                                                                    ).map(
                                                                        (
                                                                            s,
                                                                            si
                                                                        ) => (
                                                                            <DataTableRow
                                                                                key={
                                                                                    s.id
                                                                                }
                                                                            >
                                                                                <DataTableCell>
                                                                                    {/* Course select */}
                                                                                    <SingleSelectField
                                                                                        label="Course"
                                                                                        selected={
                                                                                            s.courseOptionId
                                                                                        }
                                                                                        onChange={({
                                                                                            selected,
                                                                                        }) => {
                                                                                            const meta =
                                                                                                courseOptions.find(
                                                                                                    (
                                                                                                        opt
                                                                                                    ) =>
                                                                                                        opt.id ===
                                                                                                        selected
                                                                                                )
                                                                                            setSubjectCourseOption(
                                                                                                {
                                                                                                    gradeIndex:
                                                                                                        gi,
                                                                                                    subjectIndex:
                                                                                                        si,
                                                                                                    optionId:
                                                                                                        selected,
                                                                                                    optionMeta:
                                                                                                        meta,
                                                                                                }
                                                                                            )
                                                                                        }}
                                                                                        placeholder={
                                                                                            courseOptions.length >
                                                                                            0
                                                                                                ? 'Select course...'
                                                                                                : 'No options available'
                                                                                        }
                                                                                        disabled={
                                                                                            courseOptions.length ===
                                                                                            0
                                                                                        }
                                                                                    >
                                                                                        {courseOptions.map(
                                                                                            (
                                                                                                opt
                                                                                            ) => (
                                                                                                <SingleSelectOption
                                                                                                    key={
                                                                                                        opt.id
                                                                                                    }
                                                                                                    value={
                                                                                                        opt.id
                                                                                                    }
                                                                                                    label={
                                                                                                        opt.displayName ||
                                                                                                        opt.name ||
                                                                                                        opt.code ||
                                                                                                        opt.id
                                                                                                    }
                                                                                                />
                                                                                            )
                                                                                        )}
                                                                                    </SingleSelectField>
                                                                                </DataTableCell>
                                                                                <DataTableCell>
                                                                                    {/* Textbooks count input */}
                                                                                    <InputField
                                                                                        label="Textbooks"
                                                                                        type="number"
                                                                                        min="0"
                                                                                        value={
                                                                                            s.textbooks
                                                                                        }
                                                                                        onChange={({
                                                                                            value,
                                                                                        }) =>
                                                                                            updateSubject(
                                                                                                {
                                                                                                    gradeIndex:
                                                                                                        gi,
                                                                                                    subjectIndex:
                                                                                                        si,
                                                                                                    field: 'textbooks',
                                                                                                    value,
                                                                                                }
                                                                                            )
                                                                                        }
                                                                                    />
                                                                                </DataTableCell>
                                                                                <DataTableCell>
                                                                                    <Button
                                                                                        small
                                                                                        destructive
                                                                                        icon={
                                                                                            <IconDelete24 />
                                                                                        }
                                                                                        onClick={() =>
                                                                                            removeSubject(
                                                                                                gi,
                                                                                                si
                                                                                            )
                                                                                        }
                                                                                    >
                                                                                        Delete
                                                                                    </Button>
                                                                                </DataTableCell>
                                                                            </DataTableRow>
                                                                        )
                                                                    )}
                                                                </DataTableBody>
                                                            </DataTable>
                                                            <div className="subjects-footer-row">
                                                                <Button
                                                                    small
                                                                    icon={
                                                                        <IconAdd24 />
                                                                    }
                                                                    onClick={() =>
                                                                        addSubject(
                                                                            gi
                                                                        )
                                                                    }
                                                                >
                                                                    Add Course
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        {/* Display total for this level */}
                                                        <div className="grade-total">
                                                            {g.levelLabel?.trim() ||
                                                                gradeOptions.find(
                                                                    (opt) =>
                                                                        opt.id ===
                                                                        g.levelOptionId
                                                                )
                                                                    ?.displayName ||
                                                                'Level'}{' '}
                                                            Total:{' '}
                                                            {gradeTotal(g)}{' '}
                                                            textbooks
                                                        </div>
                                                        {/* Delete Grade button */}
                                                        <div className="grade-footer-row">
                                                            <Button
                                                                small
                                                                destructive
                                                                icon={
                                                                    <IconDelete24 />
                                                                }
                                                                onClick={() =>
                                                                    removeGrade(
                                                                        gi
                                                                    )
                                                                }
                                                            >
                                                                Delete Grade
                                                            </Button>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                            <div className="textbooks-footer-row">
                                                <Button
                                                    small
                                                    icon={<IconAdd24 />}
                                                    onClick={addGrade}
                                                >
                                                    Add School Level
                                                </Button>
                                            </div>
                                        </div>
                                        <div className="total-banner banner-row">
                                            <span>
                                                Total Textbooks Across All
                                                Levels:
                                            </span>
                                            <span className="banner-count-right">
                                                {totalTextbooksAllGrades}{' '}
                                                textbooks
                                            </span>
                                        </div>

                                        {/* Action Points */}
                                        <h4 className="sub-header">
                                            Action Points
                                        </h4>
                                        <p className="muted-help">
                                            Capture follow-up actions agreed
                                            with the school. Only action points
                                            marked as confirmed will be
                                            submitted.
                                        </p>
                                        <ReactFinalForm.Field name="actionPoints">
                                            {({
                                                input: { value, onChange },
                                            }) => {
                                                const currentActionPoints =
                                                    Array.isArray(value)
                                                        ? value
                                                        : []

                                                const handleAdd = () => {
                                                    const newActionPoint = {
                                                        id:
                                                            Date.now() +
                                                            Math.random(),
                                                        description: '',
                                                        dueDate: '',
                                                        confirmed: false,
                                                    }
                                                    onChange([
                                                        ...currentActionPoints,
                                                        newActionPoint,
                                                    ])
                                                }

                                                const handleUpdate = (
                                                    index,
                                                    field,
                                                    newValue
                                                ) => {
                                                    const updated =
                                                        currentActionPoints.map(
                                                            (ap, i) =>
                                                                i === index
                                                                    ? {
                                                                          ...ap,
                                                                          [field]:
                                                                              newValue,
                                                                      }
                                                                    : ap
                                                        )
                                                    onChange(updated)
                                                }

                                                const handleRemove = (
                                                    index
                                                ) => {
                                                    const updated =
                                                        currentActionPoints.filter(
                                                            (_, i) =>
                                                                i !== index
                                                        )
                                                    onChange(updated)
                                                }

                                                return (
                                                    <div className="action-points-box">
                                                        {currentActionPoints.length ===
                                                        0 ? (
                                                            <NoticeBox>
                                                                No action points
                                                                added yet. Use
                                                                the button below
                                                                to add one.
                                                            </NoticeBox>
                                                        ) : (
                                                            currentActionPoints.map(
                                                                (ap, index) => {
                                                                    const inputDate =
                                                                        normalizeDateValue(
                                                                            ap.dueDate
                                                                        )
                                                                    const key =
                                                                        ap.id ||
                                                                        `${index}-${
                                                                            ap.description ||
                                                                            ''
                                                                        }`
                                                                    return (
                                                                        <div
                                                                            key={
                                                                                key
                                                                            }
                                                                            style={{
                                                                                border: '1px solid #e5e7eb',
                                                                                borderRadius: 8,
                                                                                padding: 16,
                                                                                marginBottom: 16,
                                                                                background:
                                                                                    '#f9fafb',
                                                                            }}
                                                                        >
                                                                            <InputField
                                                                                label="Description"
                                                                                value={
                                                                                    ap.description ||
                                                                                    ''
                                                                                }
                                                                                onChange={({
                                                                                    value: newValue,
                                                                                }) =>
                                                                                    handleUpdate(
                                                                                        index,
                                                                                        'description',
                                                                                        newValue
                                                                                    )
                                                                                }
                                                                                placeholder="Describe the action to take"
                                                                            />
                                                                            <div
                                                                                style={{
                                                                                    marginTop: 12,
                                                                                    marginBottom: 12,
                                                                                }}
                                                                            >
                                                                                <label
                                                                                    style={{
                                                                                        display:
                                                                                            'block',
                                                                                        marginBottom:
                                                                                            '4px',
                                                                                        fontSize:
                                                                                            '14px',
                                                                                        fontWeight: 500,
                                                                                    }}
                                                                                >
                                                                                    Due
                                                                                    Date
                                                                                </label>
                                                                                <input
                                                                                    type="date"
                                                                                    value={
                                                                                        inputDate ||
                                                                                        ''
                                                                                    }
                                                                                    onChange={(
                                                                                        e
                                                                                    ) =>
                                                                                        handleUpdate(
                                                                                            index,
                                                                                            'dueDate',
                                                                                            e
                                                                                                .target
                                                                                                .value
                                                                                        )
                                                                                    }
                                                                                    style={{
                                                                                        width: '100%',
                                                                                        maxWidth:
                                                                                            '300px',
                                                                                        padding:
                                                                                            '8px',
                                                                                        fontSize:
                                                                                            '14px',
                                                                                        border: '1px solid #ccc',
                                                                                        borderRadius:
                                                                                            '4px',
                                                                                    }}
                                                                                />
                                                                            </div>
                                                                            <div
                                                                                style={{
                                                                                    display:
                                                                                        'flex',
                                                                                    justifyContent:
                                                                                        'flex-end',
                                                                                    alignItems:
                                                                                        'center',
                                                                                    flexWrap:
                                                                                        'wrap',
                                                                                    gap: 12,
                                                                                }}
                                                                            >
                                                                                <Checkbox
                                                                                    label="Confirmed with school"
                                                                                    checked={Boolean(
                                                                                        ap.confirmed
                                                                                    )}
                                                                                    onChange={({
                                                                                        checked,
                                                                                    }) =>
                                                                                        handleUpdate(
                                                                                            index,
                                                                                            'confirmed',
                                                                                            checked
                                                                                        )
                                                                                    }
                                                                                />
                                                                                <Button
                                                                                    small
                                                                                    destructive
                                                                                    icon={
                                                                                        <IconDelete24 />
                                                                                    }
                                                                                    onClick={() =>
                                                                                        handleRemove(
                                                                                            index
                                                                                        )
                                                                                    }
                                                                                >
                                                                                    Remove
                                                                                </Button>
                                                                            </div>
                                                                        </div>
                                                                    )
                                                                }
                                                            )
                                                        )}
                                                        <div
                                                            style={{
                                                                display: 'flex',
                                                                justifyContent:
                                                                    'flex-start',
                                                            }}
                                                        >
                                                            <Button
                                                                small
                                                                icon={
                                                                    <IconAdd24 />
                                                                }
                                                                onClick={
                                                                    handleAdd
                                                                }
                                                            >
                                                                Add Action Point
                                                            </Button>
                                                        </div>
                                                    </div>
                                                )
                                            }}
                                        </ReactFinalForm.Field>

                                        <ReactFinalForm.Field
                                            name="comments"
                                            label="Comments"
                                            component={TextAreaFieldFF}
                                            rows={4}
                                        />

                                        <div className="actions-row">
                                            <ButtonStrip>
                                                <Button
                                                    icon={<IconArrowLeft24 />}
                                                    onClick={() => setStep(1)}
                                                >
                                                    Back
                                                </Button>
                                                <Button
                                                    primary
                                                    icon={<IconArrowRight24 />}
                                                    onClick={handleReview}
                                                    disabled={!organisationUnit}
                                                >
                                                    Continue to Review
                                                </Button>
                                            </ButtonStrip>
                                        </div>
                                    </Box>
                                </Card>
                            </div>

                            {/* ========== STEP 3: Review ========== */}
                            <div
                                className={`step-container ${
                                    step === 3 ? 'active' : ''
                                }`}
                            >
                                <Card className="section-card review-card">
                                    <Box className="box-padding-16">
                                        <h3 className="review-heading">
                                            Review inspection
                                        </h3>

                                        {/* Analytics Section */}
                                        {organisationUnit && (
                                            <Box style={{ marginTop: '32px' }}>
                                                <hr
                                                    style={{
                                                        marginBottom: '24px',
                                                    }}
                                                />
                                                <h4
                                                    className="sub-header"
                                                    style={{
                                                        marginBottom: '16px',
                                                    }}
                                                >
                                                    Analytics
                                                </h4>

                                                {/* Tabs */}
                                                <Box
                                                    className="tabs-container"
                                                    display="flex"
                                                    gap="0.5rem"
                                                    marginBottom="1rem"
                                                >
                                                    {[
                                                        {
                                                            id: 'summary',
                                                            label: 'Executive Summary',
                                                        },
                                                        {
                                                            id: 'standards',
                                                            label: 'Standards Compliance',
                                                        },
                                                        {
                                                            id: 'trends',
                                                            label: 'Historical Trends',
                                                        },
                                                        {
                                                            id: 'comparison',
                                                            label: 'Cluster Comparison',
                                                        },
                                                    ].map((tab) => (
                                                        <button
                                                            key={tab.id}
                                                            className={`tab-btn ${
                                                                analyticsTab ===
                                                                tab.id
                                                                    ? 'active'
                                                                    : ''
                                                            }`}
                                                            onClick={() =>
                                                                setAnalyticsTab(
                                                                    tab.id
                                                                )
                                                            }
                                                            style={{
                                                                padding:
                                                                    '8px 16px',
                                                                border: 'none',
                                                                background:
                                                                    analyticsTab ===
                                                                    tab.id
                                                                        ? '#2563eb'
                                                                        : '#f3f4f6',
                                                                color:
                                                                    analyticsTab ===
                                                                    tab.id
                                                                        ? 'white'
                                                                        : '#374151',
                                                                borderRadius:
                                                                    '4px',
                                                                cursor: 'pointer',
                                                                fontSize:
                                                                    '14px',
                                                            }}
                                                        >
                                                            {tab.label}
                                                        </button>
                                                    ))}
                                                </Box>

                                                {/* Tab Content */}
                                                <Box className="tab-content">
                                                    {analyticsTab ===
                                                        'summary' && (
                                                        <ExecutiveSummary
                                                            school={
                                                                organisationUnit
                                                            }
                                                            inspectionData={convertFormValuesToInspectionData(
                                                                values,
                                                                totalTextbooksAllGrades
                                                            )}
                                                        />
                                                    )}
                                                    {analyticsTab ===
                                                        'standards' && (
                                                        <Card
                                                            style={{
                                                                padding: '1rem',
                                                            }}
                                                        >
                                                            <StandardsCompliance
                                                                school={
                                                                    organisationUnit
                                                                }
                                                                inspectionData={convertFormValuesToInspectionData(
                                                                    values,
                                                                    totalTextbooksAllGrades
                                                                )}
                                                            />
                                                        </Card>
                                                    )}
                                                    {analyticsTab ===
                                                        'trends' && (
                                                        <Card
                                                            style={{
                                                                padding: '1rem',
                                                            }}
                                                        >
                                                            <HistoricalTrends
                                                                school={
                                                                    organisationUnit
                                                                }
                                                                inspectionData={convertFormValuesToInspectionData(
                                                                    values,
                                                                    totalTextbooksAllGrades
                                                                )}
                                                            />
                                                        </Card>
                                                    )}
                                                    {analyticsTab ===
                                                        'comparison' && (
                                                        <Card
                                                            style={{
                                                                padding: '1rem',
                                                            }}
                                                        >
                                                            <ClusterComparison
                                                                school={
                                                                    organisationUnit
                                                                }
                                                                inspectionData={convertFormValuesToInspectionData(
                                                                    values,
                                                                    totalTextbooksAllGrades
                                                                )}
                                                            />
                                                        </Card>
                                                    )}
                                                </Box>
                                            </Box>
                                        )}
                                        <Box className="modal-summary">
                                            {/* Textbooks breakdown by School Level and Course */}
                                            <p>
                                                <b>Textbooks Total:</b>{' '}
                                                {totalTextbooksAllGrades}
                                            </p>
                                            {grades.length > 0 && (
                                                <div
                                                    style={{
                                                        marginLeft: '1rem',
                                                        marginTop: '0.5rem',
                                                    }}
                                                >
                                                    {grades.map((grade) => {
                                                        const levelLabel =
                                                            grade.levelLabel ||
                                                            gradeOptions.find(
                                                                (opt) =>
                                                                    opt.id ===
                                                                    grade.levelOptionId
                                                            )?.displayName ||
                                                            grade.levelOptionCode ||
                                                            grade.levelOptionId ||
                                                            'Unknown Level'
                                                        return (
                                                            <div
                                                                key={grade.id}
                                                                style={{
                                                                    marginBottom:
                                                                        '0.5rem',
                                                                }}
                                                            >
                                                                <p
                                                                    style={{
                                                                        fontWeight: 600,
                                                                        marginBottom:
                                                                            '0.25rem',
                                                                    }}
                                                                >
                                                                    📚{' '}
                                                                    {levelLabel}
                                                                    :
                                                                </p>
                                                                {grade.subjects.map(
                                                                    (
                                                                        subject
                                                                    ) => {
                                                                        const courseLabel =
                                                                            subject.courseLabel ||
                                                                            courseOptions.find(
                                                                                (
                                                                                    opt
                                                                                ) =>
                                                                                    opt.id ===
                                                                                    subject.courseOptionId
                                                                            )
                                                                                ?.displayName ||
                                                                            subject.courseOptionCode ||
                                                                            subject.courseOptionId ||
                                                                            'Unknown Course'
                                                                        return (
                                                                            <p
                                                                                key={
                                                                                    subject.id
                                                                                }
                                                                                style={{
                                                                                    marginLeft:
                                                                                        '1rem',
                                                                                    fontSize:
                                                                                        '0.9em',
                                                                                }}
                                                                            >
                                                                                •{' '}
                                                                                {
                                                                                    courseLabel
                                                                                }

                                                                                :{' '}
                                                                                {
                                                                                    subject.textbooks
                                                                                }{' '}
                                                                                textbooks
                                                                            </p>
                                                                        )
                                                                    }
                                                                )}
                                                                <p
                                                                    style={{
                                                                        marginLeft:
                                                                            '1rem',
                                                                        fontSize:
                                                                            '0.9em',
                                                                        color: '#666',
                                                                    }}
                                                                >
                                                                    Subtotal:{' '}
                                                                    {gradeTotal(
                                                                        grade
                                                                    )}{' '}
                                                                    textbooks
                                                                </p>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            )}

                                            <hr />

                                            {/* Action Points Section */}
                                            <h4
                                                className="sub-header"
                                                style={{
                                                    marginTop: '24px',
                                                    marginBottom: '8px',
                                                }}
                                            >
                                                Action Points
                                            </h4>
                                            <p
                                                className="muted-help"
                                                style={{ marginBottom: '16px' }}
                                            >
                                                Capture follow-up actions agreed
                                                with the school. Only action
                                                points marked as confirmed will
                                                be submitted.
                                            </p>
                                            <ReactFinalForm.Field name="actionPoints">
                                                {({
                                                    input: { value, onChange },
                                                }) => {
                                                    const currentActionPoints =
                                                        Array.isArray(value)
                                                            ? value
                                                            : []

                                                    const handleAdd = () => {
                                                        const newActionPoint = {
                                                            id:
                                                                Date.now() +
                                                                Math.random(),
                                                            description: '',
                                                            dueDate: '',
                                                            confirmed: false,
                                                        }
                                                        onChange([
                                                            ...currentActionPoints,
                                                            newActionPoint,
                                                        ])
                                                    }

                                                    const handleUpdate = (
                                                        index,
                                                        field,
                                                        newValue
                                                    ) => {
                                                        const updated =
                                                            currentActionPoints.map(
                                                                (ap, i) =>
                                                                    i === index
                                                                        ? {
                                                                              ...ap,
                                                                              [field]:
                                                                                  newValue,
                                                                          }
                                                                        : ap
                                                            )
                                                        onChange(updated)
                                                    }

                                                    const handleRemove = (
                                                        index
                                                    ) => {
                                                        const updated =
                                                            currentActionPoints.filter(
                                                                (_, i) =>
                                                                    i !== index
                                                            )
                                                        onChange(updated)
                                                    }

                                                    return (
                                                        <div className="action-points-box">
                                                            {currentActionPoints.length ===
                                                            0 ? (
                                                                <NoticeBox>
                                                                    No action
                                                                    points added
                                                                    yet. Use the
                                                                    button below
                                                                    to add one.
                                                                </NoticeBox>
                                                            ) : (
                                                                currentActionPoints.map(
                                                                    (
                                                                        ap,
                                                                        index
                                                                    ) => {
                                                                        const inputDate =
                                                                            normalizeDateValue(
                                                                                ap.dueDate
                                                                            )
                                                                        const key =
                                                                            ap.id ||
                                                                            `${index}-${
                                                                                ap.description ||
                                                                                ''
                                                                            }`
                                                                        return (
                                                                            <div
                                                                                key={
                                                                                    key
                                                                                }
                                                                                style={{
                                                                                    border: '1px solid #e5e7eb',
                                                                                    borderRadius: 8,
                                                                                    padding: 16,
                                                                                    marginBottom: 16,
                                                                                    background:
                                                                                        '#f9fafb',
                                                                                }}
                                                                            >
                                                                                <InputField
                                                                                    label="Description"
                                                                                    value={
                                                                                        ap.description ||
                                                                                        ''
                                                                                    }
                                                                                    onChange={({
                                                                                        value: newValue,
                                                                                    }) =>
                                                                                        handleUpdate(
                                                                                            index,
                                                                                            'description',
                                                                                            newValue
                                                                                        )
                                                                                    }
                                                                                    placeholder="Describe the action to take"
                                                                                />
                                                                                <div
                                                                                    style={{
                                                                                        marginTop: 12,
                                                                                        marginBottom: 12,
                                                                                    }}
                                                                                >
                                                                                    <label
                                                                                        style={{
                                                                                            display:
                                                                                                'block',
                                                                                            marginBottom:
                                                                                                '4px',
                                                                                            fontSize:
                                                                                                '14px',
                                                                                            fontWeight: 500,
                                                                                        }}
                                                                                    >
                                                                                        Due
                                                                                        Date
                                                                                    </label>
                                                                                    <input
                                                                                        type="date"
                                                                                        value={
                                                                                            inputDate ||
                                                                                            ''
                                                                                        }
                                                                                        onChange={(
                                                                                            e
                                                                                        ) =>
                                                                                            handleUpdate(
                                                                                                index,
                                                                                                'dueDate',
                                                                                                e
                                                                                                    .target
                                                                                                    .value
                                                                                            )
                                                                                        }
                                                                                        style={{
                                                                                            width: '100%',
                                                                                            maxWidth:
                                                                                                '300px',
                                                                                            padding:
                                                                                                '8px',
                                                                                            fontSize:
                                                                                                '14px',
                                                                                            border: '1px solid #ccc',
                                                                                            borderRadius:
                                                                                                '4px',
                                                                                        }}
                                                                                    />
                                                                                </div>
                                                                                <div
                                                                                    style={{
                                                                                        display:
                                                                                            'flex',
                                                                                        justifyContent:
                                                                                            'flex-end',
                                                                                        alignItems:
                                                                                            'center',
                                                                                        flexWrap:
                                                                                            'wrap',
                                                                                        gap: 12,
                                                                                    }}
                                                                                >
                                                                                    <Checkbox
                                                                                        label="Confirmed with school"
                                                                                        checked={Boolean(
                                                                                            ap.confirmed
                                                                                        )}
                                                                                        onChange={({
                                                                                            checked,
                                                                                        }) =>
                                                                                            handleUpdate(
                                                                                                index,
                                                                                                'confirmed',
                                                                                                checked
                                                                                            )
                                                                                        }
                                                                                    />
                                                                                    <Button
                                                                                        small
                                                                                        destructive
                                                                                        icon={
                                                                                            <IconDelete24 />
                                                                                        }
                                                                                        onClick={() =>
                                                                                            handleRemove(
                                                                                                index
                                                                                            )
                                                                                        }
                                                                                    >
                                                                                        Remove
                                                                                    </Button>
                                                                                </div>
                                                                            </div>
                                                                        )
                                                                    }
                                                                )
                                                            )}
                                                            <div
                                                                style={{
                                                                    display:
                                                                        'flex',
                                                                    justifyContent:
                                                                        'flex-start',
                                                                }}
                                                            >
                                                                <Button
                                                                    small
                                                                    icon={
                                                                        <IconAdd24 />
                                                                    }
                                                                    onClick={
                                                                        handleAdd
                                                                    }
                                                                >
                                                                    Add Action
                                                                    Point
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    )
                                                }}
                                            </ReactFinalForm.Field>
                                        </Box>

                                        <Box className="box-margin-top-16">
                                            <ButtonStrip>
                                                <Button
                                                    icon={<IconArrowLeft24 />}
                                                    onClick={() => setStep(2)}
                                                >
                                                    Back
                                                </Button>
                                                <Button
                                                    primary
                                                    icon={<IconArrowRight24 />}
                                                    onClick={
                                                        handleContinueToActionPoints
                                                    }
                                                >
                                                    Continue to Signatures
                                                </Button>
                                            </ButtonStrip>
                                        </Box>
                                    </Box>
                                </Card>
                            </div>

                            {/* ========== STEP 4: Action Points & Signatures ========== */}
                            <div
                                className={`step-container ${
                                    step === 4 ? 'active' : ''
                                }`}
                            >
                                {!submitted ? (
                                    <Card className="section-card">
                                        <Box className="box-padding-16">
                                            <h3 className="review-heading">
                                                Final Confirmation
                                            </h3>

                                            {/* Full Summary Section */}
                                            <Box
                                                style={{
                                                    marginBottom: '24px',
                                                    padding: '16px',
                                                    backgroundColor: '#f9fafb',
                                                    borderRadius: '8px',
                                                }}
                                            >
                                                <h4
                                                    style={{
                                                        marginTop: 0,
                                                        marginBottom: '16px',
                                                    }}
                                                >
                                                    Inspection Summary
                                                </h4>
                                                <DataTable>
                                                    <DataTableHead>
                                                        <DataTableRow>
                                                            <DataTableColumnHeader>
                                                                Field
                                                            </DataTableColumnHeader>
                                                            <DataTableColumnHeader>
                                                                Value
                                                            </DataTableColumnHeader>
                                                        </DataTableRow>
                                                    </DataTableHead>
                                                    <DataTableBody>
                                                        <DataTableRow>
                                                            <DataTableCell>
                                                                <strong>
                                                                    School
                                                                </strong>
                                                            </DataTableCell>
                                                            <DataTableCell>
                                                                {
                                                                    values.schoolName
                                                                }
                                                            </DataTableCell>
                                                        </DataTableRow>
                                                        <DataTableRow>
                                                            <DataTableCell>
                                                                <strong>
                                                                    Inspector
                                                                </strong>
                                                            </DataTableCell>
                                                            <DataTableCell>
                                                                {
                                                                    values.inspectorName
                                                                }
                                                            </DataTableCell>
                                                        </DataTableRow>
                                                        <DataTableRow>
                                                            <DataTableCell>
                                                                <strong>
                                                                    Visit Date
                                                                </strong>
                                                            </DataTableCell>
                                                            <DataTableCell>
                                                                {
                                                                    values.visitDate
                                                                }
                                                            </DataTableCell>
                                                        </DataTableRow>
                                                        <DataTableRow>
                                                            <DataTableCell>
                                                                <strong>
                                                                    Classrooms
                                                                </strong>
                                                            </DataTableCell>
                                                            <DataTableCell>
                                                                {
                                                                    values.numberOfClassrooms
                                                                }
                                                            </DataTableCell>
                                                        </DataTableRow>
                                                        <DataTableRow>
                                                            <DataTableCell>
                                                                <strong>
                                                                    Students
                                                                </strong>
                                                            </DataTableCell>
                                                            <DataTableCell>
                                                                Total:{' '}
                                                                {totalLearners}{' '}
                                                                (F:{' '}
                                                                {
                                                                    values.numberOfFemaleStudents
                                                                }{' '}
                                                                / M:{' '}
                                                                {
                                                                    values.numberOfMaleStudents
                                                                }
                                                                )
                                                            </DataTableCell>
                                                        </DataTableRow>
                                                        <DataTableRow>
                                                            <DataTableCell>
                                                                <strong>
                                                                    Teachers
                                                                </strong>
                                                            </DataTableCell>
                                                            <DataTableCell>
                                                                Total:{' '}
                                                                {totalTeachers}{' '}
                                                                (F:{' '}
                                                                {
                                                                    values.numberOfFemaleTeachers
                                                                }{' '}
                                                                / M:{' '}
                                                                {
                                                                    values.numberOfMaleTeachers
                                                                }
                                                                )
                                                            </DataTableCell>
                                                        </DataTableRow>
                                                        <DataTableRow>
                                                            <DataTableCell>
                                                                <strong>
                                                                    Textbooks
                                                                </strong>
                                                            </DataTableCell>
                                                            <DataTableCell>
                                                                {
                                                                    totalTextbooksAllGrades
                                                                }{' '}
                                                                total
                                                            </DataTableCell>
                                                        </DataTableRow>
                                                    </DataTableBody>
                                                </DataTable>
                                            </Box>

                                            {/* Action Points Summary (Read-only) */}
                                            <Box
                                                style={{
                                                    marginBottom: '24px',
                                                    padding: '16px',
                                                    backgroundColor: '#f9fafb',
                                                    borderRadius: '8px',
                                                }}
                                            >
                                                <h4
                                                    style={{
                                                        marginTop: 0,
                                                        marginBottom: '16px',
                                                    }}
                                                >
                                                    Action Points Summary
                                                </h4>
                                                {actionPoints.length === 0 ? (
                                                    <p
                                                        style={{
                                                            color: '#666',
                                                            margin: 0,
                                                        }}
                                                    >
                                                        No action points added.
                                                    </p>
                                                ) : (
                                                    <>
                                                        <p
                                                            style={{
                                                                marginBottom:
                                                                    '12px',
                                                                marginTop: 0,
                                                            }}
                                                        >
                                                            <strong>
                                                                Total Action
                                                                Points:
                                                            </strong>{' '}
                                                            {
                                                                actionPoints.length
                                                            }
                                                        </p>
                                                        <p
                                                            style={{
                                                                marginBottom:
                                                                    '12px',
                                                                marginTop: 0,
                                                            }}
                                                        >
                                                            <strong>
                                                                Confirmed (will
                                                                be submitted):
                                                            </strong>{' '}
                                                            {
                                                                actionPoints.filter(
                                                                    (ap) =>
                                                                        ap &&
                                                                        ap.confirmed
                                                                ).length
                                                            }
                                                        </p>
                                                        {actionPoints.filter(
                                                            (ap) =>
                                                                ap &&
                                                                ap.confirmed
                                                        ).length > 0 && (
                                                            <div
                                                                style={{
                                                                    marginTop:
                                                                        '16px',
                                                                }}
                                                            >
                                                                <strong>
                                                                    Confirmed
                                                                    Action
                                                                    Points:
                                                                </strong>
                                                                <ul
                                                                    style={{
                                                                        marginTop:
                                                                            '8px',
                                                                        paddingLeft:
                                                                            '20px',
                                                                    }}
                                                                >
                                                                    {actionPoints
                                                                        .filter(
                                                                            (
                                                                                ap
                                                                            ) =>
                                                                                ap &&
                                                                                ap.confirmed
                                                                        )
                                                                        .map(
                                                                            (
                                                                                ap,
                                                                                index
                                                                            ) => (
                                                                                <li
                                                                                    key={
                                                                                        ap.id ||
                                                                                        index
                                                                                    }
                                                                                    style={{
                                                                                        marginBottom:
                                                                                            '8px',
                                                                                    }}
                                                                                >
                                                                                    <strong>
                                                                                        {ap.description ||
                                                                                            'No description'}
                                                                                    </strong>
                                                                                    {ap.dueDate && (
                                                                                        <span
                                                                                            style={{
                                                                                                color: '#666',
                                                                                                marginLeft:
                                                                                                    '8px',
                                                                                            }}
                                                                                        >
                                                                                            (Due:{' '}
                                                                                            {normalizeDateValue(
                                                                                                ap.dueDate
                                                                                            )}

                                                                                            )
                                                                                        </span>
                                                                                    )}
                                                                                </li>
                                                                            )
                                                                        )}
                                                                </ul>
                                                            </div>
                                                        )}
                                                    </>
                                                )}
                                            </Box>

                                            {/* Signature Fields */}
                                            <Box
                                                style={{
                                                    marginBottom: '24px',
                                                    padding: '16px',
                                                    border: '1px solid #e5e7eb',
                                                    borderRadius: '8px',
                                                }}
                                            >
                                                <h4
                                                    style={{
                                                        marginTop: 0,
                                                        marginBottom: '16px',
                                                    }}
                                                >
                                                    Signatures
                                                </h4>
                                                <Box
                                                    style={{
                                                        display: 'grid',
                                                        gridTemplateColumns:
                                                            '1fr 1fr',
                                                        gap: '16px',
                                                    }}
                                                >
                                                    <ReactFinalForm.Field
                                                        name="inspectorSignature"
                                                        label="Inspector Signature"
                                                        component={InputFieldFF}
                                                        placeholder="Enter inspector name"
                                                        validate={hasValue}
                                                    />
                                                    <ReactFinalForm.Field
                                                        name="facilityRepresentativeSignature"
                                                        label="Facility Representative Signature"
                                                        component={InputFieldFF}
                                                        placeholder="Enter facility representative name"
                                                        validate={hasValue}
                                                    />
                                                </Box>
                                                <NoticeBox
                                                    info
                                                    style={{
                                                        marginTop: '12px',
                                                    }}
                                                >
                                                    Both signatures are required
                                                    for final submission.
                                                </NoticeBox>
                                            </Box>

                                            {/* Submit Button */}
                                            <Box className="box-margin-top-16">
                                                <ButtonStrip>
                                                    <Button
                                                        icon={
                                                            <IconArrowLeft24 />
                                                        }
                                                        onClick={() =>
                                                            setStep(3)
                                                        }
                                                    >
                                                        Back
                                                    </Button>
                                                    <Button
                                                        primary
                                                        icon={
                                                            <IconCheckmark24 />
                                                        }
                                                        onClick={() =>
                                                            handleFormSubmit(
                                                                values
                                                            )
                                                        }
                                                        disabled={submitting}
                                                    >
                                                        {submitting
                                                            ? 'Submitting…'
                                                            : 'Final Submit'}
                                                    </Button>
                                                </ButtonStrip>
                                            </Box>
                                        </Box>
                                    </Card>
                                ) : (
                                    // Success view
                                    <Card className="section-card success-card">
                                        <Box className="box-padding-16">
                                            <h3 className="submitted-heading">
                                                Submitted Successfully!
                                            </h3>

                                            <Box className="submitted-summary box-margin-top-16">
                                                <p>
                                                    <b>School:</b>{' '}
                                                    {values.schoolName}
                                                </p>
                                                <p>
                                                    <b>Date:</b>{' '}
                                                    {values.visitDate || '-'}
                                                </p>
                                                <p>
                                                    <b>Inspector:</b>{' '}
                                                    {values.inspectorName}
                                                </p>
                                            </Box>
                                            <Box className="box-margin-top-16">
                                                <Button
                                                    primary
                                                    icon={<IconSync24 />}
                                                    onClick={resetAll}
                                                >
                                                    Start new inspection
                                                </Button>
                                            </Box>
                                        </Box>
                                    </Card>
                                )}
                            </div>
                        </div>
                    )
                }}
            </ReactFinalForm.Form>
        </LoadingErrorWrapper>
    )
}
