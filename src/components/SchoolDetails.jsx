import React, { useState } from 'react'
import {
  Card,
  Box,
  Table,
  TableBody,
  TableRow,
  TableCell,
  Tag,
  Button,
  Divider,
  IconCross24,
} from '@dhis2/ui'
import { validateDateInput } from '../utils/validation' // ✅ corrected import path
 
// === Map of data element IDs to readable names ===
const DATA_ELEMENT_NAMES = {
  CwCO0onUS3i: "Number of Seats",
  USYxhF6H5FR: "Number of Textbooks",
  ya5SyA5hej4: "Number of Classrooms",
  I13NTyLrHBm: "Toilets (Teachers)",
  QXcKg7GSr4e: "Toilets (Boys)",
  OGmIo4kFUYr: "Toilets (Girls)",
  I6aqhOJ2rDV: "Female Students",
  cHMygNmoXlN: "Male Students",
  GeTJ7TuFmKX: "Female Teachers",
  L5oQRCt1xPF: "Male Teachers",
  uH2ofT86Sbd: "Resource Condition",
  jp4yPOLBL9V: "Comments",
}
 
export function SchoolDetails({
  selectedSchool,
  setSelectedSchool,
  scheduleVisit,
  scheduling,
  scheduleError
}) {
  const [nextVisitDate, setNextVisitDate] = useState('')
  const [feedbackMessage, setFeedbackMessage] = useState('')
 
  if (!selectedSchool) return null
 
  // === Helper: interpret performance score ===
  const renderPerformanceTag = (scoreValue) => {
    const score = Number(scoreValue)
    if (!score || isNaN(score)) return <span>—</span>
    if (score <= 3) return <Tag negative>Critical</Tag>
    if (score <= 6) return <Tag warning>Needs Attention</Tag>
    return <Tag positive>Good</Tag>
  }
 
  // === Handler for scheduling a visit ===
  const handleSchedule = async () => {
    if (!validateDateInput(nextVisitDate)) {
      setFeedbackMessage('Please enter a valid date in format YYYY-MM-DD (no past dates).')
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
 
        {/* === Overview table === */}
        <Table dense>
          <TableBody>
            <TableRow>
              <TableCell>Last Visit</TableCell>
              <TableCell>{selectedSchool.lastVisit || 'Never'}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Performance</TableCell>
              <TableCell>{renderPerformanceTag(selectedSchool.performance)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>School Created</TableCell>
              <TableCell>{selectedSchool.createdDate}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
 
        {/* === Last inspection details === */}
        <Divider margin="12px 0" />
        <h4>Last Inspection Details</h4>
 
        {!selectedSchool.lastEvent?.length ? (
          <p>No inspection data available.</p>
        ) : (
          <Table dense>
            <TableBody>
              {selectedSchool.lastEvent.map((dv, i) => (
                <TableRow key={i}>
                  <TableCell style={{ fontWeight: 600 }}>
                    {DATA_ELEMENT_NAMES[dv.dataElement] || dv.dataElement}
                  </TableCell>
                  <TableCell>{dv.value || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
 
        {/* === Plan new visit === */}
        <Divider margin="12px 0" />
        <h4>Plan a Visit</h4>
 
        <Box display="flex" flexDirection="column" gap="8px" marginBottom="12px">
          <label htmlFor="nextVisitDate" style={{ fontWeight: 500 }}>
            Next Visit
          </label>
 
          <input
            id="nextVisitDate"
            type="date"
            placeholder="YYYY-MM-DD"
            lang="en"
            value={nextVisitDate}
            onChange={(e) => {
              setNextVisitDate(e.target.value)
              setFeedbackMessage('')
            }}
            style={{
              padding: '6px 10px',
              border:
                feedbackMessage && !feedbackMessage.includes('successfully')
                  ? '1px solid red'
                  : '1px solid #ccc',
              borderRadius: '4px',
              fontSize: '14px',
              width: '200px',
              margin: '12px',
            }}
          />
 
          {/* Inline validation or success message */}
          {feedbackMessage && (
            <span
              style={{
                color: feedbackMessage.includes('successfully') ? 'green' : 'red',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              {feedbackMessage}
            </span>
          )}
          {scheduleError && (
            <span style={{ color: 'red', fontSize: '13px' }}>
              {scheduleError.message}
            </span>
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
 
 