/**
 * Calculate performance score based on:
 * - Last visit recency (0-3 points)
 * - Standards met (0-5 points)
 * - Action points status (0-2 points)
 *
 * Total: 0-10 points
 *
 * @param {Object} params
 * @param {string} lastVisit - Last visit date (ISO string or 'Never')
 * @param {string} standardsMet - Standards met in format "X/5" or "—"
 * @param {Array} actionPoints - Array of action point events with dataValues
 * @returns {number} - Performance score from 0-10
 */
export const calculatePerformanceScore = ({
    lastVisit,
    standardsMet,
    actionPoints = [],
}) => {
    let score = 0

    // 1. Last Visit Score (0-3 points)
    // Recent visit (within last 6 months): 3 points
    // Visit 6-12 months ago: 2 points
    // Visit 12-24 months ago: 1 point
    // No visit or >24 months: 0 points
    if (lastVisit && lastVisit !== 'Never') {
        try {
            const visitDate = new Date(lastVisit)
            const now = new Date()
            const monthsDiff =
                (now.getFullYear() - visitDate.getFullYear()) * 12 +
                (now.getMonth() - visitDate.getMonth())

            if (monthsDiff <= 6) {
                score += 3
            } else if (monthsDiff <= 12) {
                score += 2
            } else if (monthsDiff <= 24) {
                score += 1
            }
            // >24 months: 0 points
        } catch (e) {
            // Invalid date: 0 points
        }
    }
    // No visit: 0 points

    // 2. Standards Met Score (0-5 points)
    // Each standard met = 1 point
    if (standardsMet && standardsMet !== '—') {
        const match = standardsMet.match(/^(\d+)\/5$/)
        if (match) {
            const met = Number(match[1])
            score += met
        }
    }
    // No standards data: 0 points

    // 3. Action Points Status Score (0-2 points)
    // All completed: 2 points
    // Some completed, some pending/in progress: 1 point
    // All pending/in progress or no action points: 0 points
    if (actionPoints && actionPoints.length > 0) {
        const ACTION_POINT_STATUS_ELEMENT = 'aQjcRk6rtKD' // Status data element ID
        const statuses = actionPoints
            .map((event) => {
                const statusValue = event.dataValues?.find(
                    (dv) => dv.dataElement === ACTION_POINT_STATUS_ELEMENT
                )?.value
                return statusValue
            })
            .filter(Boolean)

        if (statuses.length > 0) {
            // Check for completed status (could be "COMPLETED", "2", or other codes)
            const completedCount = statuses.filter((s) => {
                const statusStr = String(s).toUpperCase()
                return (
                    statusStr === 'COMPLETED' ||
                    statusStr === '2' ||
                    statusStr.includes('COMPLETE')
                )
            }).length

            if (completedCount === statuses.length && statuses.length > 0) {
                // All completed
                score += 2
            } else if (completedCount > 0) {
                // Some completed
                score += 1
            }
            // None completed: 0 points
        }
    }
    // No action points: 0 points

    return Math.min(10, Math.max(0, score))
}
