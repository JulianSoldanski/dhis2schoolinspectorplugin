import React, { useState } from 'react'
import { OrganisationUnitTree, NoticeBox, Label } from '@dhis2/ui'
import { useDataQuery } from '@dhis2/app-runtime'
import { orgUnitsQuery } from '../../api/queries'
import './SchoolSelector.css'

export default function SchoolSelector({ selectedSchool, onSelectSchool }) {
  const [tempSelection, setTempSelection] = useState(null)
  const [validationMessage, setValidationMessage] = useState(null)

  // Fetch org unit details when selection changes
  const { refetch } = useDataQuery(orgUnitsQuery, {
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
        const ancestors = orgUnitData?.ancestors || []
        const nearestAncestor = ancestors.length > 0 ? ancestors[ancestors.length - 1] : null
        onSelectSchool({
          id: orgUnit.id,
          name: orgUnit.displayName,
          path: orgUnit.path,
          code: orgUnitData?.code || null,
          districtName: nearestAncestor?.displayName || null,
          ancestors,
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
        <NoticeBox warning title="Selection Issue" className="validation-notice">
          {validationMessage}
        </NoticeBox>
      )}

      <div className="org-unit-tree-container">
        <OrganisationUnitTree
          roots={['yXVS0fePf7b']}
          selected={selectedSchool ? [selectedSchool.path || selectedSchool.id] : []}
          onChange={handleChange}
          singleSelection
        />
      </div>
    </div>
  )
}
