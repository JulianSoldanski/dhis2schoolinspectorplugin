import { useDataQuery } from '@dhis2/app-runtime'
import { Box, Card, Divider } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useMemo } from 'react'
import {
    ACTION_POINT_DATA_ELEMENT_CODES,
    ACTION_POINT_PROGRAM_UID,
    ACTION_POINT_PROGRAM_DATA_ELEMENTS,
    ACTION_POINT_STATUS_DATA_ELEMENT,
    ACTION_POINT_COMMENT_DATA_ELEMENT,
    FALLBACK_ACTION_POINT_STATUS_OPTIONS,
} from '../../api/constants/actionPoints.js'
import {
    actionPointProgramMetadataQuery,
    actionPointsQuery,
    inspectionProgramMetadataQuery,
    resolveProgramStageDataElement,
} from '../../api/tracker.js'
import { normalizeDateValue } from '../../utils/validation.js'
import './ActionPointsList.css'

/**
 * ActionPointsList component - Displays action points for a school
 * Extracted from SchoolDetails for better code organization
 *
 * @param {string} schoolName - School name to fetch action points for (if actionPoints prop not provided)
 * @param {Array} actionPoints - Optional: Pre-fetched action points array (for use in forms)
 * @param {Object} actionPointStatusLabels - Optional: Status labels map (for use in forms)
 * @param {boolean} showDivider - Whether to show divider before the section (default: true)
 * @param {string} title - Section title (default: "Action Points")
 */
export default function ActionPointsList({
    schoolName,
    actionPoints: providedActionPoints,
    actionPointStatusLabels: providedStatusLabels,
    showDivider = true,
    title = 'Action Points',
}) {
    // Fetch inspection program metadata (needed for status data element resolution)
    // Only fetch if we need to compute status labels
    const { data: programMetadataData } = useDataQuery(
        inspectionProgramMetadataQuery,
        { lazy: !!providedStatusLabels }
    )
    const programMetadata = programMetadataData?.program

    // Fetch action point program metadata
    // Only fetch if we need to compute status labels
    const { data: actionPointProgramMetadataData } = useDataQuery(
        actionPointProgramMetadataQuery,
        { lazy: !!providedStatusLabels }
    )
    const actionPointProgramMetadata = actionPointProgramMetadataData?.program

    // Fetch action points for the selected school (only if not provided as prop)
    const { data: actionPointsData } = useDataQuery(actionPointsQuery, {
        variables: {
            schoolName: schoolName || '',
            program: ACTION_POINT_PROGRAM_UID,
        },
        lazy: !schoolName || !!providedActionPoints, // Only fetch if school name is available and no actionPoints prop
    })

    // Get action point status data element from inspection program metadata
    const actionPointStatusDataElement = useMemo(
        () =>
            resolveProgramStageDataElement(
                programMetadata,
                'actionPoints',
                ACTION_POINT_DATA_ELEMENT_CODES.status
            ),
        [programMetadata]
    )

    // Extract status options from action point program metadata
    const actionPointStatusOptions = useMemo(() => {
        // 1. Try to get from action point program STAGE data element
        if (actionPointProgramMetadata?.programStages) {
            const stage = actionPointProgramMetadata.programStages.find((s) =>
                s.programStageDataElements?.some(
                    (pde) =>
                        pde.dataElement?.id === ACTION_POINT_STATUS_DATA_ELEMENT
                )
            )
            const pde = stage?.programStageDataElements?.find(
                (pde) =>
                    pde.dataElement?.id === ACTION_POINT_STATUS_DATA_ELEMENT
            )
            const options = pde?.dataElement?.optionSet?.options

            if (options && options.length > 0) {
                return options.map((opt) => ({
                    value: opt.code || opt.id,
                    label: opt.displayName || opt.name || opt.code || opt.id,
                    id: opt.id,
                    code: opt.code,
                }))
            }
        }

        // 2. Fallback to program tracked entity attributes (Legacy)
        if (actionPointProgramMetadata?.programTrackedEntityAttributes) {
            const statusAttribute =
                actionPointProgramMetadata.programTrackedEntityAttributes.find(
                    (ptea) =>
                        ptea.trackedEntityAttribute?.id ===
                        ACTION_POINT_PROGRAM_DATA_ELEMENTS.status
                )
            const options =
                statusAttribute?.trackedEntityAttribute?.optionSet?.options ||
                []
            if (options.length > 0) {
                return options.map((opt) => ({
                    value: opt.code || opt.id,
                    label: opt.displayName || opt.name || opt.code || opt.id,
                    id: opt.id,
                    code: opt.code,
                }))
            }
        }

        // Fallback to inspection program metadata
        const options =
            actionPointStatusDataElement?.optionSet?.options ||
            actionPointStatusDataElement?.optionSetOptions ||
            []
        if (options.length > 0) {
            return options.map((opt) => ({
                value: opt.code || opt.id,
                label: opt.displayName || opt.name || opt.code || opt.id,
                id: opt.id,
                code: opt.code,
            }))
        }
        return FALLBACK_ACTION_POINT_STATUS_OPTIONS
    }, [actionPointStatusDataElement, actionPointProgramMetadata])

    const actionPointStatusLabels = useMemo(() => {
        // Use provided status labels if available
        if (providedStatusLabels) {
            return providedStatusLabels
        }

        // Otherwise, compute from metadata
        const map = {}
        actionPointStatusOptions.forEach((opt) => {
            // Map both code and id to label for flexibility
            if (opt.code) {
                map[opt.code] = opt.label
            }
            if (opt.id) {
                map[opt.id] = opt.label
            }
            if (opt.value) {
                map[opt.value] = opt.label
            }
        })
        return map
    }, [actionPointStatusOptions, providedStatusLabels])

    // Map tracked entities to action points format (only if not provided as prop)
    const fetchedActionPoints = useMemo(() => {
        if (providedActionPoints) {
            return null // Don't compute if provided
        }

        const trackedEntities =
            actionPointsData?.trackedEntities?.trackedEntities ||
            actionPointsData?.trackedEntities?.instances ||
            actionPointsData?.trackedEntities ||
            []

        return trackedEntities
            .map((tei) => {
                const attributes = tei.attributes || []
                const getAttributeValue = (attributeId) => {
                    const attr = attributes.find(
                        (a) => a.attribute === attributeId
                    )
                    return attr?.value || ''
                }

                const description = getAttributeValue(
                    ACTION_POINT_PROGRAM_DATA_ELEMENTS.description
                )
                const dueDate = getAttributeValue(
                    ACTION_POINT_PROGRAM_DATA_ELEMENTS.dueDate
                )

                // Get status and comment from events (data values) instead of attributes
                let statusCode = ''
                let comment = ''
                const enrollments = tei.enrollments || []
                if (enrollments.length > 0) {
                    // Sort enrollments by enrollmentDate descending
                    const sortedEnrollments = enrollments.sort(
                        (a, b) =>
                            new Date(b.enrollmentDate) -
                            new Date(a.enrollmentDate)
                    )
                    const enrollment = sortedEnrollments[0]
                    const events = enrollment.events || []
                    if (events.length > 0) {
                        // Sort events by occurredAt/eventDate descending
                        const sortedEvents = events.sort((a, b) => {
                            const dateA = a.occurredAt || a.eventDate
                            const dateB = b.occurredAt || b.eventDate
                            return new Date(dateB) - new Date(dateA)
                        })
                        // Get the most recent event
                        const latestEvent = sortedEvents[0]
                        const dataValues = latestEvent.dataValues || []
                        const statusDataValue = dataValues.find(
                            (dv) =>
                                dv.dataElement ===
                                ACTION_POINT_STATUS_DATA_ELEMENT
                        )
                        statusCode = statusDataValue?.value || ''

                        const commentDataValue = dataValues.find(
                            (dv) =>
                                dv.dataElement ===
                                ACTION_POINT_COMMENT_DATA_ELEMENT
                        )
                        comment = commentDataValue?.value || ''
                    }
                }

                return {
                    id: tei.trackedEntity,
                    description,
                    dueDate: dueDate
                        ? dueDate.includes('T')
                            ? dueDate.split('T')[0]
                            : dueDate
                        : null,
                    status: statusCode,
                    comment: comment,
                }
            })
            .filter((ap) => ap.description) // Only include action points with descriptions
    }, [actionPointsData, providedActionPoints])

    // Filter action points - in form context, only show confirmed/from previous
    const displayActionPoints = useMemo(() => {
        // Use provided action points or fetched ones
        const actionPoints = providedActionPoints || fetchedActionPoints || []

        if (!actionPoints || actionPoints.length === 0) {
            return []
        }

        // If action points have confirmed/isFromPrevious flags, filter them
        if (providedActionPoints) {
            return actionPoints.filter(
                (ap) => ap && (ap.confirmed || ap.isFromPrevious)
            )
        }

        return actionPoints
    }, [providedActionPoints, fetchedActionPoints])

    if (!displayActionPoints || displayActionPoints.length === 0) {
        return null
    }

    return (
        <>
            {showDivider && <Divider margin="12px 0" />}
            <h4>{title}</h4>
            <Box className="action-points-grid">
                {displayActionPoints.map((ap, i) => {
                    const statusCode = ap.status || ''
                    const statusLabel =
                        actionPointStatusLabels[statusCode] ||
                        actionPointStatusLabels[String(statusCode)] ||
                        statusCode ||
                        '—'

                    // Determine status badge class
                    const statusValue = String(statusCode || '').toLowerCase()
                    let statusBadgeClass = 'status-default'
                    if (
                        statusValue.includes('pending') ||
                        statusValue === 'pending'
                    ) {
                        statusBadgeClass = 'status-pending'
                    } else if (
                        statusValue.includes('progress') ||
                        statusValue === 'in_progress' ||
                        statusValue === 'in progress'
                    ) {
                        statusBadgeClass = 'status-in-progress'
                    } else if (
                        statusValue.includes('completed') ||
                        statusValue === 'completed'
                    ) {
                        statusBadgeClass = 'status-completed'
                    }

                    return (
                        <Card key={ap.id || i} className="action-point-tile">
                            <Box className="action-point-tile-content">
                                <Box className="action-point-tile-header">
                                    <span
                                        className={`status-badge ${statusBadgeClass}`}
                                    >
                                        {statusLabel}
                                    </span>
                                </Box>
                                <Box className="action-point-tile-description">
                                    {ap.description}
                                </Box>
                                {ap.comment && (
                                    <Box className="action-point-comment-box">
                                        <strong>Comment:</strong> {ap.comment}
                                    </Box>
                                )}
                                {ap.dueDate && (
                                    <Box className="action-point-tile-footer">
                                        <span className="action-point-due-date-label">
                                            Due Date:
                                        </span>
                                        <span className="action-point-due-date-value">
                                            {normalizeDateValue(ap.dueDate)}
                                        </span>
                                    </Box>
                                )}
                            </Box>
                        </Card>
                    )
                })}
            </Box>
        </>
    )
}

ActionPointsList.propTypes = {
    actionPointStatusLabels: PropTypes.object,
    actionPoints: PropTypes.arrayOf(
        PropTypes.shape({
            comment: PropTypes.string,
            confirmed: PropTypes.bool,
            description: PropTypes.string,
            dueDate: PropTypes.string,
            id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
            isFromPrevious: PropTypes.bool,
            status: PropTypes.string,
        })
    ),
    schoolName: PropTypes.string,
    showDivider: PropTypes.bool,
    title: PropTypes.string,
}
