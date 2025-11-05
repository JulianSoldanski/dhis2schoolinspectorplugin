import React, { useState, useEffect } from 'react'
import { useDataQuery, useDataMutation } from '@dhis2/app-runtime'
import './InspectionForm.css'
import { validateTextInput, validateNumberInput, validateNoErrors } from '../utils/validation'
import SchoolSelector from '../components/school/SchoolSelector'
import { TabBar, Tab, Button, ButtonStrip, AlertBar, Modal, ModalTitle, ModalContent, ModalActions, InputField, TextAreaField, Card, Chip, Box, DataTable, DataTableBody, DataTableRow, DataTableCell, Divider, IconAdd24 } from '@dhis2/ui'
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
  const [step, setStep] = useState(1)
  const [activeTab, setActiveTab] = useState('school')
 
  const [formData, setFormData] = useState({
    orgUnit: '',
    schoolName: '',
    inspectorName: '',
    visitDate: '',
    numberOfChairs: '',
    numberOfTables: '',
    numberOfTextbooks: '',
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
  })
 
  const [organisationUnit, setOrganisationUnit] = useState(null)
  const [selectedScheduledEvent, setSelectedScheduledEvent] = useState(null)
  const [errors, setErrors] = useState({})
  const [serverMessage, setServerMessage] = useState(null)
  const [popupMessage, setPopupMessage] = useState(null)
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

  // Totals for learners/teachers/toilets
  const totalLearners =
    parseIntOrZero(formData.numberOfMaleStudents) +
    parseIntOrZero(formData.numberOfFemaleStudents)
  const totalTeachers =
    parseIntOrZero(formData.numberOfMaleTeachers) +
    parseIntOrZero(formData.numberOfFemaleTeachers)
  const totalToilets =
    parseIntOrZero(formData.toiletsMale) +
    parseIntOrZero(formData.toiletsFemale) +
    parseIntOrZero(formData.toiletsUnisex)

  const totalSeatsDesks =
    parseIntOrZero(formData.numberOfChairs) +
    parseIntOrZero(formData.numberOfTables)
 
 
  const { data: userData, loading: userLoading, error: userError } = useDataQuery(userQuery)
  const [createEvent, { loading: creating, error: createError }] = useDataMutation(createEventMutation)
  const [updateEvent, { loading: updating, error: updateError }] = useDataMutation(updateEventMutation)
 
 
  useEffect(() => {
    if (userData?.me?.displayName) {
      setFormData(prev => ({ ...prev, inspectorName: userData.me.displayName }))
    }
  }, [userData])
 
  // const validateForm = () => {
  //   const e = {}
  //   if (!validateTextInput(formData.inspectorName)) e.inspectorName = 'Inspector Name is required'
  //   if (!formData.visitDate) e.visitDate = 'Visit Date is required'
  //   if (!validateNumberInput(formData.numberOfSeats)) e.numberOfSeats = 'Number of Seats required'
  //   if (!validateNumberInput(formData.numberOfTextbooks)) e.numberOfTextbooks = 'Number of Textbooks required'
  //   if (!validateNumberInput(formData.numberOfClassrooms)) e.numberOfClassrooms = 'Number of Classrooms required'
  //   if (!validateNumberInput(formData.toiletsTeachers)) e.toiletsTeachers = 'Toilets for Teachers required'
  //   if (!validateNumberInput(formData.toiletsBoys)) e.toiletsBoys = 'Toilets for Boys required'
  //   if (!validateNumberInput(formData.toiletsGirls)) e.toiletsGirls = 'Toilets for Girls required'
  //   if (!validateTextInput(formData.resourceCondition)) e.resourceCondition = 'Resource Condition required'
  //   setErrors(e)
  //   return Object.keys(e).length === 0
  // }
  const validateForm = () => {
    const e = {}
 
    if (!validateTextInput(formData.inspectorName))
      e.inspectorName = 'Inspector Name is required'
 
    if (!formData.visitDate)
      e.visitDate = 'Visit Date is required'
 
    // ✅ Validate all numeric fields dynamically (textbooks derived from breakdown)
    const numberFields = [
      ['numberOfChairs', 'Number of Chairs'],
      ['numberOfTables', 'Number of Tables'],
      ['numberOfClassrooms', 'Number of Classrooms'],
      ['toiletsMale', 'Toilets (Male)'],
      ['toiletsFemale', 'Toilets (Female)'],
      ['toiletsUnisex', 'Toilets (Unisex)'],
      ['numberOfFemaleStudents', 'Number of Female Students'],
      ['numberOfMaleStudents', 'Number of Male Students'],
      ['numberOfFemaleTeachers', 'Number of Female Teachers'],
      ['numberOfMaleTeachers', 'Number of Male Teachers'],
    ]
 
    numberFields.forEach(([key, label]) => {
      if (!validateNumberInput(formData[key])) {
        e[key] = `${label} is required`
      }
    })
 
    // Textbooks total is derived from breakdown; no manual requirement
 
    if (!validateTextInput(formData.resourceCondition))
      e.resourceCondition = 'Resource Condition is required'
 
    setErrors(e)
    return validateNoErrors(e)
  }
 
  // Build data values array, injecting textbooks total and JSON breakdown in comments
  const buildDataValues = (data, textbooksTotal, textbooksJson) => [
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
 
  const formatData = data => ({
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
          )
        ),
      },
    ],
  })
 
  // ---- Step handlers ----
  const goNextFromStep1 = () => {
    if (!organisationUnit) return
    setStep(2)
  }
 
  const handleReview = e => {
    e.preventDefault()
    if (!validateForm()) return
    setStep(3)
  }
 
  // const handleSubmit = async () => {
  //   const payload = formatData(formData)
  //   try {
  //     await mutateEvent({ payload })
  //     setServerMessage('✅ Inspection submitted successfully.')
  //     setStep(4)
  //   } catch (err) {
  //     setServerMessage(`❌ Submission failed: ${err.message}`)
  //     setStep(4)
  //   }
  // }
 
  const handleSubmit = async () => {
    try {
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
              orgUnit: formData.orgUnit,
              occurredAt: new Date(formData.visitDate).toISOString(),
              status: 'COMPLETED',
              dataValues: buildDataValues(
                formData,
                textbooksTotal,
                textbooksJson
              ),
            },
          ],
        }
 
        await updateEvent({ payload })
        setServerMessage('✅ Scheduled visit updated and marked as completed.')
      } else {
        // 🟩 Create a new event normally
        const payload = formatData({ ...formData, numberOfTextbooks: textbooksTotal })
        await createEvent({ payload })
        setServerMessage('✅ New inspection submitted successfully.')
      }
 
      setStep(4)
      setSelectedScheduledEvent(null)
    } catch (err) {
      console.error(err)
      setServerMessage(`❌ Submission failed: ${err.message}`)
      setStep(4)
    }
  }
 
 
 
  const resetAll = () => {
    setOrganisationUnit(null)
    setErrors({})
    setServerMessage(null)
    setStep(1)
    setFormData(prev => ({
      ...prev,
      orgUnit: '',
      schoolName: '',
      visitDate: '',
      numberOfChairs: '',
      numberOfTables: '',
      numberOfTextbooks: '',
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
    }))
  }

  // Define stepper configuration
  const stepperSteps = [
    { label: 'Select School', clickable: true },
    { label: 'Inspection Details', clickable: !!organisationUnit },
    { label: 'Review & Confirm', clickable: step >= 3 },
    { label: 'Submitted', clickable: step === 4 },
  ]

  return (
    <LoadingErrorWrapper 
      loading={userLoading} 
      error={userError}
      errorTitle="Error loading user"
    >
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
                    setFormData(prev => ({
                      ...prev,
                      orgUnit: school.id,
                      schoolName: school.name,
                    }))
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
 
                    setFormData(prev => ({
                      ...prev,
                      orgUnit: event.orgUnit,
                      schoolName: schoolName,
                      visitDate: event.scheduledAt?.split('T')[0] || '',
                    }))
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
              <Chip>{formData.schoolName || 'No school selected'}</Chip>
            </Box>
 
          {/* Top meta */}
          <InputField
            label="Inspector Name"
            value={formData.inspectorName}
            disabled
            error={!!errors.inspectorName}
            validationText={errors.inspectorName}
          />
          <InputField
            label="Visit Date"
            type="date"
            value={formData.visitDate}
            onChange={({ value }) => setFormData({ ...formData, visitDate: value })}
            error={!!errors.visitDate}
            validationText={errors.visitDate}
          />
 
          {/* Student Enrollment */}
          <h4 className="sub-header">Student Enrollment</h4>
          <p className="muted-help">Current number of learners at the school</p>
          <div className="grid-2">
            <InputField
              label="Male Students"
              type="number"
              min="0"
              value={formData.numberOfMaleStudents}
              onChange={({ value }) => setFormData({ ...formData, numberOfMaleStudents: value })}
              error={!!errors.numberOfMaleStudents}
              validationText={errors.numberOfMaleStudents}
            />
            <InputField
              label="Female Students"
              type="number"
              min="0"
              value={formData.numberOfFemaleStudents}
              onChange={({ value }) => setFormData({ ...formData, numberOfFemaleStudents: value })}
              error={!!errors.numberOfFemaleStudents}
              validationText={errors.numberOfFemaleStudents}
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
            <InputField
              label="Male Teachers"
              type="number"
              min="0"
              value={formData.numberOfMaleTeachers}
              onChange={({ value }) => setFormData({ ...formData, numberOfMaleTeachers: value })}
              error={!!errors.numberOfMaleTeachers}
              validationText={errors.numberOfMaleTeachers}
            />
            <InputField
              label="Female Teachers"
              type="number"
              min="0"
              value={formData.numberOfFemaleTeachers}
              onChange={({ value }) => setFormData({ ...formData, numberOfFemaleTeachers: value })}
              error={!!errors.numberOfFemaleTeachers}
              validationText={errors.numberOfFemaleTeachers}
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
            <InputField
              label="Number of Classrooms"
              type="number"
              min="0"
              value={formData.numberOfClassrooms}
              onChange={({ value }) => setFormData({ ...formData, numberOfClassrooms: value })}
              error={!!errors.numberOfClassrooms}
              validationText={errors.numberOfClassrooms}
            />
            <InputField
              label="Number of Chairs"
              type="number"
              min="0"
              value={formData.numberOfChairs}
              onChange={({ value }) => setFormData({ ...formData, numberOfChairs: value })}
              error={!!errors.numberOfChairs}
              validationText={errors.numberOfChairs}
            />
          </div>
          <div className="grid-2">
            <InputField
              label="Number of Tables"
              type="number"
              min="0"
              value={formData.numberOfTables}
              onChange={({ value }) => setFormData({ ...formData, numberOfTables: value })}
              error={!!errors.numberOfTables}
              validationText={errors.numberOfTables}
            />
          </div>
          <div className="grid-3">
            <InputField
              label="Toilets (Male)"
              type="number"
              min="0"
              value={formData.toiletsMale}
              onChange={({ value }) => setFormData({ ...formData, toiletsMale: value })}
              error={!!errors.toiletsMale}
              validationText={errors.toiletsMale}
            />
            <InputField
              label="Toilets (Female)"
              type="number"
              min="0"
              value={formData.toiletsFemale}
              onChange={({ value }) => setFormData({ ...formData, toiletsFemale: value })}
              error={!!errors.toiletsFemale}
              validationText={errors.toiletsFemale}
            />
            <InputField
              label="Toilets (Unisex)"
              type="number"
              min="0"
              value={formData.toiletsUnisex}
              onChange={({ value }) => setFormData({ ...formData, toiletsUnisex: value })}
              error={!!errors.toiletsUnisex}
              validationText={errors.toiletsUnisex}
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
 
          <InputField
            label="Resource Condition"
            value={formData.resourceCondition}
            onChange={({ value }) => setFormData({ ...formData, resourceCondition: value })}
            error={!!errors.resourceCondition}
            validationText={errors.resourceCondition}
          />
 
          <TextAreaField
            label="Comments"
            value={formData.comments}
            onChange={({ value }) => setFormData({ ...formData, comments: value })}
            rows={4}
          />
 
          <div className="actions-row" style={{ marginTop: '1rem' }}>
            <ButtonStrip>
              <Button onClick={() => setStep(1)}>Back</Button>
              <Button
                primary
                onClick={() => {
                  if (!validateForm()) {
                    setPopupMessage("⚠️ Please fill in all required fields before continuing.")
                    return
                  }
                  setStep(3)
                }}
                disabled={!organisationUnit}
              >
                Continue to Action Points
              </Button>
            </ButtonStrip>
          </div>
 
          {popupMessage && (
            <Modal small onClose={() => setPopupMessage(null)}>
              <ModalTitle>Validation Error</ModalTitle>
              <ModalContent>
                {popupMessage}
              </ModalContent>
              <ModalActions>
                <Button primary onClick={() => setPopupMessage(null)}>
                  OK
                </Button>
              </ModalActions>
            </Modal>
          )}
          </Box>
        </Card>
      </div>
 
      {/* ========== STEP 3: Review & confirm ========== */}
      <div className={`step-container ${step === 3 ? 'active' : ''}`}>
        <Card className="section-card review-card">
          <Box padding="16px">
            <h3 style={{ marginTop: 0 }}>Review inspection</h3>
            <Box className="modal-summary">
            <p><b>School:</b> {formData.schoolName}</p>
            <p><b>Inspector:</b> {formData.inspectorName}</p>
            <p><b>Date:</b> {formData.visitDate}</p>
            <hr />
            <p><b>Classrooms:</b> {formData.numberOfClassrooms}</p>
            <p><b>Chairs/Tables:</b> {formData.numberOfChairs} / {formData.numberOfTables} (Total {totalSeatsDesks})</p>
            <p><b>Textbooks:</b> {totalTextbooksAllGrades}</p>
            <p><b>Toilets (M/F/U):</b> {formData.toiletsMale} / {formData.toiletsFemale} / {formData.toiletsUnisex}</p>
            <p><b>Students (F/M):</b> {formData.numberOfFemaleStudents} / {formData.numberOfMaleStudents}</p>
            <p><b>Teachers (F/M):</b> {formData.numberOfFemaleTeachers} / {formData.numberOfMaleTeachers}</p>
            <p><b>Resource Condition:</b> {formData.resourceCondition}</p>
            <p><b>Comments:</b> {formData.comments || 'None'}</p>
          </Box>
 
          <Box marginTop="16px">
            <ButtonStrip>
              <Button onClick={() => setStep(2)}>Back</Button>
              <Button
                primary
                onClick={handleSubmit}
                disabled={creating || updating}
              >
                {creating || updating ? 'Submitting…' : 'Confirm & Submit'}
              </Button>
            </ButtonStrip>
          </Box>
 
          {(createError || updateError) && (
            <div style={{ marginTop: '12px' }}>
              <AlertBar critical>
                Error: {(createError || updateError).message}
              </AlertBar>
            </div>
          )}
          </Box>
        </Card>
      </div>
 
      {/* ========== STEP 4: Success ========== */}
      <div className={`step-container ${step === 4 ? 'active' : ''}`}>
        <Card className="section-card success-card">
          <Box padding="16px">
            <h3 style={{ marginTop: 0 }}>Submitted</h3>
            
            <AlertBar success>
              {serverMessage || '✅ Inspection submitted successfully.'}
            </AlertBar>
            
            <Box className="submitted-summary" marginTop="16px">
              <p><b>School:</b> {formData.schoolName}</p>
              <p><b>Date:</b> {formData.visitDate || '-'}</p>
              <p><b>Inspector:</b> {formData.inspectorName}</p>
            </Box>
            <Box marginTop="16px">
            <Button
              primary
              onClick={() => {
                // reset state for a new inspection
                setOrganisationUnit(null)
                setErrors({})
                setServerMessage(null)
                setFormData(prev => ({
                  ...prev,
                  orgUnit: '',
                  schoolName: '',
                  visitDate: '',
                  numberOfChairs: '',
                  numberOfTables: '',
                  numberOfTextbooks: '',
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
                }))
                setStep(1)
              }}
            >
              Start new inspection
            </Button>
          </Box>
          </Box>
        </Card>
      </div>
    </div>
    </LoadingErrorWrapper>
  )
}
 
 