// ========== DHIS2 TRACKER API FUNCTIONS ==========

import {
    INSPECTION_PROGRAM_UID,
    TRACKED_ENTITY_TYPE_UID,
    TRACKER_ATTRIBUTE_IDS,
} from './constants/dataElements.js'
import {
    findTrackedEntityQuery,
    enrollmentsQuery,
    existingEventsQuery,
} from './queries/trackerQueries.js'
import { buildTrackedEntityAttributes } from './utils/trackerAttributes.js'
import { extractImportReference, normalizeToIso } from './utils/trackerUtils.js'

// Re-export queries and resolvers for backward compatibility
export * from './queries/trackerQueries.js'
export * from './resolvers/metadataResolvers.js'

/**
 * Find an existing Tracked Entity by attribute (e.g., School ID)
 */
export const findTrackedEntityInstance = async (
    engine,
    { attributeId, value }
) => {
    if (!attributeId || !value) {
        return null
    }

    // Evaluate params for engine.query() usage
    const query = {
        tracked: {
            resource: findTrackedEntityQuery.tracked.resource,
            params: findTrackedEntityQuery.tracked.params({
                attributeId,
                value,
                program: INSPECTION_PROGRAM_UID,
            }),
        },
    }
    const data = await engine.query(query)
    const trackedEntities =
        data?.tracked?.trackedEntities ||
        data?.tracked?.instances ||
        data?.tracked?.items

    return Array.isArray(trackedEntities) && trackedEntities.length > 0
        ? trackedEntities[0]
        : null
}

/**
 * Create a new Tracked Entity Instance (TEI)
 * POST /api/tracker?async=false
 */
export async function createTrackedEntityInstance(
    dataEngine,
    payload,
    trackedEntityType = TRACKED_ENTITY_TYPE_UID
) {
    if (!payload.orgUnit) {
        throw new Error('Missing orgUnit in TEI payload')
    }

    const entity = {
        trackedEntityType: trackedEntityType,
        ...payload,
    }

    const res = await dataEngine.mutate({
        resource: 'tracker?async=false',
        type: 'create',
        data: { trackedEntities: [entity] },
    })

    const objectReport =
        res?.bundleReport?.typeReportMap?.TRACKED_ENTITY?.objectReports?.[0]
    const id =
        objectReport?.uid || objectReport?.object || extractImportReference(res)

    if (!id) {
        console.error('Full TEI creation response:', res)
        throw new Error(
            'Could not determine trackedEntityInstance ID after creation'
        )
    }

    return id
}

/**
 * Create an enrollment for a TEI
 * POST /api/tracker?async=false
 */
export const createEnrollment = async (
    engine,
    {
        trackedEntity,
        orgUnit,
        enrollmentDate,
        incidentDate,
        program = INSPECTION_PROGRAM_UID,
    }
) => {
    if (!trackedEntity) {
        throw new Error('Missing trackedEntity for enrollment creation')
    }

    const enrolledAt = normalizeToIso(enrollmentDate)
    const occurredAt = normalizeToIso(incidentDate || enrollmentDate)

    const payload = {
        enrollments: [
            {
                program: program,
                trackedEntity,
                orgUnit,
                enrolledAt,
                occurredAt,
                status: 'ACTIVE',
            },
        ],
    }

    const response = await engine.mutate({
        type: 'create',
        resource: 'tracker?async=false',
        data: payload,
    })

    const id =
        response?.bundleReport?.typeReportMap?.ENROLLMENT?.objectReports?.[0]
            ?.uid || extractImportReference(response)

    if (!id) {
        console.error('Full enrollment creation response:', response)
        throw new Error('Could not determine enrollment ID after creation')
    }

    return id
}

/**
 * Create a Tracker event (inspection, textbooks, or action points)
 */
export const createEvent = async (
    engine,
    {
        enrollment,
        trackedEntity,
        orgUnit,
        programStage,
        eventDate,
        status = 'COMPLETED',
        dataValues = [],
        program = INSPECTION_PROGRAM_UID,
    }
) => {
    const payload = {
        events: [
            {
                program: program,
                programStage,
                enrollment,
                trackedEntity,
                orgUnit,
                occurredAt: eventDate || new Date().toISOString(),
                status,
                dataValues,
            },
        ],
    }

    const res = await engine.mutate({
        type: 'create',
        resource: 'tracker?async=false',
        data: payload,
    })

    // Check for validation errors in the response
    const responseStatus = res?.bundleReport?.status
    const errorReports =
        res?.bundleReport?.typeReportMap?.EVENT?.objectReports?.[0]
            ?.errorReports || []

    if (responseStatus === 'ERROR' || errorReports.length > 0) {
        const errorMessages = errorReports
            .map((er) => er.message || er)
            .join('; ')
        console.error('Event creation failed with validation errors:', {
            responseStatus,
            errorReports,
            fullResponse: res,
        })
        throw new Error(
            `Failed to create event: ${errorMessages || 'Unknown error'}`
        )
    }

    // Check if any events were ignored
    const stats = res?.bundleReport?.stats
    if (stats?.ignored > 0) {
        console.warn('Some events were ignored:', stats)
    }

    const id = extractImportReference(res)
    if (!id) {
        console.error(
            'Event creation response (no ID found):',
            JSON.stringify(res, null, 2)
        )
        // Don't throw here - maybe the event was created but we can't extract the ID
        // Let's check if there are any object reports
        const objectReports =
            res?.bundleReport?.typeReportMap?.EVENT?.objectReports || []
        if (objectReports.length > 0) {
            return objectReports[0]?.uid
        }
        throw new Error('Could not determine event ID after creation')
    }

    return id
}

/**
 * Update an existing Tracker event (Tracker v2 compliant)
 * Requires program, programStage, orgUnit, enrollment, and trackedEntity
 */
export const updateEvent = async (
    engine,
    {
        event,
        program,
        programStage,
        orgUnit,
        enrollment,
        trackedEntity,
        eventDate,
        dataValues = [],
        status = 'COMPLETED',
    }
) => {
    if (!enrollment) {
        throw new Error('Enrollment is required when updating an event')
    }

    const payload = {
        events: [
            {
                event,
                program,
                programStage,
                orgUnit,
                enrollment,
                trackedEntity,
                occurredAt: eventDate || new Date().toISOString(),
                status,
                dataValues,
            },
        ],
    }

    const res = await engine.mutate({
        type: 'create',
        resource: 'tracker?async=false&importStrategy=UPDATE',
        data: payload,
    })

    // Check for validation errors in the response
    const responseStatus = res?.bundleReport?.status
    const errorReports =
        res?.bundleReport?.typeReportMap?.EVENT?.objectReports?.[0]
            ?.errorReports || []

    if (responseStatus === 'ERROR' || errorReports.length > 0) {
        const errorMessages = errorReports
            .map((er) => er.message || er)
            .join('; ')
        console.error('Event update failed with validation errors:', {
            responseStatus,
            errorReports,
            fullResponse: res,
        })
        throw new Error(
            `Failed to update event: ${errorMessages || 'Unknown error'}`
        )
    }

    // Check if any events were ignored
    const stats = res?.bundleReport?.stats
    if (stats?.ignored > 0) {
        console.warn('Some events were ignored:', stats)
    }

    const id = extractImportReference(res)
    if (!id) {
        console.error(
            'Event update response (no ID found):',
            JSON.stringify(res, null, 2)
        )
        // Don't throw here - maybe the event was updated but we can't extract the ID
        // Let's check if there are any object reports
        const objectReports =
            res?.bundleReport?.typeReportMap?.EVENT?.objectReports || []
        if (objectReports.length > 0) {
            return objectReports[0]?.uid
        }
        // If updating, we can return the original event ID
        return event
    }

    return id
}

/**
 * Always create a new enrollment for each form submission.
 * Completes any active enrollments before creating a new one.
 */
export const ensureTrackerContext = async (
    engine,
    {
        orgUnit,
        schoolIdentifier,
        schoolName,
        districtName,
        // eslint-disable-next-line no-unused-vars
        visitDate, // Not used for enrollment dates (DHIS2 doesn't allow future enrollment dates)
        existingTrackedEntityInstance,
    }
) => {
    if (!orgUnit) {
        throw new Error('Organisation unit is required for tracker context')
    }

    let trackedEntityInstanceId = existingTrackedEntityInstance || null
    let existingTei = null

    // Find existing TEI by school identifier
    if (!trackedEntityInstanceId && schoolIdentifier) {
        existingTei = await findTrackedEntityInstance(engine, {
            attributeId: TRACKER_ATTRIBUTE_IDS.SCHOOL_ID,
            value: schoolIdentifier,
        })
        trackedEntityInstanceId = existingTei?.trackedEntity
    }

    // Create TEI if not found
    if (!trackedEntityInstanceId) {
        const attributes = buildTrackedEntityAttributes({
            schoolId: schoolIdentifier,
            schoolName,
            district: districtName,
        })
        trackedEntityInstanceId = await createTrackedEntityInstance(engine, {
            orgUnit,
            attributes,
        })
    }

    // Complete any active enrollments for this TEI in this program
    if (trackedEntityInstanceId) {
        try {
            // Evaluate params for engine.query() usage
            const enrollmentsQueryResolved = {
                enrollments: {
                    resource: enrollmentsQuery.enrollments.resource,
                    params: enrollmentsQuery.enrollments.params({
                        trackedEntity: trackedEntityInstanceId,
                        program: INSPECTION_PROGRAM_UID,
                    }),
                    },
            }
            const enrollmentsRes = await engine.query(enrollmentsQueryResolved)

            const rawEnrollments = enrollmentsRes?.enrollments
            const enrollmentCandidates = Array.isArray(rawEnrollments)
                ? rawEnrollments
                : Array.isArray(rawEnrollments?.enrollments)
                ? rawEnrollments.enrollments
                : Array.isArray(rawEnrollments?.instances)
                ? rawEnrollments.instances
                : Array.isArray(rawEnrollments?.items)
                ? rawEnrollments.items
                : []

            const activeEnrollments = enrollmentCandidates.filter(
                (enrollment) =>
                    (enrollment?.status || '').toUpperCase() === 'ACTIVE'
            )

            if (activeEnrollments.length > 0) {
                const payload = {
                    enrollments: activeEnrollments
                        .map((enrollment) => {
                            const enrollmentId =
                                enrollment?.enrollment ||
                                enrollment?.id ||
                                enrollment?.uid

                            if (!enrollmentId) {
                                return null
                            }

                            return {
                                enrollment: enrollmentId,
                                program: INSPECTION_PROGRAM_UID,
                                trackedEntity: trackedEntityInstanceId,
                                orgUnit: enrollment?.orgUnit || orgUnit,
                                status: 'COMPLETED',
                                // Preserve original enrollment dates when completing
                                enrolledAt: enrollment?.enrolledAt,
                                occurredAt: enrollment?.occurredAt,
                            }
                        })
                        .filter(Boolean),
                }

                if (payload.enrollments.length > 0) {
                    await engine.mutate({
                        type: 'create',
                        resource: 'tracker?async=false&importStrategy=UPDATE',
                        data: payload,
                    })
                }
            }
        } catch (err) {
            console.warn('Could not complete active enrollments:', err)
            // Continue anyway — the enrollment creation might still succeed
        }
    }

    // Always create a new enrollment
    // For scheduled visits, use today's date for enrollment (not the scheduled date)
    // DHIS2 doesn't allow future enrollment dates
    const enrollmentDate = new Date().toISOString().split('T')[0]
    const enrollmentId = await createEnrollment(engine, {
        trackedEntity: trackedEntityInstanceId,
        orgUnit,
        enrollmentDate: enrollmentDate,
        incidentDate: enrollmentDate,
    })

    return { trackedEntityInstanceId, enrollmentId }
}

/**
 * Delete a Tracker event (Tracker v2 compliant)
 */
export const deleteTrackerEvent = async (engine, { eventId }) => {
    if (!eventId) {
        throw new Error('Event ID is required for deletion')
    }

    const payload = {
        events: [
            {
                event: eventId,
                program: INSPECTION_PROGRAM_UID,
            },
        ],
    }

    await engine.mutate({
        type: 'create',
        resource: 'tracker?async=false&importStrategy=DELETE',
        data: payload,
    })

    return eventId
}

/**
 * Reschedule a Tracker event (Tracker v2 compliant)
 */
export const rescheduleTrackerVisit = async (
    engine,
    {
        eventId,
        orgUnit,
        enrollment,
        trackedEntityInstance,
        scheduledDate,
        assignedUserId,
        programStageId,
    }
) => {
    if (!eventId) {
        throw new Error('Event ID is required to reschedule a visit')
    }

    const scheduledAt = `${scheduledDate}T00:00:00.000`

    const payload = {
        events: [
            {
                event: eventId,
                program: INSPECTION_PROGRAM_UID,
                programStage: programStageId,
                enrollment,
                trackedEntity: trackedEntityInstance,
                orgUnit,
                scheduledAt,
                status: 'SCHEDULE',
                assignedUser: assignedUserId
                    ? { uid: assignedUserId }
                    : undefined,
            },
        ],
    }

    const res = await engine.mutate({
        type: 'create',
        resource: 'tracker?async=false&importStrategy=UPDATE',
        data: payload,
    })

    const id = extractImportReference(res) || eventId
    if (!id) {
        throw new Error(
            'Could not determine updated event ID after rescheduling'
        )
    }

    return id
}

/**
 * Schedule a new Tracker visit (Tracker v2 compliant)
 */
export const scheduleTrackerVisit = async (
    engine,
    {
        orgUnit,
        schoolIdentifier,
        schoolName,
        districtName,
        scheduledDate,
        assignedUserId,
        programStageId,
    }
) => {
    if (!orgUnit) {
        throw new Error('Organisation unit is required to schedule a visit')
    }
    if (!scheduledDate) {
        throw new Error('Scheduled date is required to schedule a visit')
    }

    const scheduledAt = `${scheduledDate}T00:00:00.000`

    const { trackedEntityInstanceId, enrollmentId } =
        await ensureTrackerContext(engine, {
            orgUnit,
            schoolIdentifier,
            schoolName,
            districtName,
            visitDate: scheduledDate,
        })

    // Pre-check for existing events on this date for THIS SPECIFIC SCHOOL before attempting to schedule
    // This helps provide a more informative error message
    try {
        // Evaluate params for engine.query() usage
        const existingEventsQueryResolved = {
            events: {
                resource: existingEventsQuery.events.resource,
                params: existingEventsQuery.events.params({
                    program: INSPECTION_PROGRAM_UID,
                    programStage: programStageId,
                    orgUnit,
                    enrollment: enrollmentId,
                }),
            },
        }
        const existingEventsData = await engine.query(
            existingEventsQueryResolved
        )
        const rawEvents =
            existingEventsData?.events?.events ||
            existingEventsData?.events ||
            []

        // Filter events by date AND ensure they're for the same school
        const targetDate = scheduledDate.split('T')[0] // Get just the date part
        const existingEvents = rawEvents.filter((event) => {
            // Ensure it's for the same school
            if (event.orgUnit !== orgUnit) {
                return false
            }
            // Check if the date matches
            const eventDate =
                event.occurredAt?.split('T')[0] ||
                event.scheduledAt?.split('T')[0]
            return eventDate === targetDate
        })

        if (existingEvents && existingEvents.length > 0) {
            const existingEvent = existingEvents[0]
            const eventStatus = existingEvent.status || 'UNKNOWN'
            const isCompleted = eventStatus === 'COMPLETED'
            const isScheduled = eventStatus === 'SCHEDULE'

            if (isCompleted) {
                throw new Error(
                    `An inspection has already been completed for this school on ${scheduledDate}. The program stage is not repeatable, so you cannot schedule another visit on this date.`
                )
            } else if (isScheduled) {
                throw new Error(
                    `A visit is already scheduled for this school on this date.`
                )
            } else {
                throw new Error(
                    `An event already exists for this school on ${scheduledDate} (status: ${eventStatus}). The program stage is not repeatable, so you cannot schedule another visit on this date.`
                )
            }
        }
    } catch (preCheckErr) {
        // If it's our custom error message, re-throw it
        if (
            preCheckErr.message?.includes('already') ||
            preCheckErr.message?.includes('completed') ||
            preCheckErr.message?.includes('scheduled')
        ) {
            throw preCheckErr
        }
        // Otherwise, log and continue - the actual API call will catch the conflict
        console.warn('Could not pre-check for existing events:', preCheckErr)
    }

    const payload = {
        events: [
            {
                program: INSPECTION_PROGRAM_UID,
                programStage: programStageId,
                orgUnit,
                enrollment: enrollmentId,
                trackedEntity: trackedEntityInstanceId,
                status: 'SCHEDULE',
                scheduledAt,
                assignedUser: assignedUserId
                    ? { uid: assignedUserId }
                    : undefined,
                dataValues: [],
            },
        ],
    }

    const res = await engine.mutate({
        type: 'create',
        resource: 'tracker?async=false',
        data: payload,
    })

    const id = extractImportReference(res)
    if (!id) {
        throw new Error('Could not determine event ID after scheduling visit')
    }

    return id
}
