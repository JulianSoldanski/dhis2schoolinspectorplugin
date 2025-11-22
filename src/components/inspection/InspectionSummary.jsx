import React from 'react'
import {
    DataTable,
    DataTableBody,
    DataTableRow,
    DataTableCell,
    DataTableColumnHeader,
    DataTableHead,
    Box,
    Card,
    Tag,
    Divider,
} from '@dhis2/ui'

export default function InspectionSummary({
    schoolName,
    inspectorName,
    visitDate,
    numberOfClassrooms,
    numberOfMaleStudents,
    numberOfFemaleStudents,
    numberOfMaleTeachers,
    numberOfFemaleTeachers,
    grades = [],
    gradeOptions = [],
    courseOptions = [],
}) {
    const totalLearners =
        parseInt(numberOfMaleStudents || 0) +
        parseInt(numberOfFemaleStudents || 0)
    const totalTeachers =
        parseInt(numberOfMaleTeachers || 0) +
        parseInt(numberOfFemaleTeachers || 0)

    // Calculate total textbooks
    const gradeTotal = (grade) => {
        return (grade?.subjects || []).reduce(
            (sum, subject) => sum + parseInt(subject.textbooks || 0),
            0
        )
    }
    const totalTextbooksAllGrades = grades.reduce(
        (sum, g) => sum + gradeTotal(g),
        0
    )

    return (
        <Box style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Header & Key Details */}
            <div>
                <h4
                    className="sub-header"
                    style={{ margin: '0 0 16px 0', fontSize: '1.25rem' }}
                >
                    Inspection Summary
                </h4>
                <Card>
                    <DataTable>
                        <DataTableHead>
                            <DataTableRow>
                                <DataTableColumnHeader>Field</DataTableColumnHeader>
                                <DataTableColumnHeader>Value</DataTableColumnHeader>
                            </DataTableRow>
                        </DataTableHead>
                        <DataTableBody>
                            <DataTableRow>
                                <DataTableCell>
                                    <strong>School</strong>
                                </DataTableCell>
                                <DataTableCell>{schoolName || 'N/A'}</DataTableCell>
                            </DataTableRow>
                            <DataTableRow>
                                <DataTableCell>
                                    <strong>Inspector</strong>
                                </DataTableCell>
                                <DataTableCell>{inspectorName || 'N/A'}</DataTableCell>
                            </DataTableRow>
                            <DataTableRow>
                                <DataTableCell>
                                    <strong>Visit Date</strong>
                                </DataTableCell>
                                <DataTableCell>{visitDate || 'N/A'}</DataTableCell>
                            </DataTableRow>
                            <DataTableRow>
                                <DataTableCell>
                                    <strong>Classrooms</strong>
                                </DataTableCell>
                                <DataTableCell>{numberOfClassrooms || 0}</DataTableCell>
                            </DataTableRow>
                            <DataTableRow>
                                <DataTableCell>
                                    <strong>Students</strong>
                                </DataTableCell>
                                <DataTableCell>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Tag bold>{totalLearners} Total</Tag>
                                        <span style={{ color: '#6b7280', fontSize: '0.9em' }}>
                                            (F: {numberOfFemaleStudents || 0} / M: {numberOfMaleStudents || 0})
                                        </span>
                                    </div>
                                </DataTableCell>
                            </DataTableRow>
                            <DataTableRow>
                                <DataTableCell>
                                    <strong>Teachers</strong>
                                </DataTableCell>
                                <DataTableCell>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Tag bold>{totalTeachers} Total</Tag>
                                        <span style={{ color: '#6b7280', fontSize: '0.9em' }}>
                                            (F: {numberOfFemaleTeachers || 0} / M: {numberOfMaleTeachers || 0})
                                        </span>
                                    </div>
                                </DataTableCell>
                            </DataTableRow>
                            <DataTableRow>
                                <DataTableCell>
                                    <strong>Total Textbooks</strong>
                                </DataTableCell>
                                <DataTableCell>
                                    <Tag positive bold>
                                        {totalTextbooksAllGrades}
                                    </Tag>
                                </DataTableCell>
                            </DataTableRow>
                        </DataTableBody>
                    </DataTable>
                </Card>
            </div>

            {/* Textbooks Breakdown Section */}
            {grades.length > 0 && (
                <div>
                    <h5
                        style={{
                            margin: '0 0 12px 0',
                            fontSize: '1rem',
                            color: '#4a5568',
                            fontWeight: 600,
                        }}
                    >
                        Textbooks Breakdown
                    </h5>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        {grades.map((grade) => {
                            const levelLabel =
                                grade.levelLabel ||
                                gradeOptions.find((opt) => opt.id === grade.levelOptionId)?.displayName ||
                                grade.levelOptionCode ||
                                grade.levelOptionId ||
                                'Unknown Level'
                            const gradeTotalCount = gradeTotal(grade)

                            return (
                                <Card key={grade.id}>
                                    <div style={{ padding: '16px' }}>
                                        <div
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                marginBottom: '12px',
                                            }}
                                        >
                                            <span
                                                style={{
                                                    fontWeight: 700,
                                                    fontSize: '1.1em',
                                                    color: '#1f2937',
                                                }}
                                            >
                                                {levelLabel}
                                            </span>
                                            <Tag>{gradeTotalCount} textbooks</Tag>
                                        </div>
                                        <Divider />
                                        {grade.subjects && grade.subjects.length > 0 ? (
                                            <div
                                                style={{
                                                    marginTop: '12px',
                                                    display: 'grid',
                                                    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                                                    gap: '12px',
                                                }}
                                            >
                                                {grade.subjects.map((subject) => {
                                                    const courseLabel =
                                                        subject.courseLabel ||
                                                        courseOptions.find((opt) => opt.id === subject.courseOptionId)
                                                            ?.displayName ||
                                                        subject.courseOptionCode ||
                                                        subject.courseOptionId ||
                                                        'Unknown Course'
                                                    return (
                                                        <div
                                                            key={subject.id}
                                                            style={{
                                                                display: 'flex',
                                                                justifyContent: 'space-between',
                                                                alignItems: 'center',
                                                                backgroundColor: '#f3f4f6',
                                                                padding: '8px 12px',
                                                                borderRadius: '4px',
                                                            }}
                                                        >
                                                            <span
                                                                style={{
                                                                    fontSize: '0.9em',
                                                                    color: '#4b5563',
                                                                    fontWeight: 500,
                                                                }}
                                                            >
                                                                {courseLabel}
                                                            </span>
                                                            <span
                                                                style={{
                                                                    fontWeight: 'bold',
                                                                    color: '#1f2937',
                                                                }}
                                                            >
                                                                {subject.textbooks || 0}
                                                            </span>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        ) : (
                                            <div style={{ marginTop: '12px', color: '#6b7280', fontSize: '0.9em' }}>
                                                No subjects recorded
                                            </div>
                                        )}
                                    </div>
                                </Card>
                            )
                        })}
                    </div>
                </div>
            )}
        </Box>
    )
}
