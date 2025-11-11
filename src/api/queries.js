/**
 * Centralized DHIS2 API Queries and Mutations
 *
 * This file contains all DHIS2 data queries and mutations used throughout the application.
 * Organized by domain: User, Events/Tracker, Organization Units, and Inspections.
 */

// === DHIS2 Tracker Program Configuration ===
export const INSPECTION_PROGRAM_UID = 'UxK2o06ScIe'
export const INSPECTION_STAGE_UID = 'eJiBjm9Rl7E'
export const PERFORMANCE_ELEMENT_UID = 'uH2ofT86Sbd'
export const REGION1_UID = 'yXVS0fePf7b'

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
            fields: 'id,displayName,path,children::size',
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
            fields: 'id,name',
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
            status: 'SCHEDULE',
            order: 'scheduledAt:asc',
            fields: 'event,orgUnit,scheduledAt,status',
            skipPaging: true,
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
            programStage: INSPECTION_STAGE_UID,
            status: 'SCHEDULE',
            assignedUser: userId,
            order: 'scheduledAt:asc',
            fields: 'event,orgUnit,scheduledAt,status,assignedUser',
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
            const dateStr = today.toISOString().split('T')[0] // YYYY-MM-DD

            return {
                program: INSPECTION_PROGRAM_UID,
                status: 'SCHEDULE',
                assignedUser: userId,
                scheduledAt: dateStr, // Filter by today's date
                fields: 'event,orgUnit,scheduledAt,status,assignedUser',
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
            programStage: INSPECTION_STAGE_UID,
            order: 'occurredAt:desc',
            status: 'COMPLETED',
            fields: 'event,orgUnit,occurredAt,dataValues[dataElement,value]',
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
            programStage: INSPECTION_STAGE_UID,
            order: 'occurredAt:desc',
            status: 'COMPLETED',
            fields: 'event,orgUnit,occurredAt,dataValues[dataElement,value]',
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
        resource: 'tracker/events',
        params: ({ orgUnit }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: INSPECTION_STAGE_UID,
            orgUnit,
            order: 'occurredAt:desc',
            status: 'COMPLETED',
            fields: 'event,orgUnit,occurredAt,dataValues[dataElement,value]',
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
