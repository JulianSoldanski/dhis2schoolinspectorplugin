import { INSPECTION_FINDINGS_DATA_ELEMENTS } from '../api/constants/dataElements.js'

/**
 * Parse a value to integer, returning 0 if invalid
 */
export const parseIntOrZero = (value) => Number.parseInt(value ?? '', 10) || 0

/**
 * Calculate total textbooks for a grade
 */
export const gradeTotal = (grade) =>
    (grade?.subjects || []).reduce(
        (sum, subject) => sum + parseIntOrZero(subject.textbooks),
        0
    )

/**
 * Calculate total textbooks across all grades
 */
export const totalTextbooksAllGrades = (grades) =>
    grades.reduce((sum, g) => sum + gradeTotal(g), 0)

/**
 * Compute totals for learners, teachers, toilets, and seats
 */
export const computeTotals = (values) => ({
    totalLearners:
        parseIntOrZero(values.numberOfMaleStudents) +
        parseIntOrZero(values.numberOfFemaleStudents),
    totalTeachers:
        parseIntOrZero(values.numberOfMaleTeachers) +
        parseIntOrZero(values.numberOfFemaleTeachers),
    totalToilets:
        parseIntOrZero(values.toiletsMale) +
        parseIntOrZero(values.toiletsFemale) +
        parseIntOrZero(values.toiletsUnisex),
    totalSeatsDesks:
        parseIntOrZero(values.numberOfChairs) +
        parseIntOrZero(values.numberOfTables),
})

/**
 * Convert form values to inspectionData format for analytics
 */
export const convertFormValuesToInspectionData = (
    formValues,
    totalTextbooks
) => {
    // Data element IDs in the order expected by ExecutiveSummary
    const dataElementIds = [
        INSPECTION_FINDINGS_DATA_ELEMENTS.SEATS, // Seats (chairs + tables)
        INSPECTION_FINDINGS_DATA_ELEMENTS.TEXTBOOKS_TOTAL, // Textbooks
        INSPECTION_FINDINGS_DATA_ELEMENTS.CLASSROOMS, // Classrooms
        INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_UNISEX, // Toilets (unisex)
        INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_MALE, // Toilets (male)
        INSPECTION_FINDINGS_DATA_ELEMENTS.TOILETS_FEMALE, // Toilets (female)
        INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_STUDENTS, // Female students
        INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_STUDENTS, // Male students
        INSPECTION_FINDINGS_DATA_ELEMENTS.FEMALE_TEACHERS, // Female teachers
        INSPECTION_FINDINGS_DATA_ELEMENTS.MALE_TEACHERS, // Male teachers
    ]

    const totalSeats =
        parseIntOrZero(formValues.numberOfChairs) +
        parseIntOrZero(formValues.numberOfTables)

    // Format date as "YYYY-MM-DD HH:mm:ss" for compatibility with analytics
    const visitDate =
        formValues.visitDate || new Date().toISOString().split('T')[0]
    const formattedDate = `${visitDate} 00:00:00`

    // Create headers array - ExecutiveSummary looks for data element IDs in headers
    const headers = ['ou', 'eventdate', ...dataElementIds]

    // Create row array with values matching header order
    const row = [
        formValues.orgUnit || '', // ou (index 0)
        '', // placeholder (index 1) - ExecutiveSummary uses row[2] for date
        formattedDate, // eventdate (index 2) - this is what ExecutiveSummary reads
        totalSeats, // SEATS (index 3)
        totalTextbooks, // TEXTBOOKS_TOTAL (index 4)
        parseIntOrZero(formValues.numberOfClassrooms), // CLASSROOMS (index 5)
        parseIntOrZero(formValues.toiletsUnisex), // TOILETS_UNISEX (index 6)
        parseIntOrZero(formValues.toiletsMale), // TOILETS_MALE (index 7)
        parseIntOrZero(formValues.toiletsFemale), // TOILETS_FEMALE (index 8)
        parseIntOrZero(formValues.numberOfFemaleStudents), // FEMALE_STUDENTS (index 9)
        parseIntOrZero(formValues.numberOfMaleStudents), // MALE_STUDENTS (index 10)
        parseIntOrZero(formValues.numberOfFemaleTeachers), // FEMALE_TEACHERS (index 11)
        parseIntOrZero(formValues.numberOfMaleTeachers), // MALE_TEACHERS (index 12)
    ]

    return {
        headers,
        row,
        parsed: {},
    }
}
