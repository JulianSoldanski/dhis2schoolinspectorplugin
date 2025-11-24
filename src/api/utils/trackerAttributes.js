/**
 * Tracked Entity Attribute builders
 */

import { TRACKER_ATTRIBUTE_IDS } from '../constants/dataElements.js'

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
