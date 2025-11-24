/**
 * Utility functions for DHIS2 Tracker API operations
 */

/**
 * Extracts the reference (UID) from any Tracker v2 API response.
 */
export const extractImportReference = (response) => {
    if (!response?.bundleReport?.typeReportMap) {
        return undefined
    }

    // DHIS2 Tracker v2 structure - extract UID from first object report
    for (const typeReports of Object.values(
        response.bundleReport.typeReportMap
    )) {
        if (
            typeReports?.objectReports &&
            typeReports.objectReports.length > 0
        ) {
            return typeReports.objectReports[0]?.uid
        }
    }

    return undefined
}

/**
 * Normalize a date string to ISO format (YYYY-MM-DD or ISO string).
 */
export const normalizeToIso = (dateString) => {
    if (!dateString) {
        return new Date().toISOString()
    }

    // If already in ISO format, return as-is
    if (dateString.includes('T')) {
        return dateString
    }

    // Convert YYYY-MM-DD to ISO format
    return `${dateString}T00:00:00.000Z`
}
