import { useAlert } from '@dhis2/app-runtime'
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
    InputField,
    IconCalendar24,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useState } from 'react'
import {
    validateDateInput,
    validatePerformanceScore,
} from '../../utils/validation.js'
import './SchoolDetails.css'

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
    refetch,
    scheduledEvents,
    currentUserId,
}) {
    // Setup alerts
    const successAlert = useAlert('Visit successfully scheduled!', {
        success: true,
    })
    const validationAlert = useAlert('Please select a valid future date.', {
        warning: true,
    })
    const errorAlert = useAlert('Failed to schedule visit. Please try again.', {
        critical: true,
    })
    const conflictAlert = useAlert(
        'A visit is already scheduled for this school on this date.',
        { warning: true }
    )

    const [nextVisitDate, setNextVisitDate] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false) // Prevent double submissions

    if (!selectedSchool) {
        return null
    }

    // === Helper: interpret performance score ===
    const renderPerformanceTag = (scoreValue) => {
        if (!validatePerformanceScore(scoreValue)) {
            return <span>—</span>
        }
        const score = Number(scoreValue)
        if (score <= 3) {
            return <Tag negative>Critical</Tag>
        }
        if (score <= 6) {
            return <Tag warning>Needs Attention</Tag>
        }
        return <Tag positive>Good</Tag>
    }

    // === Handler for scheduling a visit ===
    const handleSchedule = async () => {
        if (isSubmitting) {
            console.log('Already submitting, ignoring click')
            return
        }

        if (!validateDateInput(nextVisitDate)) {
            validationAlert.show()
            return
        }

        const scheduledDate = nextVisitDate

        console.log('=== Duplicate Check Debug ===')
        console.log('Selected school:', selectedSchool)
        console.log('School ID:', selectedSchool.id)
        console.log('Date to schedule:', scheduledDate)
        console.log('All scheduled events:', scheduledEvents)

        // Check if there's already a scheduled visit for this school on this date
        const hasConflict = scheduledEvents.some((event) => {
            console.log(
                `Checking event ${event.event}: orgUnit=${event.orgUnit} vs school=${selectedSchool.id}`
            )
            if (event.orgUnit !== selectedSchool.id) {
                return false
            }

            // Extract date from scheduledAt (format: YYYY-MM-DDTHH:mm:ss)
            const eventDate = event.scheduledAt?.split('T')[0]
            console.log(
                `  -> OrgUnit matches! Event date: ${eventDate}, Scheduled date: ${scheduledDate}, Match: ${
                    eventDate === scheduledDate
                }`
            )
            return eventDate === scheduledDate
        })

        console.log('Has conflict:', hasConflict)

        if (hasConflict) {
            conflictAlert.show()
            return
        }

        setIsSubmitting(true) // Disable button during submission

        try {
            const result = await scheduleVisit({
                schoolId: selectedSchool.id,
                schoolName: selectedSchool.name,
                districtName: selectedSchool.district,
                schoolCode: selectedSchool.code,
                date: scheduledDate,
                assignedUserId: currentUserId, // Assign the current inspector to this visit
            })

            console.log('Schedule result:', result)

            // Small delay to ensure server has processed the event
            await new Promise((resolve) => setTimeout(resolve, 500))

            // Refresh data to show new visit and update scheduledEvents
            if (refetch) {
                console.log('Calling refetch...')
                await refetch()
                console.log('Refetch completed')
            }

            // ✅ Show success alert after refetch completes
            successAlert.show()
            setNextVisitDate('')

            // Close the details panel to force re-render with fresh data
            setTimeout(() => {
                setSelectedSchool(null)
            }, 1500) // Give user time to see success message
        } catch (e) {
            console.error('Scheduling error:', e)

            // Check if it's a 409 Conflict (duplicate)
            if (
                e.message?.includes('409') ||
                e.details?.httpStatusCode === 409
            ) {
                console.log('Detected 409 conflict from server')
                conflictAlert.show()
            } else {
                errorAlert.show()
            }
        } finally {
            setIsSubmitting(false) // Re-enable button
        }
    }

    return (
        <Card className="details-panel">
            <Box className="box-padding-12">
                {/* === Header === */}
                <Box className="box-position-relative-mb-8">
                    <h3>{selectedSchool.name}</h3>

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
                            <DataTableCell>
                                {selectedSchool.lastVisit || 'Never'}
                            </DataTableCell>
                        </DataTableRow>
                        <DataTableRow>
                            <DataTableCell>Performance</DataTableCell>
                            <DataTableCell>
                                {renderPerformanceTag(
                                    selectedSchool.performance
                                )}
                            </DataTableCell>
                        </DataTableRow>
                        <DataTableRow>
                            <DataTableCell>School Created</DataTableCell>
                            <DataTableCell>
                                {selectedSchool.createdDate}
                            </DataTableCell>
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
                                    <DataTableCell className="data-element-label">
                                        {DATA_ELEMENT_NAMES[dv.dataElement] ||
                                            dv.dataElement}
                                    </DataTableCell>
                                    <DataTableCell>
                                        {dv.value || '—'}
                                    </DataTableCell>
                                </DataTableRow>
                            ))}
                        </DataTableBody>
                    </DataTable>
                )}

                {/* === Plan new visit === */}
                <Divider margin="12px 0" />
                <h4>Plan a Visit</h4>

                <Box className="box-flex-column">
                    <InputField
                        label="Next Visit"
                        type="date"
                        value={nextVisitDate}
                        onChange={({ value }) => setNextVisitDate(value)}
                    />
                </Box>

                <Box className="box-flex-end">
                    <Button
                        primary
                        icon={<IconCalendar24 />}
                        disabled={scheduling || isSubmitting}
                        onClick={handleSchedule}
                    >
                        {isSubmitting ? 'Scheduling...' : 'Schedule Visit'}
                        {scheduling ? 'Scheduling…' : 'Plan New Visit'}
                    </Button>
                </Box>
            </Box>
        </Card>
    )
}

SchoolDetails.defaultProps = {
    scheduledEvents: [],
}

SchoolDetails.propTypes = {
    scheduleVisit: PropTypes.func.isRequired,
    setSelectedSchool: PropTypes.func.isRequired,
    currentUserId: PropTypes.string,
    refetch: PropTypes.func,
    scheduledEvents: PropTypes.arrayOf(
        PropTypes.shape({
            event: PropTypes.string,
            orgUnit: PropTypes.string,
            scheduledAt: PropTypes.string,
        })
    ),
    scheduling: PropTypes.bool,
    selectedSchool: PropTypes.shape({
        cluster: PropTypes.string,
        createdDate: PropTypes.string,
        displayName: PropTypes.string,
        district: PropTypes.string,
        enrollment: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        id: PropTypes.string,
        infrastructure: PropTypes.object,
        lastEvent: PropTypes.array,
        lastVisit: PropTypes.string,
        name: PropTypes.string,
        performance: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        region: PropTypes.string,
    }),
}
