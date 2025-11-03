import React, { useState, useEffect } from 'react'
import { useDataQuery, useDataMutation } from '@dhis2/app-runtime'
import './InspectionForm.css'
import { validateTextInput, validateNumberInput, validateNoErrors } from '../utils/validation'
import SchoolSelector from '../components/SchoolSelector'
import { TabBar, Tab, Button, ButtonStrip, AlertBar, Modal, ModalTitle, ModalContent, ModalActions, InputField, TextAreaField, CircularLoader, CenteredContent, NoticeBox, Card, Help, Chip, Box } from '@dhis2/ui'
import ScheduledVisits from '../components/ScheduledVisits'
 
 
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
    numberOfSeats: '',
    numberOfTextbooks: '',
    numberOfClassrooms: '',
    toiletsTeachers: '',
    toiletsBoys: '',
    toiletsGirls: '',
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
 
    // ✅ Validate all numeric fields dynamically
    const numberFields = [
      ['numberOfSeats', 'Number of Seats'],
      ['numberOfTextbooks', 'Number of Textbooks'],
      ['numberOfClassrooms', 'Number of Classrooms'],
      ['toiletsTeachers', 'Toilets for Teachers'],
      ['toiletsBoys', 'Toilets for Boys'],
      ['toiletsGirls', 'Toilets for Girls'],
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
 
    if (!validateTextInput(formData.resourceCondition))
      e.resourceCondition = 'Resource Condition is required'
 
    setErrors(e)
    return validateNoErrors(e)
  }
 
  const formatData = data => ({
    events: [
      {
        program: 'UxK2o06ScIe',
        programStage: 'eJiBjm9Rl7E',
        orgUnit: data.orgUnit,
        eventDate: new Date(data.visitDate).toISOString().split('T')[0],
        status: 'COMPLETED',
        dataValues: [
          { dataElement: 'CwCO0onUS3i', value: data.numberOfSeats },
          { dataElement: 'USYxhF6H5FR', value: data.numberOfTextbooks },
          { dataElement: 'ya5SyA5hej4', value: data.numberOfClassrooms },
          { dataElement: 'I13NTyLrHBm', value: data.toiletsTeachers },
          { dataElement: 'QXcKg7GSr4e', value: data.toiletsBoys },
          { dataElement: 'OGmIo4kFUYr', value: data.toiletsGirls },
          { dataElement: 'I6aqhOJ2rDV', value: data.numberOfFemaleStudents },
          { dataElement: 'cHMygNmoXlN', value: data.numberOfMaleStudents },
          { dataElement: 'GeTJ7TuFmKX', value: data.numberOfFemaleTeachers },
          { dataElement: 'L5oQRCt1xPF', value: data.numberOfMaleTeachers },
          { dataElement: 'uH2ofT86Sbd', value: data.resourceCondition },
          { dataElement: 'jp4yPOLBL9V', value: data.comments },
        ],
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
              dataValues: [
                { dataElement: 'CwCO0onUS3i', value: formData.numberOfSeats },
                { dataElement: 'USYxhF6H5FR', value: formData.numberOfTextbooks },
                { dataElement: 'ya5SyA5hej4', value: formData.numberOfClassrooms },
                { dataElement: 'I13NTyLrHBm', value: formData.toiletsTeachers },
                { dataElement: 'QXcKg7GSr4e', value: formData.toiletsBoys },
                { dataElement: 'OGmIo4kFUYr', value: formData.toiletsGirls },
                { dataElement: 'I6aqhOJ2rDV', value: formData.numberOfFemaleStudents },
                { dataElement: 'cHMygNmoXlN', value: formData.numberOfMaleStudents },
                { dataElement: 'GeTJ7TuFmKX', value: formData.numberOfFemaleTeachers },
                { dataElement: 'L5oQRCt1xPF', value: formData.numberOfMaleTeachers },
                { dataElement: 'uH2ofT86Sbd', value: formData.resourceCondition },
                { dataElement: 'jp4yPOLBL9V', value: formData.comments },
              ],
            },
          ],
        }
 
        await updateEvent({ payload })
        setServerMessage('✅ Scheduled visit updated and marked as completed.')
      } else {
        // 🟩 Create a new event normally
        const payload = formatData(formData)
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
      numberOfSeats: '',
      numberOfTextbooks: '',
      numberOfClassrooms: '',
      toiletsTeachers: '',
      toiletsBoys: '',
      toiletsGirls: '',
      numberOfFemaleStudents: '',
      numberOfMaleStudents: '',
      numberOfFemaleTeachers: '',
      numberOfMaleTeachers: '',
      resourceCondition: '',
      comments: '',
    }))
  }
 
  if (userLoading) return (
    <CenteredContent>
      <CircularLoader />
    </CenteredContent>
  )
  
  if (userError) return (
    <CenteredContent>
      <NoticeBox error title="Error loading user">
        {userError.message}
      </NoticeBox>
    </CenteredContent>
  )
 
  // ...imports and state/hooks unchanged
 
  return (
    <div className="form-container">
      <h2>School Inspection</h2>
 
      {/* --- Top stepper (clickable) --- */}
      {/* --- Horizontal Step Progress --- */}
      <div className="steps">
        <div
          className={`step-wrapper ${step > 1 ? 'completed' : ''} ${step === 1 ? 'active' : ''} clickable`}
          onClick={() => setStep(1)}
        >
          <div className="step-badge">1</div>
          <div className="step-title">Select School</div>
        </div>
 
        <div
          className={`step-wrapper ${step > 2 ? 'completed' : ''} ${step === 2 ? 'active' : ''} ${organisationUnit ? 'clickable' : ''}`}
          onClick={() => organisationUnit && setStep(2)}
          style={{ pointerEvents: organisationUnit ? 'auto' : 'none', opacity: organisationUnit ? 1 : 0.5 }}
        >
          <div className="step-badge">2</div>
          <div className="step-title">Inspection Details</div>
        </div>
 
        <div
          className={`step-wrapper ${step > 3 ? 'completed' : ''} ${step === 3 ? 'active' : ''} ${step >= 3 ? 'clickable' : ''}`}
          onClick={() => step >= 3 && setStep(3)}
          style={{ pointerEvents: step >= 3 ? 'auto' : 'none', opacity: step >= 3 ? 1 : 0.5 }}
        >
          <div className="step-badge">3</div>
          <div className="step-title">Review & Confirm</div>
        </div>
 
        <div
          className={`step-wrapper ${step === 4 ? 'active' : ''}`}
          onClick={() => step === 4 && setStep(4)}
          style={{ pointerEvents: step === 4 ? 'auto' : 'none', opacity: step === 4 ? 1 : 0.5 }}
        >
          <div className="step-badge">4</div>
          <div className="step-title">Submitted</div>
        </div>
      </div>
 
 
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
 
            {/* --- INFO CARD (shared for both tabs, shown only when a school is selected) --- */}
            {organisationUnit && (
              <Card className="school-info-card" style={{ marginTop: '1rem' }}>
                <Box padding="16px">
                  <h4>{organisationUnit.name}</h4>
                  <p><strong>ID:</strong> {organisationUnit.id}</p>
                  {organisationUnit.path && <p><strong>Path:</strong> {organisationUnit.path}</p>}
                  {organisationUnit.level && <p><strong>Level:</strong> {organisationUnit.level}</p>}
                  <Box display="flex" alignItems="center" gap="8px" marginTop="8px">
                    <Chip>School details loaded successfully</Chip>
                  </Box>
                  <Button
                    primary
                    onClick={() => setStep(2)}
                    style={{ marginTop: '12px' }}
                  >
                    Continue to Step 2 →
                  </Button>
                </Box>
              </Card>
            )}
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
 
          {[
            ['numberOfSeats', 'Number of Seats'],
            ['numberOfTextbooks', 'Number of Textbooks'],
            ['numberOfClassrooms', 'Number of Classrooms'],
            ['toiletsTeachers', 'Toilets for Teachers'],
            ['toiletsBoys', 'Toilets for Boys'],
            ['toiletsGirls', 'Toilets for Girls'],
            ['numberOfFemaleStudents', 'Number of Female Students'],
            ['numberOfMaleStudents', 'Number of Male Students'],
            ['numberOfFemaleTeachers', 'Number of Female Teachers'],
            ['numberOfMaleTeachers', 'Number of Male Teachers'],
          ].map(([key, label]) => (
            <InputField
              key={key}
              label={label}
              type="number"
              min="0"
              value={formData[key]}
              onChange={({ value }) => setFormData({ ...formData, [key]: value })}
              error={!!errors[key]}
              validationText={errors[key]}
            />
          ))}
 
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
                Review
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
            <p><b>Seats:</b> {formData.numberOfSeats}</p>
            <p><b>Textbooks:</b> {formData.numberOfTextbooks}</p>
            <p><b>Toilets (T/B/G):</b> {formData.toiletsTeachers} / {formData.toiletsBoys} / {formData.toiletsGirls}</p>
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
                  numberOfSeats: '',
                  numberOfTextbooks: '',
                  numberOfClassrooms: '',
                  toiletsTeachers: '',
                  toiletsBoys: '',
                  toiletsGirls: '',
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
  )
 
 
}
 
 