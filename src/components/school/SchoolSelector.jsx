import React, { useState } from 'react'
import { OrganisationUnitTree, NoticeBox } from '@dhis2/ui'
import { Label } from '@dhis2/ui'
import { useDataQuery } from '@dhis2/app-runtime'
import './SchoolSelector.css'

// Query to check if org unit has children
const orgUnitQuery = {
  orgUnit: {
    resource: 'organisationUnits',
    id: ({ id }) => id,
    params: {
      fields: 'id,displayName,path,children::size'
    }
  }
}

export default function SchoolSelector({ selectedSchool, onSelectSchool }) {
  const [tempSelection, setTempSelection] = useState(null)
  const [validationMessage, setValidationMessage] = useState(null)
  
  // Fetch org unit details when selection changes
  const { refetch } = useDataQuery(orgUnitQuery, {
    lazy: true,
  })

  const handleChange = async (orgUnit) => {
    if (!orgUnit) return
    
    setTempSelection(orgUnit)
    setValidationMessage(null)
    
    try {
      // Fetch the org unit to check if it has children
      const { orgUnit: orgUnitData } = await refetch({ id: orgUnit.id })
      
      // Check if it's a leaf node (school) - has no children
      const isLeafNode = orgUnitData.children === 0
      
      if (isLeafNode) {
        // It's a school - allow selection
        onSelectSchool({
          id: orgUnit.id,
          name: orgUnit.displayName,
          path: orgUnit.path,
          isSchool: true
        })
        setValidationMessage(null)
      } else {
        // It has children - it's not a school
        setValidationMessage(`"${orgUnit.displayName}" is not a school. Please select a school from the lowest level.`)
        onSelectSchool(null) // Clear selection
      }
    } catch (error) {
      console.error('Error checking org unit:', error)
      setValidationMessage('Error validating selection. Please try again.')
      onSelectSchool(null)
    }
  }

  return (
    <div className="school-selector">
      <Label className="menu-label">Select School:</Label>
      
      {validationMessage && (
        <NoticeBox warning title="Invalid Selection" style={{ marginBottom: '1rem' }}>
          {validationMessage}
        </NoticeBox>
      )}
      
      <div className="org-unit-tree-container">
        <OrganisationUnitTree
          roots={['yXVS0fePf7b']}
          selected={selectedSchool ? [selectedSchool.path || selectedSchool.id] : []}
          onChange={handleChange}
          singleSelection
          initiallyExpanded={['/QGMu6bmPtkD/yXVS0fePf7b']}
        />
      </div>
    </div>
  )
}
