import {
    INSPECTION_PROGRAM_UID,
    TRACKED_ENTITY_TYPE_UID,
    TRACKER_ATTRIBUTE_IDS,
} from './queries.js'

/**
 * Extracts the reference (UID) from any Tracker v2 API response.
 */
const extractImportReference = (response) => {
    if (!response) {
        return undefined
    }

    // New DHIS2 Tracker v2 structure
    const bundleReport =
        response?.bundleReport || response?.response?.bundleReport
    if (bundleReport?.typeReportMap) {
        for (const typeReports of Object.values(bundleReport.typeReportMap)) {
            if (
                typeReports?.objectReports &&
                typeReports.objectReports.length > 0
            ) {
                const obj = typeReports.objectReports[0]
                return obj?.uid || obj?.object || obj?.reference
            }
        }
    }

    // Fallback for older importSummaries format
    const importSummaries =
        response?.response?.importSummaries ||
        response?.importSummaries ||
        response?.response?.response?.importSummaries
    if (Array.isArray(importSummaries) && importSummaries.length > 0) {
        return importSummaries[0]?.reference
    }

    return response?.uid || response?.reference || response?.id
}

/**
 * Normalize a tracker date string (YYYY-MM-DD or ISO) so that it never points to the future.
 */
const clampToTodayIso = (dateString) => {
    const now = new Date()
    const fallback = now.toISOString()

    if (!dateString) {
        return fallback
    }

    const isoString = dateString.includes('T')
        ? dateString
        : `${dateString}T00:00:00.000Z`

    const parsed = new Date(isoString)
    if (Number.isNaN(parsed.getTime())) {
        return fallback
    }

    if (parsed.getTime() > now.getTime()) {
        return fallback
    }

    return isoString
}

/**
 * Build tracked entity attributes for the School TEI.
 */
export const buildTrackedEntityAttributes = ({
    schoolId,
    schoolName,
    district,
}) => {
    const attributes = []

    if (schoolId) {
        attributes.push({
            attribute: TRACKER_ATTRIBUTE_IDS.SCHOOL_ID,
            value: schoolId,
        })
    }
    if (schoolName) {
        attributes.push({
            attribute: TRACKER_ATTRIBUTE_IDS.SCHOOL_NAME,
            value: schoolName,
        })
    }
    if (district) {
        attributes.push({
            attribute: TRACKER_ATTRIBUTE_IDS.DISTRICT,
            value: district,
        })
    }

    return attributes
}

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

    const query = {
        tracked: {
            resource: 'tracker/trackedEntities',
            params: {
                filter: `${attributeId}:eq:${value}`,
                program: INSPECTION_PROGRAM_UID,
                fields: 'trackedEntity,orgUnit,enrollments[enrollment,program,status]',
                pageSize: 1,
                skipPaging: true,
            },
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
export async function createTrackedEntityInstance(dataEngine, payload) {
    if (!payload.orgUnit) {
        throw new Error('Missing orgUnit in TEI payload')
    }

    const entity = {
        trackedEntityType: TRACKED_ENTITY_TYPE_UID,
        ...payload,
    }

    const res = await dataEngine.mutate({
        resource: 'tracker?async=false',
        type: 'create',
        data: { trackedEntities: [entity] },
    })

    const id =
        res?.bundleReport?.typeReportMap?.TRACKED_ENTITY?.objectReports?.[0]
            ?.uid ||
        res?.bundleReport?.typeReportMap?.TRACKED_ENTITY?.objectReports?.[0]
            ?.object ||
        extractImportReference(res)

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
    { trackedEntityInstance, orgUnit, enrollmentDate, incidentDate }
) => {
    if (!trackedEntityInstance) {
        throw new Error('Missing trackedEntityInstance for enrollment creation')
    }

    const enrolledAt = clampToTodayIso(enrollmentDate)
    const occurredAt = clampToTodayIso(incidentDate || enrollmentDate)

    const payload = {
        enrollments: [
            {
                program: INSPECTION_PROGRAM_UID,
                trackedEntity: trackedEntityInstance,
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
 * Check if an active enrollment already exists for this TEI and program.
 * Works with Tracker v2 API structure.
 */
export const ensureActiveEnrollment = async (
    engine,
    { trackedEntityInstance }
) => {
    const query = {
        enrollments: {
            resource: 'tracker/enrollments',
            params: {
                program: INSPECTION_PROGRAM_UID,
                trackedEntity: trackedEntityInstance,
                status: 'ACTIVE',
                fields: 'enrollment,program,status,orgUnit,trackedEntity',
                skipPaging: true,
            },
        },
    }

    const data = await engine.query(query)

    // Handle possible shapes of tracker/enrollments response
    const enrollments =
        data?.enrollments?.enrollments ||
        data?.enrollments?.instances ||
        data?.enrollments?.items ||
        data?.enrollments

    if (Array.isArray(enrollments) && enrollments.length > 0) {
        // DHIS2 2.42+ usually returns directly: [{ enrollment, program, status }]
        const first = enrollments[0]
        return first?.enrollment || first?.id || first?.uid
    }

    return null
}

/**
 * Create a Tracker event (inspection, textbooks, or action points)
 */
export const createEvent = async (
    engine,
    {
        enrollment,
        trackedEntityInstance,
        orgUnit,
        programStage,
        eventDate,
        status = 'COMPLETED',
        dataValues = [],
    }
) => {
    const payload = {
        events: [
            {
                program: INSPECTION_PROGRAM_UID,
                programStage,
                enrollment,
                trackedEntity: trackedEntityInstance,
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

    console.log('Event creation response:', JSON.stringify(res, null, 2))

    // Check for validation errors in the response - check multiple possible response structures
    const responseStatus = res?.response?.status || res?.status || res?.bundleReport?.status
    const errorReports = res?.response?.validationReport?.errorReports || 
                        res?.validationReport?.errorReports ||
                        res?.bundleReport?.typeReportMap?.EVENT?.objectReports?.[0]?.errorReports ||
                        []
    
    if (responseStatus === 'ERROR' || errorReports.length > 0) {
        const errorMessages = errorReports.map(er => er.message || er).join('; ')
        console.error('Event creation failed with validation errors:', {
            responseStatus,
            errorReports,
            fullResponse: res
        })
        throw new Error(`Failed to create event: ${errorMessages || 'Unknown error'}`)
    }

    // Check if any events were ignored
    const stats = res?.response?.stats || res?.stats || res?.bundleReport?.stats
    if (stats?.ignored > 0) {
        console.warn('Some events were ignored:', stats)
    }

    const id = extractImportReference(res)
    if (!id) {
        console.error('Event creation response (no ID found):', JSON.stringify(res, null, 2))
        // Don't throw here - maybe the event was created but we can't extract the ID
        // Let's check if there are any object reports
        const objectReports = res?.bundleReport?.typeReportMap?.EVENT?.objectReports || []
        if (objectReports.length > 0) {
            const firstReport = objectReports[0]
            console.log('Found object report:', firstReport)
            return firstReport.uid || firstReport.object || firstReport.reference
        }
        throw new Error('Could not determine event ID after creation')
    }

    return id
}

/**
 * Update an existing Tracker event
 * Note: enrollment must be provided and cannot be changed, so it must be the existing event's enrollment
 */
export const updateEvent = async (
    engine,
    {
        event,
        enrollment,
        trackedEntityInstance,
        orgUnit,
        programStage,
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
                program: INSPECTION_PROGRAM_UID,
                programStage,
                enrollment,
                trackedEntity: trackedEntityInstance,
                orgUnit,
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

    console.log('Event update response:', JSON.stringify(res, null, 2))

    // Check for validation errors in the response - check multiple possible response structures
    const responseStatus = res?.response?.status || res?.status || res?.bundleReport?.status
    const errorReports = res?.response?.validationReport?.errorReports || 
                        res?.validationReport?.errorReports ||
                        res?.bundleReport?.typeReportMap?.EVENT?.objectReports?.[0]?.errorReports ||
                        []
    
    if (responseStatus === 'ERROR' || errorReports.length > 0) {
        const errorMessages = errorReports.map(er => er.message || er).join('; ')
        console.error('Event update failed with validation errors:', {
            responseStatus,
            errorReports,
            fullResponse: res
        })
        throw new Error(`Failed to update event: ${errorMessages || 'Unknown error'}`)
    }

    // Check if any events were ignored
    const stats = res?.response?.stats || res?.stats || res?.bundleReport?.stats
    if (stats?.ignored > 0) {
        console.warn('Some events were ignored:', stats)
    }

    const id = extractImportReference(res)
    if (!id) {
        console.error('Event update response (no ID found):', JSON.stringify(res, null, 2))
        // Don't throw here - maybe the event was updated but we can't extract the ID
        // Let's check if there are any object reports
        const objectReports = res?.bundleReport?.typeReportMap?.EVENT?.objectReports || []
        if (objectReports.length > 0) {
            const firstReport = objectReports[0]
            console.log('Found object report:', firstReport)
            return firstReport.uid || firstReport.object || firstReport.reference || event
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
        visitDate,
        existingTrackedEntityInstance,
    }
) => {
    if (!orgUnit) {
        throw new Error('Organisation unit is required for tracker context')
    }

    let trackedEntityInstanceId = existingTrackedEntityInstance || null
    let existingTei = null

    // 1️⃣ Find existing TEI by school identifier
    if (!trackedEntityInstanceId && schoolIdentifier) {
        existingTei = await findTrackedEntityInstance(engine, {
            attributeId: TRACKER_ATTRIBUTE_IDS.SCHOOL_ID,
            value: schoolIdentifier,
        })
        trackedEntityInstanceId = existingTei?.trackedEntity
    }

    // 2️⃣ Create TEI if not found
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

    // 3️⃣ Complete any active enrollments for this TEI in this program
    if (trackedEntityInstanceId) {
        console.log('trackedEntityInstanceId', trackedEntityInstanceId)
        try {
            const enrollmentsRes = await engine.query({
                enrollments: {
                    resource: 'tracker/enrollments',
                    params: {
                        trackedEntity: trackedEntityInstanceId,
                        program: INSPECTION_PROGRAM_UID,
                        fields: 'enrollment,status,program,orgUnit,trackedEntity,enrolledAt,occurredAt',
                    },
                },
            })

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
                                enrolledAt:
                                    enrollment?.enrolledAt ||
                                    clampToTodayIso(visitDate),
                                occurredAt:
                                    enrollment?.occurredAt ||
                                    clampToTodayIso(visitDate),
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

    // 4️⃣ Always create a new enrollment
    const enrollmentId = await createEnrollment(engine, {
        trackedEntityInstance: trackedEntityInstanceId,
        orgUnit,
        enrollmentDate: visitDate,
        incidentDate: visitDate,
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
        type: 'update',
        resource: 'tracker?async=false',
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
