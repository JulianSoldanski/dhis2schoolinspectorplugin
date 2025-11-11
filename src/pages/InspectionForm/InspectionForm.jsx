import { useDataQuery, useDataMutation, useAlert } from '@dhis2/app-runtime'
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
    SingleSelectField,
    SingleSelectOption,
    Card,
    Chip,
    Box,
    DataTable,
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
import React, { useState, useEffect, useRef } from 'react'
import {
    userQuery,
    createEventMutation,
    updateEventMutation,
    lastInspectionQuery,
    todayScheduledVisitsQuery,
    orgUnitsByIdsQuery,
} from '../../api/queries.js'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper.jsx'
import { Stepper } from '../../components/common/Stepper.jsx'
import SchoolSelector from '../../components/school/SchoolSelector.jsx'
import ScheduledVisits from '../../components/visits/ScheduledVisits.jsx'
import './InspectionForm.css'
// ===== DHIS2 Category Queries =====
const SCHOOL_LEVEL_CATEGORY_UID = 'azufLxOsLlA'
const COURSES_CATEGORY_UID = 'phgaHbFHtiJ'

// Query for SchoolLevel Category Options
const schoolLevelCategoryQuery = {
    levelOptions: {
        resource: `categories/${SCHOOL_LEVEL_CATEGORY_UID}`,
        params: {
            fields: 'categoryOptions[id,displayName]',
        },
    },
}

// Query for Courses Category Options
const coursesCategoryQuery = {
    courseOptions: {
        resource: `categories/${COURSES_CATEGORY_UID}`,
        params: {
            fields: 'categoryOptions[id,displayName]',
        },
    },
}

// Query for CategoryOptionCombos (to get UIDs for each level+course combination)
// Note: This fetches all categoryOptionCombos. In production, you should filter by
// categoryCombo.id:eq:YOUR_CATCOMBO_UID for better performance.
// To find your CategoryCombo UID: Maintenance → Category → Category Combination →
// Click on your "SchoolLevel+Courses" combination → Copy UID from URL
const categoryOptionCombosQuery = {
    combos: {
        resource: 'categoryOptionCombos',
        params: {
            // TODO: Replace with filter: 'categoryCombo.id:eq:YOUR_CATCOMBO_UID' for production
            fields: 'id,displayName,categoryOptions[id,displayName]',
            paging: false,
        },
    },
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
    const preFillAlert = useAlert('Form pre-filled with last inspection data', {
        success: true,
        duration: 4000,
    })
    const noDataAlert = useAlert('No previous inspection data found', {
        duration: 4000,
    })

    const formApiRef = useRef(null)
    const alertShownRef = useRef(null) // Track which alert was shown to prevent duplicates
    const [step, setStep] = useState(1)
    const [activeTab, setActiveTab] = useState('school')
    const [submitted, setSubmitted] = useState(false)

    const [organisationUnit, setOrganisationUnit] = useState(null)
    const [selectedScheduledEvent, setSelectedScheduledEvent] = useState(null)
    const [preFillStatus, setPreFillStatus] = useState(null) // 'found', 'not-found', or null
    // === Step control ===
    // use `step` state (declared above) to control the wizard; remove redundant currentStep

    // ===== Load Category Options from DHIS2 =====
    const { data: schoolLevelData, loading: loadingLevels } = useDataQuery(
        schoolLevelCategoryQuery
    )
    const { data: coursesData, loading: loadingCourses } =
        useDataQuery(coursesCategoryQuery)
    const { data: comboData, loading: loadingCombos } = useDataQuery(
        categoryOptionCombosQuery
    )

    // === Textbooks by Grade: grades -> subjects -> textbooks ===
    const [grades, setGrades] = useState([])

    // Helpers for textbooks breakdown
    const parseIntOrZero = (value) => Number.parseInt(value ?? '', 10) || 0
    const gradeTotal = (grade) =>
        (grade?.subjects || []).reduce(
            (sum, subject) => sum + parseIntOrZero(subject.textbooks),
            0
        )
    const totalTextbooksAllGrades = grades.reduce(
        (sum, g) => sum + gradeTotal(g),
        0
    )

    // Helper: Find the CategoryOptionCombo UID for a given level+course combination
    const findCategoryOptionComboUID = (levelOptionId, courseOptionId) => {
        if (!comboData?.combos?.categoryOptionCombos) {
            return null
        }

        const combo = comboData.combos.categoryOptionCombos.find((c) => {
            const optionIds = c.categoryOptions?.map((opt) => opt.id) || []
            return (
                optionIds.includes(levelOptionId) &&
                optionIds.includes(courseOptionId)
            )
        })

        return combo?.id
    }

    const addGrade = () =>
        setGrades((prev) => [
            ...prev,
            { id: Date.now() + Math.random(), levelOptionId: '', subjects: [] },
        ])

    const updateGradeLevel = (gradeIndex, levelOptionId) =>
        setGrades((prev) =>
            prev.map((g, i) => (i === gradeIndex ? { ...g, levelOptionId } : g))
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
                                  textbooks: '',
                              },
                          ],
                      }
                    : g
            )
        )

    const removeGrade = (gradeIndex) =>
        setGrades((prev) => prev.filter((_, i) => i !== gradeIndex))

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

    const {
        data: userData,
        loading: userLoading,
        error: userError,
    } = useDataQuery(userQuery)
    const [createEvent, { loading: creating }] =
        useDataMutation(createEventMutation)
    const [updateEvent, { loading: updating }] =
        useDataMutation(updateEventMutation)

    // Lazy query to fetch last inspection when school is selected
    const { refetch: fetchLastInspection } = useDataQuery(lastInspectionQuery, {
        lazy: true,
    })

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
            resourceCondition: getValue('uH2ofT86Sbd'),
            grades: parsedGrades,
        }
    }

    // Pre-fill form when school is selected
    const handleSchoolSelection = async (school, formApi) => {
        setOrganisationUnit(school)
        setPreFillStatus(null) // Reset status

        if (school?.id) {
            try {
                const result = await fetchLastInspection({ orgUnit: school.id })
                const events =
                    result?.events?.instances ||
                    result?.events?.events ||
                    result?.events ||
                    []

                if (events.length > 0) {
                    const lastEvent = events[0]
                    const parsedData = parseInspectionData(lastEvent)

                    if (parsedData && formApi) {
                        // Pre-fill form fields
                        Object.keys(parsedData).forEach((key) => {
                            if (key !== 'grades' && parsedData[key]) {
                                formApi.change(key, parsedData[key])
                            }
                        })

                        // Pre-fill grades/subjects/textbooks
                        if (parsedData.grades?.length > 0) {
                            setGrades(
                                parsedData.grades.map((g) => ({
                                    id: Date.now() + Math.random(),
                                    name: g.grade || g.name || '',
                                    subjects: (g.subjects || []).map((s) => ({
                                        id: Date.now() + Math.random(),
                                        name: s.name || '',
                                        textbooks: String(s.textbooks || ''),
                                    })),
                                }))
                            )
                        }

                        setPreFillStatus('found')
                    }
                } else {
                    // Clear form when no previous data found
                    if (formApi) {
                        // Clear all inspection-related fields
                        const fieldsToReset = [
                            'numberOfClassrooms',
                            'toiletsMale',
                            'toiletsFemale',
                            'toiletsUnisex',
                            'numberOfFemaleStudents',
                            'numberOfMaleStudents',
                            'numberOfFemaleTeachers',
                            'numberOfMaleTeachers',
                            'resourceCondition',
                        ]

                        fieldsToReset.forEach((field) => {
                            formApi.change(field, '')
                        })
                    }

                    // Clear grades/subjects data
                    setGrades([])

                    setPreFillStatus('not-found')
                }
            } catch (e) {
                console.error('Error fetching last inspection:', e)

                // Clear form on error as well
                if (formApi) {
                    const fieldsToReset = [
                        'numberOfClassrooms',
                        'toiletsMale',
                        'toiletsFemale',
                        'toiletsUnisex',
                        'numberOfFemaleStudents',
                        'numberOfMaleStudents',
                        'numberOfFemaleTeachers',
                        'numberOfMaleTeachers',
                        'resourceCondition',
                    ]

                    fieldsToReset.forEach((field) => {
                        formApi.change(field, '')
                    })
                }

                setGrades([])
                setPreFillStatus('not-found')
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
    const buildDataValues = (data, grades, totalSeatsDesks) => {
        // Base data values (non-disaggregated)
        const baseValues = [
            { dataElement: 'CwCO0onUS3i', value: String(totalSeatsDesks) },
            { dataElement: 'ya5SyA5hej4', value: data.numberOfClassrooms },
            { dataElement: 'QXcKg7GSr4e', value: data.toiletsMale },
            { dataElement: 'OGmIo4kFUYr', value: data.toiletsFemale },
            { dataElement: 'I13NTyLrHBm', value: data.toiletsUnisex },
            { dataElement: 'I6aqhOJ2rDV', value: data.numberOfFemaleStudents },
            { dataElement: 'cHMygNmoXlN', value: data.numberOfMaleStudents },
            { dataElement: 'GeTJ7TuFmKX', value: data.numberOfFemaleTeachers },
            { dataElement: 'L5oQRCt1xPF', value: data.numberOfMaleTeachers },
            { dataElement: 'uH2ofT86Sbd', value: data.resourceCondition },
        ]

        // Add comments if present (TODO: User needs to provide comments data element UID)
        /* if (data.comments && data.comments.trim()) {
      baseValues.push({
        dataElement: 'COMMENTS_DATA_ELEMENT_UID', // TODO: Replace with actual UID
        value: data.comments
      })
    }*/

        // Textbook values with CategoryOptionCombo UIDs (one per level+course combination)
        const textbookValues = []

        grades.forEach((grade) => {
            if (!grade.levelOptionId) {
                return
            } // Skip if no level selected

            grade.subjects.forEach((subject) => {
                if (!subject.courseOptionId || !subject.textbooks) {
                    return
                } // Skip incomplete entries

                // Find the UID for this SchoolLevel+Course combination
                const catOptionComboUID = findCategoryOptionComboUID(
                    grade.levelOptionId,
                    subject.courseOptionId
                )

                if (catOptionComboUID) {
                    textbookValues.push({
                        dataElement: 'j9exWEUEWcI', // SchoolbookCount data element
                        categoryOptionCombo: catOptionComboUID, // ← DHIS2 will disaggregate by this
                        value: String(subject.textbooks),
                    })
                } else {
                    console.warn(
                        `Could not find CategoryOptionCombo for level=${grade.levelOptionId}, course=${subject.courseOptionId}`
                    )
                }
            })
        })

        return [...baseValues, ...textbookValues]
    }

    const formatData = (data) => {
        const { totalSeatsDesks } = computeTotals(data)
        return {
            events: [
                {
                    program: 'UxK2o06ScIe',
                    programStage: 'eJiBjm9Rl7E',
                    orgUnit: data.orgUnit,
                    occurredAt: new Date(data.visitDate).toISOString(),
                    status: 'COMPLETED',
                    dataValues: buildDataValues(data, grades, totalSeatsDesks),
                },
            ],
        }
    }

    // ---- Step handlers ----
    const goNextFromStep1 = async () => {
        if (!organisationUnit) {
            return
        }

        // If preFillStatus is not set yet, fetch previous inspection data
        if (preFillStatus === null && formApiRef.current) {
            await handleSchoolSelection(organisationUnit, formApiRef.current)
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
        }
        setOrganisationUnit(school)
        // Set form values
        formApiRef.current.change('orgUnit', school.id)
        formApiRef.current.change('schoolName', school.name)
        // Remember the scheduled event for later update
        setSelectedScheduledEvent(visit)
        // Pre-fill form from last inspection
        await handleSchoolSelection(school, formApiRef.current)
        // Go directly to step 2
        setStep(2)
    }
    // Reset alert tracking when school changes
    useEffect(() => {
        alertShownRef.current = null
    }, [organisationUnit])

    // Show previous visit alert when entering step 2
    useEffect(() => {
        if (step === 2 && preFillStatus !== null) {
            const alertKey = `step-${step}-status-${preFillStatus}-org-${organisationUnit?.id}`

            // Only show alert if we haven't shown this specific combination before
            if (alertShownRef.current !== alertKey) {
                if (preFillStatus === 'found') {
                    preFillAlert.show()
                } else if (preFillStatus === 'not-found') {
                    noDataAlert.show()
                }
                alertShownRef.current = alertKey
            }
        }
    }, [step, preFillStatus, organisationUnit?.id, preFillAlert, noDataAlert])

    const handleReview = async () => {
        // RFF validation will handle field validation
        // Check if form is valid before proceeding
        if (formApiRef.current) {
            const state = formApiRef.current.getState()
            if (state.hasValidationErrors || state.hasSubmitErrors) {
                warningAlert.show()
                return
            }
        }
        setStep(3)
    }

    const handleFormSubmit = async (values) => {
        try {
            const { totalSeatsDesks } = computeTotals(values)

            if (selectedScheduledEvent) {
                // 🟦 Update existing scheduled event instead of creating a new one
                const payload = {
                    events: [
                        {
                            event: selectedScheduledEvent.event,
                            program: 'UxK2o06ScIe',
                            programStage: 'eJiBjm9Rl7E',
                            orgUnit: values.orgUnit,
                            occurredAt: new Date(
                                values.visitDate
                            ).toISOString(),
                            status: 'COMPLETED',
                            dataValues: buildDataValues(
                                values,
                                grades,
                                totalSeatsDesks
                            ),
                        },
                    ],
                }

                await updateEvent({ payload })
                console.log('Scheduled visit updated and marked as completed.')
                updateAlert.show()
                setSubmitted(true)
            } else {
                // 🟩 Create a new event normally
                const payload = formatData(values)
                await createEvent({ payload })
                console.log('New inspection submitted successfully.')
                successAlert.show()
                setSubmitted(true)
            }

            setSelectedScheduledEvent(null)
        } catch (err) {
            console.error(err)
            submissionErrorAlert.show()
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
        { label: 'Review & Submit', clickable: step >= 3 },
    ]

    const initialValues = {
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
        resourceCondition: '',
        comments: '',
    }

    return (
        <LoadingErrorWrapper
            loading={userLoading}
            error={userError}
            errorTitle="Error loading user"
        >
            <ReactFinalForm.Form
                onSubmit={handleFormSubmit}
                initialValues={initialValues}
                validate={validateWholeForm}
                subscription={{ submitting: true, values: true }}
            >
                {({ form, values }) => {
                    // Store form API reference
                    if (formApiRef.current !== form) {
                        formApiRef.current = form
                    }

                    // Compute totals from current form values
                    const { totalLearners, totalTeachers, totalSeatsDesks } =
                        computeTotals(values)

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
                                            Select school level and courses from
                                            predefined options
                                        </p>

                                        {(loadingLevels ||
                                            loadingCourses ||
                                            loadingCombos) && (
                                            <p
                                                style={{
                                                    fontStyle: 'italic',
                                                    color: '#888',
                                                }}
                                            >
                                                Loading category options...
                                            </p>
                                        )}

                                        <div className="textbooks-box">
                                            {grades.map((g, gi) => {
                                                // Find selected level name for display
                                                const selectedLevel =
                                                    schoolLevelData?.levelOptions?.categoryOptions?.find(
                                                        (opt) =>
                                                            opt.id ===
                                                            g.levelOptionId
                                                    )

                                                return (
                                                    <div
                                                        key={g.id}
                                                        className="grade-card"
                                                    >
                                                        {/* School Level Dropdown */}
                                                        <SingleSelectField
                                                            label="School Level"
                                                            selected={
                                                                g.levelOptionId
                                                            }
                                                            onChange={({
                                                                selected,
                                                            }) =>
                                                                updateGradeLevel(
                                                                    gi,
                                                                    selected
                                                                )
                                                            }
                                                            placeholder="Select school level..."
                                                        >
                                                            {schoolLevelData?.levelOptions?.categoryOptions?.map(
                                                                (opt) => (
                                                                    <SingleSelectOption
                                                                        key={
                                                                            opt.id
                                                                        }
                                                                        value={
                                                                            opt.id
                                                                        }
                                                                        label={
                                                                            opt.displayName
                                                                        }
                                                                    />
                                                                )
                                                            )}
                                                        </SingleSelectField>

                                                        {/* Remove Grade Button */}
                                                        <div className="grade-actions">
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
                                                                Remove School
                                                                Level
                                                            </Button>
                                                        </div>

                                                        {/* Courses Table */}
                                                        <div className="subjects-box">
                                                            <DataTable>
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
                                                                                    {/* Course Dropdown */}
                                                                                    <SingleSelectField
                                                                                        label="Course"
                                                                                        selected={
                                                                                            s.courseOptionId
                                                                                        }
                                                                                        onChange={({
                                                                                            selected,
                                                                                        }) =>
                                                                                            updateSubject(
                                                                                                {
                                                                                                    gradeIndex:
                                                                                                        gi,
                                                                                                    subjectIndex:
                                                                                                        si,
                                                                                                    field: 'courseOptionId',
                                                                                                    value: selected,
                                                                                                }
                                                                                            )
                                                                                        }
                                                                                        placeholder="Select course..."
                                                                                    >
                                                                                        {coursesData?.courseOptions?.categoryOptions?.map(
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
                                                                                                        opt.displayName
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
                                                                                    {/* Remove subject button */}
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
                                                                                        Remove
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
                                                            {selectedLevel?.displayName ||
                                                                'Level'}{' '}
                                                            Total:{' '}
                                                            {gradeTotal(g)}{' '}
                                                            textbooks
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

                                        {/* Textbooks total derived automatically */}

                                        <ReactFinalForm.Field
                                            name="resourceCondition"
                                            label="Resource Condition"
                                            component={InputFieldFF}
                                            validate={hasValue}
                                        />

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

                            {/* ========== STEP 3: Review & Submit / Success ========== */}
                            <div
                                className={`step-container ${
                                    step === 3 ? 'active' : ''
                                }`}
                            >
                                {!submitted ? (
                                    // Review and Submit view
                                    <Card className="section-card review-card">
                                        <Box className="box-padding-16">
                                            <h3 className="review-heading">
                                                Review inspection
                                            </h3>
                                            <Box className="modal-summary">
                                                <p>
                                                    <b>School:</b>{' '}
                                                    {values.schoolName}
                                                </p>
                                                <p>
                                                    <b>Inspector:</b>{' '}
                                                    {values.inspectorName}
                                                </p>
                                                <p>
                                                    <b>Date:</b>{' '}
                                                    {values.visitDate}
                                                </p>
                                                <hr />
                                                <p>
                                                    <b>Classrooms:</b>{' '}
                                                    {values.numberOfClassrooms}
                                                </p>
                                                <p>
                                                    <b>Chairs/Tables:</b>{' '}
                                                    {values.numberOfChairs} /{' '}
                                                    {values.numberOfTables}{' '}
                                                    (Total {totalSeatsDesks})
                                                </p>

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
                                                            // Find level name
                                                            const levelName =
                                                                schoolLevelData?.levelOptions?.categoryOptions?.find(
                                                                    (opt) =>
                                                                        opt.id ===
                                                                        grade.levelOptionId
                                                                )
                                                                    ?.displayName ||
                                                                'Unknown Level'

                                                            return (
                                                                <div
                                                                    key={
                                                                        grade.id
                                                                    }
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
                                                                        {
                                                                            levelName
                                                                        }
                                                                        :
                                                                    </p>
                                                                    {grade.subjects.map(
                                                                        (
                                                                            subject
                                                                        ) => {
                                                                            // Find course name
                                                                            const courseName =
                                                                                coursesData?.courseOptions?.categoryOptions?.find(
                                                                                    (
                                                                                        opt
                                                                                    ) =>
                                                                                        opt.id ===
                                                                                        subject.courseOptionId
                                                                                )
                                                                                    ?.displayName ||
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
                                                                                        courseName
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

                                                <p>
                                                    <b>Toilets (M/F/U):</b>{' '}
                                                    {values.toiletsMale} /{' '}
                                                    {values.toiletsFemale} /{' '}
                                                    {values.toiletsUnisex}
                                                </p>
                                                <p>
                                                    <b>Students (F/M):</b>{' '}
                                                    {
                                                        values.numberOfFemaleStudents
                                                    }{' '}
                                                    /{' '}
                                                    {
                                                        values.numberOfMaleStudents
                                                    }
                                                </p>
                                                <p>
                                                    <b>Teachers (F/M):</b>{' '}
                                                    {
                                                        values.numberOfFemaleTeachers
                                                    }{' '}
                                                    /{' '}
                                                    {
                                                        values.numberOfMaleTeachers
                                                    }
                                                </p>
                                                <p>
                                                    <b>Resource Condition:</b>{' '}
                                                    {values.resourceCondition}
                                                </p>
                                                <p>
                                                    <b>Comments:</b>{' '}
                                                    {values.comments || 'None'}
                                                </p>
                                            </Box>

                                            <Box className="box-margin-top-16">
                                                <ButtonStrip>
                                                    <Button
                                                        icon={
                                                            <IconArrowLeft24 />
                                                        }
                                                        onClick={() =>
                                                            setStep(2)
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
                                                        disabled={
                                                            creating || updating
                                                        }
                                                    >
                                                        {creating || updating
                                                            ? 'Submitting…'
                                                            : 'Confirm & Submit'}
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
