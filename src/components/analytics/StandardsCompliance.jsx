import { Card, NoticeBox, Box } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useEffect, useState } from 'react'
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts'
import './StandardsCompliance.css'

const DATA_ELEMENTS = [
    'CwCO0onUS3i', // Seats
    'USYxhF6H5FR', // Textbooks
    'ya5SyA5hej4', // Classrooms
    'I13NTyLrHBm', // Toilets (teachers)
    'QXcKg7GSr4e', // Toilets (boys)
    'OGmIo4kFUYr', // Toilets (girls)
    'I6aqhOJ2rDV', // Female students
    'cHMygNmoXlN', // Male students
    'GeTJ7TuFmKX', // Female teachers
    'L5oQRCt1xPF', // Male teachers
]

// --- Utility to prevent divide-by-zero
const safeDivide = (a, b) => (b === 0 ? 0 : a / b)

/**
 * Calculate standards met from inspection data values
 * Returns format "X/5" or "—" if no data
 */
export const calculateStandardsMet = (dataValues) => {
    if (!dataValues || !Array.isArray(dataValues) || dataValues.length === 0) {
        return '—'
    }

    // Map dataElement IDs to values
    const values = {}
    dataValues.forEach((dv) => {
        if (dv?.dataElement && dv?.value !== undefined) {
            values[dv.dataElement] = Number(dv.value) || 0
        }
    })

    const femaleStudents = values['I6aqhOJ2rDV'] || 0
    const maleStudents = values['cHMygNmoXlN'] || 0
    const femaleTeachers = values['GeTJ7TuFmKX'] || 0
    const maleTeachers = values['L5oQRCt1xPF'] || 0

    const computed = {
        learners: femaleStudents + maleStudents,
        teachers: femaleTeachers + maleTeachers,
        classrooms: values['ya5SyA5hej4'] || 0,
        toilets:
            (values['I13NTyLrHBm'] || 0) +
            (values['QXcKg7GSr4e'] || 0) +
            (values['OGmIo4kFUYr'] || 0),
        seats: values['CwCO0onUS3i'] || 0,
        textbooks: values['USYxhF6H5FR'] || 0,
    }

    const ratios = [
        {
            value: safeDivide(computed.seats, computed.learners),
            standard: 1,
            direction: '≥',
        },
        {
            value: safeDivide(computed.textbooks, computed.learners),
            standard: 1,
            direction: '≥',
        },
        {
            value: safeDivide(computed.learners, computed.classrooms),
            standard: 53,
            direction: '≤',
        },
        {
            value: safeDivide(computed.learners, computed.teachers),
            standard: 45,
            direction: '≤',
        },
        {
            value: safeDivide(computed.learners, computed.toilets),
            standard: 25,
            direction: '≤',
        },
    ]

    const met = ratios.filter(
        (r) =>
            (r.direction === '≥' && r.value >= r.standard) ||
            (r.direction === '≤' && r.value <= r.standard)
    ).length

    return `${met}/5`
}

export default function StandardsCompliance({ school, inspectionData }) {
    const [metrics, setMetrics] = useState(null)
    const [ratios, setRatios] = useState([])
    const [genderParity, setGenderParity] = useState(null)

    useEffect(() => {
        if (!inspectionData?.row) {
            return
        }
        const headers = inspectionData.headers
        const row = inspectionData.row
        const values = {}

        headers.forEach((key, idx) => {
            if (DATA_ELEMENTS.includes(key)) {
                values[key] = Number(row[idx]) || 0
            }
        })

        const femaleStudents = values['I6aqhOJ2rDV'] || 0
        const maleStudents = values['cHMygNmoXlN'] || 0
        const femaleTeachers = values['GeTJ7TuFmKX'] || 0
        const maleTeachers = values['L5oQRCt1xPF'] || 0

        const computed = {
            learners: femaleStudents + maleStudents,
            teachers: femaleTeachers + maleTeachers,
            classrooms: values['ya5SyA5hej4'] || 0,
            toilets:
                (values['I13NTyLrHBm'] || 0) +
                (values['QXcKg7GSr4e'] || 0) +
                (values['OGmIo4kFUYr'] || 0),
            seats: values['CwCO0onUS3i'] || 0,
            textbooks: values['USYxhF6H5FR'] || 0,
            maleStudents,
            femaleStudents,
            maleTeachers,
            femaleTeachers,
        }

        setMetrics(computed)

        // === Define ratios ===
        const ratioList = [
            {
                name: 'Seats per Learner',
                key: 'seat',
                value: safeDivide(computed.seats, computed.learners),
                standard: 1,
                direction: '≥',
            },
            {
                name: 'Textbooks per Learner',
                key: 'textbook',
                value: safeDivide(computed.textbooks, computed.learners),
                standard: 1,
                direction: '≥',
            },
            {
                name: 'Learners per Classroom',
                key: 'classroom',
                value: safeDivide(computed.learners, computed.classrooms),
                standard: 53,
                direction: '≤',
            },
            {
                name: 'Learners per Teacher',
                key: 'teacher',
                value: safeDivide(computed.learners, computed.teachers),
                standard: 45,
                direction: '≤',
            },
            {
                name: 'Learners per Toilet',
                key: 'toilet',
                value: safeDivide(computed.learners, computed.toilets),
                standard: 25,
                direction: '≤',
            },
        ]
        setRatios(ratioList)

        // === Gender parity indices ===
        const gpiStudent =
            maleStudents > 0 ? (femaleStudents / maleStudents).toFixed(2) : 0
        const gpiTeacher =
            maleTeachers > 0 ? (femaleTeachers / maleTeachers).toFixed(2) : 0
        setGenderParity({ gpiStudent, gpiTeacher })
    }, [inspectionData])

    if (!school) {
        return <NoticeBox>Select a school to view compliance data.</NoticeBox>
    }
    if (!inspectionData?.row) {
        return (
            <NoticeBox>
                No completed inspection data found for this school.
            </NoticeBox>
        )
    }
    if (!metrics) {
        return <NoticeBox>Processing data...</NoticeBox>
    }

    const chartData = ratios.map((r) => ({
        name: r.name,
        current: Number(r.value.toFixed(2)),
        standard: r.standard,
    }))

    const getStatus = (r) => {
        const met =
            (r.direction === '≥' && r.value >= r.standard) ||
            (r.direction === '≤' && r.value <= r.standard)

        const percent =
            r.direction === '≥'
                ? Math.min(100, (r.value / r.standard) * 100)
                : Math.min(100, (r.standard / r.value) * 100)

        // === Deficit / Need messages ===
        let message = ''
        if (met) {
            message = '✓ Meets minimum standard'
        } else {
            if (r.key === 'seat') {
                const needed = Math.ceil(metrics.learners - metrics.seats)
                message = `Need ${needed} more seat(s)`
            } else if (r.key === 'textbook') {
                const needed = Math.ceil(metrics.learners - metrics.textbooks)
                message = `Need ${needed} more textbook(s)`
            } else if (r.key === 'classroom') {
                const needed = Math.ceil(
                    safeDivide(metrics.learners, 53) - metrics.classrooms
                )
                message = `${needed} classroom(s) needed`
            } else if (r.key === 'teacher') {
                const needed = Math.ceil(
                    safeDivide(metrics.learners, 45) - metrics.teachers
                )
                message = `${needed} teacher(s) needed`
            } else if (r.key === 'toilet') {
                const needed = Math.ceil(
                    safeDivide(metrics.learners, 25) - metrics.toilets
                )
                message = `${needed} toilet(s) needed`
            } else {
                message = 'Below standard'
            }
        }

        return {
            met,
            percent: Math.max(0, Math.min(100, percent)),
            message,
        }
    }

    return (
        <Box className="standards-compliance">
            {/* === 1. Bar Chart === */}
            <Card className="chart-card">
                <h4>Edutopia Minimum Standards Comparison</h4>
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar
                            dataKey="current"
                            fill="#2563eb"
                            name="Current Value"
                        />
                        <Bar
                            dataKey="standard"
                            fill="#22c55e"
                            name="Standard"
                        />
                    </BarChart>
                </ResponsiveContainer>
            </Card>

            {/* === 2. Ratio Cards === */}
            <Box className="ratio-grid">
                {ratios.map((r, idx) => {
                    const s = getStatus(r)
                    return (
                        <Card key={idx} className="ratio-card">
                            <Box
                                className="ratio-header"
                                display="flex"
                                justifyContent="space-between"
                                alignItems="center"
                            >
                                <h4>{r.name}</h4>
                                <span style={{ fontSize: '1.5rem' }}>
                                    {s.met ? '✅' : '⚠️'}
                                </span>
                            </Box>

                            <h2>{r.value.toFixed(2)}</h2>
                            <p>
                                ({r.direction === '≥' ? 'min' : 'max'}:{' '}
                                {r.standard})
                            </p>

                            <Box className="progress-bar">
                                <Box
                                    className="progress-fill"
                                    style={{
                                        width: `${Math.max(10, s.percent)}%`,
                                        backgroundColor: s.met
                                            ? '#22c55e'
                                            : '#f59e0b',
                                    }}
                                />
                            </Box>

                            <p
                                style={{
                                    color: s.met ? 'green' : '#eab308',
                                    marginTop: '0.5rem',
                                    fontSize: '0.9rem',
                                }}
                            >
                                {s.message}
                            </p>
                        </Card>
                    )
                })}
            </Box>

            {/* === 3. Gender Parity Section === */}
            <Card className="gender-card">
                <h3>Gender Parity Indicators</h3>
                <Box className="gender-grid" display="flex" gap="1rem">
                    <Card className="gpi-card">
                        <h4>Student Gender Parity Index</h4>
                        <h2>{genderParity?.gpiStudent}</h2>
                        <p>
                            {genderParity?.gpiStudent === '1.00'
                                ? '✓ Excellent balance'
                                : genderParity?.gpiStudent > 1
                                ? 'More female students'
                                : 'More male students'}
                        </p>
                        <Box
                            className="gender-counts"
                            display="flex"
                            justifyContent="space-between"
                        >
                            <span>{metrics.maleStudents} Male</span>
                            <span>{metrics.femaleStudents} Female</span>
                        </Box>
                    </Card>

                    <Card className="gpi-card">
                        <h4>Teacher Gender Parity Index</h4>
                        <h2>{genderParity?.gpiTeacher}</h2>
                        <p>
                            {genderParity?.gpiTeacher === '1.00'
                                ? '✓ Excellent balance'
                                : genderParity?.gpiTeacher > 1
                                ? 'More female teachers'
                                : 'More male teachers'}
                        </p>
                        <Box
                            className="gender-counts"
                            display="flex"
                            justifyContent="space-between"
                        >
                            <span>{metrics.maleTeachers} Male</span>
                            <span>{metrics.femaleTeachers} Female</span>
                        </Box>
                    </Card>
                </Box>
            </Card>
        </Box>
    )
}

StandardsCompliance.propTypes = {
    inspectionData: PropTypes.shape({
        headers: PropTypes.array,
        row: PropTypes.array,
    }),
    school: PropTypes.shape({
        id: PropTypes.string,
        name: PropTypes.string,
    }),
}
