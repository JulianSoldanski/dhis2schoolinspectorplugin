/**
 * Centralized DHIS2 API Queries and Mutations
 * 
 * This file contains all DHIS2 data queries and mutations used throughout the application.
 * Organized by domain: User, Events/Tracker, Organization Units, and Inspections.
 */

// === DHIS2 Tracker Program Configuration ===
export const INSPECTION_PROGRAM_UID = "UxK2o06ScIe"
export const INSPECTION_STAGE_UID = "eJiBjm9Rl7E"
export const PERFORMANCE_ELEMENT_UID = "uH2ofT86Sbd"
export const REGION1_UID = "yXVS0fePf7b"

// ========== USER QUERIES ==========

/**
 * Query to get current user information
 */
export const userQuery = { 
  me: { 
    resource: 'me' 
  } 
}

// ========== ORGANIZATION UNIT QUERIES ==========

/**
 * Query to get organization units hierarchy (up to 5 levels deep)
 * Used in SchoolSelector for hierarchical school selection
 */
export const orgUnitsQuery = {
  orgUnits: {
    resource: 'organisationUnits',
    params: {
      fields:
        'id,name,children[id,name,children[id,name,children[id,name,children[id,name,children[id,name]]]]]',
      paging: false,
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
      fields:
        "id,name,children[id,name,children[id,name,openingDate,children[id,name,openingDate,children[id,name,openingDate]]]]",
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
 * Query to get completed inspection events
 * Used in Planner to show inspection history
 */
export const completedEventsQuery = {
  events: {
    resource: "tracker/events",
    params: {
      program: INSPECTION_PROGRAM_UID,
      programStage: INSPECTION_STAGE_UID,
      order: "occurredAt:desc",
      status: "COMPLETED",
      fields: "event,orgUnit,occurredAt,dataValues[dataElement,value]",
      paging: false,
    },
  },
}

/**
 * Combined query for Planner page
 * Gets both region organization units and completed events
 */
export const plannerQuery = {
  region1: {
    resource: `organisationUnits/${REGION1_UID}`,
    params: {
      fields:
        "id,name,children[id,name,children[id,name,openingDate,children[id,name,openingDate,children[id,name,openingDate]]]]",
      paging: false,
    },
  },
  events: {
    resource: "tracker/events",
    params: {
      program: INSPECTION_PROGRAM_UID,
      programStage: INSPECTION_STAGE_UID,
      order: "occurredAt:desc",
      status: "COMPLETED",
      fields: "event,orgUnit,occurredAt,dataValues[dataElement,value]",
      paging: false,
    },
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
  type: 'create',  // POST with UPDATE strategy
  data: ({ payload }) => payload,
}

/**
 * Mutation to schedule a new inspection visit
 * Creates an event with SCHEDULE status
 */
export const scheduleVisitMutation = {
  type: "create",
  resource: "tracker",
  data: ({ schoolId, date }) => {
    const today = new Date().toISOString()

    return {
      events: [
        {
          program: INSPECTION_PROGRAM_UID,
          programStage: INSPECTION_STAGE_UID,
          orgUnit: schoolId,
          status: "SCHEDULE",
          occurredAt: today,
          scheduledAt: `${date}T00:00:00.000`,
          dataValues: [],
        },
      ],
    }
  },
}
