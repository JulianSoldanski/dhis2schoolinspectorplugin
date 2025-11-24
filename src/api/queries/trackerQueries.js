/**
 * DHIS2 Tracker API Query Definitions
 */

import {
    INSPECTION_PROGRAM_UID,
    INSPECTION_FINDINGS_STAGE_UID,
    REGION1_UID,
} from '../constants/dataElements.js'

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
 * Query to get Region 1 with nested organization units for school selector
 * Used in SchoolSelector component
 */
export const region1ForSelectorQuery = {
    region1: {
        resource: `organisationUnits/${REGION1_UID}`,
        params: {
            fields: 'id,name,children[id,name,children[id,name,children[id,name,children[id,name,children[id,name]]]]]',
            skipPaging: true,
        },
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
            fields: 'id,name,children[id,name,openingDate,children[id,name,openingDate,children[id,name,openingDate]]]]',
            skipPaging: true,
        },
    },
}

// ========== TRACKER EVENT QUERIES ==========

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
/**
 * Query to fetch all users for assigned person dropdown
 */
export const usersQuery = {
    users: {
        resource: 'users',
        params: {
            fields: 'id,displayName,userCredentials[username]',
            paging: false,
        },
    },
}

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

/**
 * Query to fetch action point status option set
 */
export const actionPointStatusOptionSetQuery = {
    optionSet: {
        resource: 'optionSets/tlBBrtz9yiQ',
        params: {
            fields: 'id,name,options[id,code,name,displayName]',
        },
    },
}

/**
 * Query to fetch textbook events for a specific enrollment and date
 */
export const textbooksEventsQuery = {
    events: {
        resource: 'tracker/events',
        params: ({ enrollment, occurredAt, program, programStage }) => ({
            program: program || 'YvsAUSlNNSL',
            programStage: programStage || 'EeTW0XJOcvd',
            enrollment,
            occurredAt,
            status: 'COMPLETED',
            fields: 'event,enrollment,occurredAt,dataValues[dataElement,value]',
            skipPaging: true,
        }),
    },
}

/**
 * Query to fetch old textbook events for deletion (used during form submission)
 */
export const oldTextbooksQuery = {
    events: {
        resource: 'tracker/events',
        params: ({ program, programStage, enrollment, occurredAt }) => ({
            program,
            programStage,
            enrollment,
            occurredAt,
            status: 'COMPLETED',
            fields: 'event,occurredAt',
            skipPaging: true,
        }),
    },
}

/**
 * Query to find a tracked entity instance by attribute
 */
export const findTrackedEntityQuery = {
    tracked: {
        resource: 'tracker/trackedEntities',
        params: ({ attributeId, value, program }) => ({
            filter: `${attributeId}:eq:${value}`,
            program: program || 'YvsAUSlNNSL',
            fields: 'trackedEntity,orgUnit,enrollments[enrollment,program,status]',
            pageSize: 1,
            skipPaging: true,
        }),
    },
}

/**
 * Query to fetch enrollments for a tracked entity instance
 */
export const enrollmentsQuery = {
    enrollments: {
        resource: 'tracker/enrollments',
        params: ({ trackedEntity, program }) => ({
            trackedEntity,
            program: program || 'YvsAUSlNNSL',
            fields: 'enrollment,status,program,orgUnit,trackedEntity,enrolledAt,occurredAt',
        }),
    },
}

/**
 * Query to check for existing events (used when scheduling visits)
 */
export const existingEventsQuery = {
    events: {
        resource: 'tracker/events',
        params: ({ program, programStage, orgUnit, enrollment }) => ({
            program: program || 'YvsAUSlNNSL',
            programStage,
            orgUnit,
            enrollment,
            fields: 'event,status,occurredAt,scheduledAt,orgUnit',
            skipPaging: true,
        }),
    },
}

// ========== ANALYTICS QUERIES ==========

/**
 * Query to get the latest completed inspection for a school by orgUnit
 * Used in SchoolDetails for analytics
 */
export const latestInspectionByOrgUnitQuery = {
    latestInspection: {
        resource: 'tracker/events',
        params: ({ orgUnitId, inspectionStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: inspectionStageId,
            orgUnit: orgUnitId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            pageSize: 1,
        }),
    },
}

/**
 * Query to get textbook events for a school by orgUnit
 * Used in SchoolDetails for analytics
 */
export const textbooksByOrgUnitQuery = {
    textbooks: {
        resource: 'tracker/events',
        params: ({ orgUnitId, textbooksStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: textbooksStageId,
            orgUnit: orgUnitId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,trackedEntity,enrollment,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            pageSize: 1000,
        }),
    },
}

/**
 * Query to get all scheduled visits (not filtered by user)
 * Used in VisitCalendar
 */
export const allScheduledVisitsQuery = {
    events: {
        resource: 'tracker/events',
        params: {
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_FINDINGS_STAGE_UID,
            status: 'SCHEDULE',
            order: 'scheduledAt:asc',
            fields: 'event,orgUnit,scheduledAt,status,enrollment,trackedEntity,assignedUser[uid,displayName]',
            skipPaging: true,
        },
    },
}

/**
 * Query to get historical events for a school by orgUnit
 * Used in HistoricalTrends component
 */
export const historicalEventsByOrgUnitQuery = {
    history: {
        resource: 'tracker/events',
        params: ({ orgUnitId, inspectionStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: inspectionStageId,
            orgUnit: orgUnitId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            skipPaging: true,
        }),
    },
}

/**
 * Query to get cluster metadata (school + parent + children)
 * Used in ClusterComparison component
 */
export const clusterMetaQuery = {
    school: {
        resource: 'organisationUnits',
        id: ({ schoolId }) => schoolId,
        params: {
            fields: 'id,name,parent[id,name,children[id,name]]',
        },
    },
}

/**
 * Query to get analytics events for cluster comparison
 * Used in ClusterComparison component
 */
export const clusterAnalyticsQuery = {
    analytics: {
        resource: 'tracker/events',
        params: ({ inspectionStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: inspectionStageId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            skipPaging: true,
        }),
    },
}
