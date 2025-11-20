/**
 * Centralized DHIS2 API Queries and Mutations
 *
 * This file contains all DHIS2 data queries and mutations used throughout the application.
 * Organized by domain: User, Events/Tracker, Organization Units, and Inspections.
 */

// === DHIS2 Tracker Program Configuration ===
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
// TODO: replace remaining usages with metadata-driven lookups.
export const PERFORMANCE_ELEMENT_UID = 'uH2ofT86Sbd'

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
 * Query to get organization units hierarchy (up to 5 levels deep)
 * Used in SchoolSelector for hierarchical school selection
 */

// Query to check if org unit has children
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
            paging: false,
        }),
    },
}

/**
 * Query to get a specific region with nested organization units
 * Used in Planner for Region 1 data
 */
export const regionQuery = {
    region1: {
        resource: `organisationUnits/${REGION1_UID}`,
        params: {
            fields: 'id,name,children[id,name,children[id,name,openingDate,children[id,name,openingDate,children[id,name,openingDate]]]]',
            paging: false,
        },
    },
}

// ========== EVENT/TRACKER QUERIES ==========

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
            fields: 'event,trackedEntityInstance,trackedEntity,enrollment,orgUnit,programStage,scheduledAt,status,assignedUser[uid,displayName]',
            paging: false,
        },
    },
}

/**
 * Query to get today's scheduled visits for a specific user (inspector)
 * Used in InspectionForm to show scheduled visit alert on step 1
 * Pass userId as parameter when using with lazy query
 */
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
            fields: 'event,trackedEntityInstance,trackedEntity,enrollment,orgUnit,programStage,scheduledAt,status,assignedUser[uid,displayName]',
            paging: false,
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
                fields: 'event,trackedEntityInstance,trackedEntity,enrollment,orgUnit,programStage,scheduledAt,status,assignedUser[uid,displayName]',
                paging: false,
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
            fields: 'event,trackedEntityInstance,trackedEntity,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            paging: false,
        },
    },
}

/**
 * Combined query for Planner page
 * Gets both region organization units and completed events
 */
/**
 * Query to get planner data: org units, program enrollment, and completed events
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
            paging: false,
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
            fields: 'event,trackedEntityInstance,trackedEntity,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            paging: false,
        },
    },
}

/**
 * Query to get the last completed inspection for a specific school
 * Used to pre-fill inspection form with previous data
 */
export const lastInspectionQuery = {
    events: {
        resource: 'events',
        params: ({ trackedEntityInstance }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_FINDINGS_STAGE_UID,
            trackedEntityInstance,
            order: 'occurredAt:desc',
            status: 'COMPLETED',
            fields: 'event,trackedEntityInstance,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            pageSize: 1,
        }),
    },
}

// ========== MUTATIONS ==========

/**
 * Mutation to create a new inspection event
 */
export const createEventMutation = {
    resource: 'tracker',
    type: 'create',
    data: ({ payload }) => payload,
}

/**
 * Mutation to update an existing inspection event
 * Uses importStrategy=UPDATE to modify existing events
 */
export const updateEventMutation = {
    resource: 'tracker?importStrategy=UPDATE&async=false',
    type: 'create', // POST with UPDATE strategy
    data: ({ payload }) => payload,
}

/**
 * Mutation to schedule a new inspection visit
 * Creates an event with SCHEDULE status
 * Using async=false to ensure immediate availability
 * Includes assignedUser to link inspector to the visit
 */
export const scheduleVisitMutation = {
    type: 'create',
    resource: 'tracker?async=false',
    data: ({ schoolId, date, assignedUserId }) => {
        const today = new Date().toISOString()

        const event = {
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_STAGE_UID,
            orgUnit: schoolId,
            status: 'SCHEDULE',
            occurredAt: today,
            scheduledAt: `${date}T00:00:00.000`,
            dataValues: [],
        }

        // Only add assignedUser if userId is provided
        if (assignedUserId) {
            event.assignedUser = {
                uid: assignedUserId,
            }
        }

        return {
            events: [event],
        }
    },
}

/**
 * Mutation to delete a scheduled visit
 * Uses importStrategy=DELETE to remove events
 */
export const deleteEventMutation = {
    resource: 'tracker?importStrategy=DELETE&async=false',
    type: 'create',
    data: ({ eventId }) => ({
        events: [
            {
                event: eventId,
            },
        ],
    }),
}
