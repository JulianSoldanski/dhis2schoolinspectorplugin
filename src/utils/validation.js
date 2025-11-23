export function validateTextInput(input) {
    return typeof input === 'string' && input.trim().length > 0
}

export function validateNumberInput(input) {
    if (input === '' || input === null || input === undefined) {
        return false
    }
    const num = Number(input)
    return Number.isFinite(num) && num >= 0
}

export function validateDateInput(dateString) {
    if (!dateString || typeof dateString !== 'string') {
        return false
    }

    // ✅ match YYYY-MM-DD pattern
    const regex = /^\d{4}-\d{2}-\d{2}$/
    if (!regex.test(dateString)) {
        return false
    }

    // ✅ ensure valid date
    const date = new Date(dateString)
    if (isNaN(date.getTime())) {
        return false
    }

    // ✅ ensure not in the past
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const selected = new Date(dateString)

    return selected >= today
}

/**
 * Validates performance score and returns true if valid
 * @param {number|string} score - The performance score to validate
 * @returns {boolean} - True if score is a valid number
 */
export function validatePerformanceScore(score) {
    const num = Number(score)
    return !isNaN(num) && num > 0
}

/**
 * Validates organization unit structure
 * @param {object} orgUnit - Organization unit object
 * @returns {boolean} - True if valid organization unit
 */
export function validateOrgUnit(orgUnit) {
    return orgUnit && typeof orgUnit === 'object' && orgUnit.id && orgUnit.name
}

/**
 * Validates if an array has elements
 * @param {array} arr - Array to validate
 * @returns {boolean} - True if array exists and has elements
 */
export function validateArrayNotEmpty(arr) {
    return Array.isArray(arr) && arr.length > 0
}

/**
 * Validates form object has no errors
 * @param {object} errors - Errors object
 * @returns {boolean} - True if no errors
 */
export function validateNoErrors(errors) {
    return typeof errors === 'object' && Object.keys(errors).length === 0
}

/**
 * Validates email format
 * @param {string} email - Email address to validate
 * @returns {boolean} - True if valid email format
 */
export function validateEmail(email) {
    if (!email || typeof email !== 'string') {
        return false
    }
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return regex.test(email.trim())
}

/**
 * Normalizes a date value to YYYY-MM-DD format for HTML date inputs
 * @param {string|Date} value - Date value to normalize
 * @returns {string} - Normalized date string in YYYY-MM-DD format, or empty string if invalid
 */
export function normalizeDateValue(value) {
    if (!value) {
        return ''
    }
    if (value instanceof Date) {
        return value.toISOString().split('T')[0]
    }
    if (typeof value === 'string') {
        return value.includes('T') ? value.split('T')[0] : value
    }
    return String(value)
}

/**
 * Normalizes events from Tracker API responses
 * Handles various response formats from DHIS2 Tracker API
 * @param {any} raw - Raw API response
 * @returns {Array} - Normalized array of events
 */
export function normalizeEvents(raw) {
    if (!raw) {
        return []
    }

    const candidates = raw.events ?? raw.instances ?? raw.items ?? raw
    if (Array.isArray(candidates)) {
        return candidates
    }
    if (Array.isArray(candidates?.events)) {
        return candidates.events
    }
    if (Array.isArray(candidates?.instances)) {
        return candidates.instances
    }
    if (Array.isArray(candidates?.items)) {
        return candidates.items
    }
    return []
}
