import { ACTION_POINT_DATA_ELEMENT_CODES } from '../api/constants/actionPoints.js'
import { normalizeDateValue } from './validation.js'

export const prepareConfirmedActionPoints = (
    actionPoints = [],
    {
        descriptionDataElement = ACTION_POINT_DATA_ELEMENT_CODES.description,
        statusDataElement = ACTION_POINT_DATA_ELEMENT_CODES.status,
        dueDateDataElement = ACTION_POINT_DATA_ELEMENT_CODES.dueDate,
    } = {}
) => {
    if (!Array.isArray(actionPoints) || actionPoints.length === 0) {
        return []
    }

    // Map status values to indices: 0 = Pending, 1 = In Progress, 2 = Completed
    const statusToIndex = (status) => {
        const statusUpper = String(status || '').toUpperCase()
        if (statusUpper === 'PENDING' || statusUpper === '0') {
            return '0'
        }
        if (
            statusUpper === 'IN_PROGRESS' ||
            statusUpper === 'IN PROGRESS' ||
            statusUpper === '1'
        ) {
            return '1'
        }
        if (statusUpper === 'COMPLETED' || statusUpper === '2') {
            return '2'
        }
        // Default to Pending (0) if status is not recognized
        return '0'
    }

    const pushIfPresent = ({ target, dataElement, rawValue, normalizer }) => {
        if (!dataElement) {
            return
        }
        const value =
            typeof normalizer === 'function' ? normalizer(rawValue) : rawValue
        if (value === undefined || value === null || value === '') {
            return
        }
        target.push({
            dataElement,
            value,
        })
    }

    return actionPoints
        .filter((ap) => ap && ap.confirmed)
        .map((ap) => {
            const dataValues = []
            const description =
                typeof ap.description === 'string'
                    ? ap.description.trim()
                    : ap.description !== undefined && ap.description !== null
                    ? String(ap.description)
                    : ''
            pushIfPresent({
                target: dataValues,
                dataElement: descriptionDataElement,
                rawValue: description,
            })
            pushIfPresent({
                target: dataValues,
                dataElement: statusDataElement,
                rawValue: statusToIndex(ap.status || 'PENDING'),
            })
            pushIfPresent({
                target: dataValues,
                dataElement: dueDateDataElement,
                rawValue: ap.dueDate,
                normalizer: normalizeDateValue,
            })

            return dataValues.length > 0 ? { dataValues } : null
        })
        .filter(Boolean)
}
