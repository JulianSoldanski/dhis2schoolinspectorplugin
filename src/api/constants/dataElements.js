/**
 * Data element IDs and program configuration used across the application
 *
 * This file contains all data element UIDs for:
 * - Inspection Findings (basic infrastructure and student/teacher counts)
 * - Textbooks (grade, course, and count - resolved dynamically by name)
 * - Action Points (see src/constants/actionPoints.js)
 * - Comments and other metadata
 * - Program and program stage UIDs
 * - Tracked entity attributes
 */

// ========== INSPECTION FINDINGS DATA ELEMENTS ==========
// These are used in the Inspection Findings program stage
export const INSPECTION_FINDINGS_DATA_ELEMENTS = {
    // Infrastructure
    SEATS: 'CwCO0onUS3i', // Seats (chairs + tables combined)
    TEXTBOOKS_TOTAL: 'USYxhF6H5FR', // Total number of textbooks
    CLASSROOMS: 'ya5SyA5hej4', // Number of classrooms

    // Toilets
    TOILETS_UNISEX: 'I13NTyLrHBm', // Toilets (teachers/unisex)
    TOILETS_MALE: 'QXcKg7GSr4e', // Toilets (boys)
    TOILETS_FEMALE: 'OGmIo4kFUYr', // Toilets (girls)

    // Students
    FEMALE_STUDENTS: 'I6aqhOJ2rDV', // Female students
    MALE_STUDENTS: 'cHMygNmoXlN', // Male students

    // Teachers
    FEMALE_TEACHERS: 'GeTJ7TuFmKX', // Female teachers
    MALE_TEACHERS: 'L5oQRCt1xPF', // Male teachers
}

// ========== COMMENTS AND METADATA ==========
export const COMMENTS_DATA_ELEMENT = 'jp4yPOLBL9V' // Comments field

// ========== TEXTBOOKS DATA ELEMENTS ==========
// Note: Textbook data elements (Grade, Course, Number of Textbooks) are resolved dynamically
// by name using resolveDataElementId() from src/api/tracker.js:
// - Grade: resolved by name "Grade" in textbooks program stage
// - Course: resolved by name "Courses" in textbooks program stage
// - Count: resolved by name "CHK Number of textbooks" in textbooks program stage
// These are not hardcoded here because they may vary by DHIS2 instance configuration

// ========== ACTION POINTS DATA ELEMENTS ==========
// See src/constants/actionPoints.js for action point related data elements:
// - ACTION_POINT_DATA_ELEMENT_CODES
// - ACTION_POINT_PROGRAM_DATA_ELEMENTS
// - ACTION_POINT_STATUS_DATA_ELEMENT
// - ACTION_POINT_COMMENT_DATA_ELEMENT

// ========== PROGRAM AND PROGRAM STAGE UIDs ==========
export const INSPECTION_PROGRAM_UID = 'YvsAUSlNNSL'
export const TRACKED_ENTITY_TYPE_UID = 'tKEZhFfAd8S'
export const INSPECTION_FINDINGS_STAGE_UID = 'Fz2XnfFM1Zd'
export const TEXTBOOKS_STAGE_UID = 'EeTW0XJOcvd'
export const REGION1_UID = 'yXVS0fePf7b'

// ========== TRACKED ENTITY ATTRIBUTES ==========
export const TRACKER_ATTRIBUTE_IDS = {
    SCHOOL_ID: 'VUSCHOcTiXY',
    SCHOOL_NAME: 'l4F6FQVSDYA',
    DISTRICT: 'Ea8kwlWZWsp',
}

// ========== PROGRAM STAGE CONFIGURATION ==========
// Note: ACTION_POINTS_STAGE_UID is imported from actionPoints.js
import { ACTION_POINTS_STAGE_UID } from './actionPoints.js'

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

// ========== LEGACY EXPORT (for backward compatibility) ==========
// Array format used by analytics components
export const DATA_ELEMENTS = [
    INSPECTION_FINDINGS_DATA_ELEMENTS.SEATS,
    INSPECTION_FINDINGS_DATA_ELEMENTS.TEXTBOOKS_TOTAL,
    INSPECTION_FINDINGS_DATA_ELEMENTS.CLASSROOMS,
    INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_UNISEX,
    INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_MALE,
    INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_FEMALE,
    INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_STUDENTS,
    INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_STUDENTS,
    INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_TEACHERS,
    INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_TEACHERS,
]
