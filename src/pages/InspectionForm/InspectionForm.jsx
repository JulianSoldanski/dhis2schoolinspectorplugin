import { useDataQuery, useAlert, useDataEngine } from '@dhis2/app-runtime'
import {
    ReactFinalForm,
    InputFieldFF,
    TextAreaFieldFF,
    hasValue,
    number,
    composeValidators,
    Button,
    ButtonStrip,
    InputField,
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
    orgUnitsByIdsQuery,
    inspectionProgramMetadataQuery,
    actionPointProgramMetadataQuery,
    actionPointsQuery,
    resolveProgramStageId,
    resolveProgramStageDataElement,
    resolveDataElementId,
    TRACKER_ATTRIBUTE_IDS,
    INSPECTION_PROGRAM_UID,
    TEXTBOOKS_STAGE_UID,
    findTrackedEntityInstance,
    ensureTrackerContext,
    createEnrollment,
    createTrackedEntityInstance,
    createEvent as createTrackerEvent,
    updateEvent as updateTrackerEvent,
    deleteTrackerEvent,
} from '../../api/tracker.js'
import ActionPointsEditor from '../../components/actionPoints/ActionPointsEditor.jsx'
import ClusterComparison from '../../components/analytics/ClusterComparison.jsx'
import ExecutiveSummary from '../../components/analytics/ExecutiveSummary.jsx'
import HistoricalTrends from '../../components/analytics/HistoricalTrends.jsx'
import StandardsCompliance from '../../components/analytics/StandardsCompliance.jsx'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { Stepper } from '../../components/common/Stepper.jsx'
import InspectionSummary from '../../components/inspection/InspectionSummary.jsx'
import { SchoolSelectionStep } from '../../components/inspection/SchoolSelectionStep.jsx'
import {
    ACTION_POINT_DATA_ELEMENT_CODES,
    ACTION_POINT_PROGRAM_UID,
    ACTION_POINT_PROGRAM_STAGE_UID,
    ACTION_POINT_PROGRAM_DATA_ELEMENTS,
    ACTION_POINT_STATUS_DATA_ELEMENT,
    ACTION_POINT_COMMENT_DATA_ELEMENT,
    ACTION_POINT_LINKAGE_VALUE,
    FALLBACK_ACTION_POINT_STATUS_OPTIONS,
} from '../../constants/actionPoints.js'
import { normalizeDateValue } from '../../utils/validation.js'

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

export function InspectionForm() {
    // Setup alerts
    const successAlert = useAlert('Inspection saved successfully!', {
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
    const errorAlert = useAlert(
        'Unable to load previous inspection data. The form will start empty.',
        { warning: true }
    )
    const submissionErrorAlert = useAlert(
        'Unable to save the inspection. Please check that all required fields are filled and try again. If the problem continues, contact your administrator.',
        { critical: true }
    )
    const preFillAlert = useAlert('Form pre-filled with last inspection data')
    const noDataAlert = useAlert('No previous inspection data found')

    const location = useLocation()
    const formApiRef = useRef(null)
    const preFillAlertShownRef = useRef(false)
    const [step, setStep] = useState(1)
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

    const { data: actionPointMetadataData } = useDataQuery(
        actionPointProgramMetadataQuery
    )
    const actionPointProgramMetadata = actionPointMetadataData?.program

    const actionPointTrackedEntityTypeId = useMemo(() => {
        return actionPointProgramMetadata?.trackedEntityType?.id
    }, [actionPointProgramMetadata])

    // Get status option codes from the tracked entity attribute's option set
    const actionPointStatusAttributeOptions = useMemo(() => {
        if (!actionPointProgramMetadata?.programTrackedEntityAttributes) {
            return []
        }

        const statusAttribute =
            actionPointProgramMetadata.programTrackedEntityAttributes.find(
                (ptea) =>
                    ptea.trackedEntityAttribute?.id ===
                    ACTION_POINT_PROGRAM_DATA_ELEMENTS.status
            )

        const options =
            statusAttribute?.trackedEntityAttribute?.optionSet?.options || []
        return options.map((opt) => ({
            id: opt.id,
            code: opt.code || opt.id,
            displayName: opt.displayName || opt.name || opt.code || opt.id,
        }))
    }, [actionPointProgramMetadata])

    // Fetch action point status option set directly
    const actionPointStatusOptionSetQuery = {
        optionSet: {
            resource: 'optionSets/tlBBrtz9yiQ',
            params: {
                fields: 'id,name,options[id,code,name,displayName]',
            },
        },
    }
    const { data: actionPointStatusOptionSetData } = useDataQuery(
        actionPointStatusOptionSetQuery
    )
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
        // First try to use the directly fetched option set
        const directOptions =
            actionPointStatusOptionSetData?.optionSet?.options || []
        if (directOptions.length > 0) {
            return directOptions.map((opt) => ({
                value: opt.code || opt.id,
                label: opt.displayName || opt.name || opt.code || opt.id,
                id: opt.id,
                code: opt.code,
            }))
        }

        // Fallback to options from data element metadata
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
    }, [actionPointStatusDataElement, actionPointStatusOptionSetData])
    const actionPointStatusLabels = useMemo(() => {
        const map = {}
        actionPointStatusOptions.forEach((opt) => {
            map[opt.value] = opt.label
        })
        return map
    }, [actionPointStatusOptions])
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

    // Lazy query to fetch org unit details (used in handleFormSubmit)
    const { refetch: fetchOrgUnits } = useDataQuery(orgUnitsByIdsQuery, {
        lazy: true,
    })

    useEffect(() => {
        if (userData?.me?.displayName && formApiRef.current) {
            formApiRef.current.change('inspectorName', userData.me.displayName)
        }
    }, [userData])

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

                // Fetch and pre-fill action points for this school
                const schoolName = school.name || school.displayName || ''
                if (schoolName) {
                    try {
                        const actionPointsResult = await dataEngine.query(
                            actionPointsQuery,
                            {
                                variables: {
                                    schoolName: schoolName,
                                    program: ACTION_POINT_PROGRAM_UID,
                                },
                            }
                        )

                        const trackedEntities =
                            actionPointsResult?.trackedEntities
                                ?.trackedEntities ||
                            actionPointsResult?.trackedEntities?.instances ||
                            actionPointsResult?.trackedEntities ||
                            []

                        if (trackedEntities.length > 0) {
                            // Convert tracked entities to action point form structure
                            const preFilledActionPoints = trackedEntities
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
                                    let enrollmentId = ''
                                    const enrollments = tei.enrollments || []
                                    if (enrollments.length > 0) {
                                        const enrollment = enrollments[0]
                                        enrollmentId = enrollment.enrollment
                                        const events = enrollment.events || []
                                        if (events.length > 0) {
                                            // Get the most recent event
                                            const latestEvent =
                                                events[events.length - 1]
                                            const dataValues =
                                                latestEvent.dataValues || []
                                            const statusDataValue =
                                                dataValues.find(
                                                    (dv) =>
                                                        dv.dataElement ===
                                                        ACTION_POINT_STATUS_DATA_ELEMENT
                                                )
                                            statusCode =
                                                statusDataValue?.value || ''

                                            const commentDataValue =
                                                dataValues.find(
                                                    (dv) =>
                                                        dv.dataElement ===
                                                        ACTION_POINT_COMMENT_DATA_ELEMENT
                                                )
                                            comment =
                                                commentDataValue?.value || ''
                                        }
                                    }

                                    // Map status code back to form value
                                    // Try to find the status option by code
                                    let statusValue = statusCode
                                    if (actionPointStatusOptions.length > 0) {
                                        const statusOption =
                                            actionPointStatusOptions.find(
                                                (opt) =>
                                                    opt.code === statusCode ||
                                                    opt.id === statusCode
                                            )
                                        if (statusOption) {
                                            statusValue = statusOption.value
                                        } else {
                                            // Try to map by index if statusCode is a code
                                            const statusIndex =
                                                actionPointStatusOptions.findIndex(
                                                    (opt) =>
                                                        opt.code ===
                                                            statusCode ||
                                                        opt.id === statusCode
                                                )
                                            if (
                                                statusIndex >= 0 &&
                                                statusIndex <
                                                    actionPointStatusOptions.length
                                            ) {
                                                statusValue =
                                                    actionPointStatusOptions[
                                                        statusIndex
                                                    ].value
                                            }
                                        }
                                    }

                                    // Only include action points that are not completed
                                    const statusLower =
                                        String(statusValue).toLowerCase()
                                    const isCompleted =
                                        statusLower.includes('completed') ||
                                        statusCode === '2'

                                    if (isCompleted || !description) {
                                        return null
                                    }

                                    return {
                                        id:
                                            tei.trackedEntity ||
                                            Date.now() + Math.random(),
                                        description: description,
                                        dueDate: dueDate
                                            ? dueDate.includes('T')
                                                ? dueDate.split('T')[0]
                                                : dueDate
                                            : '',
                                        status:
                                            statusValue ||
                                            actionPointStatusOptions[0]
                                                ?.value ||
                                            'PENDING',
                                        comment: comment,
                                        confirmed: false,
                                        isFromPrevious: true, // Mark as from previous inspection
                                        enrollmentId: enrollmentId,
                                    }
                                })
                                .filter((ap) => ap !== null)

                            if (preFilledActionPoints.length > 0) {
                                // Pre-fill action points in the form
                                formApi.change(
                                    'actionPoints',
                                    preFilledActionPoints
                                )
                            }
                        }
                    } catch (actionPointsError) {
                        console.warn(
                            'Could not fetch action points for pre-filling:',
                            actionPointsError
                        )
                        // Don't show error to user, just log it
                    }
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
            const occurredAt = new Date(values.visitDate).toISOString()

            // Validate that we have data to save
            if (baseValues.length === 0) {
                throw new Error('No data values to save for inspection event')
            }

            if (!values.orgUnit) {
                throw new Error(
                    'Organisation unit is required to save the inspection'
                )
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

            // --- NEW ACTION POINTS LOGIC ---
            const actionPointEnrollmentIds = []
            if (
                values.actionPoints &&
                values.actionPoints.length > 0 &&
                actionPointTrackedEntityTypeId
            ) {
                // Log for debugging
                if (!actionPointTrackedEntityTypeId) {
                    console.error('actionPointTrackedEntityTypeId is not set', {
                        actionPointProgramMetadata,
                        trackedEntityType:
                            actionPointProgramMetadata?.trackedEntityType,
                    })
                    throw new Error(
                        'Action point program TrackedEntityType is not available'
                    )
                }

                for (const ap of values.actionPoints) {
                    // Skip if not confirmed, UNLESS it's a previous action point
                    if (!ap.confirmed && !ap.isFromPrevious) {
                        continue
                    }

                    try {
                        // Map status value to option code
                        // Status can be: "0" (Pending), "1" (In Progress), "2" (Completed)
                        // or codes like "PENDING", "IN_PROGRESS", "COMPLETED"
                        const statusValue = ap.status || '0'
                        let statusOptionCode = statusValue

                        if (actionPointStatusAttributeOptions.length > 0) {
                            // If status is a numeric index, map it to the option code by index
                            const statusIndex = parseInt(statusValue, 10)
                            if (
                                !isNaN(statusIndex) &&
                                statusIndex >= 0 &&
                                statusIndex <
                                    actionPointStatusAttributeOptions.length
                            ) {
                                // Use the option at the index position
                                statusOptionCode =
                                    actionPointStatusAttributeOptions[
                                        statusIndex
                                    ].code
                            } else {
                                // Try to find by code or displayName
                                const matchingOption =
                                    actionPointStatusAttributeOptions.find(
                                        (opt) =>
                                            opt.code?.toLowerCase() ===
                                                String(
                                                    statusValue
                                                ).toLowerCase() ||
                                            opt.displayName?.toLowerCase() ===
                                                String(
                                                    statusValue
                                                ).toLowerCase()
                                    )
                                if (matchingOption) {
                                    statusOptionCode = matchingOption.code
                                } else {
                                    // Fallback: try to find by partial match
                                    const statusUpper =
                                        String(statusValue).toUpperCase()
                                    if (
                                        statusUpper.includes('PENDING') ||
                                        statusUpper === '0'
                                    ) {
                                        const pendingOption =
                                            actionPointStatusAttributeOptions.find(
                                                (opt) =>
                                                    opt.displayName
                                                        ?.toLowerCase()
                                                        .includes('pending') ||
                                                    opt.code
                                                        ?.toLowerCase()
                                                        .includes('pending')
                                            )
                                        statusOptionCode =
                                            pendingOption?.code ||
                                            actionPointStatusAttributeOptions[0]
                                                ?.code ||
                                            statusValue
                                    } else if (
                                        statusUpper.includes('PROGRESS') ||
                                        statusUpper === '1'
                                    ) {
                                        const inProgressOption =
                                            actionPointStatusAttributeOptions.find(
                                                (opt) =>
                                                    opt.displayName
                                                        ?.toLowerCase()
                                                        .includes('progress') ||
                                                    opt.code
                                                        ?.toLowerCase()
                                                        .includes('progress')
                                            )
                                        statusOptionCode =
                                            inProgressOption?.code ||
                                            actionPointStatusAttributeOptions[1]
                                                ?.code ||
                                            statusValue
                                    } else if (
                                        statusUpper.includes('COMPLETED') ||
                                        statusUpper === '2'
                                    ) {
                                        const completedOption =
                                            actionPointStatusAttributeOptions.find(
                                                (opt) =>
                                                    opt.displayName
                                                        ?.toLowerCase()
                                                        .includes(
                                                            'completed'
                                                        ) ||
                                                    opt.code
                                                        ?.toLowerCase()
                                                        .includes('completed')
                                            )
                                        statusOptionCode =
                                            completedOption?.code ||
                                            actionPointStatusAttributeOptions[2]
                                                ?.code ||
                                            statusValue
                                    }
                                }
                            }
                        }

                        const todayDate = new Date()
                            .toISOString()
                            .split('T')[0] // YYYY-MM-DD format

                        let apEnrollmentId = ap.enrollmentId

                        // If it's a NEW action point (not from previous), create TEI and Enrollment
                        if (!ap.isFromPrevious) {
                            const apAttributes = [
                                {
                                    attribute:
                                        ACTION_POINT_PROGRAM_DATA_ELEMENTS.linkage,
                                    value: ACTION_POINT_LINKAGE_VALUE,
                                },
                                {
                                    attribute:
                                        ACTION_POINT_PROGRAM_DATA_ELEMENTS.description,
                                    value: ap.description || '',
                                },
                                {
                                    attribute:
                                        ACTION_POINT_PROGRAM_DATA_ELEMENTS.dueDate,
                                    value: ap.dueDate
                                        ? normalizeDateValue(ap.dueDate)
                                        : '',
                                },
                                {
                                    attribute:
                                        ACTION_POINT_PROGRAM_DATA_ELEMENTS.schoolName,
                                    value: schoolName || '',
                                },
                                {
                                    attribute: 'pTm4BxFuQV4',
                                    value: todayDate,
                                },
                            ]

                            const apTeiId = await createTrackedEntityInstance(
                                dataEngine,
                                {
                                    orgUnit: values.orgUnit,
                                    attributes: apAttributes,
                                },
                                actionPointTrackedEntityTypeId
                            )

                            // Create Enrollment in Action Point Program
                            apEnrollmentId = await createEnrollment(
                                dataEngine,
                                {
                                    trackedEntity: apTeiId,
                                    orgUnit: values.orgUnit,
                                    enrollmentDate: occurredAt,
                                    incidentDate: occurredAt,
                                    program: ACTION_POINT_PROGRAM_UID,
                                }
                            )
                        }

                        if (!apEnrollmentId) {
                            console.warn(
                                'Skipping event creation for action point due to missing enrollment ID',
                                ap
                            )
                            continue
                        }

                        // 3. Create Event with status and comment as data values
                        const eventDataValues = [
                            {
                                dataElement: ACTION_POINT_STATUS_DATA_ELEMENT,
                                value: statusOptionCode,
                            },
                        ]

                        // Add comment if provided
                        if (ap.comment) {
                            eventDataValues.push({
                                dataElement: ACTION_POINT_COMMENT_DATA_ELEMENT,
                                value: ap.comment,
                            })
                        }

                        await createTrackerEvent(dataEngine, {
                            enrollment: apEnrollmentId,
                            program: ACTION_POINT_PROGRAM_UID,
                            programStage: ACTION_POINT_PROGRAM_STAGE_UID,
                            orgUnit: values.orgUnit,
                            eventDate: occurredAt,
                            status: 'ACTIVE',
                            dataValues: eventDataValues,
                        })

                        actionPointEnrollmentIds.push(apEnrollmentId)
                    } catch (err) {
                        console.error('Error creating/updating action point:', err)
                        throw err
                    }
                }
            }

            // Add linkage to baseValues for the Inspection Event
            /* if (actionPointEnrollmentIds.length > 0) {
                baseValues.push({
                    dataElement: INSPECTION_LINKAGE_DATA_ELEMENT,
                    value: actionPointEnrollmentIds.join(', '),
                })
            }*/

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
                    // If event is already deleted (E1082), try to create a new one instead
                    if (
                        err.message?.includes('already deleted') ||
                        err.message?.includes('E1082')
                    ) {
                        console.warn(
                            'Scheduled event was deleted, creating new event instead.'
                        )
                        try {
                await createTrackerEvent(dataEngine, {
                    enrollment: enrollmentId,
                    trackedEntity: trackedEntityInstanceId,
                    orgUnit: values.orgUnit,
                    programStage: inspectionStageId,
                    eventDate: occurredAt,
                    status: 'COMPLETED',
                    dataValues: baseValues,
                })
                successAlert.show()
                        } catch (createErr) {
                            console.error(
                                'Error creating fallback inspection event:',
                                createErr
                            )
                            throw new Error(
                                `Failed to create inspection event: ${createErr.message}`
                            )
                        }
                    } else {
                        console.error('Error updating inspection event:', err)
                        throw new Error(
                            `Failed to update inspection event: ${err.message}`
                        )
                    }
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
                        throw err // Re-throw to stop saving
                    }
                }
            }

            setSubmitted(true)
            setSelectedScheduledEvent(null)
        } catch (err) {
            console.error('Form save error:', err)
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
                                    <div className="section-card">
                                        <SchoolSelectionStep
                                            organisationUnit={organisationUnit}
                                            setOrganisationUnit={
                                                setOrganisationUnit
                                            }
                                            setSelectedScheduledEvent={
                                                setSelectedScheduledEvent
                                            }
                                            handleSchoolSelection={
                                                handleSchoolSelection
                                            }
                                            goNextFromStep1={goNextFromStep1}
                                            form={form}
                                                />
                                            </div>
                                </div>
                            )}

                            {/* ========== STEP 2: Inspection details ========== */}
                            <div
                                className={`step-container ${
                                    step === 2 ? 'active' : ''
                                }`}
                            >
                                <div className="section-card">
                                    <Box className="box-padding-16">
                                        <Box className="box-flex-row">
                                            <Chip>
                                                {values.schoolName ||
                                                    'No school selected'}
                                            </Chip>
                                        </Box>

                                        {/* Top meta */}
                                        <ReactFinalForm.Field
                                            className="datainput-field"

                                            name="inspectorName"
                                            label="Inspector Name"
                                            component={InputFieldFF}
                                            disabled
                                            validate={hasValue}
                                        />
                                        <ReactFinalForm.Field
                                            className="datainput-field"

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
                                                className="datainput-field"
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
                                                className="datainput-field"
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
className="datainput-field"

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
className="datainput-field"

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
className="datainput-field"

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
className="datainput-field"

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
className="datainput-field"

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
className="datainput-field"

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
className="datainput-field"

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
className="datainput-field"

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

                                        <>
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
                                                                    ? 'Choose school level...'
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
                                                                                                ? 'Choose course...'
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
                                                                                        secondary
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
                                                                secondary
                                                                icon={
                                                                    <IconDelete24 />
                                                                }
                                                                onClick={() =>
                                                                    removeGrade(
                                                                        gi
                                                                    )
                                                                }
                                                            >
                                                                Remove Grade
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
                                        </>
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
                                            marked as confirmed will be saved.
                                        </p>
                                        <ReactFinalForm.Field
className="datainput-field"
 name="actionPoints">
                                            {({
                                                input: { value, onChange },
                                            }) => {
                                                const currentActionPoints =
                                                    Array.isArray(value)
                                                        ? value
                                                        : []

                                                const handleAdd = () => {
                                                    // Get the first available option value as default
                                                    const defaultStatus =
                                                        actionPointStatusOptions.length >
                                                        0
                                                            ? actionPointStatusOptions[0]
                                                                  .value
                                                            : 'PENDING'
                                                    const newActionPoint = {
                                                        id:
                                                            Date.now() +
                                                            Math.random(),
                                                        description: '',
                                                        dueDate: '',
                                                        status: defaultStatus,
                                                        comment: '',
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
                                                    <ActionPointsEditor
                                                        actionPoints={
                                                            currentActionPoints
                                                        }
                                                        onAdd={handleAdd}
                                                        onUpdate={handleUpdate}
                                                        onRemove={handleRemove}
                                                        statusOptions={
                                                            actionPointStatusOptions
                                                        }
                                                    />
                                                )
                                            }}
                                        </ReactFinalForm.Field>

                                        <ReactFinalForm.Field
className="datainput-field"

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
                                </div>
                            </div>

                            {/* ========== STEP 3: Review ========== */}
                            <div
                                className={`step-container ${
                                    step === 3 ? 'active' : ''
                                }`}
                            >
                                <div className="section-card review-card">
                                        <Box className="box-padding-16">
                                            <h3 className="review-heading">
                                                Review inspection
                                            </h3>

                                        {/* Analytics Section */}
                                        {organisationUnit && (
                                            <Box className="analytics-section">
                                                <hr className="analytics-divider" />
                                                <h4 className="sub-header analytics-header">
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
                                                        <Card className="analytics-card">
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
                                                        <Card className="analytics-card">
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
                                                        <Card className="analytics-card">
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
                                            <InspectionSummary
                                                schoolName={
                                                    organisationUnit?.displayName ||
                                                    organisationUnit?.name ||
                                                    ''
                                                }
                                                inspectorName={
                                                    values.inspectorSignature ||
                                                    ''
                                                }
                                                visitDate={values.date}
                                                numberOfClassrooms={
                                                    values.numberOfClassrooms
                                                }
                                                numberOfMaleStudents={
                                                    values.numberOfMaleStudents
                                                }
                                                numberOfFemaleStudents={
                                                    values.numberOfFemaleStudents
                                                }
                                                numberOfMaleTeachers={
                                                    values.numberOfMaleTeachers
                                                }
                                                numberOfFemaleTeachers={
                                                    values.numberOfFemaleTeachers
                                                }
                                                grades={grades}
                                                gradeOptions={gradeOptions}
                                                courseOptions={courseOptions}
                                                totalTextbooks={
                                                    totalTextbooksAllGrades
                                                }
                                            />


                                            {/* Action Points Section */}
                                            <h4 className="sub-header action-points-header">
                                                Action Points
                                            </h4>
                                            <p className="muted-help">
                                                Capture follow-up actions agreed
                                                with the school. Only action
                                                points marked as confirmed will
                                                be saved.
                                            </p>
                                            <ReactFinalForm.Field
className="datainput-field"
 name="actionPoints">
                                                {({
                                                    input: { value, onChange },
                                                }) => {
                                                    const currentActionPoints =
                                                        Array.isArray(value)
                                                            ? value
                                                            : []

                                                    const handleAdd = () => {
                                                        // Get the first available option value as default
                                                        const defaultStatus =
                                                            actionPointStatusOptions.length >
                                                            0
                                                                ? actionPointStatusOptions[0]
                                                                      .value
                                                                : 'PENDING'
                                                        const newActionPoint = {
                                                            id:
                                                                Date.now() +
                                                                Math.random(),
                                                            description: '',
                                                            dueDate: '',
                                                            status: defaultStatus,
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
                                                        <ActionPointsEditor
                                                            actionPoints={
                                                                currentActionPoints
                                                            }
                                                            onAdd={handleAdd}
                                                            onUpdate={
                                                                handleUpdate
                                                            }
                                                            onRemove={
                                                                handleRemove
                                                            }
                                                            statusOptions={
                                                                actionPointStatusOptions
                                                            }
                                                        />
                                                    )
                                                }}
                                            </ReactFinalForm.Field>
                                        </Box>

                                        <Box className="modal-summary">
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
                                </div>
                            </div>

                            {/* ========== STEP 4: Action Points & Signatures ========== */}
                            <div
                                className={`step-container ${
                                    step === 4 ? 'active' : ''
                                }`}
                            >
                                {!submitted ? (
                                    <div className="section-card">
                                        <Box className="box-padding-16">
                                            <h3 className="review-heading">
                                                Final Confirmation
                                            </h3>

                                            {/* Full Summary Section */}
                                            <Box
                                                                        style={{
                                                    marginBottom: '40px',
                                                    padding: '16px',
                                                    backgroundColor: '#f9fafb',
                                                    borderRadius: '8px',
                                                }}
                                            >
                                                <InspectionSummary
                                                    schoolName={
                                                        values.schoolName
                                                    }
                                                    inspectorName={
                                                        values.inspectorName
                                                    }
                                                    visitDate={values.visitDate}
                                                    numberOfClassrooms={
                                                        values.numberOfClassrooms
                                                    }
                                                    numberOfMaleStudents={
                                                        values.numberOfMaleStudents
                                                    }
                                                    numberOfFemaleStudents={
                                                        values.numberOfFemaleStudents
                                                    }
                                                    numberOfMaleTeachers={
                                                        values.numberOfMaleTeachers
                                                    }
                                                    numberOfFemaleTeachers={
                                                        values.numberOfFemaleTeachers
                                                    }
                                                    grades={grades}
                                                    gradeOptions={gradeOptions}
                                                    courseOptions={
                                                        courseOptions
                                                    }
                                                />
                                            </Box>

                                            {/* Action Points Summary (Read-only) */}
                                            <Box
                                                style={{
                                                    marginTop: '32px',
                                                    marginBottom: '32px',
                                                    padding: '16px',
                                                    backgroundColor: '#f9fafb',
                                                    borderRadius: '8px',
                                                }}
                                            >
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
                                                        {actionPoints.filter(
                                                            (ap) =>
                                                                ap &&
                                                                (ap.confirmed || ap.isFromPrevious)
                                                        ).length > 0 && (
                                                    <div
                                                        style={{
                                                                    marginTop:
                                                                        '16px',
                                                                }}
                                                            >
                                                                <strong
                                                                    style={{
                                                                        marginBottom:
                                                                            '12px',
                                                                        display:
                                                                            'block',
                                                                    }}
                                                                >
                                                                    Confirmed
                                                                    Action
                                                                    Points:
                                                                </strong>
                                                                <Box className="action-points-grid">
                                                                    {actionPoints
                                                                        .filter(
                                                                            (
                                                                                ap
                                                                            ) =>
                                                                                ap &&
                                                                                (ap.confirmed || ap.isFromPrevious)
                                                                        )
                                                                        .map(
                                                                            (
                                                                                ap,
                                                                                index
                                                                            ) => {
                                                                                const statusValue =
                                                                                    String(
                                                                                        ap.status ||
                                                                                            ''
                                                                                    ).toLowerCase()
                                                                                let statusBadgeClass =
                                                                                    'status-default'
                                                                                if (
                                                                                    statusValue.includes(
                                                                                        'pending'
                                                                                    ) ||
                                                                                    statusValue ===
                                                                                        'pending'
                                                                                ) {
                                                                                    statusBadgeClass =
                                                                                        'status-pending'
                                                                                } else if (
                                                                                    statusValue.includes(
                                                                                        'progress'
                                                                                    ) ||
                                                                                    statusValue ===
                                                                                        'in_progress' ||
                                                                                    statusValue ===
                                                                                        'in progress'
                                                                                ) {
                                                                                    statusBadgeClass =
                                                                                        'status-in-progress'
                                                                                } else if (
                                                                                    statusValue.includes(
                                                                                        'completed'
                                                                                    ) ||
                                                                                    statusValue ===
                                                                                        'completed'
                                                                                ) {
                                                                                    statusBadgeClass =
                                                                                        'status-completed'
                                                                                }

                                                                                const statusLabel =
                                                                                    actionPointStatusLabels[
                                                                            ap
                                                                                .status
                                                                        ] ||
                                                                                    actionPointStatusLabels[
                                                                                        String(
                                                                                            ap.status
                                                                                        )
                                                                        ] ||
                                                                            ap.status ||
                                                                                    '—'

                                                                                return (
                                                                                    <Card
                                                                                        key={
                                                                                            ap.id ||
                                                                                            index
                                                                                        }
                                                                                        className="action-point-tile"
                                                                                    >
                                                                                        <Box className="action-point-tile-content">
                                                                                            <Box className="action-point-tile-header">
                                                                                                <span
                                                                                                    className={`status-badge ${statusBadgeClass}`}
                                                                                                >
                                                                                                    {
                                                                                                        statusLabel
                                                                                                    }
                                                                                                </span>
                                                                                            </Box>
                                                                                            <Box className="action-point-tile-description">
                                                                                                {ap.description ||
                                                                                                    'No description'}
                                                                                            </Box>
                                                                                            {ap.comment && (
                                                                                                <Box
                                                                        style={{
                                                                                                        marginTop:
                                                                                                            '8px',
                                                                                                        padding:
                                                                                                            '8px',
                                                                                                        backgroundColor:
                                                                                                            '#f3f4f6',
                                                                                                        borderRadius:
                                                                                                            '4px',
                                                                            fontSize:
                                                                                                            '0.875rem',
                                                                                                        color: '#4b5563',
                                                                                                        fontStyle:
                                                                                                            'italic',
                                                                                                    }}
                                                                                                >
                                                                                                    <strong>
                                                                                                        Comment:
                                                                                                    </strong>{' '}
                                                                                                    {
                                                                                                        ap.comment
                                                                                                    }
                                                                                                </Box>
                                                                                            )}
                                                                                            {ap.dueDate && (
                                                                                                <Box className="action-point-tile-footer">
                                                                                                    <span className="action-point-due-date-label">
                                                                                                        Due
                                                                                                        Date:
                                                                                                    </span>
                                                                                                    <span className="action-point-due-date-value">
                                                                        {normalizeDateValue(
                                                                            ap.dueDate
                                                                                                        )}
                                                                                                    </span>
                                                                                                </Box>
                                                                                            )}
                                                                                        </Box>
                                                                                    </Card>
                                                                                )
                                                                            }
                                                                        )}
                                                                </Box>
                                                    </div>
                                                )}
                                                    </>
                                                )}
                                            </Box>

                                            {/* Signature Fields */}
                                            <Box
                                                style={{
                                                    marginBottom: '40px',
                                                    padding: '16px',
                                                    border: '1px solid #e5e7eb',
                                                    borderRadius: '8px',
                                                }}
                                            >
                                                <h4
                                                    style={{
                                                        marginTop: '32px',
                                                        marginBottom: '0px',
                                                    }}
                                                >
                                                    Signatures
                                                </h4>
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        gap: '16px',
                                                    }}
                                                >
                                                    <div style={{ flex: 1 }}>
                                                        <ReactFinalForm.Field
className="datainput-field"

                                                            name="inspectorSignature"
                                                            label="Inspector Signature"
                                                            component={
                                                                InputFieldFF
                                                            }
                                                            placeholder="Enter inspector name"
                                                            validate={hasValue}
                                                        />
                                                    </div>
                                                    <div style={{ flex: 1 }}>
                                                        <ReactFinalForm.Field
className="datainput-field"

                                                            name="facilityRepresentativeSignature"
                                                            label="Facility Representative Signature"
                                                            component={
                                                                InputFieldFF
                                                            }
                                                            placeholder="Enter facility representative name"
                                                            validate={hasValue}
                                                        />
                                                    </div>
                                                </div>
                                                <NoticeBox
                                                    info
                                                    style={{
                                                        marginTop: '12px',
                                                    }}
                                                >
                                                    Both signatures are required
                                                    to save the inspection.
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
                                                            ? 'Saving…'
                                                            : 'Save Inspection'}
                                                    </Button>
                                                </ButtonStrip>
                                            </Box>
                                        </Box>
                                    </div>
                                ) : (
                                    // Success view
                                    <div className="section-card success-card">
                                        <Box className="box-padding-16">
                                            <h3 className="submitted-heading">
                                                Saved Successfully!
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
                                    </div>
                                )}
                            </div>
                        </div>
                    )
                }}
            </ReactFinalForm.Form>
        </LoadingErrorWrapper>
    )
}
