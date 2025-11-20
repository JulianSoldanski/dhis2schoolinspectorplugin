import { useDataQuery } from '@dhis2/app-runtime'
import { OrganisationUnitTree, NoticeBox, Label } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useState } from 'react'
import { orgUnitsQuery, INSPECTION_PROGRAM_UID } from '../../api/tracker.js'
import './SchoolSelector.css'

// Query to get enrolled org units
const enrolledOrgUnitsQuery = {
    programOrgUnits: {
        resource: `programs/${INSPECTION_PROGRAM_UID}`,
        params: {
            fields: 'organisationUnits[id]',
        },
    },
}

export default function SchoolSelector({ selectedSchool, onSelectSchool }) {
    const [validationMessage, setValidationMessage] = useState(null)

    // Fetch enrolled org units
    const { data: enrollmentData, loading: enrollmentLoading } = useDataQuery(
        enrolledOrgUnitsQuery
    )

    // Fetch org unit details when selection changes
    const { refetch } = useDataQuery(orgUnitsQuery, {
        lazy: true,
    })

    // Get list of enrolled org unit IDs
    const enrolledOrgUnits =
        enrollmentData?.programOrgUnits?.organisationUnits?.map(
            (ou) => ou.id
        ) || []

    const handleChange = async (orgUnit) => {
        if (!orgUnit) {
            return
        }

        setValidationMessage(null)

        try {
            // Fetch the org unit to check if it has children
            const { orgUnit: orgUnitData } = await refetch({ id: orgUnit.id })

            // Check if it's a leaf node (school) - has no children
            const isLeafNode = orgUnitData.children === 0

            // Check if it's enrolled in the program
            const isEnrolled = enrolledOrgUnits.includes(orgUnit.id)

            if (!isEnrolled) {
                setValidationMessage(
                    `"${orgUnit.displayName}" is not enrolled in the School Inspection program. Please select an enrolled school.`
                )
                onSelectSchool(null)
                return
            }

            if (isLeafNode) {
                // It's a school - allow selection
                onSelectSchool({
                    id: orgUnit.id,
                    name: orgUnit.displayName,
                    path: orgUnit.path,
                    isSchool: true,
                })
                setValidationMessage(null)
            } else {
                // It has children - it's not a school
                setValidationMessage(
                    `"${orgUnit.displayName}" is not a school. Please select a school from the lowest level.`
                )
                onSelectSchool(null) // Clear selection
            }
        } catch (error) {
            console.error('Error checking org unit:', error)
            setValidationMessage(
                'Error validating selection. Please try again.'
            )
            onSelectSchool(null)
        }
    }

    return (
        <div className="school-selector">
            <Label className="menu-label">Select School:</Label>

            {enrollmentLoading && (
                <NoticeBox title="Loading...">
                    Fetching enrolled schools...
                </NoticeBox>
            )}

            {validationMessage && (
                <NoticeBox
                    warning
                    title="School Not Enrolled"
                    className="validation-notice"
                >
                    <strong>
                        This school is not enrolled in the School Inspection
                        program.
                    </strong>
                    <br />
                    <br />
                    {validationMessage}
                    <br />
                    <br />
                    Please select a school that is enrolled in the program to
                    continue.
                </NoticeBox>
            )}

            {!enrollmentLoading && (
                <div className="org-unit-tree-container">
                    <OrganisationUnitTree
                        roots={['yXVS0fePf7b']}
                        selected={
                            selectedSchool
                                ? [selectedSchool.path || selectedSchool.id]
                                : []
                        }
                        onChange={handleChange}
                        singleSelection
                    />
                </div>
            )}
        </div>
    )
}

SchoolSelector.propTypes = {
    onSelectSchool: PropTypes.func.isRequired,
    selectedSchool: PropTypes.shape({
        id: PropTypes.string,
        isSchool: PropTypes.bool,
        name: PropTypes.string,
        path: PropTypes.string,
    }),
}
