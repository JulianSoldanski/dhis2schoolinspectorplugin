import React, { useState, useEffect, useRef } from 'react'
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
  IconSave24,
  IconSync24
} from '@dhis2/ui'

import { useDataQuery, useDataMutation, useAlert } from '@dhis2/app-runtime'
import './InspectionForm.css'
import { validateTextInput, validateNumberInput, validateNoErrors } from '../../utils/validation'
import SchoolSelector from '../../components/school/SchoolSelector'
import ScheduledVisits from '../../components/visits/ScheduledVisits'
import { Stepper } from '../../components/common/Stepper'
import { LoadingErrorWrapper } from '../../components/common/LoadingErrorWrapper'
import { userQuery, createEventMutation, updateEventMutation, lastInspectionQuery, todayScheduledVisitsQuery, orgUnitsByIdsQuery } from '../../api/queries'
export function InspectionForm() {
  // Setup alerts
  const successAlert = useAlert('Inspection submitted successfully!', { success: true })
  const updateAlert = useAlert('Scheduled visit updated and marked as completed!', { success: true })
  const warningAlert = useAlert('Please fill in all required fields before continuing.', { warning: true })
  const errorAlert = useAlert('Error loading previous inspection data', { warning: true })
  const submissionErrorAlert = useAlert('Submission failed. Please try again.', { critical: true })
  const preFillAlert = useAlert('Form pre-filled with last inspection data')
  const noDataAlert = useAlert('No previous inspection data found')
  
  const formApiRef = useRef(null)
  const [step, setStep] = useState(1)
  const [activeTab, setActiveTab] = useState('school')
  const [submitted, setSubmitted] = useState(false)
 
  const [organisationUnit, setOrganisationUnit] = useState(null)
  const [selectedScheduledEvent, setSelectedScheduledEvent] = useState(null)
  const [preFillStatus, setPreFillStatus] = useState(null) // 'found', 'not-found', or null
  // === Step control ===
  // use `step` state (declared above) to control the wizard; remove redundant currentStep
 
  // === Textbooks by Grade: grades -> subjects -> textbooks ===
  const [grades, setGrades] = useState([])

  // Helpers for textbooks breakdown
  const parseIntOrZero = (value) => Number.parseInt(value ?? '', 10) || 0
  const gradeTotal = (grade) =>
    (grade?.subjects || []).reduce((sum, subject) => sum + parseIntOrZero(subject.textbooks), 0)
  const totalTextbooksAllGrades = grades.reduce((sum, g) => sum + gradeTotal(g), 0)

  const addGrade = () =>
    setGrades((prev) => [
      ...prev,
      { id: Date.now() + Math.random(), name: '', subjects: [] },
    ])

  const updateGradeName = (gradeIndex, name) =>
    setGrades((prev) => prev.map((g, i) => (i === gradeIndex ? { ...g, name } : g)))

  const addSubject = (gradeIndex) =>
    setGrades((prev) =>
      prev.map((g, i) =>
        i === gradeIndex
          ? {
              ...g,
              subjects: [
                ...g.subjects,
                { id: Date.now() + Math.random(), name: '', textbooks: '' },
              ],
            }
          : g
      )
    )

  const updateSubject = (gradeIndex, subjectIndex, field, value) =>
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
      parseIntOrZero(values.numberOfTables)
  })
 
 
  const { data: userData, loading: userLoading, error: userError } = useDataQuery(userQuery)
  const [createEvent, { loading: creating, error: createError }] = useDataMutation(createEventMutation)
  const [updateEvent, { loading: updating, error: updateError }] = useDataMutation(updateEventMutation)
  
  // Lazy query to fetch last inspection when school is selected
  const { refetch: fetchLastInspection } = useDataQuery(lastInspectionQuery, {
    lazy: true,
  })

  // Lazy query to fetch today's scheduled visits for current user
  const { data: todayVisitsData, refetch: fetchTodayVisits } = useDataQuery(todayScheduledVisitsQuery, {
    lazy: true,
  })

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
          const result = await fetchTodayVisits({ userId: userData.me.id })
          const events = result?.events?.events || []
          
          // Filter to only include events scheduled for today (client-side filter as backup)
          const today = new Date().toISOString().split('T')[0]
          const todayEvents = events.filter(event => {
            const eventDate = event.scheduledAt?.split('T')[0]
            return eventDate === today
          })
          
          if (todayEvents.length > 0) {
            // Get all org unit IDs
            const orgUnitIds = todayEvents.map(e => e.orgUnit)
            
            // Fetch all school names
            const orgResult = await fetchOrgUnits({ ids: orgUnitIds })
            const orgUnits = orgResult?.orgs?.organisationUnits || []
            
            // Create a map of orgUnit ID to name
            const orgUnitMap = {}
            orgUnits.forEach(org => {
              orgUnitMap[org.id] = org.name
            })
            
            // Map events with school names
            const visitsWithNames = todayEvents.map(visit => ({
              ...visit,
              schoolName: orgUnitMap[visit.orgUnit] || visit.orgUnit,
            }))
            
            setTodayScheduledVisits(visitsWithNames)
          } else {
            setTodayScheduledVisits([])
          }
        } catch (error) {
          console.error('Error fetching today\'s scheduled visits:', error)
        }
      }
    }
    
    checkTodayScheduledVisits()
  }, [userData, fetchTodayVisits, fetchOrgUnits])

  // Parse inspection event data into form values
  const parseInspectionData = (event) => {
    if (!event) return null

    const dataValues = event.dataValues || []
    const getValue = (dataElement) => {
      const dv = dataValues.find(d => d.dataElement === dataElement)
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
      numberOfChairs: seatsDesks ? String(Math.floor(seatsDesks / 2)) : '',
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
        const events = result?.events?.instances || result?.events?.events || result?.events || []
        
        if (events.length > 0) {
          const lastEvent = events[0]
          const parsedData = parseInspectionData(lastEvent)
          
          if (parsedData && formApi) {
            // Pre-fill form fields
            Object.keys(parsedData).forEach(key => {
              if (key !== 'grades' && parsedData[key]) {
                formApi.change(key, parsedData[key])
              }
            })
            
            // Pre-fill grades/subjects/textbooks
            if (parsedData.grades?.length > 0) {
              setGrades(parsedData.grades.map(g => ({
                id: Date.now() + Math.random(),
                name: g.grade || g.name || '',
                subjects: (g.subjects || []).map(s => ({
                  id: Date.now() + Math.random(),
                  name: s.name || '',
                  textbooks: String(s.textbooks || ''),
                })),
              })))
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
  const validateWholeForm = (values) => {
    const errors = {}
    // Add any cross-field validation here if needed
    return errors
  }
 
  // Build data values array, injecting textbooks total and JSON breakdown in comments
  const buildDataValues = (data, textbooksTotal, textbooksJson, totalSeatsDesks) => [
    { dataElement: 'CwCO0onUS3i', value: String(totalSeatsDesks) },
    { dataElement: 'USYxhF6H5FR', value: textbooksTotal },
    { dataElement: 'ya5SyA5hej4', value: data.numberOfClassrooms },
    { dataElement: 'QXcKg7GSr4e', value: data.toiletsMale },
    { dataElement: 'OGmIo4kFUYr', value: data.toiletsFemale },
    { dataElement: 'I13NTyLrHBm', value: data.toiletsUnisex },
    { dataElement: 'I6aqhOJ2rDV', value: data.numberOfFemaleStudents },
    { dataElement: 'cHMygNmoXlN', value: data.numberOfMaleStudents },
    { dataElement: 'GeTJ7TuFmKX', value: data.numberOfFemaleTeachers },
    { dataElement: 'L5oQRCt1xPF', value: data.numberOfMaleTeachers },
    { dataElement: 'uH2ofT86Sbd', value: data.resourceCondition },
    {
      dataElement: 'jp4yPOLBL9V',
      value: (data.comments || '').trim().length
        ? `${data.comments}\n\n[TextbookBreakdown] ${textbooksJson}`
        : `[TextbookBreakdown] ${textbooksJson}`,
    },
  ]
 
  const formatData = data => {
    const { totalSeatsDesks } = computeTotals(data)
    return {
      events: [
        {
          program: 'UxK2o06ScIe',
          programStage: 'eJiBjm9Rl7E',
          orgUnit: data.orgUnit,
          occurredAt: new Date(data.visitDate).toISOString(),
          status: 'COMPLETED',
          dataValues: buildDataValues(
            data,
            String(totalTextbooksAllGrades),
            JSON.stringify(
              grades.map((g) => ({
                grade: g.name,
                subjects: (g.subjects || []).map((s) => ({
                  name: s.name,
                  textbooks: parseIntOrZero(s.textbooks),
                })),
                total: gradeTotal(g),
              }))
            ),
            totalSeatsDesks
          ),
        },
      ],
    }
  }
 
  // ---- Step handlers ----
  const goNextFromStep1 = () => {
    if (!organisationUnit) return
    
    // Show alert based on pre-fill status when navigating to step 2
    if (preFillStatus === 'found') {
      preFillAlert.show()
    } else if (preFillStatus === 'not-found') {
      noDataAlert.show()
    }
    
    setStep(2)
  }

  // Handler for clicking the today's scheduled visit notice
  const handleTodayVisitClick = async (visit) => {
    if (!visit || !formApiRef.current) return
    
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
    
    // Show the pre-fill alert on step 2
    if (preFillStatus === 'found') {
      preFillAlert.show()
    } else if (preFillStatus === 'not-found') {
      noDataAlert.show()
    }
  }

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
      const textbooksTotal = String(totalTextbooksAllGrades)

      const textbooksJson = JSON.stringify(
        grades.map((g) => ({
          grade: g.name,
          subjects: (g.subjects || []).map((s) => ({
            name: s.name,
            textbooks: parseIntOrZero(s.textbooks),
          })),
          total: gradeTotal(g),
        }))
      )

      if (selectedScheduledEvent) {
        // 🟦 Update existing scheduled event instead of creating a new one
        const payload = {
          events: [
            {
              event: selectedScheduledEvent.event,
              program: 'UxK2o06ScIe',
              programStage: 'eJiBjm9Rl7E',
              orgUnit: values.orgUnit,
              occurredAt: new Date(values.visitDate).toISOString(),
              status: 'COMPLETED',
              dataValues: buildDataValues(
                values,
                textbooksTotal,
                textbooksJson,
                totalSeatsDesks
              ),
            },
          ],
        }

        await updateEvent({ payload })
        updateAlert.show()
        setSubmitted(true)
      } else {
        // 🟩 Create a new event normally
        const payload = formatData({ ...values, numberOfTextbooks: textbooksTotal })
        await createEvent({ payload })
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
        {({ handleSubmit, form, values }) => {
          // Store form API reference
          if (formApiRef.current !== form) {
            formApiRef.current = form
          }

          // Compute totals from current form values
          const { totalLearners, totalTeachers, totalToilets, totalSeatsDesks } = computeTotals(values)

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
                Hello <span className="scheduled-visits-header-name">{userData?.me?.displayName || 'Inspector'}</span>, below you can find your scheduled {todayScheduledVisits.length === 1 ? 'visit' : 'visits'} for today
              </h3>
            )}

            {/* Today's Scheduled Visits Notices */}
            {todayScheduledVisits.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                {todayScheduledVisits.map((visit) => (
                  <NoticeBox
                    key={visit.event}
                    title={visit.schoolName}
                    info
                    className="scheduled-visit-notice"
                  >
                    <div className="scheduled-visit-content">
                      <span className="scheduled-visit-school-name">Click the button to start the inspection for this scheduled visit.</span>
                      <Button
                        primary
                        small
                        icon={<IconArrowRight24 />}
                        onClick={() => handleTodayVisitClick(visit)}
                      >
                        Start Inspection
                      </Button>
                    </div>
                  </NoticeBox>
                ))}
                <p className="scheduled-visits-note">
                  <strong>Note:</strong> You can also select a different school using the tabs below if you prefer to start an inspection for another school.
                </p>
              </div>
            )}
 
            {/* Tabs for switching between school selection and scheduled visits */}
            <TabBar>
              <Tab
                selected={activeTab === 'school'}
                onClick={() => setActiveTab('school')}
              >
                Select School
              </Tab>
              <Tab
                selected={activeTab === 'scheduled'}
                onClick={() => setActiveTab('scheduled')}
              >
                Scheduled Visits
              </Tab>
            </TabBar>
 
            {/* --- TAB 1: School Selector --- */}
            {activeTab === 'school' && (
              <div className="tab-content">
                <SchoolSelector
                  selectedSchool={organisationUnit}
                  onSelectSchool={(school) => {
                    form.change('orgUnit', school.id)
                    form.change('schoolName', school.name)
                    handleSchoolSelection(school, form)
                  }}
                />
              </div>
            )}
 
            {/* --- TAB 2: Scheduled Visits --- */}
            {activeTab === 'scheduled' && (
              <div className="tab-content">
                <ScheduledVisits
                  onSelectScheduled={(event) => {
                    // prefer name from mapping or fall back to ID
                    const schoolName = event.orgUnitName || event.orgUnit
 
                    setOrganisationUnit({
                      id: event.orgUnit,
                      name: schoolName,
                    })

                    form.change('orgUnit', event.orgUnit)
                    form.change('schoolName', schoolName)
                    form.change('visitDate', event.scheduledAt?.split('T')[0] || '')
                     // Remember which event was selected
                    //setSelectedScheduledEvent(event.event)
                    setSelectedScheduledEvent(event)
                   
                  }}
                />
              </div>
            )}

            {/* --- Selected School and Continue Button --- */}
            {organisationUnit && (
              <Box className="selected-school-container">
                <Box className="selected-school-info">
                  <p>
                    Selected School: {organisationUnit.name}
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
      <div className={`step-container ${step === 2 ? 'active' : ''}`}>
        <Card className="section-card">
          <Box className="box-padding-16">
            <Box className="box-flex-row">
              <Chip>{values.schoolName || 'No school selected'}</Chip>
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
          <h4 className="sub-header">Student Enrollment</h4>
          <p className="muted-help">Current number of learners at the school</p>
          <div className="grid-2">
            <ReactFinalForm.Field
              name="numberOfMaleStudents"
              label="Male Students"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
            <ReactFinalForm.Field
              name="numberOfFemaleStudents"
              label="Female Students"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
          </div>
          <div className="total-banner banner-row">
            <span>Total Number of Learners:</span>
            <span className="banner-count-right">{totalLearners}</span>
          </div>

          {/* Teaching Staff */}
          <h4 className="sub-header">Teaching Staff</h4>
          <p className="muted-help">Number of active teachers at the school</p>
          <div className="grid-2">
            <ReactFinalForm.Field
              name="numberOfMaleTeachers"
              label="Male Teachers"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
            <ReactFinalForm.Field
              name="numberOfFemaleTeachers"
              label="Female Teachers"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
          </div>
          <div className="total-banner banner-row">
            <span>Total Number of Teachers:</span>
            <span className="banner-count-right">{totalTeachers}</span>
          </div>

          {/* School Resources */}
          <h4 className="sub-header">School Resources</h4>
          <p className="muted-help">Current physical resources available</p>
          <div className="grid-2">
            <ReactFinalForm.Field
              name="numberOfClassrooms"
              label="Number of Classrooms"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
            <ReactFinalForm.Field
              name="numberOfChairs"
              label="Number of Chairs"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
          </div>
          <div className="grid-2">
            <ReactFinalForm.Field
              name="numberOfTables"
              label="Number of Tables"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
          </div>
          <div className="grid-3">
            <ReactFinalForm.Field
              name="toiletsMale"
              label="Toilets (Male)"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
            <ReactFinalForm.Field
              name="toiletsFemale"
              label="Toilets (Female)"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
            <ReactFinalForm.Field
              name="toiletsUnisex"
              label="Toilets (Unisex)"
              component={InputFieldFF}
              type="number"
              min="0"
              validate={composeValidators(hasValue, number)}
            />
          </div>

          {/* === Textbooks by Grade === */}
          <h4 className="sub-header">Textbooks by Grade</h4>
          <p className="muted-help">Add grades and record textbook counts per subject</p>
          <div className="textbooks-box">
            {grades.map((g, gi) => (
              <div key={g.id} className="grade-card">
                <div className="grid-2">
                  <InputField
                    label="Grade"
                    placeholder="e.g., 1, 2, 3…"
                    value={g.name}
                    onChange={({ value }) => updateGradeName(gi, value)}
                  />
                </div>
                <div className="subjects-box">
                  <DataTable>
                    <DataTableBody>
                      {(g.subjects || []).map((s, si) => (
                        <DataTableRow key={s.id}>
                          <DataTableCell>
                            <InputField
                              label="Subject name (e.g., English, Math)"
                              value={s.name}
                              onChange={({ value }) => updateSubject(gi, si, 'name', value)}
                            />
                          </DataTableCell>
                          <DataTableCell>
                            <InputField
                              label="Textbooks"
                              type="number"
                              min="0"
                              value={s.textbooks}
                              onChange={({ value }) => updateSubject(gi, si, 'textbooks', value)}
                            />
                          </DataTableCell>
                        </DataTableRow>
                      ))}
                    </DataTableBody>
                  </DataTable>
                  <div className="subjects-footer-row">
                    <Button small icon={<IconAdd24 />} onClick={() => addSubject(gi)}>Add Subject</Button>
                  </div>
                </div>
                <div className="grade-total">Grade {g.name || '—'} Total: {gradeTotal(g)} textbooks</div>
              </div>
            ))}
            <div className="textbooks-footer-row">
              <Button small icon={<IconAdd24 />} onClick={addGrade}>Add Grade</Button>
            </div>
          </div>
          <div className="total-banner banner-row">
            <span>Total Textbooks Across All Grades:</span>
            <span className="banner-count-right">{totalTextbooksAllGrades} textbooks</span>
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
              <Button icon={<IconArrowLeft24 />} onClick={() => setStep(1)}>Back</Button>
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
      <div className={`step-container ${step === 3 ? 'active' : ''}`}>
        {!submitted ? (
          // Review and Submit view
          <Card className="section-card review-card">
            <Box className="box-padding-16">
              <h3 className="review-heading">Review inspection</h3>
              <Box className="modal-summary">
                <p><b>School:</b> {values.schoolName}</p>
                <p><b>Inspector:</b> {values.inspectorName}</p>
                <p><b>Date:</b> {values.visitDate}</p>
                <hr />
                <p><b>Classrooms:</b> {values.numberOfClassrooms}</p>
                <p><b>Chairs/Tables:</b> {values.numberOfChairs} / {values.numberOfTables} (Total {totalSeatsDesks})</p>
                <p><b>Textbooks:</b> {totalTextbooksAllGrades}</p>
                <p><b>Toilets (M/F/U):</b> {values.toiletsMale} / {values.toiletsFemale} / {values.toiletsUnisex}</p>
                <p><b>Students (F/M):</b> {values.numberOfFemaleStudents} / {values.numberOfMaleStudents}</p>
                <p><b>Teachers (F/M):</b> {values.numberOfFemaleTeachers} / {values.numberOfMaleTeachers}</p>
                <p><b>Resource Condition:</b> {values.resourceCondition}</p>
                <p><b>Comments:</b> {values.comments || 'None'}</p>
              </Box>

              <Box className="box-margin-top-16">
                <ButtonStrip>
                  <Button icon={<IconArrowLeft24 />} onClick={() => setStep(2)}>Back</Button>
                  <Button
                    primary
                    icon={<IconCheckmark24 />}
                    onClick={() => handleFormSubmit(values)}
                    disabled={creating || updating}
                  >
                    {creating || updating ? 'Submitting…' : 'Confirm & Submit'}
                  </Button>
                </ButtonStrip>
              </Box>
            </Box>
          </Card>
        ) : (
          // Success view
          <Card className="section-card success-card">
            <Box className="box-padding-16">
              <h3 className="submitted-heading">Submitted Successfully!</h3>
              
              <Box className="submitted-summary box-margin-top-16">
                <p><b>School:</b> {values.schoolName}</p>
                <p><b>Date:</b> {values.visitDate || '-'}</p>
                <p><b>Inspector:</b> {values.inspectorName}</p>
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
 
 