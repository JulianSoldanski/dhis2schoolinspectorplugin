import { useDataQuery, useAlert, useDataEngine } from '@dhis2/app-runtime'
import { ReactFinalForm } from '@dhis2/ui'
import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import './InspectionForm.css'
import {
    ACTION_POINT_DATA_ELEMENT_CODES,
    ACTION_POINT_PROGRAM_UID,
    ACTION_POINT_PROGRAM_STAGE_UID,
    ACTION_POINT_PROGRAM_DATA_ELEMENTS,
    ACTION_POINT_STATUS_DATA_ELEMENT,
    ACTION_POINT_COMMENT_DATA_ELEMENT,
    ACTION_POINT_LINKAGE_VALUE,
    FALLBACK_ACTION_POINT_STATUS_OPTIONS,
} from '../../api/constants/actionPoints.js'
import {
    TRACKER_ATTRIBUTE_IDS,
    INSPECTION_PROGRAM_UID,
    TEXTBOOKS_STAGE_UID,
    INSPECTION_FINDINGS_DATA_ELEMENTS,
} from '../../api/constants/dataElements.js'
import {
    userQuery,
    usersQuery,
    lastInspectionQuery,
    orgUnitsByIdsQuery,
    inspectionProgramMetadataQuery,
    actionPointProgramMetadataQuery,
    actionPointsQuery,
    actionPointStatusOptionSetQuery,
    textbooksEventsQuery,
    oldTextbooksQuery,
    resolveProgramStageId,
    resolveProgramStageDataElement,
    resolveDataElementId,
    findTrackedEntityInstance,
    ensureTrackerContext,
    createEnrollment,
    createTrackedEntityInstance,
    createEvent as createTrackerEvent,
    updateEvent as updateTrackerEvent,
    deleteTrackerEvent,
} from '../../api/tracker.js'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { Stepper } from '../../components/common/Stepper.jsx'
import { InspectionDetailsStep } from '../../components/inspection/InspectionDetailsStep.jsx'
import { ReviewStep } from '../../components/inspection/ReviewStep.jsx'
import { SchoolSelectionStep } from '../../components/inspection/SchoolSelectionStep.jsx'
import { SignaturesStep } from '../../components/inspection/SignaturesStep.jsx'
import {
    parseIntOrZero,
    gradeTotal,
    totalTextbooksAllGrades,
    computeTotals,
    convertFormValuesToInspectionData,
} from '../../utils/inspectionFormUtils.js'
import { useGrades } from '../../utils/useGrades.js'
import { normalizeDateValue } from '../../utils/validation.js'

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
    const {
        grades,
        setGrades,
        addGrade,
        setGradeOption,
        addSubject,
        setSubjectCourseOption,
        updateSubject,
        removeSubject,
        removeGrade,
    } = useGrades()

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

        // Textbooks are now stored in separate events, not in comments
        // No need to parse from comments anymore

        // SEATS contains total seats/desks, split evenly
        const totalSeatsDesks = getValue(
            INSPECTION_FINDINGS_DATA_ELEMENTS.SEATS
        )
        const seatsDesks = totalSeatsDesks ? Number(totalSeatsDesks) : 0

        return {
            numberOfClassrooms: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.CLASSROOMS
            ),
            numberOfChairs: seatsDesks
                ? String(Math.floor(seatsDesks / 2))
                : '',
            numberOfTables: seatsDesks ? String(Math.ceil(seatsDesks / 2)) : '',
            toiletsMale: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_MALE
            ),
            toiletsFemale: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_FEMALE
            ),
            toiletsUnisex: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_UNISEX
            ),
            numberOfFemaleStudents: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_STUDENTS
            ),
            numberOfMaleStudents: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_STUDENTS
            ),
            numberOfFemaleTeachers: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_TEACHERS
            ),
            numberOfMaleTeachers: getValue(
                INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_TEACHERS
            ),
            // grades are now fetched from separate textbook events, not from comments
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
                                        program: INSPECTION_PROGRAM_UID,
                                        programStage: TEXTBOOKS_STAGE_UID,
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
                        }
                        // Textbooks are now only loaded from separate textbook events
                        // If no textbook events are found, the form will start empty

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
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.SEATS,
                value: String(totalSeatsDesks || '0'),
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.CLASSROOMS,
                value: data.numberOfClassrooms || '0',
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_MALE,
                value: data.toiletsMale || '0',
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_FEMALE,
                value: data.toiletsFemale || '0',
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_UNISEX,
                value: data.toiletsUnisex || '0',
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_STUDENTS,
                value: data.numberOfFemaleStudents || '0',
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_STUDENTS,
                value: data.numberOfMaleStudents || '0',
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_TEACHERS,
                value: data.numberOfFemaleTeachers || '0',
            },
            {
                dataElement: INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_TEACHERS,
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

                        const todayDate = new Date().toISOString().split('T')[0] // YYYY-MM-DD format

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
                        console.error(
                            'Error creating/updating action point:',
                            err
                        )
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
                    // Evaluate params for engine.query() usage
                    const oldTextbooksQueryResolved = {
                        events: {
                            resource: oldTextbooksQuery.events.resource,
                            params: oldTextbooksQuery.events.params({
                                program: INSPECTION_PROGRAM_UID,
                                programStage: textbooksStageId,
                                enrollment: enrollmentToUse,
                                occurredAt: occurredAt.split('T')[0],
                            }),
                        },
                    }
                    const oldTextbooksData = await dataEngine.query(
                        oldTextbooksQueryResolved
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
                    const { totalLearners, totalTeachers } =
                        computeTotals(values)
                    const actionPoints = Array.isArray(values.actionPoints)
                        ? values.actionPoints
                        : []
                    const totalTextbooks = totalTextbooksAllGrades(grades)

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
                                    <InspectionDetailsStep
                                        form={form}
                                        values={values}
                                        organisationUnit={organisationUnit}
                                        grades={grades}
                                        setGrades={setGrades}
                                        gradeOptions={gradeOptions}
                                        courseOptions={courseOptions}
                                        actionPointStatusOptions={
                                            actionPointStatusOptions
                                        }
                                        totalLearners={totalLearners}
                                        totalTeachers={totalTeachers}
                                        totalTextbooksAllGrades={totalTextbooks}
                                        onBack={() => setStep(1)}
                                        onContinue={handleReview}
                                        gradeTotal={gradeTotal}
                                        addGrade={addGrade}
                                        setGradeOption={setGradeOption}
                                        addSubject={addSubject}
                                        setSubjectCourseOption={
                                            setSubjectCourseOption
                                        }
                                        updateSubject={updateSubject}
                                        removeSubject={removeSubject}
                                        removeGrade={removeGrade}
                                    />
                                </div>
                            </div>

                            {/* ========== STEP 3: Review ========== */}
                            <div
                                className={`step-container ${
                                    step === 3 ? 'active' : ''
                                }`}
                            >
                                <div className="section-card review-card">
                                    <ReviewStep
                                        organisationUnit={organisationUnit}
                                        values={values}
                                        grades={grades}
                                        gradeOptions={gradeOptions}
                                        courseOptions={courseOptions}
                                        totalTextbooksAllGrades={totalTextbooks}
                                        convertFormValuesToInspectionData={
                                            convertFormValuesToInspectionData
                                        }
                                        analyticsTab={analyticsTab}
                                        setAnalyticsTab={setAnalyticsTab}
                                        actionPointStatusOptions={
                                            actionPointStatusOptions
                                        }
                                        onBack={() => setStep(2)}
                                        onContinue={
                                            handleContinueToActionPoints
                                        }
                                    />
                                </div>
                            </div>

                            {/* ========== STEP 4: Action Points & Signatures ========== */}
                            <div
                                className={`step-container ${
                                    step === 4 ? 'active' : ''
                                }`}
                            >
                                <div className="section-card">
                                    <SignaturesStep
                                        submitted={submitted}
                                        submitting={submitting}
                                        values={values}
                                        grades={grades}
                                        gradeOptions={gradeOptions}
                                        courseOptions={courseOptions}
                                        actionPoints={actionPoints}
                                        actionPointStatusLabels={
                                            actionPointStatusLabels
                                        }
                                        onBack={() => setStep(3)}
                                        onSubmit={() =>
                                            handleFormSubmit(values)
                                        }
                                        onReset={resetAll}
                                    />
                                </div>
                            </div>
                        </div>
                    )
                }}
            </ReactFinalForm.Form>
        </LoadingErrorWrapper>
    )
}
