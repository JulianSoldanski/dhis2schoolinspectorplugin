import { INSPECTION_PROGRAM_UID, TRACKED_ENTITY_TYPE_UID, TRACKER_ATTRIBUTE_IDS } from "./queries"

/**
 * Extracts the reference (UID) from any Tracker v2 API response.
 * Works across DHIS2 2.39–2.43+.
 */
const extractImportReference = (response) => {
  if (!response) return undefined

  const bundleReport = response?.bundleReport || response?.response?.bundleReport
  if (bundleReport?.typeReportMap) {
    for (const typeKey of Object.keys(bundleReport.typeReportMap)) {
      const typeReport = bundleReport.typeReportMap[typeKey]
      const objectReports = typeReport?.objectReports
      if (Array.isArray(objectReports) && objectReports.length > 0) {
        return (
          objectReports[0]?.uid ||
          objectReports[0]?.objectUid ||
          objectReports[0]?.object ||
          objectReports[0]?.reference
        )
      }
    }
  }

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
 * Build tracked entity attributes for the School TEI.
 */
export const buildTrackedEntityAttributes = ({ schoolId, schoolName, district }) => {
  const attributes = []
  if (schoolId) attributes.push({ attribute: TRACKER_ATTRIBUTE_IDS.SCHOOL_ID, value: schoolId })
  if (schoolName) attributes.push({ attribute: TRACKER_ATTRIBUTE_IDS.SCHOOL_NAME, value: schoolName })
  if (district) attributes.push({ attribute: TRACKER_ATTRIBUTE_IDS.DISTRICT, value: district })
  return attributes
}

/**
 * Find an existing Tracked Entity by attribute (e.g., School ID)
 */
export const findTrackedEntityInstance = async (engine, { attributeId, value }) => {
  if (!attributeId || !value) return null

  const query = {
    tracked: {
      resource: "tracker/trackedEntities",
      params: {
        filter: `${attributeId}:eq:${value}`,
        program: INSPECTION_PROGRAM_UID,
        fields: "trackedEntity,orgUnit,enrollments[enrollment,program,status]",
        pageSize: 1,
        skipPaging: true,
      },
    },
  }

  const data = await engine.query(query)
  const trackedEntities =
    data?.tracked?.instances ||
    data?.tracked?.trackedEntities ||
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
  if (!payload.orgUnit) throw new Error("Missing orgUnit in TEI payload")

  const entity = {
    trackedEntityType: TRACKED_ENTITY_TYPE_UID,
    ...payload,
  }

  const res = await dataEngine.mutate({
    resource: "tracker?async=false",
    type: "create",
    data: { trackedEntities: [entity] },
  })

  const id = extractImportReference(res)
  if (!id) {
    console.error("Full TEI creation response:", res)
    throw new Error("Could not determine trackedEntityInstance ID after creation")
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
  if (!trackedEntityInstance) throw new Error("Missing trackedEntityInstance for enrollment creation")

  const payload = {
    enrollments: [
      {
        program: INSPECTION_PROGRAM_UID,
        trackedEntity: trackedEntityInstance,
        orgUnit,
        enrolledAt: enrollmentDate || new Date().toISOString(),
        occurredAt: incidentDate || enrollmentDate || new Date().toISOString(),
        status: "ACTIVE",
      },
    ],
  }

  const res = await engine.mutate({
    type: "create",
    resource: "tracker?async=false",
    data: payload,
  })

  const id = extractImportReference(res)
  if (!id) {
    console.error("Full enrollment creation response:", res)
    throw new Error("Could not determine enrollment ID after creation")
  }

  return id
}

/**
 * Check if an enrollment already exists for this TEI and program.
 */
export const ensureActiveEnrollment = async (engine, { trackedEntityInstance, orgUnit }) => {
  const query = {
    enrollments: {
      resource: "tracker/enrollments",
      params: {
        program: INSPECTION_PROGRAM_UID,
        trackedEntity: trackedEntityInstance,
        orgUnit,
        status: "ACTIVE",
        fields: "enrollments[enrollment,status,orgUnit,program]",
        pageSize: 1,
        skipPaging: true,
      },
    },
  }

  const data = await engine.query(query)
  const enrollments =
    data?.enrollments?.enrollments ||
    data?.enrollments?.instances ||
    data?.enrollments?.items

  return Array.isArray(enrollments) && enrollments.length > 0
    ? enrollments[0].enrollment
    : null
}

/**
 * Create a Tracker event (inspection, textbooks, or action points)
 */
export const createEvent = async (engine, {
  enrollment,
  trackedEntityInstance,
  orgUnit,
  programStage,
  eventDate,
  status = "COMPLETED",
  dataValues = [],
}) => {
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
    type: "create",
    resource: "tracker?async=false",
    data: payload,
  })

  const id = extractImportReference(res)
  if (!id) {
    console.error("Full event creation response:", res)
    throw new Error("Could not determine event ID after creation")
  }

  return id
}

/**
 * Update an existing Tracker event
 */
export const updateEvent = async (engine, { event, dataValues = [], status = "COMPLETED" }) => {
  const payload = {
    events: [
      {
        event,
        status,
        dataValues,
      },
    ],
  }

  const res = await engine.mutate({
    type: "update",
    resource: "tracker?async=false",
    data: payload,
  })

  const id = extractImportReference(res)
  if (!id) {
    console.error("Full event update response:", res)
    throw new Error("Could not determine updated event ID")
  }

  return id
}

/**
 * Ensure both a tracked entity and active enrollment exist for a given school.
 */
export const ensureTrackerContext = async (engine, {
  orgUnit, schoolIdentifier, schoolName, districtName, visitDate, existingTrackedEntityInstance,
}) => {
  if (!orgUnit) throw new Error("Organisation unit is required for tracker context")

  let trackedEntityInstanceId = existingTrackedEntityInstance || null
  let existingTei = null

  if (!trackedEntityInstanceId && schoolIdentifier) {
    existingTei = await findTrackedEntityInstance(engine, {
      attributeId: TRACKER_ATTRIBUTE_IDS.SCHOOL_ID,
      value: schoolIdentifier,
    })
    trackedEntityInstanceId = existingTei?.trackedEntity
  }

  if (!trackedEntityInstanceId) {
    const attributes = buildTrackedEntityAttributes({ schoolId: schoolIdentifier, schoolName, district: districtName })
    trackedEntityInstanceId = await createTrackedEntityInstance(engine, { orgUnit, attributes })
  }

  let enrollmentId =
    existingTei?.enrollments?.find(
      (e) => e.program === INSPECTION_PROGRAM_UID && e.status === "ACTIVE"
    )?.enrollment

  if (!enrollmentId) {
    enrollmentId =
      (await ensureActiveEnrollment(engine, { trackedEntityInstance: trackedEntityInstanceId, orgUnit })) ||
      (await createEnrollment(engine, {
        trackedEntityInstance: trackedEntityInstanceId,
        orgUnit,
        enrollmentDate: visitDate,
        incidentDate: visitDate,
      }))
  }

  return { trackedEntityInstanceId, enrollmentId }
}

/**
 * Delete a Tracker event (Tracker v2 compliant)
 */
export const deleteTrackerEvent = async (engine, { eventId }) => {
  if (!eventId) throw new Error("Event ID is required for deletion")
  await engine.mutate({ type: "delete", resource: `tracker/events/${eventId}` })
  return eventId
}

/**
 * Reschedule a Tracker event (Tracker v2 compliant)
 */
export const rescheduleTrackerVisit = async (
  engine,
  { eventId, orgUnit, enrollment, trackedEntityInstance, scheduledDate, assignedUserId, programStageId }
) => {
  if (!eventId) throw new Error("Event ID is required to reschedule a visit")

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
        status: "SCHEDULE",
        assignedUser: assignedUserId ? { uid: assignedUserId } : undefined,
      },
    ],
  }

  const res = await engine.mutate({
    type: "update",
    resource: "tracker?async=false",
    data: payload,
  })

  const id = extractImportReference(res)
  if (!id) {
    console.error("Full event reschedule response:", res)
    throw new Error("Could not determine updated event ID after rescheduling")
  }

  return id
}

/**
 * Schedule a new Tracker visit (Tracker v2 compliant)
 */
export const scheduleTrackerVisit = async (
  engine,
  { orgUnit, schoolIdentifier, schoolName, districtName, scheduledDate, assignedUserId, programStageId }
) => {
  if (!orgUnit) throw new Error("Organisation unit is required to schedule a visit")
  if (!scheduledDate) throw new Error("Scheduled date is required to schedule a visit")

  const scheduledAt = `${scheduledDate}T00:00:00.000`
  const { trackedEntityInstanceId, enrollmentId } = await ensureTrackerContext(engine, {
    orgUnit, schoolIdentifier, schoolName, districtName, visitDate: scheduledDate,
  })

  const payload = {
    events: [
      {
        program: INSPECTION_PROGRAM_UID,
        programStage: programStageId,
        orgUnit,
        enrollment: enrollmentId,
        trackedEntity: trackedEntityInstanceId,
        status: "SCHEDULE",
        scheduledAt,
        assignedUser: assignedUserId ? { uid: assignedUserId } : undefined,
        dataValues: [],
      },
    ],
  }

  const res = await engine.mutate({
    type: "create",
    resource: "tracker?async=false",
    data: payload,
  })

  const id = extractImportReference(res)
  if (!id) {
    console.error("Full event scheduling response:", res)
    throw new Error("Could not determine event ID after scheduling visit")
  }

  return id
}
