// ========== DHIS2 TRACKER PROGRAM CONFIGURATION ==========

export const INSPECTION_PROGRAM_UID = 'YvsAUSlNNSL'
export const TRACKED_ENTITY_TYPE_UID = 'tKEZhFfAd8S'
export const INSPECTION_FINDINGS_STAGE_UID = 'Fz2XnfFM1Zd'
export const TEXTBOOKS_STAGE_UID = 'EeTW0XJOcvd'
export const ACTION_POINTS_STAGE_UID = 'qo8gghpSpnZ'
export const INSPECTION_STAGE_UID = INSPECTION_FINDINGS_STAGE_UID
export const REGION1_UID = 'yXVS0fePf7b'

export const TRACKER_ATTRIBUTE_IDS = {
    SCHOOL_ID: 'VUSCHOcTiXY',
    SCHOOL_NAME: 'l4F6FQVSDYA',
    DISTRICT: 'Ea8kwlWZWsp',
}

export const PROGRAM_STAGE_CONFIG = {
    inspectionFindings: {
        key: 'inspectionFindings',
        name: 'Inspection Findings',
        fallbackUid: INSPECTION_FINDINGS_STAGE_UID,
        repeatable: false,
    },
    textbooks: {
        key: 'textbooks',
        name: 'Textbooks',
        fallbackUid: TEXTBOOKS_STAGE_UID,
        repeatable: true,
    },
    actionPoints: {
        key: 'actionPoints',
        name: 'Action Points',
        fallbackUid: ACTION_POINTS_STAGE_UID,
        repeatable: true,
    },
}

// Legacy fallback constants still used in parts of the app.
export const PERFORMANCE_ELEMENT_UID = 'uH2ofT86Sbd'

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

    const enrolledAt = clampToTodayIso(enrollmentDate)
    const occurredAt = clampToTodayIso(incidentDate || enrollmentDate)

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
 * Check if an active enrollment already exists for this TEI and program.
 * Works with Tracker v2 API structure.
 */
export const ensureActiveEnrollment = async (engine, { trackedEntity }) => {
    const query = {
        enrollments: {
            resource: 'tracker/enrollments',
            params: {
                program: INSPECTION_PROGRAM_UID,
                trackedEntity,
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

    // Check for validation errors in the response - check multiple possible response structures
    const responseStatus =
        res?.response?.status || res?.status || res?.bundleReport?.status
    const errorReports =
        res?.response?.validationReport?.errorReports ||
        res?.validationReport?.errorReports ||
        res?.bundleReport?.typeReportMap?.EVENT?.objectReports?.[0]
            ?.errorReports ||
        []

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
    const stats = res?.response?.stats || res?.stats || res?.bundleReport?.stats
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
            const firstReport = objectReports[0]
            return (
                firstReport.uid || firstReport.object || firstReport.reference
            )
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

    // Check for validation errors in the response - check multiple possible response structures
    const responseStatus =
        res?.response?.status || res?.status || res?.bundleReport?.status
    const errorReports =
        res?.response?.validationReport?.errorReports ||
        res?.validationReport?.errorReports ||
        res?.bundleReport?.typeReportMap?.EVENT?.objectReports?.[0]
            ?.errorReports ||
        []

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
    const stats = res?.response?.stats || res?.stats || res?.bundleReport?.stats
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
            const firstReport = objectReports[0]
            console.log('Found object report:', firstReport)
            return (
                firstReport.uid ||
                firstReport.object ||
                firstReport.reference ||
                event
            )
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

    // Always create a new enrollment
    const enrollmentId = await createEnrollment(engine, {
        trackedEntity: trackedEntityInstanceId,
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
        const existingEventsQuery = {
            events: {
                resource: 'tracker/events',
                params: {
                    program: INSPECTION_PROGRAM_UID,
                    programStage: programStageId,
                    orgUnit: orgUnit, // Filter by the specific school
                    enrollment: enrollmentId,
                    fields: 'event,status,occurredAt,scheduledAt,orgUnit',
                    skipPaging: true,
                },
            },
        }
        const existingEventsData = await engine.query(existingEventsQuery)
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

// ========== PROGRAM METADATA QUERIES ==========

/**
 * Query to get program metadata including stages and data elements
 */
export const inspectionProgramMetadataQuery = {
    program: {
        resource: `programs/${INSPECTION_PROGRAM_UID}`,
        params: {
            fields: [
                'id,displayName,trackedEntityType[id]',
                'programTrackedEntityAttributes[trackedEntityAttribute[id,code,displayName]]',
                'programStages[id,displayName,repeatable,programStageDataElements[dataElement[id,code,displayName,formName,optionSet[id,displayName,code,options[id,code,displayName]]]]]',
            ].join(','),
        },
    },
}

export const actionPointProgramMetadataQuery = {
    program: {
        resource: 'programs/GrG8mVORNbt',
        params: {
            fields: 'id,displayName,trackedEntityType[id],programTrackedEntityAttributes[trackedEntityAttribute[id,code,displayName,optionSet[id,options[id,code,displayName]]]],programStages[id,displayName,programStageDataElements[dataElement[id,code,displayName,optionSet[id,options[id,code,displayName]]]]]',
        },
    },
}

/**
 * Build an index of program stages and data elements for quick lookup
 */
export const buildProgramMetadataIndex = (programMetadata) => {
    if (!programMetadata) {
        return { stagesByName: {}, dataElementsByStage: {} }
    }

    const stagesByName = {}
    const dataElementsByStage = {}

    ;(programMetadata.programStages || []).forEach((stage) => {
        const key = stage.displayName?.toLowerCase()
        if (key) {
            stagesByName[key] = stage
        }

        const ded = {}
        ;(stage.programStageDataElements || []).forEach((pde) => {
            const { dataElement } = pde
            if (!dataElement) {
                return
            }
            const identifiers = [
                dataElement.id,
                dataElement.code,
                dataElement.displayName,
                dataElement.formName,
            ]
                .filter(Boolean)
                .map((val) => val.toLowerCase())

            identifiers.forEach((identifier) => {
                if (!ded[identifier]) {
                    ded[identifier] = dataElement
                }
            })
        })

        dataElementsByStage[stage.id] = ded
    })

    return { stagesByName, dataElementsByStage }
}

/**
 * Resolve a program stage ID from metadata using key, name, or UID
 */
export const resolveProgramStageId = (programMetadata, stageKeyOrName) => {
    if (!stageKeyOrName) {
        return undefined
    }
    const config =
        PROGRAM_STAGE_CONFIG[stageKeyOrName] ||
        Object.values(PROGRAM_STAGE_CONFIG).find(
            (stage) =>
                stage.name?.toLowerCase() === stageKeyOrName.toLowerCase() ||
                stage.fallbackUid === stageKeyOrName
        )

    const desiredName = config?.name || stageKeyOrName
    const desiredUid = config?.fallbackUid || stageKeyOrName

    const stages = programMetadata?.programStages || []

    const byId = stages.find((stage) => stage.id === desiredUid)
    if (byId) {
        return byId.id
    }

    const byName = stages.find(
        (stage) =>
            stage.displayName?.toLowerCase() === desiredName.toLowerCase()
    )
    if (byName) {
        return byName.id
    }

    const idx = buildProgramMetadataIndex(programMetadata)
    const byIndex = idx.stagesByName[desiredName.toLowerCase()]
    if (byIndex) {
        return byIndex.id
    }

    return desiredUid
}

/**
 * Resolve a data element ID from metadata
 */
export const resolveDataElementId = (
    programMetadata,
    stageKeyOrId,
    dataElementIdentifier
) => {
    if (!dataElementIdentifier) {
        return undefined
    }

    const stageId =
        resolveProgramStageId(programMetadata, stageKeyOrId) || stageKeyOrId
    const stages = programMetadata?.programStages || []
    const stage = stages.find((s) => s.id === stageId)
    if (!stage) {
        return undefined
    }

    const index = buildProgramMetadataIndex(programMetadata)
    const ded = index.dataElementsByStage[stage.id] || {}
    const identifier = dataElementIdentifier.toLowerCase()

    if (ded[identifier]) {
        return ded[identifier].id
    }

    // Fallback to matching id directly if identifier is already the UID
    const fallback = stage.programStageDataElements?.find(
        (pde) => pde.dataElement?.id === dataElementIdentifier
    )
    return fallback?.dataElement?.id
}

/**
 * Resolve a program stage data element object from metadata
 */
export const resolveProgramStageDataElement = (
    programMetadata,
    stageKeyOrId,
    dataElementIdentifier
) => {
    if (!dataElementIdentifier) {
        return undefined
    }

    const stageId =
        resolveProgramStageId(programMetadata, stageKeyOrId) || stageKeyOrId
    const stages = programMetadata?.programStages || []
    const stage = stages.find((s) => s.id === stageId)
    if (!stage) {
        return undefined
    }

    const index = buildProgramMetadataIndex(programMetadata)
    const ded = index.dataElementsByStage[stage.id] || {}
    const identifier = dataElementIdentifier.toLowerCase()

    if (ded[identifier]) {
        return ded[identifier]
    }

    return stage.programStageDataElements?.find(
        (pde) => pde.dataElement?.id === dataElementIdentifier
    )?.dataElement
}

// ========== USER QUERIES ==========

/**
 * Query to get current user information
 */
export const userQuery = {
    me: {
        resource: 'me',
    },
}

// ========== ORGANIZATION UNIT QUERIES ==========

/**
 * Query to get organization units hierarchy
 */
export const orgUnitsQuery = {
    orgUnit: {
        resource: 'organisationUnits',
        id: ({ id }) => id,
        params: {
            fields: 'id,displayName,code,path,children::size,ancestors[id,displayName,level]',
        },
    },
}

/**
 * Query to get organization units by IDs
 * Used to map org unit IDs to names
 */
export const orgUnitsByIdsQuery = {
    orgs: {
        resource: 'organisationUnits',
        params: ({ ids }) => ({
            filter: `id:in:[${ids.join(',')}]`,
            fields: 'id,name,code,parent[id,name],ancestors[id,name,level]',
            skipPaging: true,
        }),
    },
}

/**
 * Query to get a specific region with nested organization units
 * Used in School Dashboard for Region 1 data
 */
export const regionQuery = {
    region1: {
        resource: `organisationUnits/${REGION1_UID}`,
        params: {
            fields: 'id,name,children[id,name,children[id,name,openingDate,children[id,name,openingDate,children[id,name,openingDate]]]]',
            skipPaging: true,
        },
    },
}

// ========== TRACKER EVENT QUERIES ==========

/**
 * Query to get scheduled inspection visits
 * Status: SCHEDULE (not yet completed)
 */
export const scheduledEventsQuery = {
    events: {
        resource: 'tracker/events',
        params: {
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_FINDINGS_STAGE_UID,
            status: 'SCHEDULE',
            order: 'scheduledAt:asc',
            fields: 'event,trackedEntity,enrollment,orgUnit,programStage,scheduledAt,status,assignedUser[uid,displayName]',
            skipPaging: true,
        },
    },
}

/**
 * Query to get scheduled visits for a specific user (all dates)
 * Used in Planner calendar to show user's assigned visits
 */
export const userScheduledVisitsQuery = {
    events: {
        resource: 'tracker/events',
        params: ({ userId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_FINDINGS_STAGE_UID,
            status: 'SCHEDULE',
            assignedUser: userId,
            order: 'scheduledAt:asc',
            fields: 'event,trackedEntity,enrollment,orgUnit,programStage,scheduledAt,status,assignedUser[uid,displayName]',
            skipPaging: true,
        }),
    },
}

/**
 * Query to get scheduled visits for the current day for a specific user
 * Used in InspectionForm to show today's visits
 */
export const todayScheduledVisitsQuery = {
    events: {
        resource: 'tracker/events',
        params: ({ userId }) => {
            const today = new Date()
            const dateStr = today.toISOString().split('T')[0]

            return {
                program: INSPECTION_PROGRAM_UID,
                programStage: INSPECTION_FINDINGS_STAGE_UID,
                status: 'SCHEDULE',
                assignedUser: userId,
                scheduledAt: dateStr,
                fields: 'event,trackedEntity,enrollment,orgUnit,programStage,scheduledAt,status,assignedUser[uid,displayName]',
                skipPaging: true,
            }
        },
    },
}

/**
 * Query to get completed inspection events
 * Used in Planner to show inspection history
 */
export const completedEventsQuery = {
    events: {
        resource: 'tracker/events',
        params: {
            program: INSPECTION_PROGRAM_UID,
            order: 'occurredAt:desc',
            status: 'COMPLETED',
            fields: 'event,trackedEntity,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            skipPaging: true,
        },
    },
}

/**
 * Query to get dashboard data: org units, program enrollment, and completed events
 * Note: scheduledEvents are fetched separately using userScheduledVisitsQuery
 */
export const plannerQuery = {
    me: {
        resource: 'me',
        params: {
            fields: 'id,displayName',
        },
    },
    region1: {
        resource: `organisationUnits/${REGION1_UID}`,
        params: {
            fields: 'id,name,children[id,name,children[id,name,openingDate,children[id,name,openingDate,children[id,name,openingDate]]]]',
            skipPaging: true,
        },
    },
    // Get program metadata to see which org units are enrolled
    programOrgUnits: {
        resource: `programs/${INSPECTION_PROGRAM_UID}`,
        params: {
            fields: 'organisationUnits[id]',
        },
    },
    events: {
        resource: 'tracker/events',
        params: {
            program: INSPECTION_PROGRAM_UID,
            order: 'occurredAt:desc',
            status: 'COMPLETED',
            fields: 'event,trackedEntity,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            skipPaging: true,
        },
    },
}

/**
 * Query to get the last completed inspection for a specific school
 * Used to pre-fill inspection form with previous data
 * Updated to use Tracker API: changed from 'events' to 'tracker/events'
 * and 'trackedEntityInstance' to 'trackedEntity'
 */
export const lastInspectionQuery = {
    events: {
        resource: 'tracker/events',
        params: ({ trackedEntity }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_FINDINGS_STAGE_UID,
            trackedEntity,
            order: 'occurredAt:desc',
            status: 'COMPLETED',
            fields: 'event,trackedEntity,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            pageSize: 1,
        }),
    },
}

/**
 * Query to fetch action points for a school by school name
 * Action points are stored as tracked entities in the action point program
 * Status is stored as a data value in events, not as an attribute
 */
export const actionPointsQuery = {
    trackedEntities: {
        resource: 'tracker/trackedEntities',
        params: ({ schoolName, program }) => ({
            program: program || 'GrG8mVORNbt',
            filter: `l4F6FQVSDYA:eq:${schoolName}`, // Filter by school name attribute
            fields: 'trackedEntity,attributes[attribute,value],enrollments[enrollment,status,events[event,programStage,occurredAt,dataValues[dataElement,value]]]',
            skipPaging: true,
        }),
    },
}
