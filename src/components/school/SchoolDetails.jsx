import React, { useState } from 'react'
import {
  Card,
  Box,
  DataTable,
  DataTableBody,
  DataTableRow,
  DataTableCell,
  Tag,
  Button,
  Divider,
  IconCross24,
  AlertBar,
  InputField,
} from '@dhis2/ui'
import { validateDateInput, validatePerformanceScore } from '../../utils/validation.js'

// === Map of data element IDs to readable names ===
const DATA_ELEMENT_NAMES = {
  CwCO0onUS3i: 'Number of Seats',
  USYxhF6H5FR: 'Number of Textbooks',
  ya5SyA5hej4: 'Number of Classrooms',
  I13NTyLrHBm: 'Toilets (Teachers)',
  QXcKg7GSr4e: 'Toilets (Boys)',
  OGmIo4kFUYr: 'Toilets (Girls)',
  I6aqhOJ2rDV: 'Female Students',
  cHMygNmoXlN: 'Male Students',
  GeTJ7TuFmKX: 'Female Teachers',
  L5oQRCt1xPF: 'Male Teachers',
  uH2ofT86Sbd: 'Resource Condition',
  jp4yPOLBL9V: 'Comments',
}

export function SchoolDetails({
  selectedSchool,
  setSelectedSchool,
  scheduleVisit,
  scheduling,
  scheduleError,
}) {
  const [nextVisitDate, setNextVisitDate] = useState('')
  const [feedbackMessage, setFeedbackMessage] = useState('')

  if (!selectedSchool) return null

  // === Helper: interpret performance score ===
  const renderPerformanceTag = (scoreValue) => {
    if (!validatePerformanceScore(scoreValue)) return <span>—</span>
    const score = Number(scoreValue)
    if (score <= 3) return <Tag negative>Critical</Tag>
    if (score <= 6) return <Tag warning>Needs Attention</Tag>
    return <Tag positive>Good</Tag>
  }

  // === Handler for scheduling a visit ===
  const handleSchedule = async () => {
    if (!validateDateInput(nextVisitDate)) {
      setFeedbackMessage(
        'Please enter a valid date in format YYYY-MM-DD (no past dates).'
      )
      return
    }

    try {
      await scheduleVisit({
        schoolId: selectedSchool.id,
        date: nextVisitDate,
      })

      // ✅ Reset input and show confirmation
      setNextVisitDate('')
      setFeedbackMessage('✅ Visit successfully scheduled!')

      // ✅ auto-clear success message after 5s
      setTimeout(() => setFeedbackMessage(''), 5000)
    } catch (e) {
      console.error(e)
      setFeedbackMessage('Failed to schedule visit. Please try again.')
    }
  }

  return (
    <Card className="details-panel">
      <Box padding="12px">
        {/* === Header === */}
        <Box position="relative" marginBottom="8px">
          <h3 style={{ margin: 0, paddingRight: '28px' }}>
            {selectedSchool.name}
          </h3>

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

        {/* === Overview data table === */}
        <DataTable>
          <DataTableBody>
            <DataTableRow>
              <DataTableCell>Last Visit</DataTableCell>
              <DataTableCell>{selectedSchool.lastVisit || 'Never'}</DataTableCell>
            </DataTableRow>
            <DataTableRow>
              <DataTableCell>Performance</DataTableCell>
              <DataTableCell>{renderPerformanceTag(selectedSchool.performance)}</DataTableCell>
            </DataTableRow>
            <DataTableRow>
              <DataTableCell>School Created</DataTableCell>
              <DataTableCell>{selectedSchool.createdDate}</DataTableCell>
            </DataTableRow>
          </DataTableBody>
        </DataTable>

        {/* === Last inspection details === */}
        <Divider margin="12px 0" />
        <h4>Last Inspection Details</h4>

        {!selectedSchool.lastEvent?.length ? (
          <p>No inspection data available.</p>
        ) : (
          <DataTable>
            <DataTableBody>
              {selectedSchool.lastEvent.map((dv, i) => (
                <DataTableRow key={i}>
                  <DataTableCell style={{ fontWeight: 600 }}>
                    {DATA_ELEMENT_NAMES[dv.dataElement] || dv.dataElement}
                  </DataTableCell>
                  <DataTableCell>{dv.value || '—'}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        )}

        {/* === Plan new visit === */}
        <Divider margin="12px 0" />
        <h4>Plan a Visit</h4>

        <Box display="flex" flexDirection="column" gap="12px" marginBottom="12px">
          <InputField
            label="Next Visit"
            type="date"
            value={nextVisitDate}
            onChange={({ value }) => {
              setNextVisitDate(value)
              setFeedbackMessage('')
            }}
            error={feedbackMessage && !feedbackMessage.includes('successfully')}
          />

          {/* Inline validation or success message */}
          {feedbackMessage && (
            <AlertBar 
              success={feedbackMessage.includes('successfully')}
              warning={!feedbackMessage.includes('successfully')}
            >
              {feedbackMessage}
            </AlertBar>
          )}
          {scheduleError && (
            <AlertBar critical>
              {scheduleError.message}
            </AlertBar>
          )}
        </Box>

        <Box marginTop="16px" display="flex" justifyContent="flex-end">
          <Button primary disabled={scheduling} onClick={handleSchedule}>
            {scheduling ? 'Scheduling…' : 'Plan New Visit'}
          </Button>
        </Box>
      </Box>
    </Card>
  )
}
