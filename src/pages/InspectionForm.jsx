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
  Divider,
  IconAdd24
} from '@dhis2/ui'

import { useDataQuery, useDataMutation, useAlerts } from '@dhis2/app-runtime'
import './InspectionForm.css'
import SchoolSelector from '../components/school/SchoolSelector'
import ScheduledVisits from '../components/visits/ScheduledVisits'
import { Stepper } from '../components/common/Stepper'
import { LoadingErrorWrapper } from '../components/common/LoadingErrorWrapper'
import { SchoolInfoCard } from '../components/school/SchoolInfoCard'
 
 
const userQuery = { me: { resource: 'me' } }
 
const createEventMutation = {
  resource: 'tracker',
  type: 'create',
  data: ({ payload }) => payload,
}
// const updateEventMutation = {
//   resource: 'tracker',
//   type: 'update',
//   id: ({ eventId }) => eventId,
//   data: ({ payload }) => payload,
// }
const updateEventMutation = {
  resource: 'tracker?importStrategy=UPDATE&async=false',
  type: 'create',  // POST
  data: ({ payload }) => payload,
}
 
export function InspectionForm() {
  const { show } = useAlerts()
  const formApiRef = useRef(null)
  const [step, setStep] = useState(1)
  const [activeTab, setActiveTab] = useState('school')
 
  const [organisationUnit, setOrganisationUnit] = useState(null)
  const [selectedScheduledEvent, setSelectedScheduledEvent] = useState(null)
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
 
 
  useEffect(() => {
    if (userData?.me?.displayName && formApiRef.current) {
      formApiRef.current.change('inspectorName', userData.me.displayName)
    }
  }, [userData])
 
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
          eventDate: new Date(data.visitDate).toISOString().split('T')[0],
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
    setStep(2)
  }

  const handleReview = async () => {
    // RFF validation will handle field validation
    // Check if form is valid before proceeding
    if (formApiRef.current) {
      const state = formApiRef.current.getState()
      if (state.hasValidationErrors || state.hasSubmitErrors) {
        show({ message: "Please fill in all required fields before continuing.", type: 'warning' })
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
        console.log('Scheduled visit updated and marked as completed.')
        console.log('show function:', show)
        if (typeof show === 'function') {
          show({ message: 'Scheduled visit updated and marked as completed.', type: 'success' })
        } else {
          console.error('show is not a function!', show)
        }
        setStep(4)
      } else {
        // 🟩 Create a new event normally
        const payload = formatData({ ...values, numberOfTextbooks: textbooksTotal })
        await createEvent({ payload })
        console.log('New inspection submitted successfully.')
        console.log('show function:', show)
        if (typeof show === 'function') {
          show({ message: 'New inspection submitted successfully.', type: 'success' })
        } else {
          console.error('show is not a function!', show)
        }
        setStep(4)
      }

      setSelectedScheduledEvent(null)
    } catch (err) {
      console.error(err)
      console.log(`Submission failed: ${err.message}`)
      if (typeof show === 'function') {
        show({ message: `Submission failed: ${err.message}`, type: 'critical' })
      } else {
        console.error('show is not a function!', show)
      }
    }
  }
 
 
 
  const resetAll = () => {
    setOrganisationUnit(null)
    setStep(1)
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
    { label: 'Review & Confirm', clickable: step >= 3 },
    { label: 'Submitted', clickable: step === 4 },
  ]

  const initialValues = {
    orgUnit: '',
    schoolName: '',
    inspectorName: userData?.me?.displayName || '',
    visitDate: '',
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
          <div className="section-card">
            <h3>Select School or Scheduled Visit</h3>
 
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
              <div style={{ marginTop: '1rem' }}>
                <SchoolSelector
                  selectedSchool={organisationUnit}
                  onSelectSchool={(school) => {
                    setOrganisationUnit(school)
                    form.change('orgUnit', school.id)
                    form.change('schoolName', school.name)
                  }}
                />
              </div>
            )}
 
            {/* --- TAB 2: Scheduled Visits --- */}
            {activeTab === 'scheduled' && (
              <div style={{ marginTop: '1rem' }}>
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

            {/* --- School Info Card --- */}
            <SchoolInfoCard 
              school={organisationUnit}
              onContinue={() => setStep(2)}
              continueButtonLabel="Continue to Step 2 →"
            />
          </div>
        </div>
      )}
 
 
 
      {/* ========== STEP 2: Inspection details ========== */}
      <div className={`step-container ${step === 2 ? 'active' : ''}`}>
        <Card className="section-card">
          <Box padding="16px">
            <Box display="flex" alignItems="center" gap="8px" marginBottom="16px">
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
 
          <div className="actions-row" style={{ marginTop: '1rem' }}>
            <ButtonStrip>
              <Button onClick={() => setStep(1)}>Back</Button>
              <Button
                primary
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
 
      {/* ========== STEP 3: Review & confirm ========== */}
      <div className={`step-container ${step === 3 ? 'active' : ''}`}>
        <Card className="section-card review-card">
          <Box padding="16px">
            <h3 style={{ marginTop: 0 }}>Review inspection</h3>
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
 
          <Box marginTop="16px">
            <ButtonStrip>
              <Button onClick={() => setStep(2)}>Back</Button>
              <Button
                primary
                onClick={() => handleFormSubmit(values)}
                disabled={creating || updating}
              >
                {creating || updating ? 'Submitting…' : 'Confirm & Submit'}
              </Button>
            </ButtonStrip>
          </Box>
 
          </Box>
        </Card>
      </div>
 
      {/* ========== STEP 4: Success ========== */}
      <div className={`step-container ${step === 4 ? 'active' : ''}`}>
        <Card className="section-card success-card">
          <Box padding="16px">
            <h3 style={{ marginTop: 0 }}>Submitted</h3>
            
            <Box className="submitted-summary" marginTop="16px">
              <p><b>School:</b> {values.schoolName}</p>
              <p><b>Date:</b> {values.visitDate || '-'}</p>
              <p><b>Inspector:</b> {values.inspectorName}</p>
            </Box>
            <Box marginTop="16px">
            <Button
              primary
              onClick={resetAll}
            >
              Start new inspection
            </Button>
          </Box>
          </Box>
        </Card>
      </div>
    </div>
          )
        }}
      </ReactFinalForm.Form>
    </LoadingErrorWrapper>
  )
}
 
 