import React from 'react'
import { Card, Box, Chip, Button } from '@dhis2/ui'
import './SchoolInfoCard.css'

/**
 * SchoolInfoCard - A reusable card component for displaying school information
 * 
 * @param {object} school - School object with name, id, path, level properties
 * @param {function} onContinue - Optional callback when continue button is clicked
 * @param {string} continueButtonLabel - Optional custom label for continue button
 * @param {boolean} showContinueButton - Whether to show the continue button (default: true)
 */
export function SchoolInfoCard({ 
  school, 
  onContinue, 
  continueButtonLabel = 'Continue →',
  showContinueButton = true 
}) {
  if (!school) return null

  // Only show continue if it's a valid school (leaf node)
  const canContinue = school.isSchool !== false

  return (
    <Card className="school-info-card" style={{ marginTop: '1rem' }}>
      <Box padding="16px">
        <h4>{school.name}</h4>
        <p><strong>ID:</strong> {school.id}</p>
        {school.path && <p><strong>Path:</strong> {school.path}</p>}
        {school.level && <p><strong>Level:</strong> {school.level}</p>}
        
        <Box display="flex" alignItems="center" gap="8px" marginTop="8px">
          <Chip>School details loaded successfully</Chip>
        </Box>

        {showContinueButton && onContinue && canContinue && (
          <Box marginTop="16px">
            <Button primary onClick={onContinue}>
              {continueButtonLabel}
            </Button>
          </Box>
        )}
      </Box>
    </Card>
  )
}
